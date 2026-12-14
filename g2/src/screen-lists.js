// The screens that are a list: the menu of a day view (with a card of the day beside it), the stops
// of the day, the days of the trip and the trips. All four are drawn by the plugin in one layout
// (list-focus.js): columns of eight lines, each column a text of its own so the cells line up, and
// a focus mark the plugin moves on a swipe. `picks[i]` is what row i stands for, and `focus` the
// row a tap opens. Pure.
// Each header starts with the name of the page, and each footer has the same three hints: swipe
// Move, tap Open, double tap Back; a list longer than eight rows says its page after them. The
// tap hint is left out only while the row in focus cannot be opened (a trip not stored, offline).
import { menuFor } from '../../js/lib/hud-model.js';
import { HUD_WORDS as H } from '../../js/lib/hud-rows.js';
import { fitter } from './text-fit.js';
import { WORDS } from './words.js';
import { placeOf } from './day-pages.js';
import { LIST, listLines, startFocus } from './list-focus.js';
import { CARD_ICONS, cardIconOps } from './art-card.js';
import { COLOR, LINE, RANK, SLACK, column, spaced, text, image, page, header, foot, pageWords, isDrawn } from './layout.js';

// The columns of each list, as x and width. The first starts 25 px after the focus mark at x 4.
const COLUMNS = Object.freeze({
  trips: [{ x: LIST.first, w: 301 }, { x: 336, w: 84 }, { x: 424, w: 148 }],   // the widest the name column gets
  days: [{ x: LIST.first, w: 75 }, { x: 110, w: 124 }, { x: 240, w: 332 }],
  stops: [{ x: LIST.first, w: 75 }, { x: 110, w: 380 }, { x: 496, w: 76 }],
  menu: [{ x: LIST.first, w: 205 }],
});
// Days with the typical range of a day in a column of its own, between the date and the title.
// The column is as wide as the widest range of the list, so no range is ever cut; the title has
// what is left. A range wider than `max` (none is: the widest Fahrenheit one is 130 px) gets no column.
const DAYS_RANGE = Object.freeze({ lead: { x: LIST.first, w: 70 }, date: { x: 103, w: 120 }, x: 226, gap: 4, max: 140, end: 572 });
function daysColumns(t, ranges) {
  const widest = Math.max(0, ...ranges.map((range) => t.width(range)));
  const w = Math.ceil(widest) + SLACK;
  if (!widest || w > DAYS_RANGE.max) return null;
  const x = DAYS_RANGE.x + w + DAYS_RANGE.gap;
  return [DAYS_RANGE.lead, DAYS_RANGE.date, { x: DAYS_RANGE.x, w }, { x, w: DAYS_RANGE.end - x }];
}

// The card of the menu. Drawn: a column of icons (art-card.js) and the values right beside it,
// which so have 58 px more room than beside the words. The icons are two pictures of three lines
// each, since a picture is at most 144 px high; with the logo and the status picture of the header
// that is four, the most a page may hold. Without pictures (Rail set to Dots, or after a picture
// failed) the card keeps its column of words, as every page then has words for its pictures.
const CARD = Object.freeze({
  frame: { x: 244, y: 34, w: 330, h: 200 }, labels: { x: 258, y: 46, w: 84, h: 162 }, values: { x: 346, y: 46, w: 220, h: 162 }, lines: 6,
  icons: { x: 258, y: 46, w: CARD_ICONS.w, half: 3 }, beside: { x: 288, y: 46, w: 278, h: 162 },
});

// The icon column as pictures: one for each half of the card that has an icon.
function cardIcons(labels) {
  const { x, y, w, half } = CARD.icons;
  const h = half * LINE;
  const part = (id, name, from) => image(id, name, { x, y: y + from * LINE, w, h }, cardIconOps(labels.slice(from, from + half)));
  return [part(11, 'cardIconsA', 0), part(12, 'cardIconsB', half)].filter((entry) => entry.ops.length);
}

// The columns of Trips: the name column narrowed to the widest name (in steps, so a small change of
// a name does not move the columns), the date and the state following it at their own widths.
const NAME = Object.freeze({ min: 141, step: 20, gap: 6 });
function tripColumns(t, rows) {
  const [name, date, state] = COLUMNS.trips;
  const need = Math.max(0, ...rows.map((row) => t.width(row[0]))) + SLACK + NAME.gap;
  const w = Math.min(name.w, Math.max(NAME.min, NAME.min + Math.ceil((need - NAME.min) / NAME.step) * NAME.step));
  const shift = name.w - w;
  return [{ ...name, w }, { ...date, x: date.x - shift }, { ...state, x: state.x - shift, w: state.w + shift }];
}

// The page word of a list, then the day the list belongs to.
const dayHead = (model, word) => [word, model.day.dateLine, model.day.dayOf];

// A list page: the header, the focus line, the columns and the footer. A list with no row reads
// None in its first line (the header says which list; the first column still takes the input).
function listPage(t, name, model, look, { title, columns, rows, picks, focus, facts = [], withPips = true, extra = [], pictures = [], span = 1, closed = [] }) {
  const top = header(t, model, look, title, { withPips });
  const made = listLines(t, { columns, rows, focus, none: WORDS.none, span });
  const frame = (col) => ({ x: col.x, y: LIST.y, w: col.w, h: LIST.h });
  // The same three hints on every list, and they stay: the facts give way, the counts first.
  const hints = [
    [WORDS.swipeMove, RANK.keep], [closed.includes(picks[made.focus]) ? '' : WORDS.tapOpen, RANK.keep], [WORDS.back, RANK.keep],
    [pageWords(made.page, made.pages), RANK.page], ...facts.map((fact) => [fact, RANK.extra]),
  ];
  const containers = [
    ...top.boxes,
    text(3, 'focus', { x: LIST.markX, y: LIST.y, w: made.focusWidth, h: LIST.h }, made.focusLines, { color: COLOR.bright }),
    ...columns.map((col, c) => text(4 + c, `col${c}`, frame(col), made.columns[c], { color: COLOR.label, capture: c === 0 })),
    ...extra,
    foot(t, hints),
  ];
  return page(name, containers, [...top.images, ...pictures], { picks, focus: made.focus });
}

/**
 * The menu of a day page beside a card of the day (the model's summary): an icon for each fact,
 * or its label in words on a page without pictures. Never both.
 * Its first item is the one shortcut: the next stop on Home, Home on any other page.
 * @param {{ page?: number|null, focus?: number }} view  page: the page of the day under the menu
 * picks: the ids of the menu items.
 */
export function menuScreen(model, view, measure, look) {
  const t = fitter(measure);
  const menu = menuFor(model, placeOf(model, view.page).home);
  const pairs = model.summary.slice(0, CARD.lines);
  const drawn = isDrawn(look);
  const labels = pairs.map(([label]) => t.one(label));
  const values = drawn ? CARD.beside : CARD.values;
  const card = [
    text(6, 'card', CARD.frame, ' ', { border: 1, borderColor: 8, radius: 10 }),
    ...(drawn ? [] : [text(7, 'cardLabels', CARD.labels, column(labels.map((label) => t.fit(label, CARD.labels.w - 4))), { color: COLOR.label })]),
    text(8, 'cardValues', values, column(pairs.map(([, value]) => t.fit(spaced(t, value), values.w - 8))), { color: COLOR.bright }),
  ];
  return listPage(t, 'menu', model, look, {
    title: dayHead(model, WORDS.menu), columns: COLUMNS.menu, extra: card, pictures: drawn ? cardIcons(labels) : [],
    rows: menu.map((entry) => [t.one(entry.label)]), picks: menu.map((entry) => entry.id), focus: startFocus(view.focus),
  });
}

/**
 * The rows of the day on screen, the open ones first, in three columns: the time, the title with
 * its first fact, and on today where the row stands (Next for the next one, Earlier for a row that
 * has passed). picks: the row keys.
 */
export function stopsScreen(model, view, measure, look) {
  const t = fitter(measure);
  const entries = model.list.map((entry) => ({ row: model.rows[entry.rowIndex], rowIndex: entry.rowIndex })).filter((entry) => entry.row);
  const today = model.day.isToday;
  const state = ({ row, rowIndex }) => (!today ? '' : rowIndex === model.nextIndex ? H.next : row.passed ? WORDS.earlier : '');
  return listPage(t, 'stops', model, look, {
    title: dayHead(model, `${WORDS.stops} ${entries.length}`), columns: COLUMNS.stops,
    rows: entries.map((entry) => [t.one(entry.row.time), [t.one(entry.row.title) || WORDS.stop, t.one(entry.row.facts[0])].filter(Boolean).join(', '), state(entry)]),
    picks: entries.map((entry) => entry.row.key), focus: startFocus(view.focus), span: 2,
    facts: [today ? `${WORDS.ahead} ${model.ahead}` : '', today && model.earlier ? `${WORDS.earlier} ${model.earlier}` : ''],
  });
}

/**
 * The days of the trip in plain order, in three columns: "Day 3" (or "Today"), the date and the
 * title of the day; four when a listed day has a typical range ("-9° to -3°"), which stands
 * before the title. A day with no estimate leaves its cell empty. It opens on the day on screen.
 * picks: the dates.
 */
export function daysScreen(model, view, measure, look) {
  const t = fitter(measure);
  const ranges = model.days.map((day) => t.one(day.weather));
  const four = daysColumns(t, ranges);
  return listPage(t, 'days', model, look, {
    title: [`${WORDS.days} ${model.day.dayCount}`, model.trip.title], columns: four ?? COLUMNS.days, withPips: false,
    rows: model.days.map((day, i) => [t.one(day.lead), t.one(day.dateLine), ...(four ? [ranges[i]] : []), t.one(day.title)]),
    picks: model.days.map((day) => day.date), focus: startFocus(view.focus, model.days.findIndex((day) => day.date === model.day.date)),
  });
}

/**
 * The trips of the account in three columns: the title, the first day and where the trip stands
 * (its day, how far off it is, when it ended, or Not stored). The trip on screen is the first row.
 * The name column is as wide as the widest name of the list needs (301 px at most), so short names
 * do not stand far from their dates; it is one width for every page of the list.
 * @param {object} model  any HudModel (the trips do not come from it; a fixed state works too)
 * @param {{ trips: Array<{ id: string, title: string, start: string, state: string, openable?: boolean }>, focus?: number }} view
 *   trips from tripRows (js/lib/hud-trips.js). picks: the trip ids.
 */
export function tripsScreen(model, view, measure, look) {
  const t = fitter(measure);
  const trips = Array.isArray(view.trips) ? view.trips : [];
  // The header names the trip on screen.
  const shown = trips.find((trip) => trip.shown)?.title ?? model.trip?.title ?? '';
  const rows = trips.map((trip) => [t.one(trip.title), t.one(trip.start), t.one(trip.state)]);
  return listPage(t, 'trips', model, look, {
    title: [`${WORDS.trips} ${trips.length}`, shown], columns: tripColumns(t, rows), withPips: false, rows,
    picks: trips.map((trip) => trip.id), focus: startFocus(view.focus),
    closed: trips.filter((trip) => trip.openable === false).map((trip) => trip.id),
  });
}
