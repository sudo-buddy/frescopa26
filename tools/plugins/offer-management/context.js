import {
  getMfeUrl as createMfeUrl,
  rememberImsOrganization as rememberOrganization,
} from '../context.js';

export { getPageContext } from '../context.js';

export function rememberImsOrganization(input) {
  rememberOrganization(input, 'da:offer-management:ims-org');
}

export function getMfeUrl(context) {
  return createMfeUrl(
    '/solutions/OneAdobe-aem-offer-management-mfe/static-assets/resources/ue.html',
    { ...context, useMockData: true },
  );
}
