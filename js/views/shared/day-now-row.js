// The clock marker of an open day: which day holds it and what it reads, and the timer that moves it.
// It follows the device clock read in the zone of the trip, never a location. The row itself is drawn
// with the sky rows (day-sky-rows.js, kind 'now'). Live is not defined here: the day is the one
// tripStatus() and rowOfToday() give the trip page and the dashboard.
import { tripStatus, zonedToday } from '../../lib/trip-status.js';
import { rowOfToday, zonedMinutes } from '../../lib/trip-overview-model.js';

const MINUTE_MS = 60000;
const twoDigits = (n) => String(n).padStart(2, '0');

/**
 * The day of a trip that is today in the zone of the trip, and the clock of that zone.
 * @param {object} trip the trips row: its dates and its zone are read
 * @param {Array<{ day_number?: number, date?: string|null }>} days the itinerary rows in display order
 * @param {Date|string|number} now
 * @param {string} [deviceZone] the zone of the machine when left out
 * @returns {{ index: number, time: string }|null} the position in `days` and 'HH:MM' (24 hour); null
 *   unless the trip is under way and today has a row of its own
 */
export function liveDayClock(trip, days, now, deviceZone) {
  const rows = Array.isArray(days) ? days : [];
  const stand = tripStatus(trip, rows, now, deviceZone);
  if (!stand.live || !rowOfToday(rows, stand.live, zonedToday(now, stand.zone, deviceZone))) return null;
  const minutes = zonedMinutes(now, stand.zone);
  return { index: stand.live.dayIndex, time: `${twoDigits(Math.floor(minutes / 60))}:${twoDigits(minutes % 60)}` };
}

/**
 * What the clock marker reads in one day of the trip: the rule "the live day only".
 * @param {object} trip the trips row with its itinerary_days
 * @param {object} day one of those rows, the very object
 * @param {Date|string|number} now
 * @param {string} [deviceZone]
 * @returns {string} 'HH:MM' for the row of the live day; '' for any other day
 */
export function nowTimeFor(trip, day, now, deviceZone) {
  const days = trip?.itinerary_days || [];
  const live = liveDayClock(trip, days, now, deviceZone);
  return live && days[live.index] === day ? live.time : '';
}

/** @returns {number} milliseconds from `now` (a Date or epoch milliseconds) to the next stroke of the minute: 1 to 60000 */
export function msToNextMinute(now) {
  return MINUTE_MS - (Number(now) % MINUTE_MS);
}

/**
 * Calls `tick` on every stroke of the minute: one timeout at a time, each set from the clock, so a
 * late one (a sleeping tab) is followed by one that is on the stroke again.
 * @param {() => void} tick
 * @param {{ now: () => number, set: (fn: () => void, ms: number) => *, clear: (id: *) => void }} [clock] the device's when left out
 * @returns {() => void} stops it
 */
export function everyMinute(tick, clock = { now: () => Date.now(), set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) }) {
  let timer = null;
  const arm = () => { timer = clock.set(() => { arm(); tick(); }, msToNextMinute(clock.now())); };
  arm();
  return () => clock.clear(timer);
}
