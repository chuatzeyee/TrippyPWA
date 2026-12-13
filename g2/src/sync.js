// One read of the glasses feed. Never throws and never logs: the address holds the link's code.
// A plain GET with cache 'no-cache' is a simple request (no preflight); the WebView revalidates
// with the ETag by itself and hands back the body either way.
const TIMEOUT_MS = 15000;

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Whether a parsed body is an answer of the feed (version 1). */
export function isFeed(body) {
  if (!isObject(body) || body.v !== 1 || typeof body.linked !== 'boolean') return false;
  return body.linked === false || body.trip === null || isObject(body.trip);
}

/**
 * @param {string} url
 * @param {(url: string, init: object) => Promise<Response>} fetchImpl
 * @returns {Promise<{ ok: true, feed: object } | { ok: false, reason: 'address'|'network'|'status'|'type'|'body' }>}
 *   Anything but a feed body (an older function answering with a calendar, a 503, no network)
 *   is a failure, never "not linked": the cached trip must survive it.
 */
export async function fetchFeed(url, fetchImpl) {
  if (!url) return { ok: false, reason: 'address' };
  let response;
  try {
    const signal = typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(TIMEOUT_MS) : undefined;
    response = await fetchImpl(url, { method: 'GET', cache: 'no-cache', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal });
  } catch {
    return { ok: false, reason: 'network' };
  }
  if (!response || response.status !== 200) return { ok: false, reason: 'status' };
  if (!/^application\/json\b/i.test(response.headers?.get?.('content-type') ?? '')) return { ok: false, reason: 'type' };
  try {
    const feed = await response.json();
    return isFeed(feed) ? { ok: true, feed } : { ok: false, reason: 'body' };
  } catch {
    return { ok: false, reason: 'body' };
  }
}
