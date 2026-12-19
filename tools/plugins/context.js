export const MFE_ORIGIN = 'https://experience.adobe.com';

const IMS_ORG_PATTERN = /^[a-z0-9]+@AdobeOrg$/i;

export function rememberImsOrganization(input, storageKey) {
  try {
    const saved = window.localStorage.getItem(storageKey);
    if (IMS_ORG_PATTERN.test(saved)) input.value = saved;
  } catch {
    // Keep manual entry available when browser storage is blocked.
  }
  input.form.addEventListener('submit', () => {
    const imsOrg = input.value.trim();
    if (!IMS_ORG_PATTERN.test(imsOrg)) return;
    try {
      window.localStorage.setItem(storageKey, imsOrg);
    } catch {
      // Connecting still works when storage is full or blocked.
    }
  });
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

export function getMfeUrl(resourcePath, {
  pageUrl, origin, token, imsOrg, useMockData,
}) {
  if (!token || !IMS_ORG_PATTERN.test(imsOrg)) {
    throw new Error('Sign in to DA and supply a valid Adobe IMS organization ID.');
  }
  const url = new URL(resourcePath, MFE_ORIGIN);
  const data = {
    triggerSource: 'ue',
    env: 'prod',
    origin,
    pageUrl,
    imsToken: token,
    imsOrg,
    colorScheme: 'light',
    locale: 'en-US',
  };
  if (useMockData !== undefined) data.useMockData = useMockData;
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  url.hash = `ue-data=${encodeURIComponent(btoa(String.fromCharCode(...bytes)))}`;
  return url.href;
}
