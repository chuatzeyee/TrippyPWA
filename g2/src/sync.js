// One read of the glasses feed. Never throws and never logs: the address holds the link's code.
// A plain GET with cache 'no-cache' is a simple request (no preflight); the WebView revalidates
// with the ETag by itself and hands back the body either way, so no header is sent from here.
// The plugin asks for version 2 (a short list of trips and one whole trip). A function that has
// not been deployed yet ignores the question and answers version 1 (one trip, no list): both are read.
// A version 2 answer may say the temperature unit chosen in Trippy: the exact letter F, else Celsius.
const TIMEOUT_MS = 15000;
const LIST_MAX = 20;
const ENTRY_KEYS = Object.freeze(['id', 'title', 'start_date', 'end_date', 'timezone']);

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const tripOrNull = (value) => value === null || isObject(value);

/** Whether a parsed body is a version 1 answer of the feed (also the feed of the old stored envelope). */
export function isFeed(body) {
  if (!isObject(body) || body.v !== 1 || typeof body.linked !== 'boolean') return false;
  return body.linked === false || tripOrNull(body.trip);
}

// The five keys of a list entry, each as text; an entry without an id is dropped.
function entryOf(value) {
  if (!isObject(value) || typeof value.id !== 'string' || !value.id) return null;
  return Object.fromEntries(ENTRY_KEYS.filter((key) => typeof value[key] === 'string').map((key) => [key, value[key]]));
}

const idOf = (trip) => (isObject(trip) && trip.id !== null && trip.id !== undefined && trip.id !== '' ? String(trip.id) : null);

/**
 * A feed body of either version as one shape; null for anything else.
 * @returns {{ version: 1|2, linked: false } | { version: 1|2, linked: true, refs: boolean, auto: string|null,
 *   pick: 'auto'|'id', trips: object[], trip: object|null, tempUnit: 'C'|'F' } | null}
 *   A version 1 body has no list: trips is empty and auto is the id of its one trip. tempUnit is
 *   'F' only when a version 2 body says exactly that.
 */
export function readAnswer(body) {
  if (!isObject(body) || (body.v !== 1 && body.v !== 2) || typeof body.linked !== 'boolean') return null;
  if (body.linked === false) return { version: body.v, linked: false };
  if (!tripOrNull(body.trip)) return null;
  const base = { version: body.v, linked: true, refs: body.refs === true, trip: body.trip, tempUnit: body.v === 2 && body.tempUnit === 'F' ? 'F' : 'C' };
  if (body.v === 1) return { ...base, auto: idOf(body.trip), pick: 'auto', trips: [] };
  if (!Array.isArray(body.trips)) return null;
  return {
    ...base, auto: typeof body.auto === 'string' && body.auto ? body.auto : null, pick: body.pick === 'id' ? 'id' : 'auto',
    trips: body.trips.map(entryOf).filter(Boolean).slice(0, LIST_MAX),
  };
}

/**
 * @param {string} url
 * @param {(url: string, init: object) => Promise<Response>} fetchImpl
 * @returns {Promise<{ ok: true, answer: object } | { ok: false, reason: 'address'|'network'|'status'|'type'|'body' }>}
 *   answer as readAnswer gives it. Anything but a feed body (an older function answering with a
 *   calendar, a 503, no network) is a failure, never "not linked": the stored trips must survive it.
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
    const answer = readAnswer(await response.json());
    return answer ? { ok: true, answer } : { ok: false, reason: 'body' };
  } catch {
    return { ok: false, reason: 'body' };
  }
}
