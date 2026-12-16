const SLOT_TOKEN = /^offer-mgmt-[0-9a-f]{8}$/;

function query(doc, selector) {
  try {
    return doc.querySelector(selector);
  } catch {
    return null;
  }
}

function slotsOnPage(doc) {
  const slots = new Set();
  doc.querySelectorAll('[data-om-mbox], [class*="offer-mgmt-"]').forEach((element) => {
    const mbox = element.dataset?.omMbox;
    if (SLOT_TOKEN.test(mbox || '')) slots.add(mbox);
    [...(element.classList || [])].filter((token) => SLOT_TOKEN.test(token))
      .forEach((token) => slots.add(token));
  });
  return slots;
}

/**
 * Which of the requested selectors and mboxes exist on the page.
 * @returns {{mboxScopes: string[], selectorMatches: Object<string, boolean>}}
 */
export function detectActivityScopes(doc, selectors = [], mboxNames = []) {
  const present = slotsOnPage(doc);
  const mboxScopes = mboxNames.length
    ? mboxNames.filter((mbox) => present.has(mbox))
    : [...present];
  const selectorMatches = Object.fromEntries(
    selectors.map((selector) => [selector, Boolean(query(doc, selector))]),
  );
  return { mboxScopes, selectorMatches };
}

function blockLabel(element) {
  const block = element.closest('[data-block-name]') || element.closest('.block');
  const name = block?.dataset?.blockName || block?.classList?.[0];
  if (name) return name.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const heading = element.matches('h1, h2, h3, h4, h5, h6')
    ? element : element.querySelector('h1, h2, h3, h4, h5, h6');
  return heading?.textContent.trim().slice(0, 60) || element.tagName.toLowerCase();
}

/**
 * Human-readable component labels for selectors found on the page.
 * @returns {Object<string, string>}
 */
export function resolveSelectorLabels(doc, selectors = []) {
  return Object.fromEntries(selectors
    .map((selector) => [selector, query(doc, selector)])
    .filter(([, element]) => element)
    .map(([selector, element]) => [selector, blockLabel(element)]));
}
