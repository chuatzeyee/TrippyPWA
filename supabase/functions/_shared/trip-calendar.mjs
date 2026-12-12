// A trip as calendar events (days, timed stops, stays, luggage, book-by dates, flights and ground
// legs), for two consumers: a subscribed feed (calendarIcs, one VCALENDAR with every event) and a
// CalDAV writer (eventIcs, one resource per event, with eventHash to detect change).
// Pure: plain JS with no runtime APIs beyond Intl and Date, loadable by Deno, Node and the
// browser. It reads no clock (today is passed in, DTSTAMP comes from trips.updated_at), no
// storage and no network, and never changes what it is given. A fact whose data is missing is
// left out, never guessed. Its only state is a memo of Intl formatters, which changes no result.
// Text helpers are in trip-calendar-text.mjs, encoding in trip-calendar-ics.mjs.
//
// Known limits, each kept on purpose:
//   One zone per trip (trips.timezone, else the first destination's, as the app's tripZone) places
//   every timed stop. A stop in another zone (a later city of a multi-city trip, or a stop at home
//   before the flight out or after the flight back) is off by the difference between the zones.
//   A leg is a floating local time, because airports and stations are stored with no zone: its
//   start is local to where it leaves and its end local to where it arrives, so its length on a
//   calendar is off by the difference between those two zones.
//   A book-by event comes only from a date written on the item (`by`), and is hidden only by the
//   item's own tick. The dates the app works out from a note's lead time, and the app's single
//   "Reservations" tick, are not read.
import { legTimes, parseLegTime } from './booking-facts.mjs';
import {
  DAY_MS, isObject, rows, isoToUtc, dateOnly, addDays, clockMinutes, clockText, sortStops, isZone, tripZoneOf,
  line, lines, capLines, shortHash, checklistKey, isTicked, asciiUid,
} from './trip-calendar-text.mjs';

export { eventLines, calendarIcs, eventIcs, eventHash } from './trip-calendar-ics.mjs';

// ----- Wall time in a zone -----

const wallFormats = new Map(); // zone -> Intl.DateTimeFormat

function wallFormat(zone) {
  if (!wallFormats.has(zone)) {
    wallFormats.set(zone, new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }));
  }
  return wallFormats.get(zone);
}

/** The wall time a zone shows at an instant, as if it were UTC (epoch ms). */
function wallAt(instant, zone) {
  const p = Object.fromEntries(wallFormat(zone).formatToParts(new Date(instant)).map((part) => [part.type, Number(part.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
}

/**
 * A wall time in a zone as a UTC instant, using Intl only: the wall time is first taken as UTC,
 * read back in the zone a day before and a day after (the offsets on either side of any change),
 * and corrected by each. A local time that happens twice (clocks going back) is the first of the
 * two; one that does not exist (clocks going forward) is read with the offset before the change,
 * so it lands after the gap by the same amount (03:30 in a 03:00 to 04:00 gap is 04:30).
 * @param {string} date  'YYYY-MM-DD'
 * @param {string} time  'HH:MM' (or 'H:MM'), 24-hour
 * @param {string} zone  an IANA zone
 * @returns {number|null} epoch ms; null for a date, time or zone that is not real
 */
export function zonedInstant(date, time, zone) {
  const day = isoToUtc(date);
  const m = typeof time === 'string' ? /^(\d{1,2}):(\d{2})$/.exec(time) : null;
  if (day === null || !m || Number(m[1]) > 23 || Number(m[2]) > 59 || !isZone(zone)) return null;
  const wall = day + (Number(m[1]) * 60 + Number(m[2])) * 60_000;
  const offsetAt = (instant) => wallAt(instant, zone) - instant;
  const before = wall - offsetAt(wall - DAY_MS);
  const after = wall - offsetAt(wall + DAY_MS);
  const real = [before, after].filter((instant) => wallAt(instant, zone) === wall);
  return real.length ? Math.min(...real) : before;
}

/** The local 'YYYY-MM-DDTHH:MM' a zone shows at an instant. */
const wallText = (instant, zone) => new Date(wallAt(instant, zone)).toISOString().slice(0, 16);

// ----- Which trips -----

const NOT_READY = ['generating', 'failed'];

const before = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The trips a calendar should hold, in start order (then id): dated plans that are not being
 * generated, did not fail, are not an unfinished import (extras.importPending) or a comparison
 * row (wizard_state.compareOf), and ended yesterday at the earliest. A plan needs both a start
 * and an end date; every status but 'generating' and 'failed' is kept.
 * @param {object[]} trips  trips rows from `select *`: the comparison mark is read from
 *   wizard_state, which the app's list projection does not carry (its import_pending is read)
 * @param {{ today: string }} options  'YYYY-MM-DD'; required, the clock is never read
 * @returns {object[]} a new array
 */
export function calendarTrips(trips, options) {
  const { today } = options ?? {};
  if (isoToUtc(today) === null) throw new TypeError("trip-calendar: `today` must be a 'YYYY-MM-DD' date (it is never read from the clock)");
  const from = addDays(today, -1);
  const compareOf = (trip) => (typeof trip.wizard_state?.compareOf === 'string' ? trip.wizard_state.compareOf.trim() : '');
  return rows(trips)
    .filter((trip) => dateOnly(trip.start_date) && dateOnly(trip.end_date) && !NOT_READY.includes(String(trip.status ?? '').trim().toLowerCase())
      && !trip.extras?.importPending && !trip.import_pending && !compareOf(trip) && dateOnly(trip.end_date) >= from)
    .map((trip, position) => ({ trip, position }))
    .sort((a, b) => before(dateOnly(a.trip.start_date), dateOnly(b.trip.start_date)) || before(String(a.trip.id), String(b.trip.id)) || a.position - b.position)
    .map(({ trip }) => trip);
}

// ----- Event parts -----

const body = (parts) => capLines(parts.filter(Boolean).join('\n'));
const labelled = (label, value) => (value ? `${label}: ${value}` : '');
const reference = (refs, value) => (refs && line(value) ? `Reference ${line(value)}` : '');
const fromTo = (from, to) => (from && to ? `${from} to ${to}` : from ? `from ${from}` : to ? `to ${to}` : '');
const titled = (head, tail) => (head && tail ? `${head}: ${tail}` : head || tail);
const capital = (word) => (word ? word[0].toUpperCase() + word.slice(1) : '');

const allDay = (date) => ({ allDay: true, start: date, end: addDays(date, 1) });

/** A timed start (and end, `minutes` later): an instant with a zone, a floating local time without one. */
function timed(date, clock, zone, minutes = null) {
  const instant = zone ? zonedInstant(date, clockText(clock), zone) : null;
  if (instant !== null) return { allDay: false, start: instant, end: minutes === null ? null : instant + minutes * 60_000 };
  const local = isoToUtc(date) + clock * 60_000;
  const text = (ms) => new Date(ms).toISOString().slice(0, 16);
  return { allDay: false, start: text(local), end: minutes === null ? null : text(local + minutes * 60_000) };
}

function geoOf(activity) {
  const num = (v) => (typeof v === 'number' || (typeof v === 'string' && v.trim()) ? Number(v) : NaN);
  const lat = num(activity.latitude);
  const lng = num(activity.longitude);
  // 0, 0 is an unset pair of columns, not a place on a trip.
  const ok = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
  return ok ? { lat, lng } : null;
}

function placeOf(title, venueName, venueAddress) {
  const name = line(venueName);
  const address = line(venueAddress);
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  const keepName = name && !same(name, title) && !address.toLowerCase().startsWith(name.toLowerCase());
  return [keepName ? name : '', address].filter(Boolean).join(', ');
}

function bookedLine(booking) {
  if (!isObject(booking) || booking.booked !== true) return '';
  const clock = clockMinutes(booking.time);
  const party = Number(booking.party);
  const people = Number.isInteger(party) && party >= 1 && party <= 99 && booking.party !== true ? `for ${party} ${party === 1 ? 'person' : 'people'}` : '';
  return ['Booked', clock === null ? '' : clockText(clock), people].filter(Boolean).join(' ');
}

/** Whether a stop is travel: its category names transport, travel, a flight, an arrival or a departure, in any case. */
const isTravel = (category) => typeof category === 'string' && /\b(transport|travel|flight|arrival|departure)\b/i.test(category);

const SLOT_WORDS = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' };

function dayEvents(day, position, ctx) {
  const date = dateOnly(day.date);
  if (!date) return [];
  const number = Number.isInteger(Number(day.day_number)) && Number(day.day_number) >= 1 ? Number(day.day_number) : position + 1;
  const dayKey = day.id ?? `${ctx.tripId}-${number}`;
  const stops = sortStops(rows(day.activities));
  const stopLines = stops.map((stop) => {
    const title = line(stop.title);
    const clock = clockMinutes(stop.start_time);
    const when = clock !== null ? clockText(clock) : SLOT_WORDS[stop.time_slot] || '';
    return title ? [when, title].filter(Boolean).join('  ') : '';
  });
  const dayEvent = { uid: `day-${dayKey}`, kind: 'day', ...allDay(date), summary: titled(`Day ${number}`, line(day.title)), description: body(stopLines) };
  const stopEvents = stops.flatMap((stop, index) => {
    const clock = clockMinutes(stop.start_time);
    const title = line(stop.title) || line(stop.venue_name);
    if (clock === null || !title) return [];
    // A travel stop at the very moment a leg event starts or ends is that leg again: the leg
    // event stands for it (and, unlike the stop, is not read in the zone of the trip).
    if (isTravel(stop.category) && ctx.legMoments.has(`${date}T${clockText(clock)}`)) return [];
    const minutes = typeof stop.duration_minutes === 'number' && stop.duration_minutes >= 5 && stop.duration_minutes <= 1440 ? stop.duration_minutes : null;
    const booking = isObject(stop.booking) ? stop.booking : {};
    const booked = booking.booked === true;
    return [{
      uid: `stop-${stop.id ?? `${dayKey}-${index + 1}`}`, kind: 'stop', ...timed(date, clock, ctx.zone, minutes), summary: title,
      location: placeOf(title, stop.venue_name, stop.venue_address),
      description: body([
        bookedLine(booking), booked ? reference(ctx.refs, booking.ref || booking.bookingRef) : '',
        labelled('Getting there', lines(stop.getting_there)), labelled('Tips', lines(stop.tips)), labelled('Notes', lines(stop.notes)),
      ]),
      geo: geoOf(stop), alarmMinutes: isTravel(stop.category) || booked ? 30 : null,
    }];
  });
  return [dayEvent, ...stopEvents];
}

function stayEvents(stay, ctx) {
  const name = line(stay.name);
  const location = line(stay.address) || [line(stay.area), line(stay.city)].filter(Boolean).join(', ');
  const description = reference(ctx.refs, stay.bookingRef);
  const one = (kind, words, date) => (isoToUtc(date) === null ? [] : [{
    uid: `${kind}-${ctx.tripId}-${shortHash(`${stay.name ?? ''}|${date}`)}`, kind, ...allDay(date), summary: titled(words, name), location, description,
  }]);
  return [...one('checkin', 'Check in', stay.checkIn), ...one('checkout', 'Check out', stay.checkOut)];
}

function luggageEvents(hop, ctx) {
  if (isoToUtc(hop.sendOn) === null) return [];
  const [from, to] = [line(hop.from), line(hop.to)];
  const id = `${hop.from ?? ''}|${hop.to ?? ''}`;
  const clock = clockMinutes(hop.sendBy) ?? clockMinutes(parseLegTime(hop.sendBy).time);
  const send = {
    uid: `luggage-${ctx.tripId}-${shortHash(`${id}|${hop.sendOn}`)}`, kind: 'luggage',
    ...(clock === null ? allDay(hop.sendOn) : timed(hop.sendOn, clock, ctx.zone)),
    summary: titled(clock === null ? 'Send luggage' : `Send luggage by ${clockText(clock)}`, fromTo(from, to)),
    description: body([labelled('Carrier', line(hop.carrier)), labelled('Arrives', line(hop.arrives)), reference(ctx.refs, hop.ref), labelled('Notes', lines(hop.note))]),
    alarmMinutes: clock === null ? null : 60,
  };
  const arrival = isoToUtc(hop.arrives) === null ? [] : [{
    uid: `luggage-arrives-${ctx.tripId}-${shortHash(`${id}|${hop.arrives}`)}`, kind: 'luggage', ...allDay(hop.arrives), summary: titled('Luggage arrives', to),
  }];
  return [send, ...arrival];
}

function bookByEvents(group, ctx) {
  return rows(group.items)
    .filter((item) => line(item.label) && isoToUtc(item.by) !== null && !isTicked(ctx.ticks, group.group, item))
    .map((item) => ({
      uid: `bookby-${ctx.tripId}-${checklistKey(group.group, item)}`, kind: 'bookby', ...allDay(item.by),
      summary: `Book by today: ${line(item.label)}`, description: body([lines(item.note)]),
    }));
}

/**
 * The legs that become events. The end is the arrival only when the arrival is written with its
 * own date and comes out later than the departure; a time alone would need its day guessed (the
 * same day or the next), so it is given as an 'Arrives' line instead, as is any other arrival
 * that cannot be the end.
 */
function legEvents(extras, ctx) {
  return ['flights', 'transport'].flatMap((source) => ['outbound', 'inbound'].flatMap((way) => {
    const leg = isObject(extras[source]) ? extras[source][way] : null;
    if (!isObject(leg)) return [];
    const { depart } = legTimes(leg, ctx.dates);
    if (!depart.date || !depart.time || isoToUtc(depart.date) === null) return [];
    const arrive = parseLegTime(leg.arrive, ctx.dates);
    const arriveDate = isoToUtc(arrive.date) === null ? '' : arrive.date;
    const start = `${depart.date}T${depart.time}`;
    const landed = arriveDate && arrive.time ? `${arriveDate}T${arrive.time}` : '';
    const end = landed > start ? landed : null;
    const between = fromTo(line(leg.from), line(leg.to));
    const flight = source === 'flights';
    const summary = flight
      ? titled(['Flight', line(leg.flightNumber)].filter(Boolean).join(' '), line(leg.route) || between)
      : titled(capital(line(leg.mode)), between || line(leg.route));
    return [{
      uid: `leg-${ctx.tripId}-${source}-${way}`, kind: 'leg', allDay: false, start, end, summary,
      description: body([
        reference(ctx.refs, leg.bookingRef), labelled('Seats', line(leg.seats)), labelled('Baggage', line(leg.baggage)),
        end === null ? labelled('Arrives', [arriveDate, arrive.time].filter(Boolean).join(' ')) : '',
      ]),
      alarmMinutes: flight ? 120 : 30,
    }];
  }));
}

/**
 * Uids made printable ASCII of at most 200 characters, no two alike: the first holder of a uid
 * keeps it, a later one gains the first number ('-2', '-3') that no event holds or has been given.
 */
function uniqueUids(events) {
  const bases = events.map((event) => asciiUid(event.uid));
  const taken = new Set(bases);
  const given = new Set();
  const free = (base) => {
    if (!given.has(base)) return base;
    const numbered = (n) => `${base.slice(0, 190)}-${n}`;
    let n = 2;
    while (taken.has(numbered(n)) || given.has(numbered(n))) n += 1;
    return numbered(n);
  };
  return events.map((event, index) => {
    const uid = free(bases[index]);
    given.add(uid);
    return { ...event, uid };
  });
}

/** An app address a link may be built on: http or https, printable ASCII, any fragment of its own dropped. Else ''. */
function appBase(appUrl) {
  const base = typeof appUrl === 'string' ? appUrl.trim().split('#')[0] : '';
  return /^https?:\/\/[\x21-\x7e]+$/i.test(base) ? base : '';
}

/**
 * Every calendar event of one trip, sorted by start (all-day first within a date, an instant
 * read in the zone of the trip) then uid.
 * @param {object} trip  the raw row: trips columns plus itinerary_days[] each with activities[].
 *   A row with no id gives no events: its uids could not be told from another trip's.
 * @param {{ appUrl?: string, refs?: boolean }} [options]  appUrl: where the app lives (http or
 *   https), for the link back to the trip; refs: whether booking references may be written (off
 *   by default, on only for `true`)
 * @returns {Array<{ uid: string, kind: string, allDay: boolean, start: string|number, end: string|number|null,
 *   summary: string, location: string, description: string, geo: { lat: number, lng: number }|null,
 *   url: string, alarmMinutes: number|null, stamp: number }>}
 */
export function tripEvents(trip, options) {
  const { appUrl = '', refs = false } = options ?? {};
  const tripId = isObject(trip) ? String(trip.id ?? '') : '';
  if (!tripId) return [];
  const extras = isObject(trip.extras) ? trip.extras : {};
  const zone = tripZoneOf(trip);
  const base = { tripId, zone, refs: refs === true, ticks: extras.prep?.ticks?.checklist, dates: { start: trip.start_date, end: trip.end_date } };
  const legs = legEvents(extras, base);
  const ctx = { ...base, legMoments: new Set(legs.flatMap((leg) => [leg.start, leg.end]).filter(Boolean)) };
  const stamp = Date.parse(trip.updated_at) || 0;
  const url = appBase(appUrl) ? `${appBase(appUrl)}#/trip/${encodeURIComponent(tripId)}` : '';
  const days = rows(trip.itinerary_days).map((day, position) => ({ day, position }))
    .sort((a, b) => (Number(a.day.day_number) || 0) - (Number(b.day.day_number) || 0) || a.position - b.position);
  const found = [
    ...days.flatMap(({ day }, position) => dayEvents(day, position, ctx)),
    ...rows(extras.accommodation).flatMap((stay) => stayEvents(stay, ctx)),
    ...rows(extras.luggage).flatMap((hop) => luggageEvents(hop, ctx)),
    ...rows(extras.bookingChecklist).flatMap((group) => bookByEvents(group, ctx)),
    ...legs,
  ].map((event) => ({ location: '', description: '', geo: null, alarmMinutes: null, ...event, url, stamp }));
  const sortKey = (event) => (typeof event.start === 'number' ? wallText(event.start, zone) : event.start);
  return uniqueUids(found)
    .map((event) => ({ event, key: sortKey(event) }))
    .sort((a, b) => before(a.key, b.key) || before(a.event.uid, b.event.uid))
    .map(({ event: { uid, kind, allDay: whole, start, end, summary, location, description, geo, url: link, alarmMinutes, stamp: at } }) =>
      ({ uid, kind, allDay: whole, start, end, summary, location, description, geo, url: link, alarmMinutes, stamp: at }));
}
