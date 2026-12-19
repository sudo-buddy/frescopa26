import {
  MFE_ORIGIN,
  getMfeUrl as createMfeUrl,
  rememberImsOrganization as rememberOrganization,
} from '../context.js';

export { MFE_ORIGIN, getPageContext } from '../context.js';

export function rememberImsOrganization(input) {
  rememberOrganization(input, 'da:contextual-experimentation:ims-org');
}

export function getEditorHash(href, context) {
  const url = new URL(href, context.origin);
  if (url.origin !== context.origin || url.username || url.password) {
    throw new Error('The MFE requested navigation outside this DA site.');
  }
  const path = url.pathname.replace(/\.html$/, '').replace(/^\/+|\/+$/g, '') || 'index';
  return `/${context.org}/${context.site}/${path}`;
}

export function getMfeUrl(context) {
  return createMfeUrl(
    '/solutions/ExpSuccess-aem-experimentation-mfe/static-assets/resources/ue.html',
    context,
  );
}

export function isMfeMessage(event, frame) {
  return event.origin === MFE_ORIGIN && event.source === frame.contentWindow
    && event.data?.source === 'AEMExperimentation';
}
