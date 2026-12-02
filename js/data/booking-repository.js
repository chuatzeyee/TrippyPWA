// What the owner (or an editor) booked (spec 003, US1, US3, US4). Stays and flight or ground legs
// live in trips.extras and are written through the extras compare-and-swap (changeTripExtras), so
// nothing another writer stored since the page loaded is lost. A table or a ticket lives on its stop
// (activities.booking) and is written with updateActivityById, marking the stop as the user's own.
// The builders here are pure: they return new objects and never change the ones they are given.
import { changeTripExtras } from './chat-repository.js';
import { updateActivityById, addActivityToDay } from './trip-repository.js';
import { normaliseTransportExtras } from '../lib/journey.js';
import { safeUrl } from '../lib/trip-extras.js';

export const BOOKING_SAVED_EVENT = 'trippy:booking-saved';

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const text = (value, max = 120) => (typeof value === 'string' || typeof value === 'number' ? String(value).replace(/\s+/g, ' ').trim().slice(0, max) : '');
const isoDate = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(text(value)) ? text(value) : '');
const link = (value) => safeUrl(text(value, 500));

/** 'HH:MM' for a time like '7:30' or '19:30', '' for anything else. */
export function cleanTime(value) {
  const m = /^(\d{1,2}):(\d{2})/.exec(text(value));
  if (!m) return '';
  const [h, min] = [Number(m[1]), Number(m[2])];
  return h < 24 && min < 60 ? `${String(h).padStart(2, '0')}:${m[2]}` : '';
}

// ===== Stays =====

/** The stay fields a form may set, cleaned: always the same seven keys. */
export function cleanStayFields(fields = {}) {
  return {
    name: text(fields.name),
    address: text(fields.address, 300),
    checkIn: isoDate(fields.checkIn),
    checkOut: isoDate(fields.checkOut),
    bookingRef: text(fields.bookingRef, 40),
    url: link(fields.url),
    booked: Boolean(fields.booked),
  };
}

/**
 * New extras with stay `index` changed (booked or not, with what was booked). Details are kept on
 * unmarking. An empty name keeps the stay's name.
 * @returns {object|null} null when there is no stay at `index`
 */
export function withStayBooked(extras, index, fields) {
  const list = Array.isArray(extras?.accommodation) ? extras.accommodation : [];
  if (!Number.isInteger(index) || !isObject(list[index])) return null;
  const clean = cleanStayFields(fields);
  const stay = { ...list[index], ...clean, name: clean.name || list[index].name };
  return { ...extras, accommodation: list.map((entry, i) => (i === index ? stay : entry)) };
}

/**
 * New extras with a stay the plan did not suggest added, booked.
 * @param {{ city?: string }} [opts] the city the stay is for, on a multi-city trip
 * @returns {object|null} null without a name
 */
export function withNewStay(extras, fields, { city = '' } = {}) {
  const clean = cleanStayFields(fields);
  if (!clean.name) return null;
  const list = Array.isArray(extras?.accommodation) ? extras.accommodation : [];
  const stay = { ...clean, booked: true, ...(text(city) ? { city: text(city) } : {}) };
  return { ...(extras || {}), accommodation: [...list, stay] };
}

// ===== Flight and ground legs =====

const LEG_FIELDS = {
  flight: { airline: 60, flightNumber: 20, depart: 80, arrive: 80, bookingRef: 40, seats: 60, baggage: 80 },
  ground: { mode: 20, operator: 80, service: 60, from: 120, to: 120, depart: 160, arrive: 160, bookingRef: 40 },
};
const WAYS = new Set(['outbound', 'inbound']);

function cleanLegFields(kind, fields = {}) {
  const out = {};
  for (const [key, max] of Object.entries(LEG_FIELDS[kind])) {
    if (key in fields) out[key] = text(fields[key], max);
  }
  if (kind === 'flight' && 'manageUrl' in fields) out.manageUrl = link(fields.manageUrl);
  out.booked = Boolean(fields.booked);
  return out;
}

const placeOf = (value) => text(value, 200).split(',').slice(1).join(',').trim();

/** The route with its ends set to the airport codes typed in, unless its ends already match. */
function routeFor(route, depart, arrive) {
  const [from, to] = [placeOf(depart), placeOf(arrive)].map((code) => code.toUpperCase());
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) return route;
  const stops = text(route, 200).split('>').map((s) => s.trim()).filter(Boolean);
  if (stops[0] === from && stops[stops.length - 1] === to) return route;
  return `${from} > ${to}`;
}

/**
 * New extras with one leg booked (or unbooked) with what was booked.
 * @param {object} extras
 * @param {{ kind: 'flight'|'ground', way: 'outbound'|'inbound', fields: object, mode?: string }} change
 *   mode: the trip's ground mode, to move older ground legs stored as flights to transport first
 * @returns {object|null} null for an unknown kind or way
 */
export function withLegBooked(extras, { kind, way, fields, mode = '' } = {}) {
  if (!LEG_FIELDS[kind] || !WAYS.has(way)) return null;
  const clean = cleanLegFields(kind, fields);
  if (kind === 'flight') {
    const legs = isObject(extras?.flights) ? extras.flights : {};
    const leg = { ...(isObject(legs[way]) ? legs[way] : {}), ...clean };
    const route = routeFor(leg.route || '', clean.depart, clean.arrive);
    const next = route ? { ...leg, route } : leg;
    return { ...(extras || {}), flights: { ...legs, [way]: next } };
  }
  const base = normaliseTransportExtras(extras || {}, text(mode) || 'bus');
  const legs = isObject(base.transport) ? base.transport : {};
  return { ...base, transport: { ...legs, [way]: { ...(isObject(legs[way]) ? legs[way] : {}), ...clean } } };
}

// ===== Tables and tickets on stops =====

/** activities.booking, cleaned: { booked, time 'HH:MM', party, ref, url, name }. */
export function cleanStopBooking(fields = {}) {
  const party = Number.parseInt(fields.party, 10);
  return {
    booked: Boolean(fields.booked),
    time: cleanTime(fields.time),
    party: Number.isInteger(party) && party > 0 && party <= 99 ? party : null,
    ref: text(fields.ref, 40),
    url: link(fields.url),
    name: text(fields.name),
  };
}

/** The updateActivityById() updates for a stop booking: a booked time fixes the stop's start time. */
export function stopBookingUpdates(fields) {
  const booking = cleanStopBooking(fields);
  return { booking, ...(booking.booked && booking.time ? { startTime: booking.time } : {}), origin: 'user' };
}

/** The time slot a new stop at `time` goes in. */
export function slotForTime(time) {
  const hour = Number(cleanTime(time).slice(0, 2));
  if (!cleanTime(time)) return 'afternoon';
  return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
}

// ===== Trip snapshots =====

/** The parts of a trip a re-plan reads: { start_date, end_date, extras, itinerary_days }. */
export function tripSnapshot(trip) {
  return { start_date: trip?.start_date ?? null, end_date: trip?.end_date ?? null, extras: trip?.extras ?? {}, itinerary_days: trip?.itinerary_days ?? [] };
}

/** A new trip with one activity patched; the other days are the same objects. */
export function withActivityChanged(trip, activityId, patch) {
  const days = (trip?.itinerary_days || []).map((day) => {
    const acts = day.activities || [];
    if (!acts.some((a) => a.id === activityId)) return day;
    return { ...day, activities: acts.map((a) => (a.id === activityId ? { ...a, ...patch } : a)) };
  });
  return { ...trip, itinerary_days: days };
}

/** A new trip with `row` added to the day with id `dayId`. */
export function withActivityAdded(trip, dayId, row) {
  const days = (trip?.itinerary_days || []).map((day) => (day.id === dayId ? { ...day, activities: [...(day.activities || []), row] } : day));
  return { ...trip, itinerary_days: days };
}

/** Tells the page (and the re-plan offer) that a booking was saved. */
export function announceBookingSaved(tripId, before, after, target = globalThis) {
  target?.dispatchEvent?.(new CustomEvent(BOOKING_SAVED_EVENT, { detail: { tripId, before: tripSnapshot(before), after: tripSnapshot(after) } }));
}

// ===== Writes =====

/** One extras write; `build(fresh)` returns the new extras or null. */
async function writeExtras(trip, build, changeExtras) {
  let written = null;
  const { error } = await changeExtras(trip.id, (fresh) => {
    written = build(fresh || {});
    return written;
  });
  if (error || !written) return { error: error || 'stale', trip: null };
  return { error: null, trip: { ...trip, extras: written } };
}

/**
 * Save a stay: an existing one (`index`) or one the plan did not suggest (`isNew`).
 * @param {object} trip   the trip on screen
 * @param {{ index?: number, isNew?: boolean, city?: string, fields: object }} input
 * @returns {Promise<{ error: string|null, trip: object|null }>} trip: the trip after the change
 */
export function saveStay(trip, { index, isNew = false, city = '', fields } = {}, { changeExtras = changeTripExtras } = {}) {
  return writeExtras(trip, (fresh) => (isNew ? withNewStay(fresh, fields, { city }) : withStayBooked(fresh, index, fields)), changeExtras);
}

/**
 * Save a flight leg (extras.flights) or a ground leg (extras.transport).
 * @param {{ kind: 'flight'|'ground', way: 'outbound'|'inbound', fields: object }} input
 * @returns {Promise<{ error: string|null, trip: object|null }>}
 */
export function saveLeg(trip, { kind, way, fields } = {}, { changeExtras = changeTripExtras } = {}) {
  const mode = trip?.wizard_state?.transport?.mode || '';
  return writeExtras(trip, (fresh) => withLegBooked(fresh, { kind, way, fields, mode }), changeExtras);
}

/**
 * Book (or unbook) a stop already in the plan.
 * @returns {Promise<{ error: string|null, trip: object|null }>} error 'no_column' until migration 027 is applied
 */
export async function saveStopBooking(trip, activity, fields, { updateActivity = updateActivityById } = {}) {
  const updates = stopBookingUpdates(fields);
  const result = await updateActivity(activity.id, updates);
  if (result?.error) return { error: result.error, trip: null };
  if (result?.dropped?.includes('booking')) return { error: 'no_column', trip: null };
  const patch = { booking: updates.booking, origin: 'user', ...(updates.startTime ? { start_time: updates.startTime } : {}) };
  return { error: null, trip: withActivityChanged(trip, activity.id, patch) };
}

/**
 * A booking for a place not in the plan: a new stop on its day at its time.
 * @param {{ dayNumber: number, category?: string, fields: object, place?: { address?: string, lat?: number, lng?: number, placeId?: string }|null }} input
 * @returns {Promise<{ error: string|null, trip: object|null }>} error 'no_day', 'no_name' or the write's
 */
export async function addBookedStop(trip, { dayNumber, category = 'culture', fields = {}, place = null } = {}, { addActivity = addActivityToDay } = {}) {
  const day = (trip?.itinerary_days || []).find((d) => Number(d.day_number) === Number(dayNumber));
  if (!day?.id) return { error: 'no_day', trip: null };
  const booking = cleanStopBooking({ ...fields, booked: true });
  if (!booking.name) return { error: 'no_name', trip: null };
  const { data, error } = await addActivity(day.id, {
    title: booking.name, venueName: booking.name, venueAddress: text(place?.address, 300), placeId: text(place?.placeId, 200),
    latitude: Number.isFinite(place?.lat) ? place.lat : null, longitude: Number.isFinite(place?.lng) ? place.lng : null,
    startTime: booking.time, timeSlot: slotForTime(booking.time), category: text(category, 30) || 'culture',
    origin: 'user', booking,
  });
  if (error || !data) return { error: error || 'failed', trip: null };
  return { error: null, trip: withActivityAdded(trip, day.id, data) };
}
