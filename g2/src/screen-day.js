// The day view: the rail of one day. Now is the day view of today: rows that have passed stand
// first and dim, the next stop is boxed with its countdown on a second line. Any other day is one
// plain group with nothing passed and nothing boxed. Pure: model in, page spec out.
// The rail is a picture in drawn mode (three images with the pips) and a text mark at the start of
// each line in dots mode, where the page has no image at all.
import { fitter } from './text-fit.js';
import { WORDS, MARKS } from './words.js';
import { RAIL, railOps, band } from './art.js';
import { GAP, LINE, SLACK, COLOR, RANK, column, text, image, page, head, clock, foot, pips, isDrawn } from './layout.js';

const LINES = 8;
const TOP = 30;
const TIMES = Object.freeze({ x: 4, w: 56 });
const NAMES = Object.freeze({ drawn: { x: 116, w: 456 }, dots: { x: 66, w: 506 } });
// The box of the next row starts 4 px above its line. When an open row stands right above it the
// box starts 2 px below the line top instead: the edge then runs in the clear band between the
// tails of that row's letters and the heads of the next row's, and reads as a box, not an underline.
const BOX = Object.freeze({ x: 0, w: 576, bottom: 57, up: 4, tight: -2, border: 2, borderColor: 12, radius: 8 });
// The least room worth starting a fact in.
const FACT_MIN = 48;

// Today: the rows that have passed, then the open ones, each in the order of the day.
function groups(model) {
  const rows = model.rows.map((row, rowIndex) => ({ row, rowIndex }));
  if (!model.day?.isToday) return { passed: [], open: rows };
  return { passed: rows.filter((entry) => entry.row.passed), open: rows.filter((entry) => !entry.row.passed) };
}

// Eight lines: the earliest passed rows give way first (one stays), then the last open rows, never
// the next row. `more` says rows were left out at the end.
function trimmed({ passed, open }, nextIndex) {
  const cost = (entry) => (entry.rowIndex === nextIndex ? 2 : 1);
  const used = (a, b) => [...a, ...b].reduce((sum, entry) => sum + cost(entry), 0);
  let kept = passed;
  while (used(kept, open) > LINES && kept.length > 1) kept = kept.slice(1);
  let rest = open;
  let more = false;
  while (used(kept, rest) > LINES) {
    const at = rest.findLastIndex((entry) => entry.rowIndex !== nextIndex);
    if (at < 0) break;
    rest = rest.filter((unused, i) => i !== at);
    more = true;
  }
  return { passed: kept, open: rest, more, left: open.length - rest.length };
}

// The words of a row: the title and the facts that fit. The next row keeps the facts left over for
// its second line; any other row shows the start of its first fact when not even that fits whole.
function rowWords(t, row, room, isNext) {
  const facts = row.facts.map(t.one).filter(Boolean);
  let line = t.words(t.one(row.title) || WORDS.stop, room);
  let used = 0;
  while (used < facts.length && t.width(`${line}${GAP}${facts[used]}`) <= room) {
    line = `${line}${GAP}${facts[used]}`;
    used += 1;
  }
  if (!isNext && used === 0 && facts.length && room - t.width(`${line}${GAP}`) >= FACT_MIN) line = t.fit(`${line}${GAP}${facts[0]}`, room);
  return { line, rest: facts.slice(used) };
}

function linesOf(t, model, entries, room, state) {
  return entries.flatMap(({ row, rowIndex }) => {
    const isNext = rowIndex === model.nextIndex;
    const { line, rest } = rowWords(t, row, room, isNext);
    const first = { time: t.one(row.time), words: line, state: isNext ? 'next' : state, mark: row.mark, node: true };
    if (!isNext) return [first];
    const second = t.fit([t.one(model.countdown), ...rest].filter(Boolean).join(GAP), room);
    return [first, { time: '', words: second, state: 'next', mark: row.mark, node: false }];
  });
}

// In dots mode a line starts with the mark of its row; the second line of the next row is moved in
// by spaces as wide as the mark (the font is proportional, so the spaces are counted by pixels).
function marked(t, lines) {
  const indent = ' '.repeat(Math.max(1, Math.round(t.width(`${MARKS.later} `) / t.width(' '))));
  return lines.map((line) => (line.node ? `${MARKS[line.state]} ${line.words}` : `${indent}${line.words}`));
}

function railImages(passed, open, more) {
  const lines = [...passed, ...open];
  if (!lines.length) return [];
  const drop = passed.length && open.length ? RAIL.gap : 0;
  const nodes = lines.map((line, i) => ({ ...line, y: i * RAIL.pitch + RAIL.middle + (i >= passed.length ? drop : 0) })).filter((line) => line.node)
    .map(({ y, state, mark }) => ({ y, state, mark }));
  const ops = railOps(nodes, { more });
  const half = (id, name, top) => ({ ...image(id, name, { x: RAIL.x, y: RAIL.y + top, w: RAIL.w, h: RAIL.half }, band(ops, top, RAIL.half)) });
  return [half(11, 'railA', 0), half(12, 'railB', RAIL.half)].filter((part) => part.ops.length);
}

function groupBoxes(t, drawn, ids, names, y, lines, color, capture) {
  if (!lines.length) return [];
  const frame = drawn ? NAMES.drawn : NAMES.dots;
  const h = lines.length * LINE;
  return [
    text(ids[0], names[0], { x: TIMES.x, y, w: TIMES.w, h }, column(lines.map((line) => line.time)), { color }),
    text(ids[1], names[1], { x: frame.x, y, w: frame.w, h }, column(drawn ? lines.map((line) => line.words) : marked(t, lines)), { color, capture }),
  ];
}

function nextBox(lineTop, tight) {
  const up = tight ? BOX.tight : BOX.up;
  return text(7, 'box', { x: BOX.x, y: lineTop - up, w: BOX.w, h: BOX.bottom + up }, ' ', { border: BOX.border, borderColor: BOX.borderColor, radius: BOX.radius });
}

function doubleTap(model) {
  if (model.day.isHome) return WORDS.exit;
  return model.trip.phase === 'live' ? WORDS.toToday : WORDS.back;
}

/**
 * @param {object} model  a HudModel in state 'ready'
 * @param {{ syncing?: boolean, synced?: string }} view
 * @param {object} measure
 * @param {{ rail: 'drawn'|'dots', dim: boolean }} look
 */
export function dayScreen(model, view, measure, look) {
  const t = fitter(measure);
  const drawn = isDrawn(look);
  const names = drawn ? NAMES.drawn : NAMES.dots;
  const room = names.w - SLACK - (drawn ? 0 : Math.ceil(t.width(`${MARKS.later} `)));
  const kept = trimmed(groups(model), model.nextIndex);
  const passed = linesOf(t, model, kept.passed, room, 'passed');
  const open = linesOf(t, model, kept.open, room, 'later');
  const today = passed.length > 0 || model.nextIndex >= 0;
  const yOpen = TOP + passed.length * LINE + (passed.length && open.length ? RAIL.gap : 0);
  const nextAt = open.findIndex((line) => line.state === 'next');
  const headBox = head(t, [model.day.stateWord, model.day.dateLine, model.day.dayOf]);
  const empty = passed.length + open.length === 0;
  const containers = [
    headBox,
    clock(t, model),
    ...groupBoxes(t, drawn, [3, 4], ['ptimes', 'pnames'], TOP, passed, look?.dim === false ? COLOR.bright : COLOR.dim, open.length === 0),
    ...groupBoxes(t, drawn, [5, 6], ['atimes', 'anames'], yOpen, open, today ? COLOR.bright : COLOR.plain, true),
    ...(empty ? [text(6, 'anames', { x: TIMES.x, y: TOP, w: 568, h: LINE }, `${WORDS.stops}${GAP}${WORDS.none}`, { color: COLOR.plain, capture: true })] : []),
    ...(nextAt >= 0 ? [nextBox(yOpen + LINE * nextAt, nextAt > 0)] : []),
    // Rows left out at the end are counted in the footer (the Stops list holds them all).
    foot(t, view, model, [[WORDS.tapMenu, RANK.hint], [doubleTap(model), RANK.double], [kept.left ? `${WORDS.more} ${kept.left}` : '', RANK.extra], [model.trip.title, RANK.trip, true]]),
  ];
  const images = drawn ? [...pips(headBox, model, look), ...railImages(passed, open, kept.more)] : [];
  return page('day', containers, images);
}
