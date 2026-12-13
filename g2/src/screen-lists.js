// The screens that are a native list: the menu of a day view (with a card of the day beside it),
// the stops of the day, the days of the trip and the trips. The firmware draws the list, moves the
// focus and reports a tap with the index of the item; `picks[i]` is what item i stands for.
// Every item is fitted here to the pixels and bytes the firmware shows whole. Pure.
// A list uses no swipe of its own: the firmware takes it to move the focus. Each header starts
// with the name of the page, and each footer reads Swipe Move, Tap Open, Double tap Back.
import { menuFor } from '../../js/lib/hud-model.js';
import { fitter } from './text-fit.js';
import { WORDS } from './words.js';
import { placeOf } from './day-pages.js';
import { GAP, COLOR, RANK, ITEM, column, spaced, text, list, page, header, clock, foot, syncNews, syncedWords, item, listHeight } from './layout.js';

const LIST_Y = 32;
// The model parts a row's time from its title by two spaces, as the items of every list here.
const ITEM_GAP = '  ';
const FULL = Object.freeze({ x: 0, w: 576, itemWidth: 572 });
const MENU = Object.freeze({ x: 0, w: 236, itemWidth: 232, px: 200 });
const CARD = Object.freeze({
  frame: { x: 244, y: 34, w: 330, h: 200 }, labels: { x: 258, y: 46, w: 84, h: 162 }, values: { x: 346, y: 46, w: 220, h: 162 }, lines: 6,
});
const NONE = Object.freeze({ x: 4, y: LIST_Y, w: 568, h: 27 });

// The page word of a list, then the day the list belongs to.
const dayHead = (model, word) => [word, model.day.dateLine, model.day.dayOf];

// A list page: the header, the clock, the list and the footer. A list with no item is not sent
// (the firmware has nothing to focus): one labelled line stands in its place and takes the input.
function listPage(t, name, model, look, { title, items, picks, facts = [], none, withPips = true, frame = FULL, extra = [] }) {
  const top = header(t, model, look, title, { withPips });
  const body = items.length
    ? list(3, 'list', { x: frame.x, y: LIST_Y, w: frame.w, h: listHeight(items.length) }, items, { itemWidth: frame.itemWidth })
    : text(3, 'list', NONE, `${t.one(none)}${GAP}${WORDS.none}`, { color: COLOR.plain, capture: true });
  // The same three hints on every list; the swipe word gives way first, then the facts (a fact
  // given as [words, rank] has its own rank).
  const hints = [[WORDS.swipeMove, RANK.swipe], [WORDS.tapOpen, RANK.keep], [WORDS.back, RANK.keep], ...facts.map((fact) => (Array.isArray(fact) ? fact : [fact, RANK.extra]))];
  return page(name, [top.box, clock(t, model), body, ...extra, foot(t, hints)], top.images, { picks });
}

/**
 * The menu of a day page beside a card of the day (the model's summary and when it was synced).
 * Its first item is the one shortcut: the next stop on Home, Home on any other page.
 * @param {{ page?: number|null, synced?: string }} view  page: the page of the day under the menu
 * picks: the ids of the menu items.
 */
export function menuScreen(model, view, measure, look) {
  const t = fitter(measure);
  const menu = menuFor(model, placeOf(model, view.page).home);
  const synced = view.synced ?? model.synced;
  const pairs = [...model.summary, ...(synced ? [[WORDS.synced, synced]] : [])].slice(0, CARD.lines);
  const card = [
    text(4, 'card', CARD.frame, ' ', { border: 1, borderColor: 8, radius: 10 }),
    text(5, 'cardLabels', CARD.labels, column(pairs.map(([label]) => t.fit(t.one(label), CARD.labels.w - 4))), { color: COLOR.label }),
    text(6, 'cardValues', CARD.values, column(pairs.map(([, value]) => t.fit(spaced(t, value), CARD.values.w - 8))), { color: COLOR.bright }),
  ];
  return listPage(t, 'menu', model, look, {
    title: dayHead(model, WORDS.menu), frame: MENU, extra: card, none: WORDS.menu,
    items: menu.map((entry) => t.item({ cut: t.one(entry.label), px: MENU.px, bytes: ITEM.bytes })),
    picks: menu.map((entry) => entry.id),
  });
}

/**
 * The rows of the day on screen, the open ones first; a row that has passed starts with "Earlier"
 * (the firmware dims every item alike, so nothing else tells it from a row ahead). picks: the row keys.
 */
export function stopsScreen(model, view, measure, look) {
  const t = fitter(measure);
  const entries = model.list.filter((entry) => model.rows[entry.rowIndex]);
  const today = model.day.isToday;
  return listPage(t, 'stops', model, look, {
    title: dayHead(model, `${WORDS.stops} ${entries.length}`), none: WORDS.stops,
    items: entries.map((entry) => item(t, { before: today && model.rows[entry.rowIndex].passed ? [WORDS.earlier] : [], cut: spaced(t, entry.label, ITEM_GAP) })),
    picks: entries.map((entry) => model.rows[entry.rowIndex].key),
    facts: [today ? `${WORDS.ahead} ${model.ahead}` : '', today && model.earlier ? `${WORDS.earlier} ${model.earlier}` : ''],
  });
}

/** The days of the trip in plain order: "Day 3" (or "Today"), the date and the title of the day. picks: the dates. */
export function daysScreen(model, view, measure, look) {
  const t = fitter(measure);
  return listPage(t, 'days', model, look, {
    title: [`${WORDS.days} ${model.day.dayCount}`, model.trip.title], none: WORDS.days,
    items: model.days.map((day) => item(t, { before: [t.one(day.lead), t.one(day.dateLine)], cut: t.one(day.title) })),
    picks: model.days.map((day) => day.date),
  });
}

/**
 * The trips of the account: the title, the first day and where the trip stands.
 * @param {object} model  any HudModel (the trips do not come from it; a fixed state works too)
 * @param {{ trips: Array<{ id: string, title: string, start: string, state: string }> }} view
 *   trips from tripRows (js/lib/hud-trips.js). picks: the trip ids.
 */
export function tripsScreen(model, view, measure, look) {
  const t = fitter(measure);
  const trips = Array.isArray(view.trips) ? view.trips : [];
  // The header names the trip on screen; the footer says when the list was read. Sync failed
  // never gives way (a row may read "Not stored" because of it); when it was read does.
  const shown = trips.find((trip) => trip.shown)?.title ?? model.trip?.title ?? '';
  return listPage(t, 'trips', model, look, {
    title: [`${WORDS.trips} ${trips.length}`, shown], none: WORDS.trips, withPips: false,
    facts: [[syncNews(view, model), view.syncing ? RANK.extra : RANK.keep], syncedWords(view, model)],
    items: trips.map((trip) => item(t, { cut: t.one(trip.title), after: [t.one(trip.start), t.one(trip.state)] })),
    picks: trips.map((trip) => trip.id),
  });
}
