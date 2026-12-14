// The day view: the rail of one page of one day. Home is the now window of today: rows that have
// passed stand first and dim, the next stop is boxed with its countdown on a second line (and, with
// Location on and a fix, how far off it lies). Any other
// day is one plain group with nothing passed and nothing boxed. A day longer than the screen is
// cut into pages (day-pages.js), and a swipe turns them, then moves to the day beside it.
// Pure: model in, page spec out.
// The rail is a picture in drawn mode (two images; with the logo and the status picture of the
// header the page holds four, the most a page may) and a text mark at the start of each line in
// dots mode, where the page has no image at all.
// The names column takes the input. It is exactly as high as its lines and every line is fitted
// by pixels, so the firmware never scrolls it and every swipe arrives.
import { HUD_WORDS as H } from '../../js/lib/hud-rows.js';
import { fitter } from './text-fit.js';
import { WORDS, MARKS } from './words.js';
import { RAIL, railOps, band } from './art.js';
import { placeOf } from './day-pages.js';
import { GAP, LINE, SLACK, COLOR, RANK, column, text, image, page, header, headFits, foot, pageWords, isDrawn } from './layout.js';

const TOP = 30;
const TIMES = Object.freeze({ x: 4, w: 56 });
const NAMES = Object.freeze({ drawn: { x: 116, w: 456 }, dots: { x: 66, w: 506 } });
// The box of the next row starts 4 px above its line. When an open row stands right above it the
// box starts 2 px below the line top instead: the edge then runs in the clear band between the
// tails of that row's letters and the heads of the next row's, and reads as a box, not an underline.
const BOX = Object.freeze({ x: 0, w: 576, bottom: 57, up: 4, tight: -2, border: 2, borderColor: 12, radius: 8 });
// The least room worth starting a fact in.
const FACT_MIN = 48;

// The rows of the page: on today the ones that have passed, then the open ones, each in the order
// of the day; on any other day one open group.
function groups(model, rowIndexes) {
  const rows = rowIndexes.map((rowIndex) => ({ row: model.rows[rowIndex], rowIndex }));
  if (!model.day?.isToday) return { passed: [], open: rows };
  return { passed: rows.filter((entry) => entry.row.passed), open: rows.filter((entry) => !entry.row.passed) };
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
    const second = t.fit([t.one(model.countdown), t.one(row.where), ...rest].filter(Boolean).join(GAP), room);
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

// The swipe hint stands first on every day page a swipe can move, the ends of the trip too (one
// way still moves there); only a trip of one day and one page says "One day" in its place. An end
// is named as a fact on the page that is one, whether or not anyone has swiped into it. The header
// says it as well ("Day 1 of 5"), so the mark gives way before the trip name and the relative word.
function footParts(t, model, place) {
  const first = !model.day.prevDate && place.at === 0;
  const last = !model.day.nextDate && place.at === place.count - 1;
  const end = first ? WORDS.firstDay : last ? WORDS.lastDay : '';
  return [
    [first && last ? WORDS.oneDay : WORDS.swipeDays, RANK.keep],
    [WORDS.tapMenu, RANK.keep],
    [place.home ? WORDS.exit : WORDS.toHome, RANK.keep],
    [first && last ? '' : end, RANK.end],
    [pageWords(place.at, place.count), RANK.page],
    // Home of a trip that is not under way: how far off its day is, which the header no longer says.
    [place.home && model.trip.phase !== 'live' ? model.day.stateWord : '', RANK.relative],
    // Sync has no words here: the mark beside the clock says it.
    [t.one(model.trip.title), RANK.trip, true],
  ];
}

// The typical range of the day ("-9° to -3°") as a fourth part of the header, two spaces after
// the day number. It is decided once for the trip and the look, so it never comes and goes from
// day to day: the line is tried with the widest day number of the trip and the widest range of
// its days, and the range is shown on every day that has one only when that line stands whole.
// A range is never cut. In practice it has room where the header has no pips (a trip of one day,
// or of fourteen and more) in drawn mode; the menu card and the Days list say it on every trip.
function rangePart(t, model, look, parts) {
  const own = t.one(model.day.weather?.range ?? '');
  if (!own) return '';
  const widest = (list) => list.reduce((best, words) => (t.width(words) > t.width(best) ? words : best), '');
  const count = model.day.dayCount;
  const dayOf = widest(Array.from({ length: count }, (unused, i) => `${H.day} ${i + 1} ${H.of} ${count}`));
  const range = widest([own, ...model.days.map((day) => t.one(day.weather))]);
  return headFits(t, model, look, [parts[0], parts[1], dayOf, range]) && headFits(t, model, look, [...parts, own]) ? own : '';
}

/**
 * @param {object} model  a HudModel in state 'ready'
 * @param {{ page?: number|null }} view  page: which page of the day (see placeOf
 *   in day-pages.js); none is the opening page
 * @param {object} measure
 * @param {{ rail: 'drawn'|'dots', dim: boolean }} look
 * @returns {object} a page spec; `pages`, `page` and `home` say where the page stands in the day
 *   and whether it is Home
 */
export function dayScreen(model, view, measure, look) {
  const t = fitter(measure);
  const drawn = isDrawn(look);
  const names = drawn ? NAMES.drawn : NAMES.dots;
  const room = names.w - SLACK - (drawn ? 0 : Math.ceil(t.width(`${MARKS.later} `)));
  const place = placeOf(model, view.page);
  const kept = groups(model, place.rows);
  const passed = linesOf(t, model, kept.passed, room, 'passed');
  const open = linesOf(t, model, kept.open, room, 'later');
  const yOpen = TOP + passed.length * LINE + (passed.length && open.length ? RAIL.gap : 0);
  const nextAt = open.findIndex((line) => line.state === 'next');
  const head = [place.home ? H.home : model.day.stateWord, model.day.dateLine, model.day.dayOf];
  const top = header(t, model, look, [...head, rangePart(t, model, look, head)]);
  const empty = passed.length + open.length === 0;
  const containers = [
    ...top.boxes,
    ...groupBoxes(t, drawn, [3, 4], ['ptimes', 'pnames'], TOP, passed, look?.dim === false ? COLOR.bright : COLOR.dim, open.length === 0),
    ...groupBoxes(t, drawn, [5, 6], ['atimes', 'anames'], yOpen, open, model.day.isToday ? COLOR.bright : COLOR.plain, true),
    ...(empty ? [text(6, 'anames', { x: TIMES.x, y: TOP, w: 568, h: LINE }, `${WORDS.stops}${GAP}${WORDS.none}`, { color: COLOR.plain, capture: true })] : []),
    ...(nextAt >= 0 ? [nextBox(yOpen + LINE * nextAt, nextAt > 0)] : []),
    foot(t, footParts(t, model, place)),
  ];
  // The rail runs on in dots when the day goes on with another page.
  const images = drawn ? [...top.images, ...railImages(passed, open, place.at < place.count - 1)] : [];
  return page('day', containers, images, { pages: place.count, page: place.at, home: place.home });
}
