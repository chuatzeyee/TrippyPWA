// The rides of a theme park stop (js/lib/hud-park.js), in three looks. Pure.
//   Rides: a list like Days and Trips (screen-lists.js), eight rows a page, in the order of the
//     answer: the shortest queue first. The header says how many rides, Open or Closed, and the
//     name of the park. A row is the name of the ride and its queue ("15 min") or the word of its
//     state (Down, Closed; nothing where the feed says neither). With Location on and a reading
//     held, a third column says the straight line from the phone to the ride ("120 m"); without a
//     reading there is no such column. The tap opens the ride in focus: its Route page, or with a
//     switch off its facts. A list whose figures are three minutes old says from when (As of).
//   The state page: the look of a Stop page (stop-look.js) with the state in large words (Asking,
//     No rides, Offline, Failed, Not set up). While it asks, the page says what the request holds
//     and who answers it: the name and the place of the stop, to Trippy, the times those of
//     ThemeParks.wiki. No position is in it, so nothing is asked of the wearer first. A page with no
//     list offers Retry, and in the seconds after a request Retry, After 15 s, as a Route page does.
//   Ride: one ride with Location or Directions off, where it has no Route page: its queue in large
//     words, its name, and which switch is off and where it is switched on. Nothing is sent.
// Labelled facts only; every text is fitted here. A name the font cannot draw whole is the plain
// word Ride (the model's rule, hud-park.js), never a row of question marks.
import { fitter } from './text-fit.js';
import { WORDS } from './words.js';
import { LIST, startFocus } from './list-focus.js';
import { listPage } from './screen-lists.js';
import { RIDES_RETRY } from './rides.js';
import { ROUTE_WORDS as R } from '../../js/lib/hud-route.js';
import { PARK_WORDS as P, parkName } from '../../js/lib/hud-park.js';
import { RANK, page, header, foot, isDrawn } from './layout.js';
import { GRID, DOTS_GRID, VALUE_ROOM, whatRoom, whatStack, topWords, ruleBox, tableBoxes, heroImage } from './stop-look.js';
import { titleLines } from './stop-rows.js';

// The columns with the distance and without it: the name has what the others leave.
const AWAY = Object.freeze([{ x: LIST.first, w: 371 }, { x: 404, w: 84 }, { x: 492, w: 80 }]);
const BARE = Object.freeze([{ x: LIST.first, w: 455 }, { x: 488, w: 84 }]);
// The header: the count under the page word, Open or Closed, then the name of the park (cut last).
const HEAD = Object.freeze([0, 100, 172]);
const STATE_WORDS = Object.freeze({ asking: R.asking, none: P.none, offline: R.offline, failed: R.failed, setup: R.setup });
// What the request holds, to whom it goes and whose times come back.
const SENT = Object.freeze([{ label: P.sends, value: P.sendsValue }, { label: P.to, value: P.toValue }, { label: P.times, value: P.source }]);

const tableOf = (t, pairs) => pairs.map((pair) => ({ label: pair.label, words: t.fit(t.one(pair.value ?? ''), VALUE_ROOM) })).filter((row) => row.words).slice(0, GRID.lines);

// A page in the look of a Stop page: a large word, a title of the plan or the feed, labelled rows.
function stopLook(t, model, look, name, { word, head, title, mark, rows, hints, more = {} }) {
  const drawn = isDrawn(look);
  const lines = titleLines(t, t.one(title) || WORDS.stop, whatRoom(drawn)).lines;
  const top = header(t, model, look, head, { withPips: false });
  const bottom = foot(t, hints);
  if (!drawn) return page(name, [...top.boxes, ...topWords([word, ''], lines), ruleBox(rows.length > 0), ...tableBoxes(rows, DOTS_GRID.edge), bottom], [], more);
  const what = whatStack(lines, '', '', { withPlace: false });
  const hero = heroImage({ text: word, form: 'word', mark, line: what.line, face: look?.face === true });
  return page(name, [...top.boxes, ...what.boxes, ruleBox(rows.length > 0), ...tableBoxes(rows, GRID.edge), bottom], [hero, ...top.images], more);
}

function stateScreen(t, model, view, look) {
  const { facts, rides } = view;
  const again = RIDES_RETRY.includes(rides.state);
  const wait = again && rides.askable === false ? [{ label: R.retry, value: R.retryAfter }] : [];
  const pairs = rides.state === 'asking' ? SENT : rides.state === 'failed' ? [{ label: R.service, value: R.noAnswer }, ...wait] : wait;
  return stopLook(t, model, look, 'rides', {
    word: STATE_WORDS[rides.state] ?? R.failed, head: [P.rides, facts.title], title: facts.title, mark: facts.mark, rows: tableOf(t, pairs),
    hints: [[again && rides.askable !== false ? WORDS.tapRetry : '', RANK.keep], [WORDS.back, RANK.keep]], more: { picks: [], focus: 0 },
  });
}

/**
 * The rides of the park of one stop.
 * @param {object} model  a HudModel in state 'ready'
 * @param {{ facts: object, focus?: number, rides: object }} view
 *   facts from stopFacts for the stop; rides: { state, park, open, rows, routed, stale, asOf, askable }
 *   as app-park.js hands it (rows from rideRows of hud-park.js; routed: a tap on a row opens a Route
 *   page; asOf: the clock time the figures are from, said once they are stale)
 * @returns {object} a page spec; picks are the ids of the rides, focus the one a tap opens
 */
export function ridesScreen(model, view, measure, look) {
  const t = fitter(measure);
  const { facts, rides } = view;
  if (rides.state !== 'up' || !rides.park) return stateScreen(t, model, view, look);
  const rows = rides.rows ?? [];
  const columns = rows.some((row) => row.away) ? AWAY : BARE;
  return listPage(t, 'rides', model, look, {
    title: [`${P.rides} ${rows.length}`, rides.open ? P.open : P.closed, parkName(rides.park.name, measure.hasGlyph, t.one(facts.title))], head: HEAD, columns, withPips: false,
    rows: rows.map((row) => [t.one(row.name), row.queue, row.away].slice(0, columns.length)),
    picks: rows.map((row) => row.id), focus: startFocus(view.focus),
    tapOf: () => (rides.routed === true ? WORDS.tapRoute : WORDS.tapOpen),
    said: rides.stale === true && rides.asOf ? `${R.asOf} ${rides.asOf}` : '',
  });
}

/**
 * One ride as facts, where it has no Route page because a switch is off.
 * @param {object} model  a HudModel in state 'ready'
 * @param {{ facts: object, ride: { name: string, queue: string, why: { route: string, how: string } } }} view
 *   ride: its name and its queue in words, and which switch is off and where it is switched on (app-route.js)
 */
export function rideScreen(model, view, measure, look) {
  const t = fitter(measure);
  const { facts, ride } = view;
  return stopLook(t, model, look, 'ride', {
    word: ride.queue || P.ride, head: [P.ride, facts.title], title: ride.name, mark: facts.mark,
    rows: tableOf(t, [{ label: WORDS.routeLabel, value: ride.why?.route }, { label: WORDS.switchLabel, value: ride.why?.how }]),
    hints: [[WORDS.back, RANK.keep]],
  });
}
