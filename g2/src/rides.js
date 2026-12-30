// The rides of a theme park stop: the state of the Rides page, and when the feed is asked for.
// Everything it touches comes in (the clock, the request), so it runs under fakes.
// The request holds the stop as the plan has it and the code of the link, and no position of the
// phone: this file is never handed a reading. So it needs no Ready step, and it is asked for
//   when the Rides page is drawn with nothing held for its stop (`want`, after a draw),
//   again while that page is up and what is held is older than a minute (`want` too: the tick of
//     the plugin draws, so at most once a minute and never by a timer of its own),
//   and by the tap on a page that says None, Offline, Failed or Not set up (`load`), one at a time
//     and at most one in 15 seconds (`askable`), as a route is.
// What is held, in memory only: the stop asked for and the rides that came back, with when. It
// reaches no storage, no status, no phone page and no log. It is dropped by `drop` (the glasses
// page closed, Unlink, a new link), when another trip is shown, and when another stop is opened or
// the stop changed in the plan. A list older than ten minutes gives way to the failure of the ask
// that should have renewed it; a younger one stays up and says when its figures are from once they
// are three minutes old.
import { ROUTE_LIMITS as L } from '../../js/lib/hud-route.js';
import { PARK_LIMITS as P, rideId } from '../../js/lib/hud-park.js';

/** The states a tap asks again in. */
export const RIDES_RETRY = Object.freeze(['none', 'offline', 'failed', 'setup']);
const REFUSED = Object.freeze({ none: 'none', setup: 'setup', service: 'failed' });

const same = (a, b) => Boolean(a && b) && a.tripId === b.tripId && a.key === b.key
  && a.stop.title === b.stop.title && a.stop.venue === b.stop.venue && a.stop.lat === b.stop.lat && a.stop.lng === b.stop.lng;

/**
 * @param {object} given
 * @param {() => number} given.now   epoch ms
 * @param {(stop: object) => Promise<object>} given.fetchPark  the request (park-fetch.js)
 * @param {() => void} [given.onChange]    the state changed: draw again
 * @param {() => void} [given.onUnlinked]  the function says the link is no longer one
 * @param {(kind: string, data: object) => void} [given.note]  Diagnostics (diag.js): the state said, how a request ended and how many rides came, never a name or a place
 */
export function createRides({ now, fetchPark, onChange = () => {}, onUnlinked = () => {}, note = () => {} }) {
  let held = null;        // { tripId, key, stop, park, open, at, rides, gotAt }
  let view = null;        // the stop of the Rides page now up: { tripId, key, stop, state }
  let failed = null;      // the stop the last ask failed for, and how: shown again while a retry must wait
  let flying = null;
  let lastAskAt = -Infinity;
  let epoch = 0;          // raised by drop: an answer of an older epoch is thrown away

  const stateNow = () => {
    if (!view) return null;
    if (held && same(held, view)) return 'up';
    return (flying && same(flying, view)) || view.state === 'idle' ? 'asking' : view.state;
  };
  function say(target, state) {
    note('rides.state', { state });
    failed = { ...target, state };
    if (view && same(view, target)) view = { ...view, state };
  }

  function take(target, answer) {
    if (answer?.kind === 'rides') {
      held = { ...target, park: answer.park, open: answer.open, at: answer.at, rides: answer.rides.map((ride) => ({ ...ride, id: rideId(ride) })), gotAt: now() };
      failed = null;
      note('rides.state', { state: 'up' });
      return;
    }
    // A list that is not old yet stays up over an ask that failed; the next one is a minute off.
    const kept = held && same(held, target) && now() - held.gotAt <= P.keepMs;
    if (!kept) held = held && same(held, target) ? null : held;
    if (answer?.kind === 'unlinked') { held = null; say(target, 'failed'); onUnlinked(); return; }
    const state = answer?.kind === 'refused' ? REFUSED[answer.reason] ?? 'failed' : answer?.kind === 'offline' ? 'offline' : 'failed';
    if (!kept) say(target, state);
  }

  async function request() {
    const target = { tripId: view.tripId, key: view.key, stop: view.stop };
    const mine = epoch;
    flying = target;
    lastAskAt = now();
    note('rides.state', { state: 'asking' });
    onChange();
    try {
      const answer = await fetchPark(target.stop);
      note('rides.answer', { out: answer?.kind ?? 'none', reason: answer?.reason ?? null, count: answer?.kind === 'rides' ? answer.rides.length : null });
      if (mine === epoch) take(target, answer);
    } catch (error) {
      note('rides.answer', { out: 'threw', error });
      if (mine === epoch) take(target, null);
    } finally {
      if (mine === epoch) { flying = null; onChange(); }
    }
    return true;
  }

  return {
    /** The Rides page of a stop is up: { tripId, key, stop } (stop from parkStop). Asks nothing by itself; rides held for it show again. */
    open(target) {
      if (same(view, target)) return;
      if (held && !same(held, target)) held = null;
      // An ask that failed a moment ago is not made again by opening the page once more.
      const again = failed && same(failed, target) && now() - lastAskAt < L.askGapMs;
      view = { tripId: target.tripId, key: target.key, stop: target.stop, state: again ? failed.state : 'idle' };
    },
    /** The Rides page was left. What is held stays for when it is opened again. */
    leave() { view = null; },
    /**
     * After a draw with the Rides page up: the feed is asked for when nothing is held for the stop
     * and nothing was tried, and again when what is held is older than a minute. Resolves to
     * whether a request was made.
     */
    want() {
      if (!view || flying) return Promise.resolve(false);
      const fresh = held && same(held, view);
      const due = fresh ? now() - held.gotAt >= P.freshMs && now() - lastAskAt >= P.freshMs : view.state === 'idle';
      return due ? request() : Promise.resolve(false);
    },
    /** The tap on a page with no list: ask again, when the wait since the last request is over. */
    load() {
      if (!view || flying || !RIDES_RETRY.includes(stateNow()) || now() - lastAskAt < L.askGapMs) return Promise.resolve(false);
      return request();
    },
    /** Another trip is shown: the rides of the trip before are dropped. */
    keepTrip(tripId) { if (held && held.tripId !== tripId) held = null; if (failed && failed.tripId !== tripId) failed = null; },
    /** Forget everything (see the top of this file for when). An answer on its way is thrown away. */
    drop() { held = null; view = null; failed = null; flying = null; epoch += 1; },
    /** The ride of the list held for a stop by its id, or null: what a Route page of a ride leads to. */
    ride(tripId, key, id) { return held && held.tripId === tripId && held.key === key ? held.rides.find((ride) => ride.id === id) ?? null : null; },
    /** The ids of the rides held for a trip, by the key of their stop (for settle of nav.js). */
    ids(tripId) { return held && held.tripId === tripId ? { [held.key]: held.rides.map((ride) => ride.id) } : {}; },
    /**
     * What the Rides page shows now.
     * @returns {{ state: string|null, park: object|null, open: boolean, rides: object[], readAt: number|null, stale: boolean, askable: boolean }}
     *   state: asking, up, none, offline, failed or setup; null when no Rides page is up. rides:
     *   those of readParkAnswer, each with its `id`; readAt: when the figures are from; stale: that
     *   is three minutes ago or more; askable: a tap would ask now
     */
    current() {
      const state = stateNow();
      const shown = state === 'up' ? held : null;
      // When the figures are from: the time the feed says, never later than when they were read here.
      const readAt = shown ? Math.min(shown.at ?? shown.gotAt, shown.gotAt) : null;
      return {
        state, park: shown?.park ?? null, open: shown?.open === true, rides: shown?.rides ?? [], readAt,
        stale: readAt !== null && now() - readAt >= P.staleMs, askable: !flying && now() - lastAskAt >= L.askGapMs,
      };
    },
    /** Whether a list is held at all (for tests). */
    holds: () => Boolean(held),
  };
}
