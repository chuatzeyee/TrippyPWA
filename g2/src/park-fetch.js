// One request for the rides of a theme park: the stop as the plan has it (its title, its venue and
// its place) and the code of the link, in the body of one POST to Trippy's park function, which
// reads the queue times from ThemeParks.wiki. It holds no position of the phone: nothing of the
// wearer is handed to this file. Called by rides.js alone.
// Never throws and never logs: the body holds the code of the link. The address holds nothing. A
// string body with no header is a simple request (text/plain), so no preflight (as route-fetch.js).
import { readParkAnswer } from '../../js/lib/hud-park.js';
import { ROUTE_LIMITS } from '../../js/lib/hud-route.js';

const PATH = '/functions/v1/trip-park';

/**
 * @param {object} given
 * @param {string} given.origin   the one origin the plugin talks to
 * @param {string} given.token    the code of the calendar link: the only credential
 * @param {{ title: string, venue: string, lat: number|null, lng: number|null }} given.stop  parkStop of hud-park.js
 * @param {(url: string, init: object) => Promise<Response>} given.fetchImpl
 * @returns {Promise<{ kind: 'rides', park: object, open: boolean, at: number|null, rides: object[] } | { kind: 'unlinked' } | { kind: 'refused', reason: string } | { kind: 'offline' } | { kind: 'failed' }>}
 *   offline: the request never got an answer; failed: an answer that is not the agreed one
 */
export async function fetchPark({ origin, token, stop, fetchImpl }) {
  try {
    const body = JSON.stringify({ v: 1, t: token, stop: { title: String(stop.title), venue: String(stop.venue), lat: stop.lat ?? null, lng: stop.lng ?? null } });
    const signal = typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(ROUTE_LIMITS.fetchMs) : undefined;
    const response = await fetchImpl(`${origin}${PATH}`, { method: 'POST', body, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal });
    if (!response || response.status !== 200) return { kind: 'failed' };
    try {
      return readParkAnswer(await response.json()) ?? { kind: 'failed' };
    } catch {
      return { kind: 'failed' };
    }
  } catch {
    return { kind: 'offline' };
  }
}
