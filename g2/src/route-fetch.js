// One request for a walking route. With sync.js, the only file that reaches the network, and the
// only one through which a position leaves the phone: the position of the phone and of the stop go
// in the body of one POST to Trippy's route function, which passes them to the routing service
// (Geoapify, working on OpenStreetMap data). Called by route.js alone, once for each tap on Ask.
// Never throws and never logs: the body holds the code of the link and two positions. The address
// holds neither. A string body with no header is a simple request (text/plain), so no preflight.
import { readRouteAnswer, ROUTE_LIMITS } from '../../js/lib/hud-route.js';

const PATH = '/functions/v1/trip-route';
const five = (value) => Math.round(value * 1e5) / 1e5;
const pointOf = (point) => ({ lat: five(point.lat), lng: five(point.lng) });

/**
 * @param {object} given
 * @param {string} given.origin   the one origin the plugin talks to
 * @param {string} given.token    the code of the calendar link: the only credential
 * @param {{ lat: number, lng: number }} given.from  where the phone is
 * @param {{ lat: number, lng: number }} given.to    where the stop is
 * @param {(url: string, init: object) => Promise<Response>} given.fetchImpl
 * @returns {Promise<{ kind: 'route', route: object } | { kind: 'unlinked' } | { kind: 'refused', reason: string } | { kind: 'offline' } | { kind: 'failed' }>}
 *   offline: the request never got an answer; failed: an answer that is not the agreed one
 */
export async function fetchRoute({ origin, token, from, to, fetchImpl }) {
  let response;
  try {
    const signal = typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(ROUTE_LIMITS.fetchMs) : undefined;
    const body = JSON.stringify({ v: 1, t: token, from: pointOf(from), to: pointOf(to) });
    response = await fetchImpl(`${origin}${PATH}`, { method: 'POST', body, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal });
  } catch {
    return { kind: 'offline' };
  }
  if (!response || response.status !== 200) return { kind: 'failed' };
  try {
    return readRouteAnswer(await response.json()) ?? { kind: 'failed' };
  } catch {
    return { kind: 'failed' };
  }
}
