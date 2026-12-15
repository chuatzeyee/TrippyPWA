// One request for a route, or for where a planned journey starts. With sync.js, the only file that reaches the network, and the
// only one through which a position leaves the phone: the position of the phone and of the stop (or,
// for a planned way, the name of its boarding point in place of the stop's position) go
// in the body of one POST to Trippy's route function, which passes them to the routing service
// (Geoapify, working on OpenStreetMap data). Called by route.js alone, once for each tap on Ask.
// Never throws and never logs: the body holds the code of the link and two positions. The address
// holds neither. A string body with no header is a simple request (text/plain), so no preflight.
import { readRouteAnswer, ROUTE_LIMITS } from '../../js/lib/hud-route.js';
import { readStartAnswer } from '../../js/lib/hud-start.js';

const PATH = '/functions/v1/trip-route';

// One POST and its answer read by `read`. Throws only when the request got no answer at all.
async function post(origin, body, fetchImpl, read) {
  const signal = typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(ROUTE_LIMITS.fetchMs) : undefined;
  const response = await fetchImpl(`${origin}${PATH}`, { method: 'POST', body, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal });
  if (!response || response.status !== 200) return { kind: 'failed' };
  try {
    return read(await response.json()) ?? { kind: 'failed' };
  } catch {
    return { kind: 'failed' };
  }
}

/**
 * One request for where a planned journey starts: its name and mode as the plan words them, and
 * the place it is looked for round. That place is the plan's (the stop before, the stay) and no
 * position of the phone, unless the plan gives none: then it is where the phone is (start.js).
 * @param {{ origin: string, token: string, find: { name: string, mode: string }, near: { lat: number, lng: number }, fetchImpl: Function }} given
 * @returns {Promise<{ kind: 'found', to: object } | { kind: 'unlinked' } | { kind: 'refused', reason: string } | { kind: 'offline' } | { kind: 'failed' }>}
 */
export async function fetchStart({ origin, token, find, near, fetchImpl }) {
  try {
    const body = JSON.stringify({ v: 2, t: token, find: { name: String(find.name).slice(0, 80), mode: String(find.mode ?? '').slice(0, 16) }, near: pointOf(near) });
    return await post(origin, body, fetchImpl, readStartAnswer);
  } catch {
    return { kind: 'offline' };
  }
}
const five = (value) => Math.round(value * 1e5) / 1e5;
const pointOf = (point) => ({ lat: five(point.lat), lng: five(point.lng) });

/**
 * @param {object} given
 * @param {string} given.origin   the one origin the plugin talks to
 * @param {string} given.token    the code of the calendar link: the only credential
 * @param {{ lat: number, lng: number }} given.from  where the phone is
 * @param {{ lat: number, lng: number }|null} given.to  where the stop is
 * @param {{ name: string, mode: string }|null} [given.board]  in place of `to`: the boarding point of a
 *   planned way, by name; the function looks for it near `from` and answers where it is
 * @param {'walk'|'drive'} [given.mode]  the way of the route; a walk when left out
 * @param {(url: string, init: object) => Promise<Response>} given.fetchImpl
 * @returns {Promise<{ kind: 'route', route: object } | { kind: 'unlinked' } | { kind: 'refused', reason: string } | { kind: 'offline' } | { kind: 'failed' }>}
 *   offline: the request never got an answer; failed: an answer that is not the agreed one
 */
export async function fetchRoute({ origin, token, from, to, board = null, mode = 'walk', fetchImpl }) {
  try {
    // A drive is a body of version 2: a function deployed before it answers 400 (never a walk in its place).
    const body = mode === 'drive' ? JSON.stringify({ v: 2, t: token, from: pointOf(from), to: pointOf(to), mode }) : JSON.stringify({ v: 1, t: token, from: pointOf(from), ...(board ? { board: { name: String(board.name).slice(0, 80), mode: String(board.mode ?? '').slice(0, 16) } } : { to: pointOf(to) }) });
    return await post(origin, body, fetchImpl, readRouteAnswer);
  } catch {
    return { kind: 'offline' };
  }
}

