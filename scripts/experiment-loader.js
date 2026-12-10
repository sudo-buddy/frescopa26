export function isAuthorPreview(location, embedded = false) {
  const url = new URL(location);
  return embedded && url.searchParams.get('controller') === 'parent'
    && url.searchParams.has('quick-edit')
    && (url.hostname.endsWith('.preview.da.live') || url.hostname === 'localhost');
}

export function hasExperiments(doc) {
  return Boolean(doc.head.querySelector(
    'meta[name^="experiment"], meta[name^="campaign"], meta[name^="audience"], '
      + 'meta[property^="experiment:"], meta[property^="campaign:"], meta[property^="audience:"]',
  )) || [...doc.querySelectorAll('.section-metadata > div > div:first-child')]
    .some((cell) => /^(experiment|campaign|audience)(\b|-)/i.test(cell.textContent.trim()));
}

// Eager decoration removes section metadata, so keep the decision for the lazy phase.
let enabled = false;
let authoring = false;

/**
 * Decorates content the experimentation engine swapped in. A page experiment replaces <main>.
 * A fragment experiment on one block (for example an Offer Management slot) receives the
 * experience page's first section, which holds a single replacement block of the same type:
 * its rows replace the slot block's rows, and an already loaded block is loaded again.
 * @param {Element} element The element the engine replaced
 * @param {{decorateMain: Function, loadSections: Function, loadBlock: Function}} helpers
 */
export async function decorateExperimentContent(element, helpers) {
  const { decorateMain, loadSections, loadBlock } = helpers;
  if (element.tagName === 'MAIN') {
    decorateMain(element);
    await loadSections(element);
    return;
  }
  const [inner, ...rest] = element.children;
  if (inner && !rest.length && inner.classList[0] && inner.classList[0] === element.classList[0]) {
    element.replaceChildren(...inner.children);
  }
  if (element.dataset.blockStatus) {
    element.dataset.blockStatus = 'initialized';
    await loadBlock(element);
  }
}

export async function runExperimentation(doc, options) {
  authoring = isAuthorPreview(window.location.href, window.parent !== window);
  enabled = authoring || hasExperiments(doc);
  if (!enabled) return false;
  try {
    const { loadEager } = await import('../plugins/experimentation/src/index.js');
    await loadEager(doc, options);
    return true;
  } catch (error) {
    enabled = false;
    // eslint-disable-next-line no-console
    console.error('Failed to load experimentation (eager):', error);
    return false;
  }
}

export async function runExperimentationLazy(doc, options) {
  if (!enabled) return false;
  const { host, hostname, origin } = window.location;
  const preview = authoring || hostname === 'localhost' || hostname.endsWith('.page')
    || (typeof options.isProd === 'function' && !options.isProd())
    || (options.prodHost && ![host, hostname, origin].includes(options.prodHost));
  if (!preview) return false;
  try {
    const { loadLazy } = await import('../plugins/experimentation/src/index.js');
    await loadLazy(doc, { ...options, ...(authoring ? { simulationUI: false } : {}) });
    return true;
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Failed to load experimentation (lazy):', error);
    return false;
  }
}
