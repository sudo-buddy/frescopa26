/* eslint-env es2021 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  getPageContext,
  getMfeUrl,
  rememberImsOrganization,
} from '../../tools/plugins/offer-management/context.js';
import {
  rememberImsOrganization as rememberExperimentationOrganization,
} from '../../tools/plugins/contextual-experimentation/context.js';

test('offer management explicitly selects mock data in the production-hosted UI without changing the DA page', () => {
  const page = getPageContext({
    org: 'sudo-buddy', repo: 'frescopa26', branch: 'garage-week', path: '/offers?test=1#section',
  });
  const url = new URL(getMfeUrl({
    pageUrl: page.pageUrl,
    origin: 'http://localhost:3000',
    token: 'test-token-not-a-credential',
    imsOrg: '123ABC@AdobeOrg',
  }));
  assert.equal(
    `${url.origin}${url.pathname}`,
    'https://experience.adobe.com/solutions/OneAdobe-aem-offer-management-mfe/static-assets/resources/ue.html',
  );
  assert.equal(url.search, '');
  const data = JSON.parse(atob(decodeURIComponent(url.hash.slice('#ue-data='.length))));
  assert.deepEqual(data, {
    triggerSource: 'ue',
    env: 'prod',
    origin: 'http://localhost:3000',
    pageUrl: 'https://garage-week--frescopa26--sudo-buddy.preview.da.live/offers',
    imsToken: 'test-token-not-a-credential',
    imsOrg: '123ABC@AdobeOrg',
    colorScheme: 'light',
    locale: 'en-US',
    useMockData: true,
  });
});

test('offer management rejects missing credentials and unresolved site context', () => {
  assert.throws(() => getMfeUrl({ imsOrg: '123ABC@AdobeOrg' }), /Sign in to DA/);
  assert.throws(() => getMfeUrl({ token: 'test', imsOrg: 'invalid' }), /organization ID/);
  assert.throws(
    () => getPageContext({ org: 'sudo-buddy', repo: 'frescopa26' }),
    /code branch/,
  );
});

test('offer management remembers its organization independently of experimentation and never stores tokens', (t) => {
  const previousWindow = globalThis.window;
  t.after(() => {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  });
  const values = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
    },
  };
  const experimentation = { value: 'EXPERIMENT@AdobeOrg', form: new EventTarget() };
  rememberExperimentationOrganization(experimentation);
  experimentation.form.dispatchEvent(new Event('submit'));
  const offer = { value: '', form: new EventTarget() };
  rememberImsOrganization(offer);
  assert.equal(offer.value, '');
  offer.value = ' OFFER@AdobeOrg ';
  offer.form.dispatchEvent(new Event('submit'));

  const reopened = { value: '', form: new EventTarget() };
  rememberImsOrganization(reopened);
  assert.equal(reopened.value, 'OFFER@AdobeOrg');
  reopened.value = 'invalid';
  reopened.form.dispatchEvent(new Event('submit'));
  assert.deepEqual([...values.values()], ['EXPERIMENT@AdobeOrg', 'OFFER@AdobeOrg']);
});
