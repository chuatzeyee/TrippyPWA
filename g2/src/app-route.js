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
// says which of them may be routed to: with both switches on, a walk to a stop that has a place.
// Opening that way sends nothing: Ask does.
// A way that names where its journey starts (a boarding point, the named pick-up of a ride) opens
// its Start page instead (screen-start.js), with or without the switches. With both on, the tap
// that opens it finds the start by name round the place of the plan (start.js), so no position is
// sent; when the plan has no such place the page opens idle and its own tap finds round the wearer, the page lists the ways to reach it by how far it lies from the
// wearer (startWays), and the tap on Walk or Drive asks for that route at once: that tap is the
// one that sends the position. Transit opens facts: no steps of a ride are asked for or made up.
// A ride with no named pick-up is never routed to: its page shows its facts and nothing is sent.
// A stop with no planned way is routed to only when it is a sane walk (row.walkable).
// ponytail: a drive is followed as a walk is (off the route at 40 m, a reading every 5 s); at
// speed the arrow may lag a turn. Tune hud-route-progress.js for a drive once one is seen on glasses.
// The map is drawn again only when the wearer's mark has moved 4 px or more, and not within ten
// seconds of the last map: it is the largest picture the plugin sends. Two map sends slower than a
// second switch the map alone off for the session; the arrow and the words stay.
import { createRoute } from './route.js';
import { createStart, RETRY_STATES } from './start.js';
import { fetchRoute, fetchStart } from './route-fetch.js';
import { directionsOn } from './settings.js';
import { routeScreen, startScreen, stepsPageOf } from './views.js';
import { startOf, startWays, startAway, START_RULE, START_WORDS as S } from '../../js/lib/hud-start.js';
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
    fetchRoute: ({ from, to, board, mode }) => fetchRoute({ origin, token: token(), from, to, board, mode, fetchImpl }),
  });
  const starts = createStart({
    onChange: redraw, onUnlinked, fix: () => (inForce() ? position.current() : null), readOnce: () => position.ask(0),
    fetchStart: ({ find, near }) => fetchStart({ origin, token: token(), find, near, fetchImpl }),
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
  const waysOf = (row) => (inForce() ? (row?.options ?? []).flatMap((option, i) => (option.kind === 'walk' && row.point ? [i] : [])) : []);
  // The ways of a stop that name where they start, as their numbers: these open a Start page.
  const startsOf = (row) => (row?.options ?? []).flatMap((option, i) => (startOf(option) ? [i] : []));
  // Of those, the ways whose start is found on the tap that opens the page: the plan says where to
  // look (row.before), so that tap sends no position. Without that place the page opens idle and
  // its own tap, under the footer that says so, sends the position.
  const findsOf = (row) => (inForce() && row?.before ? startsOf(row) : []);
  // Which switch is off, and where it is switched on.
  const offWhy = () => (settings()?.location === true ? { route: WORDS.directionsOff, how: WORDS.switchDirections } : { route: WORDS.locationOff, how: WORDS.switchLocation });

  // The Start page of a way: what is looked for, what was found and the ways there from the wearer.
  function startOfWay(model, facts, opt) {
    const named = startOf(facts.options?.[opt]) ?? { name: '', mode: '' };
    const target = { tripId: model.trip.id, key: facts.key, opt, name: named.name, mode: named.mode, near: facts.before ?? null };
    const shown = inForce() ? starts.current(target) : { state: 'off', to: null };
    const fix = inForce() ? position.current() : null;
    const away = shown.to && fix ? startAway(fix, shown.to) : null;
    return {
      target, state: shown.state, to: shown.to, away, name: (shown.to && routeName(shown.to.name, measure.hasGlyph)) || named.name,
      ways: shown.state === 'found' ? startWays(away?.metres ?? null) : [], why: shown.state === 'off' ? offWhy() : null, retry: RETRY_STATES.includes(shown.state) || shown.state === 'idle',
      // A find with no place of the plan to look round goes by where the phone is.
      sends: inForce() && !target.near,
    };
  }

  // What a request for a way asks for: the stop itself for a walk; with `by` (walk or drive) the
  // start that was found for the way.
  function targetOf(model, facts, opt, by) {
    const option = Number.isInteger(opt) ? facts.options?.[opt] : null;
    const base = { tripId: model.trip.id, key: facts.key };
    if (!option) return { target: { ...base, to: facts.point }, way: null };
    if (!by) return { target: { ...base, opt, to: facts.point }, way: { title: facts.title, where: [option.word, option.line, wayFacts(option)].filter(Boolean).join('   '), byName: false } };
    const start = startOfWay(model, facts, opt);
    return {
      // The list may be up before the phone has a reading, with Walk on it: the walk is held to the rule at the ask.
      target: { ...base, opt, mode: by, maxM: by === 'walk' ? START_RULE.walkMaxM : undefined, to: start.to ? { lat: start.to.lat, lng: start.to.lng } : null },
      way: { title: start.name, head: S[by], where: [S[by], option.word, option.line].filter(Boolean).join('   '), byName: false },
    };
  }

  // Why a way has no route, and where that is switched on: for the Option page.
  function whyOf(facts, opt) {
    const option = facts?.options?.[opt];
    // A ride (taxi, car, ride hail) has no route by design: its facts are the page.
    if (option?.kind === 'private') return { route: '', how: '' };
    if (!option || !(option.kind === 'walk' ? facts.point : option.board)) return { route: option?.kind === 'walk' ? WORDS.noPlace : WORDS.noBoarding, how: '' };
    return offWhy();
  }

  function drop() {
    route.drop();
    starts.drop();
    position.stream(false);
    map = null;
  }

  return {
    /** What the navigation needs to know of the stop or route on screen (nav.js, ctx.routable and ctx.route). */
    context(top, facts) {
      if (top.view === 'detail') return { routable: inForce() && Boolean(facts?.point) && facts?.walkable !== false, options: facts?.options?.length ?? 0, routeOpts: waysOf(facts), startOpts: startsOf(facts), findOpts: findsOf(facts) };
      if (top.view === 'options') return { routeOpts: waysOf(facts), startOpts: startsOf(facts), findOpts: findsOf(facts) };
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
        startOpts: Object.fromEntries(stops.map((row) => [row.key, startsOf(row)])), wayOn: inForce(),
      };
    },
    /**
     * The Route page of the stop in `view.facts`, or of its way `view.opt`; for a frame on the start
     * of a way (`view.frame`, nav.js) its Start page, its Transit page or the route to the start.
     * Drawing sends nothing.
     */
    screen(model, view, look) {
      const frame = view.frame ?? {};
      if (frame.view === 'start' || frame.transit) {
        const start = startOfWay(model, view.facts, view.opt);
        if (frame.view === 'start') starts.open(start.target);
        return startScreen(model, { ...view, transit: frame.transit === true, start }, measure, look);
      }
      const { target, way } = targetOf(model, view.facts, view.opt, frame.way);
      route.open(target);
      const shown = route.current();
      const up = Boolean(shown.route);
      // The name the service found heads the route, when the font can draw it whole.
      return routeScreen(model, { ...view, way: way ?? undefined, route: {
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
      // The Start page says how far off the start lies: one reading is asked for, as a Stop page does.
      if (!closed && top.view === 'start' && inForce()) position.ask();
      position.stream(up && STREAM_STATES.includes(route.current().state), L.stream);
    },
    /** The plugin came back to the front: the stream is stopped here and armed again by the draw that follows. */
    enter() { position.stream(false); },
    /** The tap on the Route page, or on Walk or Drive of a Start page: the one place a route request starts. */
    ask: () => (inForce() ? route.ask() : Promise.resolve(false)),
    /** The tap that opens a Start page, or tries again there: the one place a find starts. */
    find: () => (inForce() ? starts.find() : Promise.resolve(false)),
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
