// The walking route of a stop, in three looks. Pure.
//   The state page: the look of a Stop page (stop-look.js) with the state in large words where the
//     time of the stop stands (Ready, Asking, Too far, Offline and so on), the stop and how far off
//     it lies in a straight line, and before every request what it would send and to whom. Those
//     rows keep their label words in both modes: no mark can say Sends or Map data. A refusal says
//     what it was under its word: Busy with the limit reached and the time to ask again (when the
//     function says them), Failed with Service, No answer, and in the seconds after a request,
//     when no tap asks, Retry, After 15 s where the footer would say Retry.
//   Route: the arrow of the coming manoeuvre with its word and distance, the map outline, and how
//     far and how long is left. At the limit of four pictures: logo, status, arrow, map.
//   Steps: every step as a row in columns, eight a page, the row being walked marked.
// A route to the boarding point of a planned way (view.way, from app-route.js) is headed by the
// name of that point, the name the service found once a route is up, with the facts of the way
// where the distance to the stop would stand; they stay on the page in every state.
// A page that reads No position or Weak signal while the phone page is out of sight and no reading
// is held (route.phone, from app-route.js) says where one comes from: Phone, Open Even app.
// Labelled facts only. A street name the font cannot draw is left out by the model, never shown as
// question marks. Every text is fitted here, and the box that takes the input always holds the
// same number of lines, so the firmware never scrolls it.
import { fitter } from './text-fit.js';
import { WORDS, ICON } from './words.js';
import { arrowOps, mapOps, ARROW, MAP } from './art-route.js';
import { placeOf } from './day-pages.js';
import { STEPS_A_PAGE } from './route.js';
import { ROUTE_WORDS as R } from '../../js/lib/hud-route.js';
import { routeView, stepRows } from '../../js/lib/hud-route-progress.js';
import { SLACK, COLOR, RANK, spaced, column, text, image, page, header, foot, pageWords, isDrawn } from './layout.js';
import { GRID, DOTS_GRID, VALUE_ROOM, whatRoom, whatStack, topWords, ruleBox, tableBoxes, heroImage } from './stop-look.js';
import { titleLines } from './stop-rows.js';

const ARROW_AT = Object.freeze({ x: 4, y: 34, w: ARROW.w, h: ARROW.h });
const TURN = Object.freeze({ x: 146, y: 60, w: 132, h: 54, alone: { x: 16, w: 262 } });
const MAP_AT = Object.freeze({ x: 284, y: 30, w: MAP.w, h: MAP.h });
const PAIRS = Object.freeze({ labels: { x: 16, y: 176, w: 64, h: 81 }, values: { x: 84, y: 176, w: 484, h: 81 }, lines: 3 });
const STEPS = Object.freeze({ y: 30, h: 216, mark: { x: 4, w: 24 }, number: { x: 29, w: 40 }, word: { x: 72, w: 112 }, distance: { x: 188, w: 70 }, name: { x: 262, w: 310 } });

// The large word of each state the state page can show.
const STATE_WORDS = Object.freeze({
  ready: R.ready, asking: R.asking, arrived: R.arrived, here: R.here, far: R.far, 'no-position': R.noPosition, weak: R.weak, offline: R.offline,
  none: R.none, busy: R.busy, setup: R.setup, failed: R.failed, unfound: R.unfound,
});
// Before a request: what it sends, to whom, and whose map data the route comes from.
const SENDS = Object.freeze([{ label: R.sends, value: R.sendsValue }, { label: R.to, value: R.toValue }, { label: R.mapData, value: R.mapValue }]);
const QUIET = new Set(['asking', 'here', 'far', 'arrived']);
// The states a tap asks again in: the footer says Retry, or the page says how long to wait for it.
const RETRY = new Set(['busy', 'failed', 'offline', 'no-position', 'weak', 'none', 'setup', 'unfound']);

// The states that want a reading: out of sight the page says where one comes from.
const NO_FIX = new Set(['no-position', 'weak']);

const padded = (lines, count) => column(Array.from({ length: count }, (unused, i) => lines[i] ?? ''));

// Up to three labelled rows in two columns; the values take the input and always hold three lines.
function pairBoxes(t, pairs, frames) {
  const rows = pairs.slice(0, frames.lines);
  return [
    text(6, 'labels', frames.labels, padded(rows.map((pair) => t.fit(pair.label, frames.labels.w - 4)), frames.lines), { color: COLOR.label }),
    text(7, 'values', frames.values, padded(rows.map((pair) => t.fit(spaced(t, pair.value), frames.values.w - SLACK)), frames.lines), { color: COLOR.bright, capture: true }),
  ];
}

// The facts under the state word, four at most. Before a request: how far off a planned way lies
// (so a walk of minutes that is hours from here is seen before it is asked for) and what the
// request sends. After a refusal: what it was and what the wearer can do about it.
function stateRows(view, sends) {
  const { route, way } = view;
  const away = way?.away ? [{ label: R.away, value: way.away }] : [];
  const wait = RETRY.has(route.state) && route.askable === false ? [{ label: R.retry, value: R.retryAfter }] : [];
  if (route.state === 'ready' || route.state === 'asking') return [...away, ...sends];
  if (route.state === 'far') return [...away, { label: R.limit, value: way ? way.limit ?? R.limitValue : R.limitPlain }];
  if (route.state === 'busy') return [{ label: R.limit, value: route.busy?.limit ?? '' }, { label: R.again, value: route.busy?.again ?? '' }, ...wait].filter((pair) => pair.value);
  if (route.state === 'failed') return [{ label: R.service, value: R.noAnswer }, ...wait];
  const phone = route.phone === true && NO_FIX.has(route.state) ? [{ label: WORDS.phone, value: WORDS.openEven }] : [];
  return [...phone, ...wait];
}

const stopTitle = (t, view) => t.one(view.way?.title ?? view.facts.title) || WORDS.stop;
// A route to a planned way closes to the ways, one step back, and so does one opened from a list
// (the walk of a park stop, the route to a ride); any other to the day page under it.
const backWords = (model, view) => (!view.way && view.frame?.list !== true && placeOf(model, view.under).home ? WORDS.toHome : WORDS.back);

// The state page: nothing has been asked yet, an answer is on its way, or there is no route to show.
// One frame for every state: seven boxes and three pictures drawn, eight boxes in text alone.
function stateScreen(t, model, view, look) {
  const { facts, route } = view;
  const drawn = isDrawn(look);
  const word = STATE_WORDS[route.state] ?? R.failed;
  const room = whatRoom(drawn);
  const title = titleLines(t, stopTitle(t, view), room).lines;
  const where = t.fit(view.way ? spaced(t, view.way.where) : t.one(facts.where), room);
  const sends = view.way?.byName ? [{ label: R.sends, value: R.sendsBoard }, ...SENDS.slice(1)] : SENDS;
  const rows = stateRows(view, sends).map((pair) => ({ label: pair.label, words: t.fit(spaced(t, pair.value), VALUE_ROOM) }));
  const top = header(t, model, look, [R.route, model.day.dateLine, model.day.dayOf]);
  const bottom = foot(t, [[QUIET.has(route.state) || route.askable === false ? '' : route.state === 'ready' ? WORDS.tapAsk : WORDS.tapRetry, RANK.keep], [backWords(model, view), RANK.keep]]);
  if (!drawn) {
    const containers = [...top.boxes, ...topWords([word, ''], [...title, where]), ruleBox(rows.length > 0), ...tableBoxes(rows, DOTS_GRID.edge), bottom];
    return page('route', containers, [], { pages: 1, page: 0 });
  }
  const what = whatStack(title, '', where, { withPlace: false });
  const containers = [...top.boxes, ...what.boxes, ruleBox(rows.length > 0), ...tableBoxes(rows, GRID.edge), bottom];
  // The state word is sent first; no state greys it.
  const hero = heroImage({ text: word, form: 'word', mark: facts.mark, line: what.line, face: look?.face === true });
  return page('route', containers, [hero, ...top.images], { pages: 1, page: 0 });
}

// The footer of a page of a route: the swipe turns the pages, the tap goes on (or asks again when
// off the route) and is left out where it does nothing: on the last page, and off the route in the
// seconds after a request, when another may not be made yet.
function routeFoot(t, model, view, at, pages) {
  const tap = view.route.state === 'off' ? (view.route.askable === false ? '' : WORDS.tapAsk) : at < pages - 1 ? WORDS.tapNext : '';
  // A route that starts elsewhere than where the phone is says so; the page count gives way first.
  const from = view.route?.from?.kind === 'last' ? R.fromLast : view.route?.from?.kind === 'prior' ? R.fromBefore : '';
  return foot(t, [[WORDS.swipeSteps, RANK.keep], [tap, RANK.keep], [backWords(model, view), RANK.keep], [from, RANK.relative], [pageWords(at, pages), RANK.page]]);
}

// Route: the arrow, its word and distance, the map, and what is left.
function turnScreen(t, model, view, look, pages) {
  const { facts, route } = view;
  const drawn = isDrawn(look);
  const words = routeView(route.route, route.prog, { stale: route.stale, asOf: route.asOf, where: view.way ? '' : facts.where });
  const turn = drawn ? TURN : { ...TURN, ...TURN.alone };
  // A route to where a journey starts names its way (Walk, Drive) before the name of the start.
  const top = header(t, model, look, [R.route, ...(view.way?.head ? [view.way.head] : []), stopTitle(t, view)], { withPips: false });
  const containers = [
    ...top.boxes,
    text(3, 'turn', { x: turn.x, y: turn.y, w: turn.w, h: turn.h }, padded([words.word, words.turn], 2), { color: COLOR.bright }),
    ...pairBoxes(t, words.pairs, PAIRS),
    routeFoot(t, model, view, 0, pages),
  ];
  const map = route.map ?? { prog: route.prog, fix: null };
  const images = drawn ? [
    ...top.images, image(15, 'arrow', ARROW_AT, arrowOps(words.kind)),
    ...(route.mapOff ? [] : [image(16, 'map', MAP_AT, mapOps(route.route, map.prog, map.fix, MAP))]),
  ] : [];
  return page('route', containers, images, { pages, page: 0 });
}

// Steps: one row a step in five columns, eight rows a page.
function stepsScreen(t, model, view, look, pages, at) {
  const { facts, route } = view;
  const all = stepRows(route.route, route.prog);
  const rows = all.slice((at - 1) * STEPS_A_PAGE, at * STEPS_A_PAGE);
  const top = header(t, model, look, [`${R.steps} ${all.length}`, stopTitle(t, view)], { withPips: false });
  const col = (id, name, place, cells, more = {}) => text(id, name, { x: place.x, y: STEPS.y, w: place.w, h: STEPS.h }, padded(cells, STEPS_A_PAGE), more);
  const containers = [
    ...top.boxes,
    col(3, 'focus', STEPS.mark, rows.map((row) => (row.here ? ICON.focus : '')), { color: COLOR.bright }),
    col(4, 'number', STEPS.number, rows.map((row) => String(row.n)), { color: COLOR.label }),
    col(5, 'word', STEPS.word, rows.map((row) => row.word), { color: COLOR.bright, capture: true }),
    col(6, 'distance', STEPS.distance, rows.map((row) => row.distance), { color: COLOR.bright }),
    col(7, 'name', STEPS.name, rows.map((row) => t.words(t.one(row.name), STEPS.name.w - SLACK)), { color: COLOR.plain }),
    routeFoot(t, model, view, at, pages),
  ];
  return page('route', containers, top.images, { pages, page: at });
}

/** The page of a route that holds the step being walked (the first Steps page without one). */
export const stepsPageOf = (prog) => 1 + Math.floor((prog?.step ?? 0) / STEPS_A_PAGE);

/**
 * The walking route of one stop.
 * @param {object} model  a HudModel in state 'ready'
 * @param {{ facts: object, page?: number, under?: number|null, route: object, way?: { title: string, where: string, byName: boolean } }} view
 *   facts from stopFacts for the stop; page: the page of the route frame; under: the page of the
 *   day view under it; route: { state, pages, route, prog, stale, asOf, map: { prog, fix }|null, mapOff }
 *   as app-route.js hands it (route and prog are those of js/lib/hud-route.js, null without a route);
 *   route.busy: { limit, again }|null, what a busy function said; way.away: how far off the way lies
 *   in words, way.limit: the longest straight line it is asked for
 * @returns {object} a page spec; `pages` and `page` say where the frame stands
 */
export function routeScreen(model, view, measure, look) {
  const t = fitter(measure);
  const { route } = view;
  if (!route.route || !route.prog || (route.state !== 'up' && route.state !== 'off')) return stateScreen(t, model, view, look);
  const pages = 1 + Math.ceil(route.route.steps.length / STEPS_A_PAGE);
  const at = Math.min(Math.max(Number.isInteger(view.page) ? view.page : 0, 0), pages - 1);
  return at === 0 ? turnScreen(t, model, view, look, pages) : stepsScreen(t, model, view, look, pages, at);
}
