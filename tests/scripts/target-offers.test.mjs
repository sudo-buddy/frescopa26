/* eslint-env es2021 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  fragmentPath, isQaPreview, parseOffer, showsExperimentChallenger, SLOT_TOKEN,
} from '../../scripts/target-offers.js';
import hasConsent from '../../scripts/consent.js';

const LIVE = 'https://main--frescopa26--sudo-buddy.aem.live';
const PAGE = 'https://main--frescopa26--sudo-buddy.aem.page';
const origins = [LIVE, PAGE];
const pageUrl = `${PAGE}/demos/coworker-personalization?consent=accept`;
const item = (content) => ({ items: [{ schema: 'https://ns.adobe.com/personalization/json-content-item', data: { content } }] });

test('slot tokens are offer-mgmt plus exactly 8 lowercase hex digits', () => {
  assert.ok(SLOT_TOKEN.test('offer-mgmt-1a2b3c4d'));
  ['offer-mgmt-1A2B3C4D', 'offer-mgmt-1a2b3c4', 'offer-mgmt-1a2b3c4d5', 'x-offer-mgmt-1a2b3c4d']
    .forEach((token) => assert.equal(SLOT_TOKEN.test(token), false, token));
});

test('parses fragment and default pointer offers from objects or JSON strings', () => {
  const url = `${LIVE}/demos/variants/hero`;
  assert.deepEqual(parseOffer(item({ type: 'om-eds-fragment', version: 1, url })), { type: 'fragment', url });
  assert.deepEqual(parseOffer(item(JSON.stringify({ type: 'om-eds-fragment', version: 1, url }))), { type: 'fragment', url });
  assert.deepEqual(parseOffer(item({ type: 'om-eds-default', version: 1 })), { type: 'default' });
});

test('ignores a pointer for another slot and keeps older pointers without mbox', () => {
  const url = `${LIVE}/demos/variants/hero`;
  const canonical = {
    type: 'om-eds-fragment', version: 1, mbox: 'offer-mgmt-1a2b3c4d', url, path: '/sudo-buddy/frescopa26/demos/variants/hero',
  };
  assert.deepEqual(parseOffer(item(canonical), 'offer-mgmt-1a2b3c4d'), { type: 'fragment', url });
  assert.equal(parseOffer(item(canonical), 'offer-mgmt-ffffffff'), null);
  assert.equal(parseOffer(item({ type: 'om-eds-default', version: 1, mbox: 'offer-mgmt-1a2b3c4d' }), 'offer-mgmt-ffffffff'), null);
  assert.deepEqual(parseOffer(item({ type: 'om-eds-fragment', version: 1, url }), 'offer-mgmt-ffffffff'), { type: 'fragment', url });
});

test('ignores unknown, unversioned, malformed or missing offers', () => {
  [
    undefined,
    {},
    item(undefined),
    item('{not json'),
    item({ type: 'om-eds-fragment', version: 2, url: `${LIVE}/x` }),
    item({ type: 'om-eds-fragment', version: 1 }),
    item({ type: 'eds-fragment', version: 1, url: `${LIVE}/x` }),
    item('<div>html offer</div>'),
  ].forEach((proposition) => assert.equal(parseOffer(proposition), null));
});

test('fragment paths come only from allowed site origins', () => {
  assert.equal(fragmentPath(`${LIVE}/demos/variants/hero`, origins, pageUrl), '/demos/variants/hero');
  assert.equal(fragmentPath(`${PAGE}/demos/variants/hero.plain.html`, origins, pageUrl), '/demos/variants/hero');
  [
    'https://evil.example/demos/variants/hero',
    `${LIVE.replace('https', 'http')}/demos/variants/hero`,
    `https://user:pw@${new URL(LIVE).host}/demos/variants/hero`,
    `${LIVE}/demos/variants/hero?x=1`,
    `${LIVE}/demos/variants/hero#top`,
    `${LIVE}/`,
    `${LIVE}/demos/coworker-personalization`,
    '/demos/variants/hero',
    'data:text/html,offer',
  ].forEach((url) => assert.equal(fragmentPath(url, origins, pageUrl), null, url));
});

test('consent is declined unless the visitor accepted', () => {
  assert.equal(hasConsent(PAGE), false);
  assert.equal(hasConsent(`${PAGE}?consent=accept`), true);
  assert.equal(hasConsent(`${PAGE}?consent=YES`), true);
  assert.equal(hasConsent(`${PAGE}?consent=decline`), false);
});

test('Target QA preview links are recognized by their preview token', () => {
  assert.ok(isQaPreview(`${PAGE}/demos/p?at_preview_token=abc&at_preview_index=1_1`));
  assert.equal(isQaPreview(`${PAGE}/demos/p?consent=accept`), false);
  assert.equal(isQaPreview('not a url'), false);
});

test('a slot showing a Contextual Experimentation challenger keeps it', () => {
  assert.equal(showsExperimentChallenger({ dataset: { experiment: 'hero-test', variant: 'challenger-1' } }), true);
  assert.equal(showsExperimentChallenger({ dataset: { experiment: 'hero-test', variant: 'control' } }), false);
  assert.equal(showsExperimentChallenger({ dataset: {} }), false);
});
