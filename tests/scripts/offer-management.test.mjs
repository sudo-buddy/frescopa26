/* eslint-env es2021 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MFE_ORIGIN, OM_SERVLET_URL, DEFAULT_MFE_VERSION, getMfeUrl, getServletPageUrl, isMfeMessage,
  toResponse, toSelectors, useHostImsOrganization,
} from '../../tools/plugins/offer-management/context.js';
import { detectActivityScopes, resolveSelectorLabels } from '../../scripts/offer-management-preview.js';

const ORIGIN = 'https://main--frescopa26--sudo-buddy.preview.da.live';
const ORG = '908936ED5D35CC220A495CD4@AdobeOrg';

function decode(href) {
  const hash = new URL(href).hash.replace(/^#ue-data=/, '');
  const bytes = Uint8Array.from(atob(decodeURIComponent(hash)), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

test('MFE URL carries the page context in the ue-data fragment with demo data on', () => {
  const href = getMfeUrl({
    pageUrl: `${ORIGIN}/demos/coworker-personalization`, origin: ORIGIN, token: 'tkn', imsOrg: ORG,
  });
  const url = new URL(href);
  assert.equal(url.origin, MFE_ORIGIN);
  assert.equal(url.pathname, '/solutions/OneAdobe-aem-offer-management-mfe/static-assets/resources/ue.html');
  assert.equal(url.search, '');
  assert.deepEqual(decode(href), {
    triggerSource: 'ue',
    env: 'prod',
    origin: ORIGIN,
    pageUrl: `${ORIGIN}/demos/coworker-personalization`,
    imsToken: 'tkn',
    imsOrg: ORG,
    colorScheme: 'light',
    locale: 'en-US',
    useMockData: true,
  });
});

test('live data addresses the page under the Offer Management action', () => {
  const site = { org: 'sudo-buddy', site: 'frescopa26' };
  assert.equal(
    getServletPageUrl(`${ORIGIN}/demos/coworker-personalization`, site),
    `${OM_SERVLET_URL}/sudo-buddy/frescopa26/demos/coworker-personalization`,
  );
  assert.equal(getServletPageUrl(`${ORIGIN}/`, site), `${OM_SERVLET_URL}/sudo-buddy/frescopa26/index`);
  const live = decode(getMfeUrl({
    pageUrl: getServletPageUrl(`${ORIGIN}/demos/p`, site),
    origin: ORIGIN,
    token: 't',
    imsOrg: ORG,
    useMockData: false,
    servletBaseUrl: OM_SERVLET_URL,
  }));
  assert.equal(live.origin, ORIGIN);
  assert.equal(live.useMockData, false);
  assert.equal(live.servletBaseUrl, OM_SERVLET_URL);
  assert.ok(live.pageUrl.startsWith(`${live.servletBaseUrl}/`));
  const demo = decode(getMfeUrl({
    pageUrl: `${ORIGIN}/demos/p`, origin: ORIGIN, token: 't', imsOrg: ORG,
  }));
  assert.equal('servletBaseUrl' in demo, false);
});

test('a pull request build loads from the production shell with its version parameter', () => {
  const href = getMfeUrl({
    pageUrl: `${ORIGIN}/demos/p`, origin: ORIGIN, token: 't', imsOrg: ORG, version: DEFAULT_MFE_VERSION,
  });
  const url = new URL(href);
  assert.equal(url.origin, MFE_ORIGIN);
  assert.equal(url.searchParams.get('OneAdobe-aem-offer-management-mfe_version'), DEFAULT_MFE_VERSION);
  assert.equal(decode(href).pageUrl, `${ORIGIN}/demos/p`);
  assert.equal(new URL(getMfeUrl({
    pageUrl: ORIGIN, origin: ORIGIN, token: 't', imsOrg: ORG,
  })).search, '');
  ['PR-76', 'PR-76-3f2bfbd', 'main'].forEach((version) => assert.throws(() => getMfeUrl({
    pageUrl: ORIGIN, origin: ORIGIN, token: 't', imsOrg: ORG, version,
  }), Error, version));
});

test('MFE URL requires a token and a valid IMS organization', () => {
  assert.throws(() => getMfeUrl({ pageUrl: ORIGIN, origin: ORIGIN, imsOrg: ORG }));
  assert.throws(() => getMfeUrl({
    pageUrl: ORIGIN, origin: ORIGIN, token: 't', imsOrg: 'not-an-org',
  }));
});

test('the DA host organization replaces a remembered one only when valid', () => {
  const input = { value: '123ABC@AdobeOrg' };
  [undefined, '', 'not-an-org', 42].forEach((imsOrg) => {
    assert.equal(useHostImsOrganization(input, imsOrg), false);
    assert.equal(input.value, '123ABC@AdobeOrg');
    assert.notEqual(input.readOnly, true);
  });
  assert.equal(useHostImsOrganization(input, ` ${ORG} `), true);
  assert.equal(input.value, ORG);
  assert.equal(input.readOnly, true);
});

test('only messages from the Offer Management frame are accepted', () => {
  const frame = { contentWindow: {} };
  const event = {
    origin: MFE_ORIGIN, source: frame.contentWindow, data: { source: 'AEMOfferManagement', action: 'clearHighlight' },
  };
  assert.equal(isMfeMessage(event, frame), true);
  assert.equal(isMfeMessage({ ...event, origin: 'https://evil.example' }, frame), false);
  assert.equal(isMfeMessage({ ...event, source: {} }, frame), false);
  assert.equal(isMfeMessage({ ...event, data: { source: 'AEMExperimentation', action: 'x' } }, frame), false);
  assert.equal(isMfeMessage({ ...event, data: { source: 'AEMOfferManagement' } }, frame), false);
});

test('selectors are trimmed, de-duplicated and bounded', () => {
  assert.deepEqual(toSelectors([' .hero ', '.hero', '', 3, null, 'x'.repeat(1025), '.cards']), ['.hero', '.cards']);
  assert.deepEqual(toSelectors('not-a-list'), []);
  assert.equal(toSelectors(Array.from({ length: 150 }, (_, i) => `.s${i}`)).length, 100);
});

test('responses use the shape the MFE waits for', () => {
  assert.deepEqual(toResponse('resolve-selector-labels', 'm1', { '.hero': 'Hero' }), {
    source: 'ue-extension', action: 'resolve-selector-labels:response', messageId: 'm1', payload: { '.hero': 'Hero' },
  });
});

function element({
  tag = 'div', classes = [], data = {}, text = '', block = null, heading = null,
}) {
  const el = {
    tagName: tag.toUpperCase(),
    classList: classes,
    dataset: data,
    textContent: text,
    closest: (sel) => {
      if (!block) return null;
      if (sel === '[data-block-name]') return block.dataset.blockName ? block : null;
      return sel === '.block' ? block : null;
    },
    matches: (sel) => sel.split(',').map((s) => s.trim()).includes(tag),
    querySelector: () => heading,
  };
  return el;
}

function fakeDoc(bySelector, slotElements) {
  return {
    querySelector(selector) {
      if (selector === '!!bad') throw new Error('invalid selector');
      return bySelector[selector] || null;
    },
    querySelectorAll: () => slotElements,
  };
}

test('scopes report stamped and normalized slots and which selectors exist', () => {
  const hero = element({ classes: ['hero', 'block', 'offer-mgmt-14ff25b6'] });
  const cards = element({ data: { omMbox: 'offer-mgmt-0a0b0c0d' } });
  const doc = fakeDoc({ '.hero': hero }, [hero, cards, element({ classes: ['offer-mgmt-XYZ'] })]);
  assert.deepEqual(detectActivityScopes(doc, ['.hero', '.missing', '!!bad'], []), {
    mboxScopes: ['offer-mgmt-14ff25b6', 'offer-mgmt-0a0b0c0d'],
    selectorMatches: { '.hero': true, '.missing': false, '!!bad': false },
  });
  assert.deepEqual(detectActivityScopes(doc, [], ['offer-mgmt-0a0b0c0d', 'offer-mgmt-ffffffff']).mboxScopes, ['offer-mgmt-0a0b0c0d']);
});

test('labels name the containing block, else a heading, else the tag', () => {
  const block = { dataset: { blockName: 'cards-featured' }, classList: ['cards-featured', 'block'] };
  const inBlock = element({ tag: 'p', block });
  const heading = element({ tag: 'h2', text: '  Why Frescopa  ' });
  const plain = element({ tag: 'section' });
  const doc = fakeDoc({ '.a': inBlock, '.b': heading, '.c': plain }, []);
  assert.deepEqual(resolveSelectorLabels(doc, ['.a', '.b', '.c', '.missing', '!!bad']), {
    '.a': 'Cards Featured', '.b': 'Why Frescopa', '.c': 'section',
  });
});
