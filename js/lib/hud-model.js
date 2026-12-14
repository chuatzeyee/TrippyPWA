// What the glasses show (Even Realities G2): one model for the day view (Now is the day view of
// today), the menu, the lists, the stop detail and the fixed screens, built from one trip of the
// feed the trip-calendar function serves as .json. The day on screen is today unless one is asked for.
// Pure: `now` and the device zone are passed in, and nothing here reads the clock, the zone of the
// machine, storage or the network. The strings are clean text (the copy rule applied) but not yet
// checked for glyphs, clipped or laid out: the plugin's screens do that with hud-text.js.
import { tripStatus, zonedToday } from './trip-status.js';
import { isoToUtc } from './trip-extras.js';
import { clock, HUD_LIMITS } from './hud-text.js';
import { HUD_WORDS, clean, dateLine, dateOnly, dayRows, isObject, listOf } from './hud-rows.js';

import { tempRange, skyWord } from './hud-weather.js';
import { usablePosition, whereText } from './hud-geo.js';
import { countdownWords, stateWord, stopFacts, menuFor, dayFrame, dayInfo, pipsOf, daysList, menuOf, summaryOf, daysBetween } from './hud-days.js';

export { HUD_WORDS, countdownWords, stateWord, stopFacts, menuFor };

const W = HUD_WORDS;
const DAY_MINUTES = 1440;

function validZone(zone) {
  if (typeof zone !== 'string' || !zone) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: zone });
    return zone;
  } catch {
    return 'UTC';
  }
}

/** A valid Date for a Date, epoch ms or ISO text; null for anything else (never the clock). */
function toDate(value) {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

// Minutes after midnight in a zone. The same reading as zonedMinutes in trip-overview-model.js,
// written again because that module brings the locale, money and weather code with it.
function zonedMinutes(date, zone) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  const part = (type) => Number(parts.find((entry) => entry.type === type)?.value) || 0;
  return part('hour') * 60 + part('minute');
}

const clockIn = (date, zone) => (date ? clock(zonedMinutes(date, zone)) : '');

/**
 * The index of the next timed row at a minute of the day: the first row with a time that has not
 * passed. An untimed row is never the next one.
 * @param {Array<{ minutes: number|null }>} rows
 * @param {number|null} nowMinutes
 * @returns {number} -1 when there is none
 */
export function nextRowIndex(rows, nowMinutes) {
  if (!Number.isFinite(nowMinutes)) return -1;
  return listOf(rows).findIndex((row) => row && row.minutes !== null && row.minutes >= nowMinutes);
}

// The time, the title and the first fact. The screens cut it to the width and the bytes of a list
// item, so a long fact shows its start and is never left out whole.
function listLabel(row) {
  const base = [row.time, row.title].filter(Boolean).join('  ');
  return row.facts[0] ? `${base}, ${row.facts[0]}` : base;
}

// Rows still ahead first, then the ones that have passed.
// ponytail: at most 20 items (the list limit of the glasses); the earliest passed rows are dropped
// first. Real days have 5 to 12 rows; page the list when a day outgrows it.
function todayList(rows) {
  const entries = rows.map((row, rowIndex) => ({ label: listLabel(row), rowIndex, passed: row.passed }));
  const ahead = entries.filter((entry) => !entry.passed).slice(0, HUD_LIMITS.listItems);
  const room = HUD_LIMITS.listItems - ahead.length;
  const passed = entries.filter((entry) => entry.passed);
  return [...ahead, ...(room > 0 ? passed.slice(-room) : [])].map(({ label, rowIndex }) => ({ label, rowIndex }));
}

const byDayNumber = (a, b) => (Number(a.day_number) || 0) - (Number(b.day_number) || 0);

// The itinerary row of a day: the row dated that day, else the row with no date whose number is
// the day's (the rule of rowOfToday in trip-overview-model.js, for any day of the plan).
function dayRowOf(days, date, dayNumber) {
  return days.find((day) => dateOnly(day.date) === date)
    ?? days.find((day) => Number(day.day_number) === dayNumber && !dateOnly(day.date))
    ?? null;
}

// The typical weather of an itinerary row: its range in the unit asked for and the word for its
// sky; null when the row stores no temperature (a condition alone says nothing).
function weatherOf(dayRow, unit) {
  const range = tempRange(dayRow?.weather, unit);
  return range ? { range, sky: skyWord(dayRow.weather.condition) } : null;
}

function readyParts(feed, now, deviceZone, wanted, showEnded, { tempUnit, position }) {
  const trip = feed.trip;
  const days = listOf(trip.itinerary_days).filter(isObject).sort(byDayNumber);
  const status = tripStatus(trip, days, now, deviceZone);
  const start = dateOnly(trip.start_date);
  // A trip that has ended is shown only when it was asked for by name (the Trips list).
  if (!start || !(status.phase === 'live' || status.phase === 'upcoming' || (status.phase === 'past' && showEnded))) return null;
  const endDate = dateOnly(trip.end_date);
  const deviceToday = zonedToday(now, deviceZone, deviceZone);
  const frame = dayFrame({
    start, end: endDate && endDate >= start ? endDate : start, phase: status.phase,
    tripToday: zonedToday(now, status.zone, deviceZone), deviceToday, wanted,
  });
  const { date } = frame;
  const rowFor = (day, dayNumber) => dayRowOf(days, day, dayNumber);
  const dayRow = rowFor(date, daysBetween(start, date) + 1);
  // The estimate is read from the same itinerary row as the title.
  const day = { ...dayInfo(frame, clean(dayRow?.title)), weather: weatherOf(dayRow, tempUnit) };
  // The day of the plan is read in the zone of the trip, the time of day on the phone: the stops of
  // the day someone leaves home are in home time, and in the trip's own zone the two agree. A phone
  // still on the date before marks nothing as passed, one already on the next date marks it all.
  // Only today has a minute: on any other day nothing has passed and nothing is next.
  // ponytail: a phone with its automatic time zone switched off is out by the difference all trip;
  // give each stop a zone of its own when one plan spans two.
  const nowMinutes = day.isToday ? zonedMinutes(now, deviceZone) + DAY_MINUTES * daysBetween(date, deviceToday) : null;
  const plain = dayRows({ trip, day: dayRow, date, deviceToday, nowMinutes, refs: feed.refs === true, bookBy: day.isHome });
  const nextIndex = nextRowIndex(plain, nowMinutes);
  // Only the words leave: the position itself is in no part of the model.
  const from = usablePosition(position);
  const rows = plain.map((row, i) => ({ ...row, next: i === nextIndex, where: whereText(from, row.point) }));
  const next = nextIndex >= 0 ? rows[nextIndex] : null;
  const countdown = next ? countdownWords(next.minutes - nowMinutes) : '';
  const earlier = rows.filter((row) => row.passed).length;
  const ahead = rows.length - earlier;
  const title = clean(trip.title);
  return {
    trip: {
      id: trip.id ?? null, title, phase: status.phase, dayLine: status.text, date, dateLine: day.dateLine, dayTitle: day.title,
      start, end: frame.end, zone: status.zone,
    },
    rows, nextIndex, list: todayList(rows), day, nowMinutes, countdown, ahead, earlier,
    pips: pipsOf(frame),
    days: daysList(frame, (other, dayNumber) => clean(rowFor(other, dayNumber)?.title), (other, dayNumber) => tempRange(rowFor(other, dayNumber)?.weather, tempUnit)),
    menu: menuOf(day, rows, nextIndex),
    summary: summaryOf({ title, day, next, countdown, ahead }),
  };
}

// A fixed row has a key, as a detail pair has: the glasses choose its mark by it.
const NOT_LINKED = [['glasses', W.glasses, W.notLinked], ['step1', W.step1, W.step1Value], ['step2', W.step2, W.step2Value]];
const fixedRows = (pairs) => pairs.map(([key, label, value]) => ({ key, label, value }));

function fixedModel(state, base, pairs) {
  return {
    ...base, state, fixed: fixedRows(pairs), trip: null, rows: [], nextIndex: -1, list: [],
    day: null, nowMinutes: null, countdown: '', ahead: 0, earlier: 0, pips: null, days: [], menu: [], summary: [],
  };
}

function build({ feed = null, now, deviceZone, syncedAt = null, syncFailed = false, date = null, showEnded = false, tempUnit = 'C', position = null } = {}) {
  const device = validZone(deviceZone);
  const at = toDate(now);
  const synced = toDate(syncedAt);
  const failed = syncFailed === true;
  const base = {
    v: 2, zone: device, clock: clockIn(at, device), synced: clockIn(synced, device), syncFailed: failed,
    refs: isObject(feed) && feed.linked === true && feed.refs === true,
  };
  const syncFailedModel = () => fixedModel('sync-failed', base, [['sync', W.sync, [W.failed, base.clock].filter(Boolean).join(' ')]]);
  // Without a real `now` nothing can be placed in time, and a feed that is no object was never one.
  if (!at || (feed !== null && !isObject(feed))) return syncFailedModel();
  if (feed === null) return failed ? syncFailedModel() : fixedModel('not-linked', base, NOT_LINKED);
  if (feed.linked !== true) return fixedModel('not-linked', base, NOT_LINKED);
  const parts = isObject(feed.trip) ? readyParts(feed, at, device, date, showEnded === true, { tempUnit, position }) : null;
  if (!parts) return fixedModel('no-trip', base, [['trip', W.trip, W.noneUpcoming]]);
  return { ...base, state: 'ready', fixed: [], ...parts };
}

/**
 * The model of every glasses screen at one moment, for one day of one trip.
 * @param {object} given
 * @param {object|null} given.feed           { linked, refs, trip } (a version 1 or 2 answer, or the
 *   same three keys built from a stored trip); null when nothing is cached. Only those keys are read.
 * @param {Date|number|string} given.now     the moment to show (never read from the clock)
 * @param {string} given.deviceZone          the IANA zone of the phone
 * @param {number|null} [given.syncedAt]     epoch ms of the last fetch that succeeded
 * @param {boolean} [given.syncFailed]       the latest fetch failed
 * @param {string|null} [given.date]         'YYYY-MM-DD' of the day to show; null, or a date that is
 *   no day of the trip, is the home date: today for a live trip, the first day of an upcoming one,
 *   the last day of an ended one
 * @param {boolean} [given.showEnded]        true shows a trip that has ended (else it is no trip)
 * @param {string} [given.tempUnit]          'F' shows the typical weather in Fahrenheit; anything else in Celsius
 * @param {object|null} [given.position]     { lat, lng, accuracy, heading, ageMs } of the phone, or
 *   null. It is used to word `where` on each row and is never part of what is returned
 * @returns {{ v: 2, state: 'ready'|'not-linked'|'no-trip'|'sync-failed', zone: string, clock: string,
 *   synced: string, syncFailed: boolean, refs: boolean, fixed: Array<{ key: string, label: string, value: string }>,
 *   trip: { id: unknown, title: string, phase: 'live'|'upcoming'|'past', dayLine: string, date: string, dateLine: string,
 *     dayTitle: string, start: string, end: string, zone: string }|null,
 *   day: object|null, rows: object[], nextIndex: number, nowMinutes: number|null, countdown: string, ahead: number,
 *   earlier: number, list: Array<{ label: string, rowIndex: number }>, pips: { count: number, shown: number, today: number }|null,
 *   days: object[], menu: Array<{ id: string, label: string }>, summary: Array<[string, string]> }}
 *   trip.date, dateLine and dayTitle describe the day on screen, dayLine where the trip stands.
 *   day.weather is { range, sky } or null and days[i].weather the range or ''; each row has `point`
 *   ({ lat, lng } or null, from the plan) and `where` ("Here", "About 400 m NE" or '').
 *   passed, nextIndex, nowMinutes and countdown are worked out only when the day on screen is today.
 *   Never throws: a feed it cannot read gives the sync-failed model.
 */
export function buildHud(given) {
  try {
    return build(given);
  } catch {
    // ponytail: one answer for any feed that cannot be read; the cache is kept by the plugin and
    // the next good fetch replaces it. Tell the cases apart when a real one turns up.
    const zone = validZone(given?.deviceZone);
    const time = clockIn(toDate(given?.now), zone);
    return fixedModel('sync-failed', { v: 2, zone, clock: time, synced: '', syncFailed: true, refs: false }, [['sync', W.sync, [W.failed, time].filter(Boolean).join(' ')]]);
  }
}
