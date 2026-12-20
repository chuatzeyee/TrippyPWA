// Where a planned journey starts, and how to get there: the Start page of a way that names its
// boarding point or its pick-up (js/lib/hud-start.js), in the look of a Stop page (stop-look.js).
// Pure. The name of the start heads the page in every state, with the facts of the way under it.
//   Found, two or three ways to reach it: how far off it lies in large figures (the word Start
//     without a reading), and under the rule the ways as a short list with a focus mark, drawn as
//     the other lists are (list-focus.js): Walk, Transit, Drive. The tap asks for the route by the
//     way in focus, and the footer says that this sends the position.
//   Found, one way: that way and the distance as facts; the tap asks for its route.
//   Not yet looked for (the plan gives no place to look round): the tap finds round the wearer, and
//     the footer says that this sends the position.
//   Finding, or not found, or a switch that is off: the state in large words, where the way leads
//     and, for a switch, where it is switched on. Nothing is sent with a switch off. The facts of
//     the way stay on the page in every state, so a start that is not on the map still reads as
//     the plan has it. Busy says the limit reached and the time to ask again when the function
//     says them; Failed says Service, No answer. Both offer Retry, as does Not found (that find
//     looks round the wearer); within 15 seconds of a find the page says Retry, After 15 s and
//     the tap does nothing.
//     No position while the phone page is out of sight and no reading is held (start.phone) says
//     where one comes from: Phone, Open Even app. Where the footer says Sends position and the tap
//     would go by the last good reading, not a fresh one (start.last), it says Sends last position.
//   Too far to look (the wearer is more than 50 km from the stop and the plan gives no place): how
//     far off the stop lies in large figures, the facts of the way, and no tap.
//   Transit in the list opens the journey by public transport to the stop itself (screen-transit.js).
// Labelled facts only; every text is fitted here.
import { fitter } from './text-fit.js';
import { WORDS, ICON } from './words.js';
import { HUD_WORDS as H } from '../../js/lib/hud-rows.js';
import { START_WORDS as S } from '../../js/lib/hud-start.js';
import { ROUTE_WORDS as R } from '../../js/lib/hud-route.js';
import { GAP, LINE, SLACK, COLOR, RANK, column, text, page, header, foot, isDrawn } from './layout.js';
import { GRID, DOTS_GRID, VALUE_ROOM, whatRoom, whatStack, topWords, ruleBox, tableBoxes, heroImage } from './stop-look.js';
import { titleLines } from './stop-rows.js';

const STATE_WORDS = Object.freeze({ asking: S.finding, idle: S.start, unfound: S.unfound, failed: S.failed, offline: S.offline, busy: S.busy, setup: S.setup, 'no-position': S.noPosition });
const LIST_W = 200;
const lines = (rows) => column(Array.from({ length: GRID.lines }, (unused, i) => rows[i] ?? ''));

// The ways as a list: the focus line over the column, as list-focus.js draws its lists.
function wayBoxes(ways, focus, edge) {
  const words = ways.map((way) => S[way]);
  const first = edge + 25;
  return [
    text(3, 'focus', { x: edge, y: GRID.facts, w: LIST_W, h: GRID.lines * LINE }, lines(words.map((word, i) => (i === focus ? `${ICON.focus} ${word}` : ''))), { color: COLOR.bright }),
    text(7, 'ways', { x: first, y: GRID.facts, w: LIST_W - 25, h: GRID.lines * LINE }, lines(words.map((word, i) => (i === focus ? '' : word))), { color: COLOR.label, capture: true }),
  ];
}

/**
 * The Start page of one way.
 * @param {object} model  a HudModel in state 'ready'
 * @param {{ facts: object, opt: number, focus?: number, start: object }} view
 *   start: { name, state, ways, away, why, retry, wait, busy } from app-route.js (busy: { limit, again }|null): state is found, asking, idle,
 *   unfound, failed, offline, busy, setup, no-position, far or off (a switch is off: why says which); wait: a tap finds again, but not yet;
 *   ways: the ways offered, [] unless found; away: { distance, words }|null; retry: a tap finds again now; again: it will once a wait is over
 * @returns {object} a page spec; picks are the ways (or 'find'), focus the one a tap opens
 */
export function startScreen(model, view, measure, look) {
  const t = fitter(measure);
  const drawn = isDrawn(look);
  const { facts, start } = view;
  const option = facts.options[view.opt] ?? facts.options[0];
  const room = whatRoom(drawn);
  const found = start.state === 'found';
  const listed = found && start.ways.length > 1;
  const focus = listed ? Math.min(Math.max(Number.isInteger(view.focus) ? view.focus : 0, 0), start.ways.length - 1) : 0;
  const far = start.state === 'far';
  const word = found || far ? start.away?.distance || S.start : start.state === 'off' ? t.one(option.word) : STATE_WORDS[start.state] ?? S.failed;
  const title = titleLines(t, start.name, room).lines;
  // The facts of the way on one line; the cost gives way first, never half of it.
  const planned = (parts) => parts.map(t.one).filter(Boolean).join(GAP);
  const whole = planned([option.word, option.line, option.duration, option.cost]);
  const where = t.fit(t.width(whole) <= room ? whole : planned([option.word, option.line, option.duration]), room);
  const pairs = found ? [[S.way, S[start.ways[0]]], [S.away, start.away?.words], [H.to, option.to]]
      : start.state === 'busy' ? [[R.limit, start.busy?.limit], [R.again, start.busy?.again], [H.to, option.to]]
        : start.state === 'failed' ? [[R.service, R.noAnswer], [H.to, option.to]]
          : far ? [[S.away, start.away?.words], [H.to, option.to]]
            : [[WORDS.phone, start.phone === true && start.state === 'no-position' ? WORDS.openEven : ''], [H.to, option.to], [WORDS.routeLabel, start.why?.route], [WORDS.switchLabel, start.why?.how]];
  // No start of that name: the tap opens the journey to the stop itself (from here, else from the stop before), where the stop has a place.
  const lost = start.state === 'unfound' && start.journey === true;
  const waits = start.wait === true && !found && !lost ? [[R.retry, R.retryAfter]] : [];
  const rows = listed ? [] : [...pairs, ...waits].map(([label, value]) => ({ label, words: t.fit(t.one(value ?? ''), VALUE_ROOM) })).filter((row) => row.words);
  // The tap stays the find while a wait runs (start.again), so it works the moment the wait is over; the footer offers it only when it finds now.
  const picks = found ? start.ways : lost ? ['transit'] : start.retry || start.again ? ['find'] : [];
  const tap = !picks.length ? '' : picks[focus] === 'find' ? (!start.retry ? '' : start.state === 'idle' ? WORDS.tapFind : WORDS.tapRetry) : picks[focus] === 'transit' ? (lost ? WORDS.tapTransit : WORDS.tapOpen) : WORDS.tapRoute;
  const top = header(t, model, look, [S.start, facts.title], { withPips: false });
  const bottom = foot(t, [[listed ? WORDS.swipeMove : '', RANK.keep], [tap, RANK.keep], [WORDS.back, RANK.keep], [(found && start.ways.some((way) => way !== 'transit')) || (picks[0] === 'find' && start.retry === true && start.sends === true) ? (start.last === true ? WORDS.sendsLast : WORDS.sendsPosition) : '', RANK.page]]);
  const edge = drawn ? GRID.edge : DOTS_GRID.edge;
  const under = listed ? wayBoxes(start.ways, focus, drawn ? GRID.gutter : DOTS_GRID.edge) : tableBoxes(rows, edge);
  const more = { picks, focus };
  if (!drawn) return page('start', [...top.boxes, ...topWords([word, ''], [...title, where]), ruleBox(listed || rows.length > 0), ...under, bottom], [], more);
  const what = whatStack(title, '', where, { withPlace: false });
  const hero = heroImage({ text: word, form: 'word', mark: facts.mark, line: what.line, face: look?.face === true });
  return page('start', [...top.boxes, ...what.boxes, ruleBox(listed || rows.length > 0), ...under, bottom], [hero, ...top.images], more);
}
