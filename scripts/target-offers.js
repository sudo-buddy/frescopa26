/*
 * Adobe Target offers for Offer Management slots.
 *
 * A slot is a block stamped with an `offer-mgmt-<8 hex>` option (e.g. "Hero (offer-mgmt-1a2b3c4d)"
 * in DA), which is the Target decision scope (mbox). Target answers with a JSON pointer offer:
 *   {"type":"om-eds-fragment","version":1,"mbox":"<slot>","url":"<site page>","path":"<source>"}
 *                                                              -> the page replaces the slot
 *   {"type":"om-eds-default","version":1}                       -> the authored default stays
 * Anything else, a failure or a timeout keeps the authored default. This is the product pointer
 * (`OfferPromoteServlet`, `sites-crosswalk-offermanagement` eds-runtime); a fragment whose `mbox`
 * names another slot is ignored. Offers created before `mbox` was written omit it and still apply.
 */

export const SLOT_TOKEN = /^offer-mgmt-[0-9a-f]{8}$/;

const OFFER_FRAGMENT = 'om-eds-fragment';
const OFFER_DEFAULT = 'om-eds-default';

/**
 * Target QA mode links (activity preview from Offer Management) carry `at_preview_token`.
 * @param {string} href The page URL
 * @returns {boolean} true when the page was opened as a Target QA preview
 */
export function isQaPreview(href) {
  try {
    return new URL(href).searchParams.has('at_preview_token');
  } catch (e) {
    return false;
  }
}

/**
 * Turns a valid slot class token into the canonical `data-om-mbox` attribute.
 * Elements with several tokens or a conflicting attribute are left untouched.
 * @param {Element} root The element to scan
 */
export function normalizeSlots(root) {
  root.querySelectorAll('[class*="offer-mgmt-"]').forEach((el) => {
    const tokens = [...el.classList].filter((token) => SLOT_TOKEN.test(token));
    if (tokens.length !== 1) return;
    if (el.dataset.omMbox && el.dataset.omMbox !== tokens[0]) return;
    [el.dataset.omMbox] = tokens;
    el.classList.remove(tokens[0]);
  });
}

/**
 * @param {Element} root The element to scan
 * @returns {{element: Element, mbox: string}[]} The slots in document order
 */
export function findSlots(root) {
  normalizeSlots(root);
  return [...root.querySelectorAll('[data-om-mbox]')]
    .filter((element) => SLOT_TOKEN.test(element.dataset.omMbox))
    .map((element) => ({ element, mbox: element.dataset.omMbox }));
}

/**
 * @param {Element} element The element to check
 * @returns {boolean} true if the element is or contains a slot
 */
export function hasSlots(element) {
  if (!element) return false;
  const isSlot = (el) => SLOT_TOKEN.test(el.dataset?.omMbox || '')
    || [...el.classList].some((token) => SLOT_TOKEN.test(token));
  return isSlot(element)
    || [...element.querySelectorAll('[data-om-mbox], [class*="offer-mgmt-"]')].some(isSlot);
}

/**
 * A slot that a Contextual Experimentation fragment experiment is showing a challenger in keeps
 * that challenger: one engine owns a slot at a time, and an A/B test must not be overridden.
 * @param {Element} element The slot element
 * @returns {boolean} true if the element shows an experiment challenger
 */
export function showsExperimentChallenger(element) {
  const { experiment, variant } = element?.dataset || {};
  return Boolean(experiment && variant && variant !== 'control');
}

/**
 * Reads the first JSON pointer offer of a proposition.
 * @param {object} proposition A Target proposition
 * @param {string} [mbox] The slot the proposition is for
 * @returns {{type: 'fragment', url: string}|{type: 'default'}|null} The offer, if supported
 */
export function parseOffer(proposition, mbox) {
  const items = Array.isArray(proposition?.items) ? proposition.items : [];
  let content = items.map((item) => item?.data?.content).find((value) => value);
  if (typeof content === 'string') {
    try {
      content = JSON.parse(content);
    } catch (e) {
      return null;
    }
  }
  if (!content || typeof content !== 'object' || content.version !== 1) return null;
  if (mbox && content.mbox !== undefined && content.mbox !== mbox) return null;
  if (content.type === OFFER_DEFAULT) return { type: 'default' };
  if (content.type === OFFER_FRAGMENT && typeof content.url === 'string') {
    return { type: 'fragment', url: content.url };
  }
  return null;
}

/**
 * Validates an offer URL and returns the site path to load it from.
 * @param {string} url The offer URL
 * @param {string[]} origins The origins offers may name
 * @param {string} pageUrl The current page URL
 * @returns {string|null} The fragment path, or null when the URL is not allowed
 */
export function fragmentPath(url, origins, pageUrl) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch (e) {
    return null;
  }
  if (!origins.includes(parsed.origin) || parsed.username || parsed.password) return null;
  if (parsed.search || parsed.hash) return null;
  const path = parsed.pathname.replace(/\.(plain\.)?html$/, '');
  if (!path.startsWith('/') || path.startsWith('//') || path === '/') return null;
  if (path === new URL(pageUrl).pathname.replace(/\.html$/, '')) return null;
  return path;
}

function reportDisplay(element, proposition, sendEvent) {
  const { id, scope, scopeDetails } = proposition;
  if (!element || typeof id !== 'string') return;
  const send = () => sendEvent({
    xdm: {
      eventType: 'decisioning.propositionDisplay',
      _experience: {
        decisioning: {
          propositions: [{ id, scope, scopeDetails }],
          propositionEventType: { display: 1 },
        },
      },
    },
  }).catch(() => {});
  if (typeof IntersectionObserver !== 'function') {
    send();
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) {
      observer.disconnect();
      send();
    }
  });
  observer.observe(element);
}

function swap(slot, fragment) {
  const section = fragment?.querySelector(':scope > .section');
  if (!section?.children.length) return null;
  const { element } = slot;
  const wrapper = element.parentElement;
  const target = wrapper?.classList.contains(`${element.dataset.blockName}-wrapper`)
    && wrapper.children.length === 1 ? wrapper : element;
  const nodes = [...section.children];
  target.replaceWith(...nodes);
  return nodes[0];
}

/**
 * Asks Target for the slots' decisions and applies them.
 * Call it after the main element is decorated and before its first section is loaded.
 * @param {Element} main The decorated main element
 * @param {object} config
 * @param {Function} config.loadSdk async () => ({ sendEvent }) | null (null: no consent)
 * @param {string[]} config.origins Origins offer URLs may name
 * @param {Function} config.loadFragment async (path) => decorated main element | null
 * @param {number} [config.timeout] Budget (ms) for slots in the first section
 * @param {number} [config.lateTimeout] Budget (ms) for slots in later sections
 * @returns {Promise<{mbox: string, state: string}[]>} Settles once the first section's
 *   slots are rendered or kept their default
 */
export function startTargetOffers(main, {
  loadSdk,
  origins,
  loadFragment,
  timeout = 1000,
  lateTimeout = 5000,
  pageUrl = window.location.href,
  logger = console,
}) {
  const slots = findSlots(main);
  if (!slots.length) return Promise.resolve([]);

  const started = Date.now();
  const firstSection = main.querySelector(':scope > .section');
  const decision = (async () => {
    const sdk = await loadSdk();
    if (!sdk) return null;
    const result = await sdk.sendEvent({
      type: 'decisioning.propositionFetch',
      renderDecisions: false,
      personalization: {
        decisionScopes: [...new Set(slots.map(({ mbox }) => mbox))],
        sendDisplayEvent: false,
      },
    });
    return { propositions: result?.propositions || [], sendEvent: sdk.sendEvent };
  })();

  const settle = async (slot) => {
    const { element, mbox } = slot;
    const budget = firstSection?.contains(element) ? timeout : Math.max(timeout, lateTimeout);
    let expired = false;
    element.style.visibility = 'hidden';
    const timer = new Promise((resolve) => {
      setTimeout(() => {
        expired = true;
        resolve('timeout');
      }, Math.max(0, started + budget - Date.now()));
    });
    const apply = async () => {
      const result = await decision;
      if (!result) return 'no-consent';
      const proposition = result.propositions.find((p) => p?.scope === mbox);
      const offer = parseOffer(proposition, mbox);
      if (!offer) return 'unchanged';
      if (offer.type === 'default') {
        reportDisplay(element, proposition, result.sendEvent);
        return 'default';
      }
      const path = fragmentPath(offer.url, origins, pageUrl);
      if (!path) return 'invalid-url';
      const fragment = await loadFragment(path);
      if (expired) return 'timeout';
      if (showsExperimentChallenger(element)) return 'experiment';
      const shown = swap(slot, fragment);
      if (!shown) return 'empty-fragment';
      reportDisplay(shown, proposition, result.sendEvent);
      return 'rendered';
    };
    const state = await Promise.race([apply().catch(() => 'failed'), timer]);
    element.style.visibility = '';
    if (!['rendered', 'default', 'unchanged', 'no-consent', 'experiment'].includes(state)) {
      logger.warn(`[target-offers] ${mbox}: ${state}`);
    }
    return { mbox, state };
  };

  const settled = slots.map(settle);
  const first = slots
    .map((slot, i) => (firstSection?.contains(slot.element) ? settled[i] : null))
    .filter(Boolean);
  return Promise.all(first);
}
