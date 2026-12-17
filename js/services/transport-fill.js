// Planned ways to the stops of a trip that has none: asks the fill-transport function batch after
// batch, each call past the last stop the call before asked for, to the end of the trip. A run
// that fills nothing is a failure, never "done", unless every stop left was one with no known
// start (`skipped`) or one the planner answered with no way to plan (`none`: a desk, a room).
// The function writes; this only calls, counts and remembers
// which trips are being worked on, so a reopened trip shows the working state.
// ponytail: the stops a finished run could not fill (no known start, or the model named no way)
// are remembered as a count in local storage, so the button does not come back for them alone.
import { logger } from '../lib/logger.js';
import { isFlightStop } from '../lib/transport-kind.js';

const MAX_CALLS = 12;
const running = new Map();   // tripId: { filled, total, promise }
const SETTLED_KEY = 'trippy_transport_fill_v1';

const stopsOf = (trip) => (Array.isArray(trip?.itinerary_days) ? trip.itinerary_days : []).flatMap((day) => (Array.isArray(day?.activities) ? day.activities : []));
// Empty is null or []: the same reading as the function (needsOf). A flight is never planned a
// way (the way to the airport is the stop before it), so it never counts as lacking one.
const lacks = (stop) => !isFlightStop(stop) && (stop?.transport_options === null || stop?.transport_options === undefined || (Array.isArray(stop.transport_options) && stop.transport_options.length === 0));

function settled() {
  try {
    const stored = JSON.parse(localStorage.getItem(SETTLED_KEY) || '{}');
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  } catch {
    return {};
  }
}

function settle(tripId, left) {
  try {
    localStorage.setItem(SETTLED_KEY, JSON.stringify({ ...settled(), [tripId]: left }));
  } catch {
    // No storage: the button shows again on the next visit.
  }
}

/** How many stops of the trip have no planned way. */
export const missingCount = (trip) => stopsOf(trip).filter(lacks).length;

/** Whether the trip has stops with no planned way that a run has not already tried and left. */
export function needsTransport(trip) {
  const missing = missingCount(trip);
  return missing > 0 && missing > (Number(settled()[trip?.id]) || 0);
}

/** The progress of a run in flight for this trip ({ filled, total }), or null. */
export const fillProgress = (tripId) => (running.has(tripId) ? { filled: running.get(tripId).filled, total: running.get(tripId).total } : null);

async function run(tripId, { invoke, onProgress }, state, { firsts = false } = {}) {
  const call = invoke || (async (...args) => (await import('../lib/supabase.js')).supabase.functions.invoke(...args));
  let left = state.total;
  let after = null;
  let skipped = 0;
  let none = 0;
  let more = true;
  for (let i = 0; i < MAX_CALLS && more; i++) {
    let reply;
    try {
      reply = await call('fill-transport', { body: { tripId, ...(firsts ? { firsts: true } : {}), ...(after === null ? {} : { after }) } });
    } catch (err) {
      reply = { error: err || new Error('failed') };
    }
    const data = reply?.data;
    if (reply?.error || data?.ok !== true) {
      const status = Number(reply?.error?.context?.status ?? reply?.error?.status) || 0;
      logger.warn('data', 'Transport fill stopped', { status, filled: state.filled });
      return { state: status === 429 || data?.error === 'limit' ? 'limit' : 'failed', filled: state.filled, left };
    }
    left = Number(data.left) || 0;
    skipped += Number(data.skipped) || 0;
    none += Number(data.none) || 0;
    state.filled += Number(data.filled) || 0;
    state.total = Math.max(state.total, state.filled + left);
    onProgress?.({ filled: state.filled, total: state.total });
    // No cursor in the reply, or one that did not move: the end (it can never spin).
    const next = Number.isInteger(data.next) ? data.next : null;
    more = left > 0 && data.more === true && next !== null && next > (after ?? -1);
    after = next;
  }
  // Nothing written though stops could have been asked for: the button stays, as Try again.
  if (state.filled === 0 && left > skipped + none) {
    logger.warn('data', 'Transport fill wrote nothing', { left, skipped, none });
    return { state: 'failed', filled: 0, left };
  }
  // The whole trip was walked: what is left is what this run could not plan. A run cut short
  // by MAX_CALLS remembers nothing, so the button comes back for the rest.
  // (A first-stop run counts other stops, so it remembers nothing.)
  if (!more && !firsts) settle(tripId, left);
  // A first-stop run that planned stops the full run had to skip: the count remembered no longer
  // holds, and kept, it would hide the button for stops added later. Forget it.
  if (firsts && state.filled > 0) settle(tripId, 0);
  return { state: 'done', filled: state.filled, left };
}

/**
 * Fill the stops of a trip that have no planned way. A second call for a trip in flight joins it.
 * @param {string} tripId
 * @param {{ invoke?: Function, onProgress?: (p: { filled: number, total: number }) => void, total?: number }} [given]
 *   invoke: supabase.functions.invoke, for tests; total: how many stops lack a way, for the count shown
 * @returns {Promise<{ state: 'done'|'failed'|'limit', filled: number, left: number }>}
 */
export function fillTransport(tripId, given = {}) {
  if (running.has(tripId)) return running.get(tripId).promise;
  const state = { filled: 0, total: Number(given.total) || 0, promise: null };
  state.promise = run(tripId, given, state).finally(() => running.delete(tripId));
  running.set(tripId, state);
  return state.promise;
}

const firstsKey = (tripId) => `${tripId}:firsts`;

/**
 * Plan the first stop of each day again, from the stay the traveller named: the function replaces
 * the way those stops held. It runs beside a full run of the same trip; a second call joins the first.
 * @param {string} tripId
 * @param {{ invoke?: Function }} [given]
 * @returns {Promise<{ state: 'done'|'failed'|'limit', filled: number, left: number }>}
 */
export function fillFirstStops(tripId, given = {}) {
  const key = firstsKey(tripId);
  if (running.has(key)) return running.get(key).promise;
  const state = { filled: 0, total: 0, promise: null };
  state.promise = run(tripId, given, state, { firsts: true }).finally(() => running.delete(key));
  running.set(key, state);
  return state.promise;
}

/** Whether a first-stop run is in flight for the trip. */
export const firstStopsProgress = (tripId) => running.has(firstsKey(tripId));
