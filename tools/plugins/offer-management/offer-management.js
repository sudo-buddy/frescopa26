import {
  getPageContext,
  getMfeUrl,
  rememberImsOrganization,
} from './context.js';

const form = document.querySelector('#connect');
const frame = document.querySelector('#offer-management');
const status = document.querySelector('#status');
const button = form.querySelector('button');
rememberImsOrganization(form.querySelector('[name="imsOrg"]'));

function showError(error) {
  status.hidden = false;
  status.textContent = error.message || 'The offer management connection failed.';
}

async function init() {
  if (window.parent === window || !window.location.ancestorOrigins?.length
    || window.location.ancestorOrigins[0] !== 'https://da.live') {
    throw new Error('Open this plugin from the Experience Workspace tool panel.');
  }
  const { default: sdk } = await import('https://da.live/nx/utils/sdk.js');
  const host = await sdk;
  const page = getPageContext(host.context);
  if (!host.token) throw new Error('Sign in to DA, then reopen this panel.');
  status.textContent = `Page: ${page.pageUrl}`;
  button.disabled = false;

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    try {
      frame.src = getMfeUrl({
        pageUrl: page.pageUrl,
        origin: window.location.origin,
        token: host.token,
        imsOrg: new FormData(form).get('imsOrg').trim(),
      });
      form.hidden = true;
      status.hidden = true;
      frame.hidden = false;
    } catch (error) {
      showError(error);
    }
  });
}

init().catch(showError);

window.addEventListener('pagehide', () => {
  frame.removeAttribute('src');
});
