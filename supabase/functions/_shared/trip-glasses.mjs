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
// ponytail: the automatic trip is chosen by date alone (the live plan, else the next to start),
// among every dated plan of the account, so an idea plan dated before a real trip is shown first.
// Version 2 (the last part of this file) adds a short list of trips, so another can be asked for.
//
// Two versions are answered. Version 1 (glassesAnswer) is read by plugins already installed and
// must not change by one byte: trip-glasses.v1-pin.test.mjs holds its hashes.
// Version 2 alone also carries three facts (trip-glasses.v2-facts.test.mjs): the typical weather
// of a day (a seasonal estimate stored with the plan, in Celsius), the coordinates of a stay, and
// the temperature unit of the account when it is Fahrenheit; and the planned ways to each stop
// (transport_options, at most three of four short texts, with transport_duration and transport_cost).
import { calendarTrips, zonedInstant } from './trip-calendar.mjs';
import { DAY_MS, addDays, dateOnly, isObject, rows, tripZoneOf } from './trip-calendar-text.mjs';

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

// ----- Facts of version 2 alone -----

const TEMP_RANGE = Object.freeze({ min: -90, max: 60 });
const CONDITION_MAX = 40;

/**
 * A Celsius value as the number stored, from a number or text holding one; undefined when it is
 * neither or out of range. Not rounded: the glasses round to a whole degree as the app does, and
 * a rounding here first could move that by one (2.45 would become 2.5, then 3).
 */
function degrees(value) {
  const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(number) || number < TEMP_RANGE.min || number > TEMP_RANGE.max) return undefined;
  return number + 0; // + 0: never a negative zero
}

/**
 * itinerary_days.weather as the three facts sent: lowC, highC, condition, in that order.
 * Empty when no temperature stands: a sky alone says nothing (as js/lib/weather.js reads it).
 */
function trimWeather(weather) {
  if (!isObject(weather)) return {};
  const lowC = degrees(weather.lowC);
  const highC = degrees(weather.highC);
  if (lowC === undefined && highC === undefined) return {};
  const condition = typeof weather.condition === 'string' ? Array.from(weather.condition.trim()).slice(0, CONDITION_MAX).join('').trim() : '';
  return { ...(lowC === undefined ? {} : { lowC }), ...(highC === undefined ? {} : { highC }), ...(condition ? { condition } : {}) };
}

/** Five decimals, about one metre. */
const roundPoint = (value) => Math.round(value * 1e5) / 1e5 + 0;

/** The point of a stay as { lat, lng }: both numbers, on the globe and not 0,0; else empty. */
function stayPoint(stay) {
  const { lat, lng } = stay;
  const onGlobe = typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  return onGlobe && !(lat === 0 && lng === 0) ? { lat: roundPoint(lat), lng: roundPoint(lng) } : {};
}

// ----- The parts of a trip, continued -----
// `facts` is true for version 2 alone: only then are the weather and the point of a stay written.

const trimStay = (stay, refs, facts) => withRef({ ...booked(pick(stay, STAY_KEYS), stayIsBooked(stay)), ...(facts ? stayPoint(stay) : {}) }, 'bookingRef', stay.bookingRef, refs);
const trimHop = (hop, refs) => withRef(pick(hop, HOP_KEYS), 'ref', hop.ref, refs);
const trimGroup = (group) => filled({ ...pick(group, ['group']), items: rows(group.items).map((item) => pick(item, CHECK_KEYS)).filter((item) => !isEmpty(item)) });

/** extras.prep, only its checklist ticks, each as a boolean. */
function trimPrep(prep) {
  const checklist = prep?.ticks?.checklist;
  if (!isObject(checklist)) return {};
  const ticks = Object.fromEntries(Object.entries(checklist).filter(([, value]) => typeof value === 'boolean'));
  return isEmpty(ticks) ? {} : { ticks: { checklist: ticks } };
}

function trimExtras(extras, refs, facts) {
  if (!isObject(extras)) return {};
  const list = (value, trim) => rows(value).map((row) => trim(row, refs, facts)).filter((row) => !isEmpty(row));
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

// The planned ways to a stop, for version 2 alone: at most three, each four short texts and
// nothing else. Text only (a number or a boolean is no option fact), cut by code points.
const OPTION_MAX = 3;
const OPTION_CAPS = Object.freeze({ mode: 16, label: 120, duration: 16, cost: 16 });
const WAY_CAPS = Object.freeze({ transport_duration: 40, transport_cost: 40 });
const capped = (source, caps) => (isObject(source) ? Object.fromEntries(Object.entries(caps)
  .map(([key, max]) => [key, typeof source[key] === 'string' ? Array.from(source[key].trim()).slice(0, max).join('').trim() : ''])
  .filter(([, value]) => value)) : {});

function trimOptions(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(isObject).slice(0, OPTION_MAX).map((option) => capped(option, OPTION_CAPS)).filter((option) => option.mode || option.label);
}

function trimStop(stop, refs, facts) {
  const booking = withRef(pick(stop.booking, BOOKING_KEYS), 'ref', stop.booking?.ref, refs);
  const ways = facts ? { ...capped(stop, WAY_CAPS), transport_options: trimOptions(stop.transport_options) } : {};
  return filled({ ...pick(stop, STOP_KEYS), sort_order: Number(stop.sort_order) || 0, booking, ...ways });
}

const trimDay = (day, refs, facts) => ({
  ...pick(day, DAY_KEYS),
  ...(facts ? filled({ weather: trimWeather(day.weather) }) : {}),
  activities: rows(day.activities).map((stop) => trimStop(stop, refs, facts)),
});

/**
 * The trimmed copy of one trips row.
 * @param {object} trip  a trips row with itinerary_days and their activities
 * @param {{ refs?: boolean, version?: number }} [options]  refs: booking references are copied only
 *   for `true`; version: only the number 2 adds the weather of a day and the point of a stay
 * @returns {object|null} a new object; null when `trip` is not an object
 */
export function trimTrip(trip, options) {
  if (!isObject(trip)) return null;
  const refs = options?.refs === true;
  const facts = options?.version === 2;
  return {
    ...pick(trip, TRIP_KEYS),
    ...filled({ wizard_state: trimWizard(trip.wizard_state), extras: trimExtras(trip.extras, refs, facts) }),
    itinerary_days: rows(trip.itinerary_days).map((day) => trimDay(day, refs, facts)),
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

// ----- Version 2: a short list of trips, and one whole trip -----
// The list lets the glasses offer another trip than the automatic one. An entry holds the title,
// the dates and the zone of a trip and nothing else, so the link now shows those of the listed
// trips (the owner agreed). Booking references stay in the one whole trip, under the same switch.

/** The version of the answer with a list of trips. */
export const GLASSES_VERSION_2 = 2;

/** The version 2 body for a link that is unknown, malformed, reset or turned off. It never changes. */
export const NOT_LINKED_BODY_2 = JSON.stringify({ v: GLASSES_VERSION_2, linked: false });

/** How long a trip stays listed after its last midnight in its own zone. */
const ENDED_DAYS = 14;
// Nine going on: plans that overlap (variants of one trip) are all on offer, and the list still
// stays under the 20 items a list of the glasses holds.
const LIST_CAPS = Object.freeze({ live: 9, upcoming: 5, ended: 3 });
const TITLE_MAX = 80;

/** A title as text, trimmed and cut to 80 code points (never through a character). */
const listTitle = (value) => (typeof value === 'string' ? Array.from(value.trim()).slice(0, TITLE_MAX).join('').trim() : '');

/** One entry of the list: five keys in this order, the zone left out when the trip names none. */
function listEntry(trip) {
  const zone = tripZoneOf(trip);
  return { id: String(trip.id), title: listTitle(trip.title), start_date: dateOnly(trip.start_date), end_date: dateOnly(trip.end_date), ...(zone ? { timezone: zone } : {}) };
}

/**
 * The rows behind the list, in its order: up to three going on (start order), up to five to come
 * (start order), up to three that ended less than 14 days ago (latest end first).
 * The calendar's own rule decides which plans count (calendarTrips); its day window is read in
 * UTC, so it is opened one day wider than 14 and each trip is then placed by its exact instants.
 */
function listedTrips(trips, nowMs) {
  if (typeof nowMs !== 'number' || !Number.isFinite(nowMs)) throw new TypeError('trip-glasses: the list needs an instant in epoch ms');
  const today = new Date(nowMs).toISOString().slice(0, 10);
  const spans = calendarTrips(trips, { today: addDays(today, -ENDED_DAYS) })
    .map((trip) => ({ trip, ...span(trip) }))
    .filter(({ start, end }) => start !== null && end !== null);
  const live = spans.filter(({ start, end }) => start <= nowMs && nowMs < end);
  const upcoming = spans.filter(({ start }) => start > nowMs);
  const ended = spans.filter(({ end }) => end <= nowMs && nowMs - end < ENDED_DAYS * DAY_MS)
    .map((entry, position) => ({ ...entry, position }))
    .sort((a, b) => b.end - a.end || a.position - b.position);
  return [...live.slice(0, LIST_CAPS.live), ...upcoming.slice(0, LIST_CAPS.upcoming), ...ended.slice(0, LIST_CAPS.ended)].map(({ trip }) => trip);
}

/**
 * The list of trips the glasses can choose from at an instant, at most seventeen entries.
 * @param {object[]} trips  full trips rows
 * @param {number} nowMs  the instant, epoch ms; required, the clock is never read
 * @returns {Array<{ id: string, title: string, start_date: string, end_date: string, timezone?: string }>}
 */
export function glassesList(trips, nowMs) {
  return listedTrips(trips, nowMs).map(listEntry);
}

/**
 * Which trip an answer is about: the automatic one, the listed ones, and the one asked for by id.
 * One rule for version 2 and for the Dashboard card (trip-widget.mjs). The id is matched here,
 * against rows already read for the owner of the link: an id of another account, of no trip or of
 * a trip outside the list finds nothing, and `chosen` is then the automatic trip.
 * @param {object[]} trips  the full trips rows of the link's owner
 * @param {number} nowMs  the instant, epoch ms; required, the clock is never read
 * @param {unknown} [tripId]  the id asked for; anything but a string with something in it asks for none
 * @returns {{ auto: object|null, listed: object[], asked: object|undefined, chosen: object|null }} rows as given
 */
export function glassesChoice(trips, nowMs, tripId = '') {
  const auto = glassesTrip(trips, nowMs);
  const listed = listedTrips(trips, nowMs);
  const asked = typeof tripId === 'string' && tripId !== '' ? listed.find((trip) => String(trip.id) === tripId) : undefined;
  return { auto, listed, asked, chosen: asked ?? auto };
}

/**
 * The temperature unit of an account, read from profiles.prefs ({ v, values: { temperatureUnit }, at }).
 * @param {unknown} prefs  the stored envelope, or anything else
 * @returns {'C'|'F'} 'F' only for that exact envelope with the exact string 'F'; never throws
 */
export function tempUnitOf(prefs) {
  return isObject(prefs) && isObject(prefs.values) && prefs.values.temperatureUnit === 'F' ? 'F' : 'C';
}

/**
 * The version 2 answer for a link that was found: the list, and one whole trip.
 * The whole trip is the listed one whose id is `tripId`; in every other case (no id, an id of
 * another account, of no trip, of a trip outside the list) it is the automatic trip. The id is
 * matched here, against rows already read for the owner of the link, and is never written back:
 * an id that is not listed gets the very answer a request without an id gets.
 * The temperatures are always Celsius. `tempUnit` is written last and only as 'F' (absent means
 * Celsius), in the body and in the tagged text, so the tag moves when the unit does.
 * @param {object[]} trips  the full trips rows of the link's owner
 * @param {{ nowMs: number, refs?: boolean, tripId?: string, tempUnit?: string }} options  refs: calendar_feeds.show_refs; tempUnit: tempUnitOf(profiles.prefs)
 * @returns {{ body: string, tagged: string }} body: the JSON to send; tagged: the same without generatedAt
 */
export function glassesAnswer2(trips, options) {
  const { nowMs, refs = false, tripId = '', tempUnit = 'C' } = options ?? {};
  const { auto, listed, asked, chosen } = glassesChoice(trips, nowMs, tripId);
  const shown = refs === true;
  const head = { v: GLASSES_VERSION_2, linked: true };
  const rest = {
    refs: shown, auto: auto ? String(auto.id) : null, pick: asked ? 'id' : 'auto',
    trips: listed.map(listEntry), trip: chosen ? trimTrip(chosen, { refs: shown, version: GLASSES_VERSION_2 }) : null,
    ...(tempUnit === 'F' ? { tempUnit: 'F' } : {}),
  };
  return {
    body: JSON.stringify({ ...head, generatedAt: new Date(nowMs).toISOString(), ...rest }),
    tagged: JSON.stringify({ ...head, ...rest }),
  };
}
