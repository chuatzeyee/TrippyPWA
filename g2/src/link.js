// The link between the glasses and a Trippy account: the private calendar link from Settings.
// Pure. Accepts the https or webcal address of the calendar (or of the glasses feed), or the bare
// code, and gives the one address the plugin reads. A pasted address on any other host is refused,
// so a foreign link can never make the plugin send a request elsewhere.

/** The code of a calendar link: 64 lower-case hex characters (TOKEN_PATTERN of the feed function). */
export const TOKEN_PATTERN = /^[0-9a-f]{64}$/;
/**
 * The code of the demo account: a public, read-only calendar link made for trying the plugin
 * without an account. The one place it is written; it is linked as a pasted link is.
 */
export const DEMO_LINK = 'bc3a20225f6d60fa841d257bd216d66e138a4ffbae0db62c3039990dd2b97123';
const FEED_PATH = /^\/functions\/v1\/trip-calendar\/([0-9a-f]{64})\.(?:ics|json)$/;

/**
 * @param {unknown} input   what the user pasted
 * @param {string} origin   the origin of the project this build reads (scheme and host)
 * @returns {{ ok: true, token: string } | { ok: false, reason: 'empty'|'host'|'unknown' }}
 */
export function parseLink(input, origin) {
  const text = typeof input === 'string' ? input.trim() : '';
  if (!text) return { ok: false, reason: 'empty' };
  if (TOKEN_PATTERN.test(text)) return { ok: true, token: text };
  let url;
  try {
    url = new URL(text.replace(/^webcal:/i, 'https:'));
  } catch {
    return { ok: false, reason: 'unknown' };
  }
  if (!origin || url.origin !== origin) return { ok: false, reason: 'host' };
  const found = FEED_PATH.exec(url.pathname);
  return found && !url.search && !url.hash ? { ok: true, token: found[1] } : { ok: false, reason: 'unknown' };
}

/** The id of a trip as the feed lists it: a lower-case uuid (TRIP_ID_PATTERN of the feed function). */
export const TRIP_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * The address of the glasses feed (version 2) for a code; '' when the code or the origin is missing
 * or malformed. With the id of a listed trip the answer holds that trip, else the automatic one;
 * an id that is no lower-case uuid is left out. Each trip has its own address, so the WebView
 * keeps one cached answer (and one ETag) per trip.
 */
export function feedUrl(token, origin, tripId = '') {
  if (!origin || !TOKEN_PATTERN.test(String(token))) return '';
  const base = `${origin}/functions/v1/trip-calendar/${token}.json?v=2`;
  return typeof tripId === 'string' && TRIP_ID_PATTERN.test(tripId) ? `${base}&trip=${tripId}` : base;
}
