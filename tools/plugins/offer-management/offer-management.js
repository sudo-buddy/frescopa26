import createPreviewChannel, {
  BRIDGE_MESSAGE,
} from '../../../scripts/experimentation-channel.js';
import { getPageContext } from '../contextual-experimentation/context.js';
import {
  DEFAULT_MFE_VERSION,
  MFE_ORIGIN,
  OM_SERVLET_URL,
  REQUESTS,
  getCanvasUrl,
  getCodeBranch,
  getMfeUrl,
  getServletPageUrl,
  isMfeMessage,
  rememberImsOrganization,
  toResponse,
  toSelectors,
} from './context.js';

const form = document.querySelector('#connect');
const frame = document.querySelector('#offer-management');
const status = document.querySelector('#status');
const button = form.querySelector('button');
const pending = new Map();
rememberImsOrganization(form.querySelector('[name="imsOrg"]'));
form.querySelector('[name="mfeVersion"]').value = DEFAULT_MFE_VERSION;
let page;
let channel;

// Universal Editor-only capabilities without a Document Authoring equivalent yet.
const UNSUPPORTED = new Set([
  'enable-selection', 'disable-selection', 'preview', 'simulate-audience',
  'stop-simulation', 'request-selected-fragment',
]);

function showStatus(message) {
  status.hidden = false;
  status.textContent = message;
}

function requestPreview(action, details = {}) {
  if (!channel) {
    return Promise.reject(new Error('Slot highlighting needs the canvas on the same code branch as this panel.'));
  }
  return new Promise((resolve, reject) => {
    const requestId = crypto.randomUUID();
    const timer = setTimeout(() => {
      pending.delete(requestId);
      reject(new Error('The canvas preview did not respond. Open Layout or Split view on this code branch.'));
    }, 3000);
    pending.set(requestId, { resolve, reject, timer });
    channel.postMessage({
      type: BRIDGE_MESSAGE, requestId, action, ...details,
    });
  });
}

function reply(action, messageId, payload) {
  frame.contentWindow.postMessage(toResponse(action, messageId, payload), MFE_ORIGIN);
}

async function answer({ action, messageId, payload = {} }) {
  const selectors = toSelectors(payload.selectors);
  const isScopes = REQUESTS[action] === 'om-scopes';
  try {
    reply(action, messageId, await requestPreview(REQUESTS[action], {
      selectors,
      ...(isScopes && { mboxNames: toSelectors(payload.mboxNames) }),
    }));
  } catch {
    // Best effort: an empty answer lets the MFE keep its own fallbacks.
    reply(action, messageId, isScopes ? { mboxScopes: [], selectorMatches: {} } : {});
  }
}

window.addEventListener('message', async (event) => {
  if (!page || !isMfeMessage(event, frame)) return;
  const { action, messageId, payload } = event.data;
  try {
    if (REQUESTS[action] && typeof messageId === 'string') {
      await answer(event.data);
    } else if (action === 'highlightElements') {
      const selectors = toSelectors(payload?.selectors);
      if (selectors.length) await requestPreview('highlight', { selector: selectors.join(', ') });
    } else if (action === 'clearHighlight') {
      await requestPreview('clear');
    } else if (UNSUPPORTED.has(action)) {
      showStatus('This action needs Universal Editor and is not available in Experience Workspace yet.');
    }
  } catch (error) {
    showStatus(error.message);
  }
});

function connectPreview() {
  const panelBranch = getCodeBranch(window.location.hostname);
  const canvasBranch = getCodeBranch(new URL(page.pageUrl).hostname);
  if (new URL(page.pageUrl).origin !== window.location.origin) {
    // The preview bridge is same-origin only; the MFE still works, minus slot highlighting.
    const differentBranch = panelBranch && canvasBranch && panelBranch !== canvasBranch;
    status.hidden = false;
    status.replaceChildren(
      differentBranch
        ? `The canvas previews the ${canvasBranch} code branch, but this panel runs from ${panelBranch}. `
        : 'This panel is not served from the canvas preview host. ',
      'Offer Management opens without slot highlighting.',
      ...(differentBranch ? [' For the full panel, ', Object.assign(document.createElement('a'), {
        href: getCanvasUrl(page, panelBranch),
        target: '_blank',
        rel: 'noopener',
        textContent: `open the canvas on ${panelBranch}`,
      }), '.'] : []),
    );
    return null;
  }
  const preview = createPreviewChannel(page.pageUrl);
  preview.onmessage = (event) => {
    const request = pending.get(event.data?.requestId);
    if (event.data?.type !== BRIDGE_MESSAGE || !event.data.response || !request) return;
    pending.delete(event.data.requestId);
    clearTimeout(request.timer);
    if (event.data.error) request.reject(new Error(event.data.error));
    else request.resolve(event.data.result);
  };
  showStatus(`Page: ${page.pageUrl}`);
  return preview;
}

async function init() {
  if (window.parent === window || !window.location.ancestorOrigins?.length
    || window.location.ancestorOrigins[0] !== 'https://da.live') {
    throw new Error('Open this plugin from the Experience Workspace tool panel.');
  }
  const { default: sdk } = await import('https://da.live/nx/utils/sdk.js');
  const host = await sdk;
  page = getPageContext(host.context);
  if (!host.token) throw new Error('Sign in to DA, then reopen this panel.');
  channel = connectPreview();
  button.disabled = false;

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    try {
      const data = new FormData(form);
      const live = data.get('live') === 'on';
      const version = data.get('mfeVersion').trim();
      frame.src = getMfeUrl({
        pageUrl: live ? getServletPageUrl(page.pageUrl, page) : page.pageUrl,
        ...(live && { servletBaseUrl: OM_SERVLET_URL }),
        origin: window.location.origin,
        token: host.token,
        imsOrg: data.get('imsOrg').trim(),
        useMockData: !live,
        version,
      });
      form.hidden = true;
      // Keep the branch warning (no preview channel) next to the MFE.
      status.hidden = Boolean(channel);
      frame.hidden = false;
    } catch (error) {
      showStatus(error.message);
    }
  });
}

init().catch((error) => showStatus(error.message));

window.addEventListener('pagehide', () => {
  if (channel) {
    channel.postMessage({
      type: BRIDGE_MESSAGE, requestId: crypto.randomUUID(), action: 'clear',
    });
    channel.close();
  }
  pending.forEach(({ timer, reject }) => {
    clearTimeout(timer);
    reject(new Error('The panel was closed.'));
  });
  pending.clear();
  frame.removeAttribute('src');
});
