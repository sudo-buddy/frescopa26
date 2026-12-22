export const MFE_ORIGIN = 'https://experience.adobe.com';

const IMS_ORG_STORAGE_KEY = 'da:contextual-experimentation:ims-org';
const IMS_ORG_PATTERN = /^[a-z0-9]+@AdobeOrg$/i;

export function rememberImsOrganization(input) {
  try {
    const saved = window.localStorage.getItem(IMS_ORG_STORAGE_KEY);
    if (IMS_ORG_PATTERN.test(saved)) input.value = saved;
  } catch {
    // Keep manual entry available when browser storage is blocked.
  }
  input.form.addEventListener('submit', () => {
    const imsOrg = input.value.trim();
    if (input.readOnly || !IMS_ORG_PATTERN.test(imsOrg)) return;
    try {
      window.localStorage.setItem(IMS_ORG_STORAGE_KEY, imsOrg);
    } catch {
      // Connecting still works when storage is full or blocked.
    }
  });
}

export async function setupExperimentationConnection({
  form, status, button, changeButton, requestConfig, createMfeUrl, showFrame, hideFrame,
  hostImsOrg,
}) {
  const input = form.querySelector('[name="imsOrg"]');
  // The organization DA shares for the signed-in session is authoritative: it replaces a
  // remembered one, cannot be changed in the panel, and is not persisted.
  const hostOrg = typeof hostImsOrg === 'string' ? hostImsOrg.trim() : '';
  const orgFromHost = IMS_ORG_PATTERN.test(hostOrg);
  if (orgFromHost) {
    input.value = hostOrg;
    input.readOnly = true;
  }
  let connecting = false;
  const connect = async () => {
    if (connecting) return;
    connecting = true;
    button.disabled = true;
    changeButton.disabled = true;
    status.hidden = false;
    status.textContent = 'Connecting to the canvas runtime...';
    try {
      await requestConfig();
      showFrame(createMfeUrl(input.value.trim()));
      form.hidden = true;
      status.hidden = true;
      changeButton.hidden = orgFromHost;
    } catch (error) {
      form.hidden = false;
      hideFrame();
      changeButton.hidden = true;
      status.hidden = false;
      status.textContent = error.message || 'The experimentation connection failed.';
    } finally {
      connecting = false;
      button.disabled = false;
      changeButton.disabled = false;
    }
  };
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    await connect();
  });
  changeButton.addEventListener('click', () => {
    hideFrame();
    form.hidden = false;
    changeButton.hidden = true;
    status.hidden = true;
    input.focus();
  });
  button.disabled = false;
  if (IMS_ORG_PATTERN.test(input.value.trim())) {
    form.hidden = true;
    await connect();
  } else {
    form.hidden = false;
  }
}

export function getPageContext(context) {
  const {
    org, repo, site = repo, branch, path = '/',
  } = context;
  if (![org, site, branch].every((part) => typeof part === 'string'
    && /^[a-z0-9-]+$/.test(part))) {
    throw new Error('DA has not resolved this site and its code branch. Reopen the panel.');
  }
  const origin = `https://${branch}--${site}--${org}.preview.da.live`;
  const page = new URL(`/${path.replace(/^\/+/, '')}`, origin);
  page.search = '';
  page.hash = '';
  return {
    org, site, origin, pageUrl: page.href,
  };
}

export function getEditorHash(href, context) {
  const url = new URL(href, context.origin);
  if (url.origin !== context.origin || url.username || url.password) {
    throw new Error('The MFE requested navigation outside this DA site.');
  }
  const path = url.pathname.replace(/\.html$/, '').replace(/^\/+|\/+$/g, '') || 'index';
  return `/${context.org}/${context.site}/${path}`;
}

const BACKEND_ENVS = ['prod', 'stage', 'dev', 'qa', 'local'];
const BACKEND_VERSION_PATTERN = /^[a-z0-9][a-z0-9.-]*$/i;
// Unified Shell selects an MFE build (for example PR-329-<sha>) with this query parameter.
const MFE_VERSION_PARAM = 'ExpSuccess-aem-experimentation-mfe_version';
const MFE_VERSION_PATTERN = /^[a-z0-9][a-z0-9._-]{0,127}$/i;

/**
 * Reads the App Builder backend and MFE build selection from the plugin URL query string,
 * mirroring the UE extension loader (`?env=local&backendVersion=...`) and the Sidekick
 * client (`?ExpSuccess-aem-experimentation-mfe_version=...`).
 * `env=local` makes the production MFE call https://localhost:9080.
 */
export function getBackendOptions(search = '') {
  const params = new URLSearchParams(search);
  const env = params.get('env');
  const backendVersion = params.get('backendVersion');
  const mfeVersion = params.get(MFE_VERSION_PARAM);
  return {
    env: BACKEND_ENVS.includes(env) ? env : 'prod',
    ...(BACKEND_VERSION_PATTERN.test(backendVersion ?? '') && { backendVersion }),
    ...(MFE_VERSION_PATTERN.test(mfeVersion ?? '') && { mfeVersion }),
  };
}

export function getMfeUrl({
  pageUrl, origin, token, imsOrg, env = 'prod', backendVersion, mfeVersion,
}) {
  if (!token || !IMS_ORG_PATTERN.test(imsOrg)) {
    throw new Error('Sign in to DA and supply a valid Adobe IMS organization ID.');
  }
  const url = new URL(
    '/solutions/ExpSuccess-aem-experimentation-mfe/static-assets/resources/ue.html',
    MFE_ORIGIN,
  );
  if (mfeVersion) url.searchParams.set(MFE_VERSION_PARAM, mfeVersion);
  const data = {
    triggerSource: 'ue',
    env,
    ...(backendVersion && { backendVersion }),
    origin,
    pageUrl,
    imsToken: token,
    imsOrg,
    colorScheme: 'light',
    locale: 'en-US',
  };
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  url.hash = `ue-data=${encodeURIComponent(btoa(String.fromCharCode(...bytes)))}`;
  return url.href;
}

export function isMfeMessage(event, frame) {
  return event.origin === MFE_ORIGIN && event.source === frame.contentWindow
    && event.data?.source === 'AEMExperimentation';
}
