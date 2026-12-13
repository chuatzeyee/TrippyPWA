// The screens that are a native list: the menu of a day view (with a card of the day beside it),
// the stops of the day, the days of the trip and the trips. The firmware draws the list, moves the
// focus and reports a tap with the index of the item; `picks[i]` is what item i stands for.
// Every item is fitted here to the pixels and bytes the firmware shows whole. Pure.
import { fitter } from './text-fit.js';
import { WORDS } from './words.js';
import { GAP, COLOR, RANK, ITEM, column, spaced, text, list, page, head, clock, foot, pips, item, listHeight, isDrawn } from './layout.js';

const LIST_Y = 32;
// The model parts a row's time from its title by two spaces, as the items of every list here.
const ITEM_GAP = '  ';
const FULL = Object.freeze({ x: 0, w: 576, itemWidth: 572 });
const MENU = Object.freeze({ x: 0, w: 236, itemWidth: 232, px: 200 });
const CARD = Object.freeze({
  frame: { x: 244, y: 34, w: 330, h: 200 }, labels: { x: 258, y: 46, w: 84, h: 162 }, values: { x: 346, y: 46, w: 220, h: 162 }, lines: 6,
});
const NONE = Object.freeze({ x: 4, y: LIST_Y, w: 568, h: 27 });

const dayHead = (model) => [model.day.stateWord, model.day.dateLine, model.day.dayOf];

// A list page: the header, the clock, the list and the footer. A list with no item is not sent
// (the firmware has nothing to focus): one labelled line stands in its place and takes the input.
function listPage(t, name, model, view, look, { title, items, picks, hints, none, sync = false, withPips = true, frame = FULL, extra = [] }) {
  const headBox = head(t, title);
  const body = items.length
    ? list(3, 'list', { x: frame.x, y: LIST_Y, w: frame.w, h: listHeight(items.length) }, items, { itemWidth: frame.itemWidth })
    : text(3, 'list', NONE, `${t.one(none ?? title[0])}${GAP}${WORDS.none}`, { color: COLOR.plain, capture: true });
  return page(name, [headBox, clock(t, model), body, ...extra, foot(t, view, model, hints, { sync })], withPips ? pips(headBox, model, look) : [], { picks });
}

const backHints = (tap) => [[tap, RANK.hint], [WORDS.back, RANK.double]];

/**
 * The menu of a day view beside a card of the day (the model's summary and when it was synced).
 * picks: the ids of the menu items.
 */
export function menuScreen(model, view, measure, look) {
  const t = fitter(measure);
  const synced = view.synced ?? model.synced;
  const pairs = [...model.summary, ...(synced ? [[WORDS.synced, synced]] : [])].slice(0, CARD.lines);
  const card = [
    text(4, 'card', CARD.frame, ' ', { border: 1, borderColor: 8, radius: 10 }),
    text(5, 'cardLabels', CARD.labels, column(pairs.map(([label]) => t.fit(t.one(label), CARD.labels.w - 4))), { color: COLOR.label }),
    text(6, 'cardValues', CARD.values, column(pairs.map(([, value]) => t.fit(spaced(t, value), CARD.values.w - 8))), { color: COLOR.bright }),
  ];
  return listPage(t, 'menu', model, view, look, {
    title: dayHead(model), frame: MENU, extra: card, hints: backHints(WORDS.tapOpen),
    items: model.menu.map((entry) => t.item({ cut: t.one(entry.label), px: MENU.px, bytes: ITEM.bytes })),
    picks: model.menu.map((entry) => entry.id),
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
  // The pips say which day of the trip it is, so the header leaves "Day 4 of 6" to them and the
  // pips keep their place whatever the count of stops.
  const title = isDrawn(look) && model.pips ? [model.day.stateWord, model.day.dateLine] : dayHead(model);
  return listPage(t, 'stops', model, view, look, {
    title: [...title, `${WORDS.stops} ${entries.length}`], none: WORDS.stops,
    items: entries.map((entry) => item(t, { before: today && model.rows[entry.rowIndex].passed ? [WORDS.earlier] : [], cut: spaced(t, entry.label, ITEM_GAP) })),
    picks: entries.map((entry) => model.rows[entry.rowIndex].key),
    hints: [
      ...backHints(WORDS.tapOpen),
      [today ? `${WORDS.ahead} ${model.ahead}` : '', RANK.extra],
      [today && model.earlier ? `${WORDS.earlier} ${model.earlier}` : '', RANK.extra],
    ],
  });
}

/** The days of the trip: "Day 3", the date and the title of the day. picks: the dates. */
export function daysScreen(model, view, measure, look) {
  const t = fitter(measure);
  return listPage(t, 'days', model, view, look, {
    title: [`${WORDS.days} ${model.day.dayCount}`, model.trip.title], none: WORDS.days,
    items: model.days.map((day) => item(t, { before: [t.one(day.lead), t.one(day.dateLine)], cut: t.one(day.title) })),
    picks: model.days.map((day) => day.date),
    hints: backHints(WORDS.tapOpenDay),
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
  return listPage(t, 'trips', model, view, look, {
    title: [WORDS.trips, String(trips.length)], none: WORDS.trips, sync: true, withPips: false,
    items: trips.map((trip) => item(t, { cut: t.one(trip.title), after: [t.one(trip.start), t.one(trip.state)] })),
    picks: trips.map((trip) => trip.id),
    hints: backHints(WORDS.tapShowTrip),
  });
}
