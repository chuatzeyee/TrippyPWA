// The sky rows of an open day: sunrise, sunset and each major temperature shift, set among the stops
// by time. Nothing here is stored or fetched: the sun comes from js/lib/sun.js, the temperature
// through the day from js/lib/day-climate.js (an estimate from the day's typical low and high).
// Pure: a day and its trip in, rows or markup out. A day with nothing to go on gives no row.
// The clock marker of the live day is one more row here (kind 'now'): the caller passes its time
// (day-now-row.js says which day is live and what the clock reads); it is merged and drawn like the rest.
import { attr, esc, visuallyHidden } from './html.js';
import { icon } from './icons.js';
import { sunTimes } from '../../lib/sun.js';
import { tempAt, tempShifts } from '../../lib/day-climate.js';
import { formatClock, formatTemp } from '../../lib/locale.js';
import { tripZone } from '../../lib/trip-status.js';

/** @typedef {{ kind: 'sunrise'|'sunset'|'warmer'|'colder', time: string, tempC: number|null }} SkyRow time is 'HH:MM', 24 hour */

const KINDS = Object.freeze({
  sunrise: { label: 'Sunrise', glyph: 'wx-sun-horizon' },
  sunset: { label: 'Sunset', glyph: 'wx-sun-horizon' },
  warmer: { label: 'Warmer', glyph: 'wx-warmer' },
  colder: { label: 'Colder', glyph: 'wx-colder' },
});
const ICON_PX = 16;
const NOON = 12 * 60;
const DAY_MINUTES = 24 * 60;
const SMALL_HOURS_END = 5 * 60;   // a stop before 05:00 that follows an afternoon or evening stop is after midnight
const CLOCK_24H = /^([01]\d|2[0-3]):([0-5]\d)$/;
const STOP_CLOCK = /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i;

const listOf = (value) => (Array.isArray(value) ? value : []);
const isObject = (value) => value !== null && typeof value === 'object';
const twoDigits = (n) => String(n).padStart(2, '0');

/** @returns {number|null} minutes after midnight of a stop's time ("09:30", "9:30:00", "1:00 PM"), else null */
function stopMinutes(time) {
  const match = typeof time === 'string' ? STOP_CLOCK.exec(time.trim()) : null;
  if (!match) return null;
  const meridiem = (match[3] || '').toUpperCase();
  const hour = meridiem ? (Number(match[1]) % 12) + (meridiem === 'PM' ? 12 : 0) : Number(match[1]);
  return hour < 24 && Number(match[2]) < 60 ? hour * 60 + Number(match[2]) : null;
}
const rowMinutes = (row) => (isObject(row) && typeof row.time === 'string' && CLOCK_24H.test(row.time) ? stopMinutes(row.time) : null);

const clockOf = (minutes) => `${twoDigits(Math.floor(minutes / 60))}:${twoDigits(minutes % 60)}`;

/**
 * The rows in the order of the day, each with the minute it is placed by. That is its clock, but for a
 * sunset whose clock is before the sunrise of the same list: in a midsummer night of the far north the
 * sun sets after midnight ("00:04"), so that row belongs after the day, not before its sunrise.
 * @param {ReadonlyArray<SkyRow>} rows rows with a clock time
 * @returns {Array<{ row: SkyRow, minutes: number }>}
 */
function inDayOrder(rows) {
  const sunrise = rows.find((row) => row.kind === 'sunrise');
  const rise = sunrise ? rowMinutes(sunrise) : null;
  const afterMidnight = (row) => row.kind === 'sunset' && rise !== null && rowMinutes(row) < rise;
  return rows
    .map((row, index) => ({ row, index, minutes: rowMinutes(row) + (afterMidnight(row) ? DAY_MINUTES : 0) }))
    .sort((a, b) => a.minutes - b.minutes || a.index - b.index)
    .map(({ row, minutes }) => ({ row, minutes }));
}

/**
 * The stops' times as minutes of one evening that runs on: once a stop in the small hours follows a
 * stop of the afternoon or evening ("22:00", then "00:30"), it and every later stop count as the next
 * day (24 hours are added), so a late evening row is not set after them.
 * @param {Array<object>} stops the day's stops in display order
 * @returns {Array<number|null>} one entry per stop; null for a stop with no time
 */
function stopTimeline(stops) {
  return stops.reduce(({ times, last, past }, stop) => {
    const clock = isObject(stop) ? stopMinutes(stop.start_time) : null;
    if (clock === null) return { times: [...times, null], last, past };
    const nowPast = past || (last !== null && last >= NOON && clock < SMALL_HOURS_END);
    return { times: [...times, clock + (nowPast ? DAY_MINUTES : 0)], last: clock, past: nowPast };
  }, { times: [], last: null, past: false }).times;
}

/**
 * Where the shifts of a day are measured: from its first stop with a time (else from sunrise) to the
 * later of its last stop and the sunset, so no row trails hours after the plan ends. The end is left
 * open (the end of the day) when no stop has a time, or when the stops or the sunset run past midnight.
 * @returns {{ from: string|null, to: string|null }}
 */
function shiftSpan(stops, sunrise, sunset) {
  const times = stopTimeline(stops).filter((minutes) => minutes !== null);
  if (!times.length) return { from: sunrise, to: null };
  const set = sunset ? stopMinutes(sunset) : null;
  const rise = sunrise ? stopMinutes(sunrise) : null;
  const setPast = set !== null && rise !== null && set < rise;
  const end = Math.max(times[times.length - 1], set ?? 0);
  return { from: clockOf(times[0]), to: setPast || end >= DAY_MINUTES ? null : clockOf(end) };
}

/** @returns {{ lat: number, lng: number }|null} a place from two stored coordinates; 0, 0 is a missing place */
function placeOf(lat, lng) {
  const filled = (value) => typeof value === 'number' || (typeof value === 'string' && value.trim() !== '');
  if (!filled(lat) || !filled(lng)) return null;
  const place = { lat: Number(lat), lng: Number(lng) };
  const real = Number.isFinite(place.lat) && Number.isFinite(place.lng) && (place.lat !== 0 || place.lng !== 0);
  return real ? place : null;
}

/** Where the sun is read for a day: its first stop with coordinates, else the first destination of the trip. */
function dayPlace(stops, trip) {
  const ws = isObject(trip) && isObject(trip.wizard_state) ? trip.wizard_state : {};
  const destination = ws.multiCity ? listOf(ws.destinations)[0] : ws.destination;
  return stops.map((stop) => placeOf(stop.latitude, stop.longitude)).find(Boolean)
    || (isObject(destination) ? placeOf(destination.lat, destination.lng) : null);
}

/** The sun of a day, or no times: without a date, a place or a zone the trip itself names. */
function daySun(day, stops, trip) {
  const place = dayPlace(stops, trip);
  const timeZone = tripZone(isObject(trip) ? trip : {}, '');   // the device zone would print another city's clock
  const date = typeof day.date === 'string' ? day.date : '';
  const sun = place && timeZone && date ? sunTimes({ ...place, date, timeZone }) : null;
  return { sunrise: sun?.sunrise ?? null, sunset: sun?.sunset ?? null };
}

/**
 * The sky rows of one day, in time order.
 * Sun rows need the day's date, a place (its first stop with coordinates, else the trip's first
 * destination) and the zone of the trip. Shift rows need the day's low and high; they are measured from
 * the first stop with a time, else from sunrise, and are left out when neither exists. They end with the
 * later of the last stop and the sunset. A sunset after midnight is the last row.
 * @param {{ date?: string|null, weather?: { lowC: *, highC: * }|null, activities?: Array<object> }} day an itinerary day
 * @param {object} trip the trips row: timezone and wizard_state are read
 * @returns {ReadonlyArray<SkyRow>} empty when nothing is known; never throws
 */
export function daySkyRows(day, trip) {
  if (!isObject(day)) return Object.freeze([]);
  const stops = listOf(day.activities).filter(isObject);
  const { sunrise, sunset } = daySun(day, stops, trip);
  const weather = isObject(day.weather) ? { lowC: day.weather.lowC, highC: day.weather.highC, sunrise, sunset } : null;
  const { from, to } = shiftSpan(stops, sunrise, sunset);
  const sunRow = (kind, time) => (time ? [{ kind, time, tempC: weather ? tempAt(weather, time) : null }] : []);
  const shifts = weather && from ? tempShifts(weather, { from, to }).map(({ time, tempC, direction }) => ({ kind: direction, time, tempC })) : [];
  const known = [...sunRow('sunrise', sunrise), ...shifts, ...sunRow('sunset', sunset)]
    .filter((row) => Object.hasOwn(KINDS, row.kind) && rowMinutes(row) !== null);
  return Object.freeze(inDayOrder(known).map(({ row }) => Object.freeze(row)));
}

/**
 * Where each row goes in the stop list. A stop keeps its place, with or without a time; a row goes
 * before the first stop with a later time, and after the last stop when none is later. When no stop
 * has a time, the morning rows lead and the rest end the list. Stops that run past midnight count as
 * the next day, and so does a sunset whose clock is before the sunrise.
 * @param {Array<{ start_time?: string|null }>} stops the day's stops in display order
 * @param {ReadonlyArray<SkyRow>} rows
 * @returns {Array<Array<SkyRow>>} one list per stop (the rows before it), then one for the end of the list
 */
export function mergeSkyRows(stops, rows) {
  const times = stopTimeline(listOf(stops));
  const timed = times.some((minutes) => minutes !== null);
  const slotOf = (minutes) => {
    if (!timed) return minutes < NOON ? 0 : times.length;
    const later = times.findIndex((stopTime) => stopTime !== null && stopTime > minutes);
    return later === -1 ? times.length : later;
  };
  const placed = inDayOrder(listOf(rows).filter((row) => rowMinutes(row) !== null))
    .map(({ row, minutes }) => ({ row, slot: slotOf(minutes) }));
  return Array.from({ length: times.length + 1 }, (_, slot) => placed.filter((entry) => entry.slot === slot).map((entry) => entry.row));
}

/** The time as a stop prints it: the clock, with AM or PM in its own small span on the 12 hour clock. */
function timeHtml(time) {
  const [clock, meridiem] = formatClock(time).split(' ');
  return meridiem ? `${esc(clock)}<span class="td-activity-meridiem">${esc(meridiem)}</span>` : esc(clock);
}

/**
 * The clock marker: the time now in a box in the stops' time column (AM or PM hangs under the box, as
 * under any time of the list), a mark on their rail and a line across the row. No word is drawn; a
 * screen reader gets "Now, 13:40".
 * @param {{ kind: 'now', time: string }} row time is 'HH:MM', 24 hour
 * @returns {string} one <div class="tv-sky tv-now" data-sky="now">; '' without a clock time
 */
function nowRowHtml(row) {
  if (rowMinutes(row) === null) return '';
  const [clock, meridiem] = formatClock(row.time).split(' ');
  return '<div class="tv-sky tv-now" data-sky="now">'
    + `<div class="tv-sky-time" aria-hidden="true"><b class="tv-now-chip">${esc(clock)}</b>${meridiem ? `<span class="td-activity-meridiem">${esc(meridiem)}</span>` : ''}</div>`
    + '<div class="tv-sky-rail" aria-hidden="true"></div><div class="tv-now-line" aria-hidden="true"></div>'
    + `${visuallyHidden(`Now, ${formatClock(row.time)}`)}</div>`;
}

/**
 * One sky row: the time in the stops' time column, a mark on their rail, then icon, label and the
 * estimated temperature. A screen reader gets the row as one phrase; the drawn parts are hidden from it.
 * The time and the temperature follow the user's display preferences.
 * @param {SkyRow} row
 * @returns {string} one <div class="tv-sky" data-sky="<kind>">; '' for a row it cannot draw
 */
export function skyRowHtml(row) {
  if (isObject(row) && row.kind === 'now') return nowRowHtml(row);
  if (!isObject(row) || !Object.hasOwn(KINDS, row.kind) || rowMinutes(row) === null) return '';
  const { label, glyph } = KINDS[row.kind];
  const temp = formatTemp(row.tempC);
  const words = [formatClock(row.time), label.toLowerCase(), temp ? `about ${temp}` : ''].filter(Boolean).join(', ');
  return `<div class="tv-sky"${attr('data-sky', row.kind)}>`
    + `<div class="tv-sky-time" aria-hidden="true">${timeHtml(row.time)}</div>`
    + '<div class="tv-sky-rail" aria-hidden="true"></div>'
    + `<div class="tv-sky-fact" aria-hidden="true">${icon(glyph, ICON_PX)}<span class="tv-sky-label">${esc(label)}</span>`
    + `${temp ? `<span class="tv-sky-temp">${esc(temp)}</span>` : ''}</div>`
    + `${visuallyHidden(words)}</div>`;
}

/**
 * The sky rows of a day as markup, ready to set into its stop list.
 * @param {object} day an itinerary day
 * @param {object} trip the trips row
 * @param {string} [nowTime] 'HH:MM' on the live day: the clock marker joins the rows, after a row of the same minute
 * @returns {string[]} one string per stop (what goes before it; often '') and one for the end of the list
 */
export function daySkySlots(day, trip, nowTime = '') {
  const stops = isObject(day) ? listOf(day.activities) : [];
  const rows = nowTime ? [...daySkyRows(day, trip), { kind: 'now', time: nowTime }] : daySkyRows(day, trip);
  return mergeSkyRows(stops, rows).map((slot) => slot.map(skyRowHtml).join(''));
}
