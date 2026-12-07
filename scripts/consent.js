/**
 * Dummy consent implementation.
 *
 * By default consent is declined, so consented scripts (analytics, martech, etc.)
 * are not loaded. This stands in for a real CMP (OneTrust, etc.) and can be
 * swapped out later.
 *
 * The default can be overridden with a query parameter for testing:
 *   ?consent=accept   grant consent
 *   ?consent=decline  decline consent (default behavior)
 *
 * @param {string} [href] The page URL
 * @returns {boolean} true if the user has consented
 */
export default function hasConsent(href = window.location.href) {
  const consent = new URL(href).searchParams.get('consent');
  if (consent !== null) {
    return ['accept', 'true', '1', 'yes'].includes(consent.toLowerCase());
  }
  // default: decline
  return false;
}
