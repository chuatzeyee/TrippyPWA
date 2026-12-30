// The planned ways to a stop (js/lib/hud-options.js), in two pages. Pure. Trip data alone: neither
// page needs Location, and neither sends anything.
//   Options: the ways as a list like Days and Trips (screen-lists.js), one row a way in four
//     columns: the mode, its line and where it is boarded, how long and what it costs. The recommended way is the first
//     row, so it has no mark. The tap opens the way in focus: Route when it may be routed to.
//     With Directions and Location on, a stop that has a place lists one row before them, Transit
//     From here: the journey by public transport from where the wearer is to the stop itself
//     (screen-transit.js). It is no way of the plan, so the count of the header leaves it out.
//     The list still opens with the focus on the recommended way, one row under it, so the taps a
//     wearer has learnt lead where they led.
//     A stop at a theme park (facts.park) lists one row before all of them, Rides Queue times: the
//     rides of the park with their queues (screen-rides.js). Such a stop has this list also with no
//     planned way, and then the walk its tap led to before stands in it as Walk From here (view.walk),
//     with the focus on it; with neither a walk nor a journey the list is the one row Rides.
//   Option: one way that has no route to show, in the look of a Stop page (stop-look.js): the mode
//     in large words, the stop it leads to, its line, time and cost under that, and under the rule
//     where it starts and ends and why there is no route (a switch that is off, with where to
//     switch it on, or a way that names no boarding point). A ride (taxi, car, ride hail) never
//     has a route: its page is its facts, with Pick up when the plan names where.
// Labelled facts only; every text is fitted here.
import { fitter } from './text-fit.js';
import { WORDS } from './words.js';
import { LIST, startFocus } from './list-focus.js';
import { listPage } from './screen-lists.js';
import { HUD_WORDS as H } from '../../js/lib/hud-rows.js';
import { TRANSIT_WORDS as T } from '../../js/lib/hud-transit.js';
import { PARK_WORDS as P } from '../../js/lib/hud-park.js';
import { GAP, SLACK, RANK, page, header, foot, isDrawn } from './layout.js';
import { GRID, DOTS_GRID, VALUE_ROOM, whatRoom, whatStack, topWords, ruleBox, tableBoxes, heroImage } from './stop-look.js';
import { titleLines } from './stop-rows.js';

const COLUMNS = Object.freeze([{ x: LIST.first, w: 80 }, { x: 113, w: 225 }, { x: 342, w: 84 }, { x: 430, w: 142 }]);
// A cost is shown whole or as its first figure whole ("¥13,000+" for "¥13,000-16,000"), never cut
// in the middle of a number; a cost with no range that does not fit is fitted as any text.
function costOf(t, cost, room) {
  const whole = t.one(cost);
  if (t.width(whole) <= room) return whole;
  const first = whole.match(/^(\D{0,4}\d[\d.,]*)\s*(?:-|to\b)/i)?.[1];
  return first && t.width(`${first}+`) <= room ? `${first}+` : t.fit(whole, room);
}
// The line of a row: the service and where it is boarded ("12 from Mill Lane"), or what there is.
// Where the two do not fit the column together the service stands alone, never half a place name.
function lineOf(t, option, room) {
  const from = option.from ? `${H.from.toLowerCase()} ${t.one(option.from)}` : '';
  const whole = [t.one(option.line), from].filter(Boolean).join(' ');
  return t.width(whole) <= room || !option.line ? t.fit(whole || t.one(option.to), room) : t.fit(t.one(option.line), room);
}

/** The words under the title of a way: how long and what it costs. */
export const wayFacts = (option) => [option.duration, option.cost].filter(Boolean).join(GAP);

/**
 * The ways to one stop as a list.
 * @param {object} model  a HudModel in state 'ready'
 * @param {{ facts: object, focus?: number, routeOpts?: number[] }} view  facts from stopFacts for
 *   the stop; routeOpts: the ways that may be routed to, startOpts: the ways that open a Start page
 *   (app-route.js); here: the row From here is listed; park: the row Rides is; walk: the row Walk
 *   is. picks: 'rides', 'here' and 'walk' for those rows, then the number of each way.
 */
export function optionsScreen(model, view, measure, look) {
  const t = fitter(measure);
  const options = view.facts?.options ?? [];
  const cell = (words, col) => t.fit(t.one(words), COLUMNS[col].w - SLACK);
  // The rows that are no way of the plan, by what a tap on each opens.
  const lead = [['rides', view.park === true, P.rides, P.queueTimes, WORDS.tapRides], ['here', view.here === true, T.transit, T.fromHere, WORDS.tapTransit], ['walk', view.walk === true, P.walk, P.fromHere, WORDS.tapRoute]].filter((row) => row[1]);
  return listPage(t, 'options', model, look, {
    title: [`${WORDS.options} ${options.length}`, view.facts?.title ?? ''], columns: COLUMNS, withPips: false,
    rows: [...lead.map((row) => [cell(row[2], 0), cell(row[3], 1), '', '']), ...options.map((option) => [cell(option.word, 0), lineOf(t, option, COLUMNS[1].w - SLACK), cell(option.duration, 2), costOf(t, option.cost, COLUMNS[3].w - SLACK)])],
    // It opens on the recommended way; with no way, on the last of these rows (what the tap on the stop led to before the list).
    picks: [...lead.map((row) => row[0]), ...options.map((unused, i) => i)], focus: startFocus(view.focus, options.length ? lead.length : lead.length - 1),
    tapOf: (pick) => (lead.find((row) => row[0] === pick)?.[4] ?? (view.startOpts?.includes(pick) ? WORDS.tapStart : view.routeOpts?.includes(pick) ? WORDS.tapRoute : WORDS.tapOpen)),
  });
}

/**
 * One way to a stop, as facts.
 * @param {object} model  a HudModel in state 'ready'
 * @param {{ facts: object, opt: number, why?: { route: string, how: string } }} view
 *   opt: the number of the way; why: why it has no route and where that is switched on (app-route.js)
 */
export function optionScreen(model, view, measure, look) {
  const t = fitter(measure);
  const drawn = isDrawn(look);
  const { facts } = view;
  const option = facts.options[view.opt] ?? facts.options[0];
  const room = whatRoom(drawn);
  const word = t.one(option.word);
  const title = titleLines(t, facts.title, room).lines;
  const where = t.fit([option.line, option.duration, option.cost].map(t.one).filter(Boolean).join(GAP), room);
  // A ride starts where the plan says it picks up; any other way where it is boarded.
  const rows = [[option.kind === 'private' ? WORDS.pickUp : H.from, option.from], [H.to, option.to], [WORDS.routeLabel, view.why?.route], [WORDS.switchLabel, view.why?.how]]
    .map(([label, value]) => ({ label, words: t.fit(t.one(value ?? ''), VALUE_ROOM) })).filter((row) => row.words);
  const top = header(t, model, look, [WORDS.option, facts.title], { withPips: false });
  const bottom = foot(t, [[WORDS.back, RANK.keep]]);
  if (!drawn) {
    return page('option', [...top.boxes, ...topWords([word, ''], [...title, where]), ruleBox(rows.length > 0), ...tableBoxes(rows, DOTS_GRID.edge), bottom], []);
  }
  const what = whatStack(title, '', where, { withPlace: false });
  const hero = heroImage({ text: word, form: 'word', mark: facts.mark, line: what.line, face: look?.face === true });
  return page('option', [...top.boxes, ...what.boxes, ruleBox(rows.length > 0), ...tableBoxes(rows, GRID.edge), bottom], [hero, ...top.images]);
}
