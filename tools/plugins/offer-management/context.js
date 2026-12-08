export const MFE_ORIGIN = 'https://experience.adobe.com';
// Pull request builds are published on the QA shell and picked by this query parameter.
export const MFE_QA_ORIGIN = 'https://experience-qa.adobe.com';
export const MFE_VERSION_PARAM = 'OneAdobe-aem-offer-management-mfe_version';
// OneAdobe/aem-offer-management-mfe#156: phase-2 plus best-effort CSRF for non-AEM servlet hosts.
// Update the SHA to test a newer build.
export const DEFAULT_MFE_VERSION = 'PR-156-af2e9d91d02ea2b2d489dcadf4baf7ec181b921b';
export const MFE_SOURCE = 'AEMOfferManagement';
export const HOST_SOURCE = 'ue-extension';
export const MFE_PATH = '/solutions/OneAdobe-aem-offer-management-mfe/static-assets/resources/ue.html';
// Garage-week Adobe I/O Runtime action serving the Offer Management servlet selectors from Target.
export const OM_SERVLET_URL = 'https://245265-aemomgarageweek-garageweek.adobeioruntime.net/api/v1/web/aem-offer-management/servlet';

// Request/response calls the MFE makes to its host (UEClientService.requestFromUE).
export const REQUESTS = {
  'detect-activity-scopes': 'om-scopes',
  'resolve-selector-labels': 'om-labels',
  'resolve-component-labels-by-dom': 'om-labels',
};

const IMS_ORG_STORAGE_KEY = 'da:offer-management:ims-org';
const MFE_VERSION_STORAGE_KEY = 'da:offer-management:mfe-version';
const IMS_ORG_PATTERN = /^[a-z0-9]+@AdobeOrg$/i;
const MFE_VERSION_PATTERN = /^PR-\d+-[0-9a-f]{40}$/;
const MAX_SELECTORS = 100;

function remember(input, key, isValid) {
  try {
    const saved = window.localStorage.getItem(key);
    if (saved !== null && isValid(saved)) input.value = saved;
  } catch {
    // Keep manual entry available when browser storage is blocked.
  }
  input.form.addEventListener('submit', () => {
    const value = input.value.trim();
    if (!isValid(value)) return;
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Connecting still works when storage is full or blocked.
    }
  });
}

export function rememberImsOrganization(input) {
  remember(input, IMS_ORG_STORAGE_KEY, (value) => IMS_ORG_PATTERN.test(value));
}

/** An empty version selects the production MFE. */
export function rememberMfeVersion(input) {
  remember(input, MFE_VERSION_STORAGE_KEY, (value) => value === '' || MFE_VERSION_PATTERN.test(value));
}

/** Origin the MFE frame runs on: production, or the QA shell for a pull request build. */
export function getMfeOrigin(version = '') {
  return version ? MFE_QA_ORIGIN : MFE_ORIGIN;
}

/**
 * Builds the Offer Management MFE URL. The MFE reads its host context from the
 * `ue-data` fragment, so the token never reaches a server log or query string.
 * Experience Workspace pages have no AEM author to serve the Offer Management
 * servlets, so demo data stays on unless a backend is explicitly supplied.
 */
export function getMfeUrl({
  pageUrl, origin, token, imsOrg, useMockData = true, version = '',
}) {
  if (!token || !IMS_ORG_PATTERN.test(imsOrg)) {
    throw new Error('Sign in to DA and supply a valid Adobe IMS organization ID.');
  }
  if (version && !MFE_VERSION_PATTERN.test(version)) {
    throw new Error('The MFE version must look like PR-<number>-<40-character commit SHA>.');
  }
  const url = new URL(MFE_PATH, getMfeOrigin(version));
  if (version) url.searchParams.set(MFE_VERSION_PARAM, version);
  const data = {
    triggerSource: 'ue',
    env: 'prod',
    origin,
    pageUrl,
    imsToken: token,
    imsOrg,
    colorScheme: 'light',
    locale: 'en-US',
    useMockData,
  };
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  url.hash = `ue-data=${encodeURIComponent(btoa(String.fromCharCode(...bytes)))}`;
  return url.href;
}

/**
 * The MFE calls its servlets on the host of `pageUrl` and appends `.<selector>.json` to the
 * page path, so the page is addressed under the action URL as `/<org>/<site>/<path>`.
 */
export function getServletPageUrl(pageUrl, { org, site }, servletUrl = OM_SERVLET_URL) {
  const path = new URL(pageUrl).pathname.replace(/\/$/, '/index');
  return `${servletUrl}/${org}/${site}${path}`;
}

export function isMfeMessage(event, frame, mfeOrigin = MFE_ORIGIN) {
  return event.origin === mfeOrigin && event.source === frame.contentWindow
    && event.data?.source === MFE_SOURCE && typeof event.data.action === 'string';
}

/** Trimmed, de-duplicated selector strings, capped to keep preview work bounded. */
export function toSelectors(value) {
  const list = Array.isArray(value) ? value : [];
  return [...new Set(list
    .filter((selector) => typeof selector === 'string')
    .map((selector) => selector.trim())
    .filter((selector) => selector && selector.length <= 1024))]
    .slice(0, MAX_SELECTORS);
}

export function toResponse(action, messageId, payload) {
  return {
    source: HOST_SOURCE, action: `${action}:response`, messageId, payload,
  };
}
