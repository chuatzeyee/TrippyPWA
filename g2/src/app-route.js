// The walking route in the running plugin: the wiring between the Route page, the state of the
// route (route.js), the reading of the phone (position.js) and the one request (route-fetch.js).
// app.js calls in at a few places; everything here comes in, so it runs under the fake bridge.
// What this file holds to:
//   Nothing happens unless Directions and Location are both switched on (settings.js).
//   A request is made by `ask` alone, which app.js calls for the tap on the Route page alone.
//   The stream of readings this file asks for runs only while the Route page is the page on the
//   glasses, the glasses page is not closed and a reading can change what is shown or sent
//   (STREAM_STATES); it stops the moment that ends. (With Diagnostics on, app-sight.js may hold a
//   gentle one on other screens: experiment a.)
//   The watchdog of the stream rides the tick of the plugin: no timer is made or cleared here.
//   The route and the readings stay in memory: they reach no storage, status, phone page or log.
// The planned ways to a stop (hud-options.js) are trip data and show without any switch; this file
// says which of them may be routed to: with both switches on, a walk to a stop that has a place.
// Opening that way sends nothing: Ask does.
// A walk planned for a stop that is itself a journey (row.journey: a taxi, a transfer) is a fact and
// never a route: the place of such a row is an airport or a station, not what the walk names.
// A public way that names where it is boarded opens
// its Start page instead (screen-start.js), with or without the switches. With both on, the tap
// that opens it finds the start by name round the place of the plan (start.js), so no position is
// sent; when the plan has no such place the page opens idle and its own tap finds round the wearer
// (so does the Retry after a start was not found round the place of the plan). A wearer more than
// 50 km from the stop is offered no find: the page says how far off the stop lies. The page lists
// the ways to reach the start by how far it lies from the wearer (startWays), and the tap on Walk
// or Drive asks for that route at once: that tap is the one that sends the position. Transit opens the journey to the stop itself (below).
// A ride (taxi, car, ride hail) is never routed to and has no start to find: it comes to the
// traveller. Its page shows its facts, with Pick up when the plan names it, and nothing is sent.
// Before a route to a planned way is asked for, the page says how far off it lies in a straight
// line (Away), so a walk of minutes that is hours from where the wearer stands is seen as that.
// A stop with no planned way is routed to only when it is a sane walk (row.walkable).
// ponytail: a drive is followed as a walk is (off the route at 40 m, a reading every 5 s); at
// speed the arrow may lag a turn. Tune hud-route-progress.js for a drive once one is seen on glasses.
// The journey by public transport (transit.js, screen-transit.js) answers how to get to a stop from
// where the wearer is, with the real steps of a timetable. It is offered only with both switches
// on and for a stop that has a place: as the first row of its Options, as Transit on a Start page,
// and on the tap of a stop with no planned way that lies beyond a sane walk (or is itself a
// journey). It always leads to the stop itself, never to a boarding point. Opening its page sends
// nothing: the page says what would be sent and to whom, and its tap asks. No stream runs for it:
// the steps are a timetable's and are not followed by position.
// The phone page out of sight (`hidden`, 1.1.9): a host may give no position to a page that is not in
// front. A page that then reads No position or Weak signal with no reading held says Phone, Open
// Even app. When a reading comes (the page came to the front: app-sight.js asks at once) such a page
// is judged again on the phone and offers its tap again; that sends nothing. A find round the wearer
// goes by the last good reading of the hour when there is no fresh one, and the page says so.
// A stop at a theme park lists its rides (app-park.js): that feed is asked for with trip data alone
// and with any switch on or off. A ride opens the Route page here as a stop does, its place the target.
// The map is drawn again only when the wearer's mark has moved 4 px or more, and not within ten
// seconds of the last map: it is the largest picture the plugin sends. Two map sends slower than a
// second switch the map alone off for the session; the arrow and the words stay.
import { createRoute } from './route.js';
import { createStart, mayRetry } from './start.js';
import { createTransit } from './transit.js';
import { fetchRoute, fetchStart, fetchTransit } from './route-fetch.js';
import { fetchPark } from './park-fetch.js';
import { createParking } from './app-park.js';
import { directionsOn } from './settings.js';
import { routeScreen, startScreen, transitScreen, stepsPageOf } from './views.js';
import { journeyRows, TRANSIT_LIMITS } from '../../js/lib/hud-transit.js';
import { startOf, startWays, startAway, START_RULE, START_WORDS as S } from '../../js/lib/hud-start.js';
import { wayFacts } from './screen-options.js';
import { WORDS } from './words.js';
import { routeName, ROUTE_WORDS as R } from '../../js/lib/hud-route.js';
import { mapMark } from './art-route.js';
import { SLOW_MS } from './images.js';
import { ROUTE_LIMITS as L } from '../../js/lib/hud-route.js';
import { WALK_SANE_M } from '../../js/lib/hud-options.js';
import { distanceMetres } from '../../js/lib/hud-geo.js';

// The states of the Route page in which the stream runs: a reading there feeds the next Ask or the
// route being walked. Not where no tap asks and nothing follows the wearer (Here, Too far,
// Arrived) nor where the server refused (No route, Busy, Not set up).
const SPOT_MS = 180000;
export const STREAM_STATES = Object.freeze(['ready', 'asking', 'up', 'off', 'no-position', 'weak', 'offline', 'failed']);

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
 * @param {(kind: string, data: object) => void} [given.note]  Diagnostics (diag.js)
 * @param {() => boolean} [given.hidden]  whether the phone page is known to be out of sight
 */
export function createRouting({ position, settings, token, fetchImpl, origin, measure, now, deviceZone, redraw, onUnlinked, note = () => {}, hidden = () => false }) {
  const inForce = () => directionsOn(settings());
  const route = createRoute({
    now, hasGlyph: measure.hasGlyph, onChange: redraw, onUnlinked, note,
    fix: () => (inForce() ? position.current() : null), last: () => (inForce() ? position.lastGood() : null),
    readOnce: () => position.ask(0),
    fetchRoute: ({ from, to, board, mode }) => fetchRoute({ origin, token: token(), from, to, board, mode, fetchImpl }),
  });
  const starts = createStart({
    onChange: redraw, onUnlinked, now, note, fix: () => (inForce() ? position.current() : null), lastGood: () => (inForce() ? position.lastGood() : null),
    // A reading asked for as the page opened may still be under way when Find is tapped: wait for it, or the page says No position on a phone that is about to answer.
    readOnce: async () => { if (!(await position.ask(0))) await position.pending(); },
    fetchStart: ({ find, near }) => fetchStart({ origin, token: token(), find, near, fetchImpl }),
  });
  const transit = createTransit({
    now, onChange: redraw, onUnlinked, note, fix: () => (inForce() ? position.current() : null), last: () => (inForce() ? position.lastGood() : null),
    // A reading asked for as the page opened may still be under way when Ask is tapped: wait for it.
    readOnce: async () => { if (!(await position.ask(0))) await position.pending(); },
    fetchTransit: ({ from, to }) => fetchTransit({ origin, token: token(), from, to, fetchImpl }),
  });
  // Out of sight and with no reading a request could start from: the page says where one comes from.
  const blind = () => { if (!inForce() || !hidden()) return false; const fix = position.current(); return !fix || fix.ageMs > L.fixFreshMs; };
  // What a Start page measures from, by the rule of the find (start.js): the fresh reading, else the
  // last good one of the hour, and `last` says so (a tap that sends a position would go by it: the
  // footer says Sends last position). With neither, the reading held while it still says something
  // (three minutes, as on a Stop page), for the distance alone; else the page reads Start and lists
  // every way, and the route that is then asked for judges by itself (route.js).
  const spotOf = () => {
    const fix = position.current();
    if (fix && fix.ageMs <= L.fixFreshMs) return { at: fix, last: false };
    const kept = position.lastGood();
    if (kept && kept.ageMs <= L.lastGoodMs) return { at: kept, last: true };
    return { at: fix && fix.ageMs <= SPOT_MS ? fix : null, last: false };
  };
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

  // The ways of a stop that may be routed to, as their numbers: a walk to a stop that has a place.
  // ponytail: not on a stop that is itself a journey (row.journey), whatever the walk names. A real
  // walk to a place far from the stop before is still routed: the phone says Too far by itself.
  const waysOf = (row) => (inForce() ? (row?.options ?? []).flatMap((option, i) => (option.kind === 'walk' && row.point && row.journey !== true ? [i] : [])) : []);
  // The ways of a stop that name where they start, as their numbers: these open a Start page.
  const startsOf = (row) => (row?.options ?? []).flatMap((option, i) => (startOf(option) ? [i] : []));
  // Of those, the ways whose start is found on the tap that opens the page: the plan says where to
  // look (row.before), so that tap sends no position. Without that place the page opens idle and
  // its own tap, under the footer that says so, sends the position.
  const findsOf = (row) => (inForce() && row?.before ? startsOf(row) : []);
  // Which switch is off, and where it is switched on.
  // What a busy function said: which limit, and the clock time it may be asked again.
  const LIMIT_WORDS = { hour: R.limitHour, day: R.limitDay, all: R.limitAll };
  const busyOf = (againAt) => (againAt ? { limit: LIMIT_WORDS[againAt.limit] ?? '', again: clockOf(againAt.at, deviceZone) } : null);
  // How far off a place lies from the reading held, in words; '' without both.
  const awayOf = (point) => (inForce() && point ? startAway(position.current(), point)?.words ?? '' : '');
  // A stop with no planned way that the reading held puts past a sane walk: its tap is Next, not a
  // Route page that could only read Too far. Without a reading the page is offered and judges.
  // A stop a straight walk may be asked for: both switches on, a place, and a sane walk from the stop before and from the reading held.
  const walkTo = (facts) => inForce() && Boolean(facts?.point) && facts?.walkable !== false && !tooFar(facts);
  const tooFar = (facts) => { const metres = facts?.point ? distanceMetres(position.current(), facts.point) : null; return metres !== null && metres > WALK_SANE_M; };
  // A stop a journey by public transport is offered for on its own tap: it has a place and no planned
  // way, and no straight walk leads to it (it is itself a journey, or lies beyond a sane walk from
  // the stop before or from the reading held).
  const rideTo = (facts) => inForce() && Boolean(facts?.point) && !facts?.options?.length && (facts?.walkable === false || tooFar(facts));
  const offWhy = () => (settings()?.location === true ? { route: WORDS.directionsOff, how: WORDS.switchDirections } : { route: WORDS.locationOff, how: WORDS.switchLocation });
  // The rides of a park stop. The reading goes in for the distance to each ride alone (Location on, three minutes at most, as on a Stop page).
  const parking = createParking({
    now, measure, redraw, onUnlinked, note, routed: inForce, offWhy, awayOf, clockOf: (ms) => clockOf(ms, deviceZone),
    fetchPark: (stop) => fetchPark({ origin, token: token(), stop, fetchImpl }),
    spot: () => { const at = settings()?.location === true ? position.current() : null; return at && at.ageMs <= SPOT_MS ? at : null; },
  });

  // The Start page of a way: what is looked for, what was found and the ways there from the wearer.
  function startOfWay(model, facts, opt) {
    const named = startOf(facts.options?.[opt]) ?? { name: '', mode: '' };
    // `place`: the stop the way leads to, by which a wearer far from the trip is told (start.js).
    const target = { tripId: model.trip.id, key: facts.key, opt, name: named.name, mode: named.mode, near: facts.before ?? null, place: facts.point ?? null };
    const shown = inForce() ? starts.current(target) : { state: 'off', to: null };
    const spot = inForce() ? spotOf() : { at: null, last: false };
    const fix = spot.at;
    // How far off the start lies; for a wearer too far to look round, how far off the stop lies.
    const away = fix && shown.to ? startAway(fix, shown.to) : fix && shown.state === 'far' ? startAway(fix, target.place ?? target.near) : null;
    const again = mayRetry(shown.state) || shown.state === 'idle';
    return {
      target, state: shown.state, to: shown.to, away, name: (shown.to && routeName(shown.to.name, measure.hasGlyph)) || named.name,
      ways: shown.state === 'found' ? startWays(away?.metres ?? null) : [], why: shown.state === 'off' ? offWhy() : null, retry: again && shown.askable === true,
      // `again`: the tap of the page is the find, now or once a wait is over (the page is not drawn
      // again when it ends). `wait`: not yet, and the page says how long (never under Busy, which says its own time).
      again: again && shown.far !== true,
      wait: again && shown.askable !== true && shown.far !== true && shown.state !== 'busy' && shown.state !== 'idle',
      busy: busyOf(shown.againAt),
      // A find round the wearer goes by where the phone is: the footer of the page says so.
      sends: inForce() && shown.wide === true,
      // The tap would go by the last good reading (the footer says Sends last position); no reading and the phone page out of sight (Phone, Open Even app).
      last: spot.last, phone: blind(),
    };
  }

  // What a request for a way asks for: the stop itself for a walk; with `by` (walk or drive) the
  // start that was found for the way.
  function targetOf(model, facts, opt, by) {
    const option = Number.isInteger(opt) ? facts.options?.[opt] : null;
    const base = { tripId: model.trip.id, key: facts.key, prior: facts.prior ?? null };
    if (!option) return { target: { ...base, to: facts.point }, way: null };
    if (!by) return { target: { ...base, opt, to: facts.point }, way: { title: facts.title, where: [option.word, option.line, wayFacts(option)].filter(Boolean).join('   '), byName: false, away: awayOf(facts.point), limit: R.limitValue } };
    const start = startOfWay(model, facts, opt);
    return {
      // The list may be up before the phone has a reading, with Walk on it: the walk is held to the rule at the ask.
      target: { ...base, opt, mode: by, maxM: by === 'walk' ? START_RULE.walkMaxM : undefined, to: start.to ? { lat: start.to.lat, lng: start.to.lng } : null },
      way: { title: start.name, head: S[by], where: [S[by], option.word, option.line].filter(Boolean).join('   '), byName: false, away: start.away?.words ?? '', limit: by === 'walk' ? R.limitPlain : R.limitDrive },
    };
  }

  // Why a way has no route, and where that is switched on: for the Option page.
  function whyOf(facts, opt) {
    const option = facts?.options?.[opt];
    // A ride (taxi, car, ride hail) has no route by design: its facts are the page.
    if (option?.kind === 'private') return { route: '', how: '' };
    // So has a walk planned for a stop that is itself a journey (waysOf): no switch would route it.
    if (option?.kind === 'walk' && facts.point && facts.journey === true) return { route: '', how: '' };
    if (!option || !(option.kind === 'walk' ? facts.point : option.board)) return { route: option?.kind === 'walk' ? WORDS.noPlace : WORDS.noBoarding, how: '' };
    return offWhy();
  }

  // What needs both switches is forgotten when one goes off; the rides of a park need neither.
  function forget() {
    route.drop();
    transit.drop();
    starts.drop();
    position.stream(false);
    map = null;
  }
  const drop = () => { forget(); parking.drop(); };

  return {
    /** What the navigation needs to know of the stop or route on screen (nav.js, ctx.routable and ctx.route). */
    context(top, facts) {
      if (top.view === 'detail') return { here: inForce() && Boolean(facts?.point), routable: walkTo(facts), transitable: rideTo(facts), options: facts?.options?.length ?? 0, routeOpts: waysOf(facts), startOpts: startsOf(facts), findOpts: findsOf(facts), park: Boolean(facts?.park) };
      // The list of a park stop with no planned way holds the walk its tap led to before (walk).
      if (top.view === 'options') return { routeOpts: waysOf(facts), startOpts: startsOf(facts), findOpts: findsOf(facts), here: inForce() && Boolean(facts?.point), park: Boolean(facts?.park), walk: Boolean(facts?.park) && !facts?.options?.length && walkTo(facts) };
      if (top.view === 'rides' || top.view === 'ride') return parking.context(top);
      if (top.view === 'transit') {
        const held = transit.current();
        const rows = held.journey ? journeyRows(held.journey, measure.hasGlyph).rows.length : 0;
        return { transit: { state: held.state, askable: held.askable, steps: held.journey?.steps.length ?? 0, pages: Math.max(1, Math.ceil(rows / TRANSIT_LIMITS.rows)) } };
      }
      if (top.view === 'option') return { why: whyOf(facts, top.opt) };
      if (top.view !== 'route') return {};
      const shown = route.current();
      return { route: { state: shown.state, pages: shown.pages, page: top.page ?? 0, open: stepsPageOf(shown.prog), askable: shown.askable } };
    },
    /** For settle of nav.js: the rows that may be routed to, and the ways of each stop that has any. */
    settleContext(model) {
      const stops = model.rows.filter((row) => row.options?.length);
      return {
        ...parking.settleContext(model),
        routeKeys: inForce() ? model.rows.filter((row) => row.point && row.walkable !== false).map((row) => row.key) : [],
        optionCounts: Object.fromEntries(stops.map((row) => [row.key, row.options.length])),
        routeOpts: Object.fromEntries(stops.map((row) => [row.key, waysOf(row)])),
        startOpts: Object.fromEntries(stops.map((row) => [row.key, startsOf(row)])), wayOn: inForce(),
        transitKeys: inForce() ? model.rows.filter((row) => row.point).map((row) => row.key) : [],
        lostStarts: inForce() ? stops.filter((row) => row.point).flatMap((row) => startsOf(row).filter((opt) => startOfWay(model, row, opt).state === 'unfound').map((opt) => `${row.key}|${opt}`)) : [],
      };
    },
    /**
     * The Route page of the stop in `view.facts`, or of its way `view.opt`; for a frame on the start
     * of a way (`view.frame`, nav.js) its Start page or the route to the start; for a transit frame
     * the journey by public transport to the stop; for a rides frame the rides of its park, and for
     * a route frame that names a ride the route to that ride. Drawing sends nothing.
     */
    screen(model, view, look) {
      const frame = view.frame ?? {};
      if (frame.view === 'rides' || frame.view === 'ride') return parking.screen(model, view, look);
      if (frame.view === 'transit') {
        transit.open({ tripId: model.trip.id, key: view.facts.key, to: view.facts.point, prior: view.facts.prior ?? null });
        const held = transit.current();
        // The plan's own way to the stop: the one the frame was opened from, else the recommended one.
        const plan = view.facts.options?.[frame.opt ?? 0] ?? null;
        return transitScreen(model, { ...view, step: frame.step, over: frame.over, away: view.facts.where ? '' : awayOf(view.facts.point), plan, transit: { ...held, busy: busyOf(held.againAt), phone: blind() } }, measure, look);
      }
      if (frame.view === 'start') {
        const start = startOfWay(model, view.facts, view.opt);
        starts.open(start.target);
        // Not found: the journey by public transport to the stop itself is offered in place of another find.
        return startScreen(model, { ...view, start: { ...start, journey: inForce() && Boolean(view.facts.point) } }, measure, look);
      }
      const { target, way } = (frame.ride === undefined ? null : parking.route(model, view.facts, frame.ride)) ?? targetOf(model, view.facts, view.opt, frame.way);
      route.open(target);
      const shown = route.current();
      const up = Boolean(shown.route);
      // The name the service found heads the route, when the font can draw it whole.
      return routeScreen(model, { ...view, way: way ?? undefined, route: {
        ...shown, busy: busyOf(shown.againAt), phone: blind(), asOf: shown.stale ? clockOf(shown.progAt, deviceZone) : '', map: up && !mapOff ? mapFor(shown) : null, mapOff,
      } }, measure, look);
    },
    /**
     * After every draw: the stream of the Route page runs while that page is up, and only then.
     * @param {object} top      the top frame of the stack
     * @param {boolean} closed  the system took the glasses page away
     * @param {string|null} tripId  the trip on screen, null when none is
     */
    attend(top, closed, tripId) {
      if (tripId) { route.keepTrip(tripId); transit.keepTrip(tripId); }
      if (closed || top.view !== 'transit' || !inForce()) transit.leave();
      // A start not found gave way to its journey in this draw (settle of nav.js): the find of the tap has no page.
      if (closed || top.view !== 'start') starts.leave();
      const up = !closed && top.view === 'route' && inForce();
      if (!up) route.leave();
      // The Start page says how far off the start lies: one reading is asked for, as a Stop page does.
      // So does the Rides page with Location on, for the distance to each ride; that reading is sent nowhere.
      if (!closed && ((top.view === 'start' && inForce()) || (top.view === 'rides' && settings()?.location === true))) position.ask();
      parking.attend(top, closed, tripId);
      position.stream(up && STREAM_STATES.includes(route.current().state), L.stream);
    },
    /** The plugin came back to the front: the stream of the Route page is started anew (the draw that follows stops it when it should not run). */
    enter() { position.restart(); },
    /** The tap on the Route page, or on Walk or Drive of a Start page: the one place a route request starts. */
    ask: () => (inForce() ? route.ask() : Promise.resolve(false)),
    /** The tap on the Transit page: the one place a journey by public transport is asked for. */
    transit: () => (inForce() ? transit.ask() : Promise.resolve(false)),
    /** The tap that opens a Start page whose place the plan knows: a find that sends no position. */
    find: () => (inForce() ? starts.find() : Promise.resolve(false)),
    /** The tap on a Rides page that has no list: the rides are asked for again. No position goes with it, so no switch is needed. */
    rides: () => parking.load(),
    /** The tap on a Start page (Find, Retry): a find that may look round the wearer. */
    seek: () => (inForce() ? starts.find({ wide: true }) : Promise.resolve(false)),
    /** A request for a reading ended, or the stream gave one: a page that said it had none is judged again, on the phone alone. */
    fix(kept) { if (kept) { route.update(); route.rejudge(); transit.rejudge(); starts.rejudge(); } },
    /** The tick of the plugin: a stream that fell silent is asked once, then started anew. */
    tick() { position.watchdog(L.watchdogAskMs, L.watchdogRestartMs); },
    /** The glasses page closed, or the link went: forget the route and the rides, and stop the stream. */
    drop,
    /** A setting changed: with Directions or Location off everything is forgotten; Rail set again tries the map again. */
    settings(name) {
      if (!inForce()) forget();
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
