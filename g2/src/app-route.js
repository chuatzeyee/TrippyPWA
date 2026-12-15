// The walking route in the running plugin: the wiring between the Route page, the state of the
// route (route.js), the reading of the phone (position.js) and the one request (route-fetch.js).
// app.js calls in at a few places; everything here comes in, so it runs under the fake bridge.
// What this file holds to:
//   Nothing happens unless Directions and Location are both switched on (settings.js).
//   A request is made by `ask` alone, which app.js calls for the tap on the Route page alone.
//   The stream of readings runs only while the Route page is the page on the glasses, the glasses
//   page is not closed and a reading can change what is shown or sent (STREAM_STATES); it stops
//   the moment that ends.
//   The watchdog of the stream rides the tick of the plugin: no timer is made or cleared here.
//   The route and the readings stay in memory: they reach no storage, status, phone page or log.
// The planned ways to a stop (hud-options.js) are trip data and show without any switch; this file
// says which of them may be routed to: with both switches on, a walk to a stop that has a place,
// and a way that names its boarding point (the request then carries that name and the mode, and
// the server looks for the place near the wearer). Opening a way sends nothing: Ask does.
// A private way (taxi, car, ride hail) is never routed to: its page shows its facts and nothing is
// sent. A stop with no planned way is routed to only when it is a sane walk (row.walkable).
// The map is drawn again only when the wearer's mark has moved 4 px or more, and not within ten
// seconds of the last map: it is the largest picture the plugin sends. Two map sends slower than a
// second switch the map alone off for the session; the arrow and the words stay.
import { createRoute } from './route.js';
import { fetchRoute } from './route-fetch.js';
import { directionsOn } from './settings.js';
import { routeScreen, stepsPageOf } from './views.js';
import { wayFacts } from './screen-options.js';
import { WORDS } from './words.js';
import { routeName } from '../../js/lib/hud-route.js';
import { mapMark } from './art-route.js';
import { SLOW_MS } from './images.js';
import { ROUTE_LIMITS as L } from '../../js/lib/hud-route.js';

// The states of the Route page in which the stream runs: a reading there feeds the next Ask or the
// route being walked. Not where no tap asks and nothing follows the wearer (Here, Too far,
// Arrived) nor where the server refused (No route, Busy, Not set up).
export const STREAM_STATES = Object.freeze(['ready', 'asking', 'up', 'off', 'no-position', 'offline', 'failed']);

// "14:02" for a moment, in the zone of the phone, as the clock of the header reads.
function clockOf(ms, zone) {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms));
  } catch {
    return '';
  }
}

/**
 * @param {object} given
 * @param {object} given.position        createPosition of position.js
 * @param {() => object} given.settings  the settings now in force
 * @param {() => string|null} given.token  the code of the calendar link, the credential of the request
 * @param {Function} given.fetchImpl     fetch
 * @param {string} given.origin          the one origin the plugin talks to
 * @param {{ hasGlyph: Function }} given.measure
 * @param {() => number} given.now       epoch ms
 * @param {string} given.deviceZone
 * @param {() => void} given.redraw      draw the page again
 * @param {() => void} given.onUnlinked  the function said the link is no longer one: read the feed
 */
export function createRouting({ position, settings, token, fetchImpl, origin, measure, now, deviceZone, redraw, onUnlinked }) {
  const inForce = () => directionsOn(settings());
  const route = createRoute({
    now, hasGlyph: measure.hasGlyph, onChange: redraw, onUnlinked,
    fix: () => (inForce() ? position.current() : null),
    readOnce: () => position.ask(0),
    fetchRoute: ({ from, to, board }) => fetchRoute({ origin, token: token(), from, to, board, fetchImpl }),
  });
  let map = null;        // the map last drawn: { route, mark, at, prog, fix }
  let slowMaps = 0;
  let mapOff = false;

  // What the map picture is drawn from: kept until the mark has moved enough and time has passed.
  function mapFor(shown) {
    const fix = position.current();
    const mark = mapMark(shown.route, shown.prog, fix);
    const moved = map && (Math.abs(mark.x - map.mark.x) >= L.mapMovePx || Math.abs(mark.y - map.mark.y) >= L.mapMovePx);
    if (!map || map.route !== shown.route || (moved && now() - map.at >= L.mapMinMs)) {
      map = { route: shown.route, mark, at: now(), prog: shown.prog, fix: fix ? { lat: fix.lat, lng: fix.lng } : null };
    }
    return { prog: map.prog, fix: map.fix };
  }

  // The ways of a stop that may be routed to, as their numbers.
  const waysOf = (row) => (inForce() ? (row?.options ?? []).flatMap((option, i) => ((option.kind === 'walk' ? row.point : option.board) ? [i] : [])) : []);
  // What a request for a way asks for: the stop itself for a walk, else the boarding point by name.
  function targetOf(model, facts, opt) {
    const option = Number.isInteger(opt) ? facts.options?.[opt] : null;
    const base = { tripId: model.trip.id, key: facts.key };
    if (!option) return { target: { ...base, to: facts.point }, way: null };
    const byName = option.kind !== 'walk';
    return {
      target: { ...base, opt, ...(byName ? { board: { name: option.board, mode: option.mode } } : { to: facts.point }) },
      way: { title: byName ? option.board : facts.title, where: [option.word, option.line, wayFacts(option)].filter(Boolean).join('   '), byName },
    };
  }

  // Why a way has no route, and where that is switched on: for the Option page.
  function whyOf(facts, opt) {
    const option = facts?.options?.[opt];
    // A ride (taxi, car, ride hail) has no route by design: its facts are the page.
    if (option?.kind === 'private') return { route: '', how: '' };
    if (!option || !(option.kind === 'walk' ? facts.point : option.board)) return { route: option?.kind === 'walk' ? WORDS.noPlace : WORDS.noBoarding, how: '' };
    return settings()?.location === true ? { route: WORDS.directionsOff, how: WORDS.switchDirections } : { route: WORDS.locationOff, how: WORDS.switchLocation };
  }

  function drop() {
    route.drop();
    position.stream(false);
    map = null;
  }

  return {
    /** What the navigation needs to know of the stop or route on screen (nav.js, ctx.routable and ctx.route). */
    context(top, facts) {
      if (top.view === 'detail') return { routable: inForce() && Boolean(facts?.point) && facts?.walkable !== false, options: facts?.options?.length ?? 0, routeOpts: waysOf(facts) };
      if (top.view === 'options') return { routeOpts: waysOf(facts) };
      if (top.view === 'option') return { why: whyOf(facts, top.opt) };
      if (top.view !== 'route') return {};
      const shown = route.current();
      return { route: { state: shown.state, pages: shown.pages, page: top.page ?? 0, open: stepsPageOf(shown.prog), askable: shown.askable } };
    },
    /** For settle of nav.js: the rows that may be routed to, and the ways of each stop that has any. */
    settleContext(model) {
      const stops = model.rows.filter((row) => row.options?.length);
      return {
        routeKeys: inForce() ? model.rows.filter((row) => row.point && row.walkable !== false).map((row) => row.key) : [],
        optionCounts: Object.fromEntries(stops.map((row) => [row.key, row.options.length])),
        routeOpts: Object.fromEntries(stops.map((row) => [row.key, waysOf(row)])),
      };
    },
    /** The Route page of the stop in `view.facts`, or of its way `view.opt`. Opening it sends nothing. */
    screen(model, view, look) {
      const { target, way } = targetOf(model, view.facts, view.opt);
      route.open(target);
      const shown = route.current();
      const up = Boolean(shown.route);
      // The name the service found heads the route, when the font can draw it whole.
      const found = way?.byName && shown.found ? routeName(shown.found.name, measure.hasGlyph) : '';
      return routeScreen(model, { ...view, way: way ? { ...way, title: found || way.title } : undefined, route: {
        ...shown, asOf: shown.stale ? clockOf(shown.progAt, deviceZone) : '', map: up && !mapOff ? mapFor(shown) : null, mapOff,
      } }, measure, look);
    },
    /**
     * After every draw: the stream runs while the Route page is up, and only then.
     * @param {object} top      the top frame of the stack
     * @param {boolean} closed  the system took the glasses page away
     * @param {string|null} tripId  the trip on screen, null when none is
     */
    attend(top, closed, tripId) {
      if (tripId) route.keepTrip(tripId);
      const up = !closed && top.view === 'route' && inForce();
      if (!up) route.leave();
      position.stream(up && STREAM_STATES.includes(route.current().state), L.stream);
    },
    /** The plugin came back to the front: the stream is stopped here and armed again by the draw that follows. */
    enter() { position.stream(false); },
    /** The tap on the Route page: the one place a request starts. */
    ask: () => (inForce() ? route.ask() : Promise.resolve(false)),
    /** A request for a reading ended, or the stream gave one. */
    fix(kept) { if (kept) route.update(); },
    /** The tick of the plugin: a stream that fell silent is asked once, then started anew. */
    tick() { position.watchdog(L.watchdogAskMs, L.watchdogRestartMs); },
    /** The glasses page closed, or the link went: forget the route and stop the stream. */
    drop,
    /** A setting changed: with Directions or Location off everything is forgotten; Rail set again tries the map again. */
    settings(name) {
      if (!inForce()) drop();
      if (name === 'rail') { slowMaps = 0; mapOff = false; }
    },
    /**
     * A picture landed. A map that landed is judged here and not with the other pictures: two slow
     * ones switch the map off. A map that failed is left to the plugin (it turns to text, as for any).
     * @returns {boolean} whether the report was taken
     */
    image(report) {
      if (report.name !== 'map' || !report.ok) return false;
      if (report.ms > SLOW_MS) slowMaps += 1;
      if (slowMaps >= 2 && !mapOff) { mapOff = true; redraw(); }
      return true;
    },
  };
}
