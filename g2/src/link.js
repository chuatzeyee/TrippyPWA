// The link between the glasses and a Trippy account: the private calendar link from Settings.
// Pure. Accepts the https or webcal address of the calendar (or of the glasses feed), or the bare
// code, and gives the one address the plugin reads. A pasted address on any other host is refused,
// so a foreign link can never make the plugin send a request elsewhere.

/** The code of a calendar link: 64 lower-case hex characters (TOKEN_PATTERN of the feed function). */
export const TOKEN_PATTERN = /^[0-9a-f]{64}$/;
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

/** The address of the glasses feed for a code; '' when either part is missing or malformed. */
export function feedUrl(token, origin) {
  return origin && TOKEN_PATTERN.test(String(token)) ? `${origin}/functions/v1/trip-calendar/${token}.json` : '';
}
