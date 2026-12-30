// The rides of a theme park in the running plugin: the wiring between the Rides page, the state
// of its feed (rides.js) and the Route page of a ride. app-route.js calls in; everything here
// comes in, so it runs under the fake bridge. What this file holds to:
//   A stop at a theme park (facts.park, the server's list of names) lists Rides in its Options,
//   with any switch on or off. The feed is asked for with the stop as the plan has it and the code
//   of the link: no position of the phone. This file is never handed the request of a route, and a
//   reading reaches it only as `spot`, to say how far off each ride lies; that is worked out here
//   and goes nowhere.
//   The feed is asked for after a draw with the Rides page up (rides.js says when), deferred until
//   that draw has been handed on: an answer never draws inside the draw that asked.
//   A tap on a ride opens the Route page of app-route.js with the place of the ride as its target:
//   the same Ready page, the same Ask, the same states and the same stream. That Ask is the one
//   gesture that sends a position, and this file does not make it. With Location or Directions off
//   the tap opens the facts of the ride, which say which switch is off.
import { isThemePark } from '../../supabase/functions/_shared/park-guide.mjs';
import { setParkRule } from '../../js/lib/hud-park.js';
import { createRides } from './rides.js';
import { ridesScreen, rideScreen } from './views.js';
import { GAP } from './layout.js';
import { ROUTE_WORDS as R } from '../../js/lib/hud-route.js';
import { PARK_WORDS as P, parkStop, rideRows, queueWords, parkName } from '../../js/lib/hud-park.js';

// The rows of the plan learn which stops are theme parks from the server's list of names.
setParkRule(isThemePark);

/**
 * @param {object} given
 * @param {() => number} given.now       epoch ms
 * @param {{ hasGlyph: Function }} given.measure
 * @param {(stop: object) => Promise<object>} given.fetchPark  the request (park-fetch.js), with the link already in it
 * @param {() => void} given.redraw      draw the page again
 * @param {() => void} given.onUnlinked  the function said the link is no longer one
 * @param {(kind: string, data: object) => void} given.note  Diagnostics (diag.js)
 * @param {() => ({ lat: number, lng: number }|null)} given.spot  the reading to measure from, null without a usable one
 * @param {() => boolean} given.routed   Location and Directions are both on
 * @param {() => { route: string, how: string }} given.offWhy  which switch is off, and where it is switched on
 * @param {(point: object) => string} given.awayOf  how far off a place lies, in words
 * @param {(ms: number) => string} given.clockOf   "14:02" for a moment
 */
export function createParking({ now, measure, fetchPark, redraw, onUnlinked, note, spot, routed, offWhy, awayOf, clockOf }) {
  const rides = createRides({ now, fetchPark, onChange: redraw, onUnlinked, note });
  const targetOf = (model, facts) => { const stop = parkStop(facts?.park, facts?.point); return stop ? { tripId: model.trip.id, key: facts.key, stop } : null; };

  return {
    /** What the navigation needs of the Rides page on screen (nav.js, ctx.rides). */
    context: (top) => (top.view === 'rides' ? { rides: { askable: rides.current().askable, routed: routed() } } : {}),
    /** For settle of nav.js: the stops at a park, and the rides held for each. */
    settleContext: (model) => ({ parkKeys: model.rows.filter((row) => row.park).map((row) => row.key), rideIds: rides.ids(model.trip.id) }),
    /** The Rides page of the stop in `view.facts`, or the facts of one ride of it (`view.frame`, nav.js). Drawing sends nothing. */
    screen(model, view, look) {
      const frame = view.frame ?? {};
      if (frame.view === 'ride') {
        const ride = rides.ride(model.trip.id, view.facts.key, frame.ride);
        return rideScreen(model, { ...view, ride: { name: parkName(ride?.name, measure.hasGlyph), queue: queueWords(ride), why: offWhy() } }, measure, look);
      }
      const target = targetOf(model, view.facts);
      if (target) rides.open(target); else rides.leave();
      const held = rides.current();
      const rows = rideRows(held.rides, { hasGlyph: measure.hasGlyph, from: spot() });
      // A new answer may order the rides anew: the focus stays on the ride it stood on.
      const at = frame.key === undefined ? -1 : rows.findIndex((row) => row.id === frame.key);
      return ridesScreen(model, { ...view, focus: at >= 0 ? at : frame.focus, rides: { ...held, rows, routed: routed(), asOf: held.stale ? clockOf(held.readAt) : '' } }, measure, look);
    },
    /**
     * What the Route page of a ride asks for and is headed by: the place of the ride where the
     * place of a stop goes, its name where the title goes, its queue under it. A walk held to the
     * 3 km of a stop with no planned way. null when the ride is no longer held.
     */
    route(model, facts, id) {
      const ride = rides.ride(model.trip.id, facts.key, id);
      if (!ride) return null;
      const to = { lat: ride.lat, lng: ride.lng };
      const queue = queueWords(ride);
      return {
        target: { tripId: model.trip.id, key: facts.key, prior: facts.prior ?? null, to },
        way: { title: parkName(ride.name, measure.hasGlyph), where: queue ? `${P.queue}${GAP}${queue}` : P.ride, byName: false, away: awayOf(to), limit: R.limitPlain },
      };
    },
    /** After every draw: the feed is asked for while the Rides page is up and rides.js says it is due, once this draw is on its way. */
    attend(top, closed, tripId) {
      if (tripId) rides.keepTrip(tripId);
      if (closed || top.view !== 'rides') { rides.leave(); return; }
      Promise.resolve().then(() => rides.want()).catch(() => null);
    },
    /** The tap on a Rides page with no list: ask again. */
    load: () => rides.load(),
    /** The glasses page closed, or the link went: forget the rides. */
    drop: () => rides.drop(),
  };
}
