// What the glasses show (Even Realities G2): one model for the Now rail, the Today list, the Stop
// detail and the fixed screens, built from the feed the trip-calendar function serves as .json.
// Pure: `now` and the device zone are passed in, and nothing here reads the clock, the zone of the
// machine, storage or the network. The strings are clean text (the copy rule applied) but not yet
// checked for glyphs, clipped or laid out: the plugin's screens do that with hud-text.js.
import { tripStatus, tripZone, zonedToday } from './trip-status.js';
import { isoToUtc } from './trip-extras.js';
import { clock, HUD_LIMITS } from './hud-text.js';
import { HUD_WORDS, clean, dateLine, dateOnly, dayRows, isObject, listOf } from './hud-rows.js';

export { HUD_WORDS };

const W = HUD_WORDS;
const DAY_MINUTES = 1440;
const DAY_MS = 86400000;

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

// The itinerary row of today for a live plan: the one tripStatus points at, unless it is dated
// another day (rowOfToday in trip-overview-model.js). An upcoming plan previews its first day.
function dayRowOf(days, status, date) {
  if (status.phase === 'live') {
    const found = status.live && status.live.dayIndex !== null ? days[status.live.dayIndex] : null;
    return found && (dateOnly(found.date) || date) === date ? found : null;
  }
  return days.find((day) => dateOnly(day.date) === date)
    ?? days.find((day) => Number(day.day_number) === 1 && !dateOnly(day.date))
    ?? null;
}

function readyParts(feed, now, deviceZone) {
  const trip = feed.trip;
  const days = listOf(trip.itinerary_days).filter(isObject).sort(byDayNumber);
  const status = tripStatus(trip, days, now, deviceZone);
  if (status.phase !== 'live' && status.phase !== 'upcoming') return null;
  const live = status.phase === 'live';
  const date = live ? zonedToday(now, tripZone(trip, deviceZone), deviceZone) : dateOnly(trip.start_date);
  const day = dayRowOf(days, status, date);
  // The day of the plan is read in the zone of the trip, the time of day on the phone: the stops of
  // the day someone leaves home are in home time, and in the trip's own zone the two agree. A phone
  // still on the date before marks nothing as passed, one already on the next date marks it all.
  // ponytail: a phone with its automatic time zone switched off is out by the difference all trip;
  // give each stop a zone of its own when one plan spans two.
  const deviceToday = zonedToday(now, deviceZone, deviceZone);
  const nowMinutes = live ? zonedMinutes(now, deviceZone) + DAY_MINUTES * Math.round((isoToUtc(deviceToday) - isoToUtc(date)) / DAY_MS) : null;
  const rows = dayRows({ trip, day, date, deviceToday, nowMinutes, refs: feed.refs === true });
  return {
    trip: { id: trip.id ?? null, title: clean(trip.title), phase: status.phase, dayLine: status.text, date, dateLine: dateLine(date), dayTitle: clean(day?.title) },
    rows,
    nextIndex: nextRowIndex(rows, nowMinutes),
    list: todayList(rows),
  };
}

const NOT_LINKED = [[W.glasses, W.notLinked], [W.step1, W.step1Value], [W.step2, W.step2Value]];
const fixedRows = (pairs) => pairs.map(([label, value]) => ({ label, value }));

function fixedModel(state, base, pairs) {
  return { ...base, state, fixed: fixedRows(pairs), trip: null, rows: [], nextIndex: -1, list: [] };
}

function build({ feed = null, now, deviceZone, syncedAt = null, syncFailed = false } = {}) {
  const device = validZone(deviceZone);
  const at = toDate(now);
  const synced = toDate(syncedAt);
  const failed = syncFailed === true;
  const base = {
    v: 1, zone: device, clock: clockIn(at, device), synced: clockIn(synced, device), syncFailed: failed,
    refs: isObject(feed) && feed.linked === true && feed.refs === true,
  };
  const syncFailedModel = () => fixedModel('sync-failed', base, [[W.sync, [W.failed, base.clock].filter(Boolean).join(' ')]]);
  // Without a real `now` nothing can be placed in time, and a feed that is no object was never one.
  if (!at || (feed !== null && !isObject(feed))) return syncFailedModel();
  if (feed === null) return failed ? syncFailedModel() : fixedModel('not-linked', base, NOT_LINKED);
  if (feed.linked !== true) return fixedModel('not-linked', base, NOT_LINKED);
  const parts = isObject(feed.trip) ? readyParts(feed, at, device) : null;
  if (!parts) return fixedModel('no-trip', base, [[W.trip, W.noneUpcoming]]);
  return {
    ...base, state: 'ready',
    fixed: [], trip: parts.trip, rows: parts.rows, nextIndex: parts.nextIndex, list: parts.list,
  };
}

/**
 * The model of every glasses screen at one moment.
 * @param {object} given
 * @param {object|null} given.feed           the parsed .json answer, or null when nothing is cached
 * @param {Date|number|string} given.now     the moment to show (never read from the clock)
 * @param {string} given.deviceZone          the IANA zone of the phone
 * @param {number|null} [given.syncedAt]     epoch ms of the last fetch that succeeded
 * @param {boolean} [given.syncFailed]       the latest fetch failed
 * @returns {{ v: 1, state: 'ready'|'not-linked'|'no-trip'|'sync-failed', zone: string, clock: string,
 *   synced: string, syncFailed: boolean, refs: boolean, fixed: Array<{ label: string, value: string }>,
 *   trip: { id: unknown, title: string, phase: 'live'|'upcoming', dayLine: string, date: string, dateLine: string, dayTitle: string }|null,
 *   rows: object[], nextIndex: number, list: Array<{ label: string, rowIndex: number }> }}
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
    return fixedModel('sync-failed', { v: 1, zone, clock: time, synced: '', syncFailed: true, refs: false }, [[W.sync, [W.failed, time].filter(Boolean).join(' ')]]);
  }
}
