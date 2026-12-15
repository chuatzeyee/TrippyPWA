// The select mode of a day page: the same rows on the same lines, one of them selected. A text
// container has one brightness, so the page is two pairs of columns in the same two frames: a low
// pair (times, names) that holds every row but the selected one, and a bright pair that holds the
// selected row alone. Each is always eight lines in a box of eight, and the selected line is blank
// in the low pair, so nothing is drawn twice and a move of the selection changes words only: no
// rebuild and no picture. Pure: model in, page spec out.
// After the last row stands one more line, the Menu, in the time column so it never reads as a
// stop. On a full last page it comes up only while it is selected (the first row gives way).
// The next stop has no box here (a box would read as a second cursor); its ring on the rail and
// its countdown line still tell it. The rail is the rail of the page, one step quieter, and never
// changes with the selection. The rows start 6 px lower on a page with passed and open rows, so
// the open rows stand where the plain page has them.
import { fitter } from './text-fit.js';
import { WORDS, ICON } from './words.js';
import { RAIL, railOps, band } from './art.js';
import { placeOf, DAY_LINES } from './day-pages.js';
import { TOP, TIMES, NAMES, linesOf, groupsOf, markedLine, namesRoom } from './day-lines.js';
import { MENU_KEY, selectOrder, selectKey, selectWindow } from './select-rows.js';
import { rangePart } from './screen-day.js';
import { LINE, SLACK, COLOR, RANK, column, text, image, page, header, foot, pageWords, isDrawn } from './layout.js';

// ponytail: the two pairs lie over each other, as the focus line of a list does (list-focus.js).
// The simulator draws both; no glasses have shown it yet. Should the firmware clear the frame of a
// container, set `overlap` to false: the names are then cut into a box before, the selected row
// and a box after (no two overlap), every move is a rebuild, and the time of the selected row
// stays at the low level.
// ponytail: brightness is the one cue of the selection, as the owner asked. Should the lowest and
// the brightest level prove too close on glasses (above all with "Dim passed rows" off, where the
// others stand at level 2), set `cursor` to true: the focus mark of the lists then stands at the
// right edge of the selected row in a narrow box of its own (the eighth text of the page). Its
// cost: the names give it 28 px, so a line near full reads a fact shorter than on the plain page,
// and a move is five upgrades.
export const SELECT = Object.freeze({ overlap: true, cursor: false });
export const CURSOR = Object.freeze({ w: 24, gap: 4 });

// The fact after the hints: which end of the day the selected stop is. The Menu row is no stop.
function endWord(order, key, menuShown) {
  const stops = order.length - 1;
  const at = order.indexOf(key);
  if (key === MENU_KEY) return '';
  // A full page shows its Menu row only once the selection is on it: the last stop says it is there.
  if (at === stops - 1 && !menuShown) return WORDS.menuBelow;
  return stops === 1 ? WORDS.oneStop : at === 0 ? WORDS.firstStop : at === stops - 1 ? WORDS.lastStop : '';
}

function railImages(rowLines, shift, more) {
  const nodes = rowLines.map((line, i) => ({ ...line, y: i * RAIL.pitch + RAIL.middle + shift })).filter((line) => line.node).map(({ y, state, mark }) => ({ y, state, mark }));
  if (!nodes.length) return [];
  const ops = railOps(nodes, { more, quiet: true });
  const half = (id, name, top) => image(id, name, { x: RAIL.x, y: RAIL.y + top, w: RAIL.w, h: RAIL.half }, band(ops, top, RAIL.half));
  return [half(11, 'railA', 0), half(12, 'railB', RAIL.half)].filter((part) => part.ops.length);
}

// The fallback without overlap: one low column of times, and the names in up to three boxes.
function apartBoxes(lines, key, frame, y, low, timeOf, wordsOf) {
  const from = lines.findIndex((line) => line?.key === key);
  const to = lines.findLastIndex((line) => line?.key === key) + 1;
  const named = (line) => (line?.menu ? WORDS.menu : wordsOf(line));
  const part = (id, name, a, b, color, capture) => (b > a ? [text(id, name, { x: frame.x, y: y + a * LINE, w: frame.w, h: (b - a) * LINE }, column(lines.slice(a, b).map(named)), { color, capture })] : []);
  return [
    text(3, 'dtimes', { x: TIMES.x, y, w: TIMES.w, h: lines.length * LINE }, column(lines.map((line) => (line?.menu ? '' : timeOf(line)))), { color: low }),
    ...part(4, 'dnames', 0, from, low, false), ...part(6, 'snames', from, to, COLOR.bright, true), ...part(5, 'anames', to, lines.length, low, false),
  ];
}

/**
 * @param {object} model  a HudModel in state 'ready'
 * @param {{ key?: string, page?: number|null }} view  key: the selected row, or the Menu
 *   (select-rows.js); page: the page of the day the selection was entered on
 * @param {object} measure
 * @param {{ rail: 'drawn'|'dots', dim: boolean }} look  dim off: the other rows stand one level up
 * @param {boolean} [overlap]  see SELECT
 * @param {boolean} [cursor]  see SELECT
 * @returns {object} a page spec; `key` is the row the selection stands on, `picks` the keys it
 *   walks, `home` whether the day page under it is Home
 */
export function selectScreen(model, view, measure, look, overlap = SELECT.overlap, cursor = SELECT.cursor) {
  const t = fitter(measure);
  const drawn = isDrawn(look);
  const full = drawn ? NAMES.drawn : NAMES.dots;
  const taken = cursor ? CURSOR.w + CURSOR.gap : 0;
  const frame = { x: full.x, w: full.w - taken };
  const room = namesRoom(t, drawn, SLACK) - taken;
  const order = selectOrder(model);
  const key = selectKey(model, view.key);
  const win = selectWindow(model, key);
  const shown = groupsOf(model, win.rows);
  const rowLines = [...linesOf(t, model, shown.passed, room, 'passed'), ...linesOf(t, model, shown.open, room, 'later')];
  // The shift is the page's, not the window's: it stays when a row gives way to the Menu.
  const whole = groupsOf(model, win.page);
  const shift = whole.passed.length && whole.open.length ? RAIL.gap : 0;
  // One blank line sets the Menu apart when there is room for it.
  const menuAt = win.menu ? Math.min(rowLines.length + (rowLines.length ? 1 : 0), DAY_LINES - 1) : -1;
  const lines = Array.from({ length: DAY_LINES }, (unused, i) => (i === menuAt ? { key: MENU_KEY, menu: true } : rowLines[i] ?? null));
  const wordsOf = (line) => (!line || line.menu ? '' : drawn ? line.words : markedLine(t, line));
  const timeOf = (line) => (!line ? '' : line.menu ? WORDS.menu : line.time);
  const pick = (lit, of) => column(lines.map((line) => (line && (line.key === key) === lit ? of(line) : '')));
  const y = TOP + shift;
  const h = DAY_LINES * LINE;
  // "Dim passed rows" off says level 1 cannot be read: the rows then stand at the label level.
  const low = look?.dim === false ? COLOR.label : COLOR.dim;
  const head = [WORDS.select, model.day.dateLine, model.day.dayOf];
  const top = header(t, model, look, [...head, rangePart(t, model, look, head)]);
  const body = overlap ? [
    text(3, 'dtimes', { x: TIMES.x, y, w: TIMES.w, h }, pick(false, timeOf), { color: low }),
    text(4, 'dnames', { x: frame.x, y, w: frame.w, h }, pick(false, wordsOf), { color: low, capture: true }),
    text(5, 'stimes', { x: TIMES.x, y, w: TIMES.w, h }, pick(true, timeOf), { color: COLOR.bright }),
    text(6, 'snames', { x: frame.x, y, w: frame.w, h }, pick(true, wordsOf), { color: COLOR.bright }),
  ] : apartBoxes(lines, key, frame, y, low, timeOf, wordsOf);
  // The mark stands on the first line of the selected row (the next stop has two).
  const first = lines.findIndex((line) => line?.key === key);
  const mark = cursor ? [text(7, 'cursor', { x: full.x + full.w - CURSOR.w, y, w: CURSOR.w, h }, column(lines.map((line, i) => (i === first ? ICON.focus : ''))), { color: COLOR.bright })] : [];
  // Menu below is the one way a full page tells of its Menu row: the page words give way before it.
  const end = endWord(order, key, win.menu);
  const hints = foot(t, [[WORDS.swipeMove, RANK.keep], [WORDS.tapOpen, RANK.keep], [WORDS.back, RANK.keep], [WORDS.holdMenu, RANK.hint], [end, end === WORDS.menuBelow ? RANK.relative : RANK.end], [pageWords(win.at, win.count), RANK.page]]);
  const images = drawn ? [...top.images, ...railImages(rowLines, shift, win.at < win.count - 1)] : [];
  return page('select', [...top.boxes, ...body, ...mark, hints], images, { pages: win.count, page: win.at, key, picks: order, home: placeOf(model, view.page).home });
}
