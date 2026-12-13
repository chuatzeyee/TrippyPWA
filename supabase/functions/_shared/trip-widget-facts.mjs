// What is left of a trip, as plain facts for the Dashboard card of the glasses: before it starts,
// what is still to book; while it runs, the stops still ahead today. The raw rows the function
// reads go in (so wizard_state.flights.settled and extras.prep.ticks.quick are there), and only
// counts, dates, minutes, stop titles, stay names and checklist labels come out: no reference,
// address, note, venue, cost or coordinate is read here, so none can reach the card.
// Pure: no clock (the date and the minute are passed in), no storage, no network, and nothing
// given is changed. The strings are returned as stored; trip-widget.mjs cleans them.
//
// Nothing in _shared imports from the app, so the rules below that the app also has are written
// again here, and js/lib/trip-widget-parity.test.js proves the two sides agree:
//   countedItems   js/lib/readiness.js reservationItems
//   dayFacts       js/lib/hud-rows.js stopRows (which stops have passed) and
//                  js/lib/hud-model.js nextRowIndex, js/lib/trip-status.js dayOfTrip
import { addDays, clockMinutes, dateOnly, isObject, isTicked, isoToUtc, rows, sortStops } from './trip-calendar-text.mjs';
import { daysBetween } from './trip-widget-text.mjs';

const text = (value) => (typeof value === 'string' || typeof value === 'number' ? String(value).replace(/\s+/g, ' ').trim() : '');
/** A saved tick: the store's own key, set to something truthy. */
const isOn = (store, key) => isObject(store) && Object.hasOwn(store, key) && Boolean(store[key]);

// ----- Before the trip -----

// Earliest own date first; items with no real date keep their order at the end (trip-extras.js sortChecklistItems).
function byOwnDate(items) {
  return items.map((item, position) => ({ item, position, at: isoToUtc(item.by) }))
    .sort((a, b) => (a.at !== null && b.at !== null ? a.at - b.at : a.at !== null ? -1 : b.at !== null ? 1 : 0) || a.position - b.position)
    .map(({ item }) => item);
}

/**
 * The checklist items that count as things to book: those of every group whose name holds "must",
 * or of all groups when none does, each with the name of its group (the tick key needs it).
 * @param {unknown} checklist  extras.bookingChecklist
 * @returns {Array<{ group: unknown, item: object }>}
 */
export function countedItems(checklist) {
  const groups = rows(checklist).filter((group) => Array.isArray(group.items));
  const must = groups.filter((group) => /must/i.test(text(group.group)));
  return (must.length ? must : groups).flatMap((group) => byOwnDate(rows(group.items)).map((item) => ({ group: group.group, item })));
}

// The app's rule for a booked stay and a booked leg (js/lib/trip-extras.js): the flag, a reference
// or, for a stay, a "Booked" badge. The reference is only tested for being there, never copied.
const BOOKED_BADGE = /^\s*pre-?\s*booked\s*$|^\s*booked\s*$/i;
const stayIsBooked = (stay) => Boolean(stay.booked || String(stay.bookingRef ?? '').trim() || BOOKED_BADGE.test(String(stay.badge ?? '')));
const legIsBooked = (leg) => Boolean(leg.booked || leg.bookingRef);

const legsOf = (pair) => (isObject(pair) ? [pair.outbound, pair.inbound].filter(isObject) : []);
const openOf = (list, isBooked, done) => ({ open: done ? 0 : list.filter((entry) => !isBooked(entry)).length, total: list.length });

// ponytail: only a dated sequence of stays is counted (an imported plan). Alternatives with no
// dates, grouped by city, are the planner's suggestions; count them when the card should say so.
function staysLeft(extras, settled, quick) {
  const stays = rows(extras.accommodation);
  if (!stays.some((stay) => stay.checkIn || stay.checkOut)) return null;
  return openOf(stays, stayIsBooked, settled || isOn(quick, 'accommodation'));
}

// ponytail: flight legs only. A journey by ground (extras.transport with a leg) is what the app
// shows instead of flights, and the card says nothing about it yet.
function flightsLeft(extras, settled, quick) {
  const legs = legsOf(extras.flights);
  if (!legs.length || legsOf(extras.transport).length) return null;
  return openOf(legs, legIsBooked, settled || isOn(quick, 'flights'));
}

/**
 * What is still to arrange before a trip starts.
 * A book-by date is the item's own stored date and nothing else (the rule of the calendar events):
 * a date the note only implies is not used. A date counts as passed from the day after it.
 * @param {object} trip   a raw trips row
 * @param {string} today  'YYYY-MM-DD', the date the wearer is on
 * @returns {{ toBook: { open: number, total: number }|null, bookBy: { by: string, label: string }|null, overdue: number,
 *   stays: { open: number, total: number }|null, flights: { open: number, total: number }|null,
 *   items: Array<{ by: string, label: string }> }}
 *   toBook is null without a checklist; bookBy is the nearest open date not yet passed; overdue
 *   counts the open items whose date has passed; items are the open ones with a label, dates still
 *   ahead first, the others after them with no date (`by` is '').
 */
export function prepFacts(trip, today) {
  const extras = isObject(trip?.extras) ? trip.extras : {};
  const ticks = isObject(extras.prep?.ticks) ? extras.prep.ticks : {};
  const wizard = isObject(trip?.wizard_state) ? trip.wizard_state : {};
  const counted = countedItems(extras.bookingChecklist);
  const allBooked = isOn(ticks.quick, 'reservations');
  const open = allBooked ? [] : counted.filter(({ group, item }) => !isTicked(ticks.checklist, group, item));
  const dated = open.map(({ item }) => ({ by: dateOnly(item.by) === item.by ? item.by : '', label: text(item.label) }));
  const ahead = dated.filter((entry) => entry.by && entry.by >= today && entry.label).sort((a, b) => (a.by < b.by ? -1 : a.by > b.by ? 1 : 0));
  const rest = dated.filter((entry) => !(entry.by && entry.by >= today) && entry.label).map((entry) => ({ by: '', label: entry.label }));
  return {
    toBook: counted.length ? { open: open.length, total: counted.length } : null,
    bookBy: ahead[0] ?? null,
    overdue: dated.filter((entry) => entry.by && entry.by < today).length,
    stays: staysLeft(extras, wizard.accommodation?.settled === true, ticks.quick),
    flights: flightsLeft(extras, wizard.flights?.settled === true, ticks.quick),
    items: [...ahead, ...rest],
  };
}

// ----- During the trip -----

// The end of an untimed stop's part of the day (js/lib/hud-rows.js SLOT_END).
const SLOT_END = { morning: 720, afternoon: 1020 };
const DAY_MINUTES = 1440;

// The itinerary row of a day: the row dated that day, else the row with no date whose number is the day's.
function dayRowOf(days, date, dayNumber) {
  return days.find((day) => dateOnly(day.date) === date) ?? days.find((day) => Number(day.day_number) === dayNumber && !dateOnly(day.date)) ?? null;
}

const stopsOf = (day) => sortStops(rows(day?.activities)).map((stop) => ({ stop, at: clockMinutes(stop.start_time) }));
const shown = ({ stop, at }) => ({ minutes: at, title: text(stop.title) });

// A stop with a time has passed once its minute is behind. One without has passed when it is
// listed before the last timed stop that has passed, or when its part of the day has ended.
function stopsAhead(day, nowMinutes) {
  const stops = stopsOf(day);
  const lastPassed = stops.reduce((last, { at }, i) => (at !== null && at < nowMinutes ? i : last), -1);
  return stops.filter(({ stop, at }, i) => !(i <= lastPassed || (at === null && nowMinutes >= (SLOT_END[stop.time_slot] ?? DAY_MINUTES))));
}

// ponytail: the first stay that covers the night, by its stored dates. Two stays over one night
// (a booking that overlaps) name the one checked into today, else the first listed.
function stayOf(extras, today) {
  const covering = rows(extras.accommodation)
    .map((stay) => ({ name: text(stay.name), checkIn: dateOnly(stay.checkIn), checkOut: dateOnly(stay.checkOut) }))
    .filter((stay) => stay.name && stay.checkIn && stay.checkOut && stay.checkIn <= today && today < stay.checkOut);
  const found = covering.find((stay) => stay.checkIn === today) ?? covering[0];
  return found ? { checkIn: found.checkIn === today, name: found.name } : null;
}

/**
 * Where a trip that is going on stands on one day.
 * Only the stops of the itinerary are counted: check-ins, luggage and book-by rows are not stops.
 * @param {object} trip        a raw trips row whose dates hold `today`
 * @param {string} today       'YYYY-MM-DD', the date in the zone of the trip
 * @param {number} nowMinutes  minutes after midnight in the zone of the trip
 * @returns {{ dayNumber: number, dayCount: number, daysLeft: number,
 *   stops: Array<{ minutes: number|null, title: string }>, next: { minutes: number, title: string }|null,
 *   tomorrow: { minutes: number|null, title: string }|null, stay: { checkIn: boolean, name: string }|null }}
 *   stops: those of today not yet passed, in order; next: the first of them with a time; tomorrow:
 *   the first stop of the next day of the trip, only when no stop is left today; stay: where
 *   tonight is spent (dated stays only), `checkIn` true on the day of the check in.
 */
export function dayFacts(trip, today, nowMinutes) {
  const start = dateOnly(trip?.start_date);
  const end = dateOnly(trip?.end_date);
  const dayCount = Math.max(1, daysBetween(start, end >= start ? end : start) + 1);
  const dayNumber = Math.min(dayCount, Math.max(1, daysBetween(start, today) + 1));
  const days = rows(trip?.itinerary_days);
  const ahead = stopsAhead(dayRowOf(days, today, dayNumber), nowMinutes);
  const next = ahead.find(({ at }) => at !== null && at >= nowMinutes) ?? null;
  const first = ahead.length || dayNumber >= dayCount ? null : stopsOf(dayRowOf(days, addDays(today, 1), dayNumber + 1))[0] ?? null;
  return {
    dayNumber, dayCount, daysLeft: dayCount - dayNumber,
    stops: ahead.map(shown), next: next ? shown(next) : null, tomorrow: first ? shown(first) : null,
    stay: stayOf(isObject(trip?.extras) ? trip.extras : {}, today),
  };
}
