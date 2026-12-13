// The trip a pair of glasses shows: which one of a user's trips, and the trimmed copy of its row
// that the trip-calendar function answers as <token>.json (the link of the calendar, read by the
// Trippy plugin for Even Realities glasses).
// Pure: plain JS, loadable by Deno, Node and the browser. No clock is read (the instant is passed
// in), no storage, no network, and nothing given is changed.
//
// The copy keeps the key names of the raw row, so the app's own readers (trainLegs, tripStatus,
// sortDayActivities, bookByDate) and tripEvents run on it unchanged. Only the keys listed below
// are ever copied, each only as a string, a number or a boolean: a key that is not listed here
// cannot leave the database through this answer. Empty strings, nulls, empty lists and empty
// objects are left out (sort_order is always written).
//
// ponytail: one trip per answer. Trips back to back need one refresh with a connection after the
// first ends; send two when someone travels offline across the boundary between trips.
// ponytail: the trip is chosen by date alone (the live plan, else the next to start), among every
// dated plan of the account, so an idea plan dated before a real trip is shown first; add a chosen
// trip setting when someone keeps such plans.
import { calendarTrips, zonedInstant } from './trip-calendar.mjs';
import { addDays, dateOnly, isObject, rows, tripZoneOf } from './trip-calendar-text.mjs';

/** The version of the answer's shape. */
export const GLASSES_VERSION = 1;

const TRIP_KEYS = ['id', 'title', 'status', 'start_date', 'end_date', 'timezone', 'updated_at'];
const PLACE_KEYS = ['name', 'country', 'timezone'];
const LEG_KEYS = ['mode', 'airline', 'flightNumber', 'route', 'from', 'to', 'depart', 'arrive', 'duration', 'seats', 'baggage', 'booked'];
const STAY_KEYS = ['name', 'type', 'area', 'city', 'address', 'checkIn', 'checkOut', 'booked', 'badge'];
const HOP_KEYS = ['from', 'to', 'carrier', 'sendOn', 'sendBy', 'arrives', 'cost', 'note'];
const CHECK_KEYS = ['label', 'by', 'day', 'note'];
const DAY_KEYS = ['id', 'day_number', 'date', 'title'];
const STOP_KEYS = ['id', 'sort_order', 'time_slot', 'start_time', 'title', 'venue_name', 'venue_address', 'category', 'duration_minutes',
  'latitude', 'longitude', 'tips', 'getting_there', 'notes', 'transport_mode', 'cost_amount', 'cost_currency', 'cost_note'];
const BOOKING_KEYS = ['booked', 'time', 'party', 'name'];
const DIRECTIONS = ['outbound', 'inbound'];

// ----- Small copies -----

/** A string with something in it, a finite number or a boolean: the only values a listed key may carry. */
const isFact = (value) => (typeof value === 'string' ? value.trim() !== '' : typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value)));

/** A new object holding the listed keys of `source` that carry a fact. */
function pick(source, keys) {
  if (!isObject(source)) return {};
  return Object.fromEntries(keys.filter((key) => Object.hasOwn(source, key) && isFact(source[key])).map((key) => [key, source[key]]));
}

const isEmpty = (value) => value === undefined || (Array.isArray(value) ? value.length === 0 : isObject(value) && Object.keys(value).length === 0);

/** The entries of `parts` that hold something, as a new object. */
const filled = (parts) => Object.fromEntries(Object.entries(parts).filter(([, value]) => !isEmpty(value)));

/** `base` with the reference under `key`, only when references are shown and there is one. */
const withRef = (base, key, value, refs) => (refs && isFact(value) ? { ...base, [key]: value } : base);

// ----- Booked, said without the reference -----
// The app counts a reference as "booked" (js/lib/trip-extras.js isBookedStay and isBookedLeg).
// With references left out that reading would flip, so the flag is written before the reference goes.

const BOOKED_BADGE = /^\s*pre-?\s*booked\s*$|^\s*booked\s*$/i;
const stayIsBooked = (stay) => Boolean(stay.booked || String(stay.bookingRef ?? '').trim() || BOOKED_BADGE.test(String(stay.badge ?? '')));
const legIsBooked = (leg) => Boolean(leg.booked || leg.bookingRef);
const booked = (base, yes) => (yes ? { ...base, booked: true } : base);

// ----- The parts of a trip -----

const trimLeg = (leg, refs) => withRef(booked(pick(leg, LEG_KEYS), legIsBooked(leg)), 'bookingRef', leg.bookingRef, refs);

function trimLegs(pair, refs) {
  if (!isObject(pair)) return {};
  return filled(Object.fromEntries(DIRECTIONS.map((way) => [way, isObject(pair[way]) ? trimLeg(pair[way], refs) : {}])));
}

const trimStay = (stay, refs) => withRef(booked(pick(stay, STAY_KEYS), stayIsBooked(stay)), 'bookingRef', stay.bookingRef, refs);
const trimHop = (hop, refs) => withRef(pick(hop, HOP_KEYS), 'ref', hop.ref, refs);
const trimGroup = (group) => filled({ ...pick(group, ['group']), items: rows(group.items).map((item) => pick(item, CHECK_KEYS)).filter((item) => !isEmpty(item)) });

/** extras.prep, only its checklist ticks, each as a boolean. */
function trimPrep(prep) {
  const checklist = prep?.ticks?.checklist;
  if (!isObject(checklist)) return {};
  const ticks = Object.fromEntries(Object.entries(checklist).filter(([, value]) => typeof value === 'boolean'));
  return isEmpty(ticks) ? {} : { ticks: { checklist: ticks } };
}

function trimExtras(extras, refs) {
  if (!isObject(extras)) return {};
  const list = (value, trim) => rows(value).map((row) => trim(row, refs)).filter((row) => !isEmpty(row));
  return filled({
    flights: trimLegs(extras.flights, refs),
    transport: trimLegs(extras.transport, refs),
    accommodation: list(extras.accommodation, trimStay),
    luggage: list(extras.luggage, trimHop),
    bookingChecklist: list(extras.bookingChecklist, trimGroup),
    prep: trimPrep(extras.prep),
  });
}

function trimWizard(state) {
  if (!isObject(state)) return {};
  return filled({
    ...(state.multiCity === true ? { multiCity: true } : {}),
    destination: pick(state.destination, PLACE_KEYS),
    // Every entry is kept, an empty one too: the first of the list names the zone of a multi-city trip.
    destinations: rows(state.destinations).map((place) => pick(place, PLACE_KEYS)),
  });
}

function trimStop(stop, refs) {
  const booking = withRef(pick(stop.booking, BOOKING_KEYS), 'ref', stop.booking?.ref, refs);
  return filled({ ...pick(stop, STOP_KEYS), sort_order: Number(stop.sort_order) || 0, booking });
}

const trimDay = (day, refs) => ({ ...pick(day, DAY_KEYS), activities: rows(day.activities).map((stop) => trimStop(stop, refs)) });

/**
 * The trimmed copy of one trips row.
 * @param {object} trip  a trips row with itinerary_days and their activities
 * @param {{ refs?: boolean }} [options]  refs: booking references are copied only for `true`
 * @returns {object|null} a new object; null when `trip` is not an object
 */
export function trimTrip(trip, options) {
  if (!isObject(trip)) return null;
  const refs = options?.refs === true;
  return {
    ...pick(trip, TRIP_KEYS),
    ...filled({ wizard_state: trimWizard(trip.wizard_state), extras: trimExtras(trip.extras, refs) }),
    itinerary_days: rows(trip.itinerary_days).map((day) => trimDay(day, refs)),
  };
}

// ----- Which trip -----

/** The first and the one-past-last instant of a trip in its own zone (UTC when it names none). */
function span(trip) {
  const zone = tripZoneOf(trip) || 'UTC';
  return { start: zonedInstant(dateOnly(trip.start_date), '00:00', zone), end: zonedInstant(addDays(dateOnly(trip.end_date), 1), '00:00', zone) };
}

/**
 * The one trip the glasses show at an instant: of the trips a calendar holds (calendarTrips, in
 * start order), the first that is going on in its own zone, else the first that has not begun.
 * @param {object[]} trips  full trips rows
 * @param {number} nowMs  the instant, epoch ms; required, the clock is never read
 * @returns {object|null} one of the rows given, or null when none is current or coming
 */
export function glassesTrip(trips, nowMs) {
  if (typeof nowMs !== 'number' || !Number.isFinite(nowMs)) throw new TypeError('trip-glasses: glassesTrip needs an instant in epoch ms');
  const spans = calendarTrips(trips, { today: new Date(nowMs).toISOString().slice(0, 10) })
    .map((trip) => ({ trip, ...span(trip) }))
    .filter(({ start, end }) => start !== null && end !== null);
  const live = spans.find(({ start, end }) => start <= nowMs && nowMs < end);
  return (live ?? spans.find(({ start }) => start > nowMs))?.trip ?? null;
}

// ----- The answer -----

/** The body for a link that is unknown, malformed, reset or turned off. It never changes, so neither does its tag. */
export const NOT_LINKED_BODY = JSON.stringify({ v: GLASSES_VERSION, linked: false });

/**
 * The answer for a link that was found.
 * @param {object[]} trips  the full trips rows of the link's owner
 * @param {{ nowMs: number, refs?: boolean }} options  refs: calendar_feeds.show_refs; only `true` shows references
 * @returns {{ body: string, tagged: string }} body: the JSON to send; tagged: the same without
 *   generatedAt, the text the ETag is taken from, so an unchanged trip keeps its tag
 */
export function glassesAnswer(trips, options) {
  const { nowMs, refs = false } = options ?? {};
  const chosen = glassesTrip(trips, nowMs);
  const shown = refs === true;
  const trip = chosen ? trimTrip(chosen, { refs: shown }) : null;
  return {
    body: JSON.stringify({ v: GLASSES_VERSION, linked: true, generatedAt: new Date(nowMs).toISOString(), refs: shown, trip }),
    tagged: JSON.stringify({ v: GLASSES_VERSION, linked: true, refs: shown, trip }),
  };
}
