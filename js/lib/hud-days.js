// The parts of the glasses model that depend on which day is on screen: the day header, the pips,
// the list of days, the menu, the menu card and the facts of one stop. Pure: dates and minutes are
// passed in by hud-model.js; nothing here reads the clock, the zone of the machine or storage.
import { isoToUtc } from './trip-extras.js';
import { HUD_LIMITS } from './hud-text.js';
import { HUD_WORDS, dateLine, dateOnly, isObject, listOf } from './hud-rows.js';

const W = HUD_WORDS;
const DAY_MS = 86400000;
const GAP = '   ';   // three spaces between the facts of one line

/** Whole days from one ISO day to another. */
export const daysBetween = (from, to) => Math.round((isoToUtc(to) - isoToUtc(from)) / DAY_MS);

/** The ISO day `n` days after another. */
export const addDays = (iso, n) => new Date(isoToUtc(iso) + n * DAY_MS).toISOString().slice(0, 10);

/**
 * How far off a timed row is: "Now", "In 35 min", "In 1h 42m", "In 2h".
 * @param {number} minutes  whole minutes from now to the row
 * @returns {string} '' for a time that has gone or is no number
 */
export function countdownWords(minutes) {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes < 0) return '';
  const whole = Math.round(minutes);
  if (whole === 0) return W.now;
  if (whole < 60) return `${W.inWord} ${whole} ${W.min}`;
  return `${W.inWord} ${Math.floor(whole / 60)}h${whole % 60 ? ` ${whole % 60}m` : ''}`;
}

/**
 * The word that starts the header of a day: "Today", "Tomorrow", "In 2 days", "Yesterday", "2 days ago".
 * @param {number} offset  whole days from the reference date to the day
 * @returns {string} '' when the offset is no integer
 */
export function stateWord(offset) {
  if (!Number.isInteger(offset)) return '';
  if (offset === 0) return W.today;
  if (offset === 1) return W.tomorrow;
  if (offset === -1) return W.yesterday;
  return offset > 1 ? `${W.inWord} ${offset} ${W.days}` : `${-offset} ${W.daysAgo}`;
}

/**
 * The dates one model turns on.
 * @param {{ start: string, end: string, phase: 'live'|'upcoming'|'past', tripToday: string, deviceToday: string, wanted: unknown }} given
 *   start and end are the span of the trip; tripToday is today in the zone of the trip, deviceToday
 *   on the phone; wanted is the date asked for, read as none when it is not a day of the trip
 * @returns {{ start: string, end: string, dayCount: number, phase: string, date: string, homeDate: string, refDate: string, today: string }}
 *   today is '' unless the trip is live
 */
export function dayFrame({ start, end, phase, tripToday, deviceToday, wanted }) {
  const homeDate = phase === 'live' ? tripToday : phase === 'upcoming' ? start : end;
  const asked = dateOnly(wanted);
  const date = asked && asked === wanted && asked >= start && asked <= end ? asked : homeDate;
  return {
    start, end, phase, date, homeDate, dayCount: daysBetween(start, end) + 1,
    // An upcoming trip is counted from the date on the phone (the traveller is still at home).
    refDate: phase === 'upcoming' ? deviceToday : tripToday,
    today: phase === 'live' ? tripToday : '',
  };
}

// Days from the reference date; before the trip it never goes below 0 (a phone a day ahead of the
// destination shows the first day as today, as the trip line says "Starts today").
const offsetOf = (frame, date) => {
  const days = daysBetween(frame.refDate, date);
  return frame.phase === 'upcoming' ? Math.max(0, days) : days;
};

/** The day on screen. `title` is the title of its itinerary row, '' without one. */
export function dayInfo(frame, title) {
  const { start, dayCount, date, homeDate } = frame;
  const dayNumber = daysBetween(start, date) + 1;
  const offset = offsetOf(frame, date);
  return {
    date, dateLine: dateLine(date), dayNumber, dayCount, dayOf: `${W.day} ${dayNumber} ${W.of} ${dayCount}`, title,
    offset, stateWord: stateWord(offset), isToday: date === frame.today, isHome: date === homeDate, homeDate,
    nextDate: dayNumber < dayCount ? addDays(date, 1) : '', prevDate: dayNumber > 1 ? addDays(date, -1) : '',
  };
}

/** The pips of the header: one per day. null for a trip of one day or of more than 13. */
export function pipsOf(frame) {
  const { dayCount, start, date, today } = frame;
  if (dayCount < 2 || dayCount > 13) return null;
  return { count: dayCount, shown: daysBetween(start, date), today: today ? daysBetween(start, today) : -1 };
}

/**
 * The days of the trip for the All days list, in plain order from day 1; the row of today leads
 * with "Today".
 * @param {object} frame  from dayFrame
 * @param {(date: string, dayNumber: number) => string} titleOf
 * @param {(date: string, dayNumber: number) => string} [weatherOf]  the typical range of a day, '' without one
 */
export function daysList(frame, titleOf, weatherOf = () => '') {
  const { dayCount, start, today } = frame;
  const room = HUD_LIMITS.listItems;
  const todayNumber = today ? daysBetween(start, today) + 1 : 1;
  // ponytail: a trip over 20 days (the list limit of the glasses) shows the 20-day window that
  // starts at today, or the last 20 days when today is nearer the end; page the list when such a
  // trip turns up.
  const first = Math.max(1, Math.min(todayNumber, dayCount - room + 1));
  const numbers = Array.from({ length: Math.min(dayCount, room) }, (unused, i) => first + i);
  return numbers.map((dayNumber) => {
    const date = addDays(start, dayNumber - 1);
    return {
      date, dayNumber, lead: date === today ? W.today : `${W.day} ${dayNumber}`, dateLine: dateLine(date), title: titleOf(date, dayNumber),
      weather: weatherOf(date, dayNumber), isToday: date === today, isShown: date === frame.date, offset: offsetOf(frame, date),
    };
  });
}

/**
 * The menu of a day view: Home on every page that is not Home (so the way home is the first
 * item), then All days and Trips. The stops of the day are not here: a tap on the day page selects
 * one, and the next stop is where that selection starts.
 * @param {object} day      from dayInfo
 * @param {boolean} [home]  whether the page on screen is Home; the plugin pages a day and says
 *   so, else it is the home day itself
 * @returns {Array<{ id: 'home'|'days'|'trips', label: string }>}
 */
export function menuOf(day, home = day.isHome) {
  return [...(home ? [] : [{ id: 'home', label: W.home }]), { id: 'days', label: W.allDays }, { id: 'trips', label: W.trips }];
}

/**
 * The pairs of the menu card, as [label, value]; a pair with no value is left out. The typical
 * range of the day (a seasonal estimate, so it is labelled Typical) stands right after the day.
 */
export function summaryOf({ title, day, next, countdown, ahead }) {
  return [
    [W.trip, title],
    [W.day, `${day.dayNumber} ${W.of} ${day.dayCount}${GAP}${day.dateLine}`],
    [W.typical, day.weather?.range ?? ''],
    ...(next ? [[W.next, [next.time, countdown].filter(Boolean).join(GAP)], ['', next.title]] : []),
    ...(day.isToday ? [[W.ahead, String(ahead)]] : []),
  ].filter((pair) => pair[1]);
}

// The day of a row without a time, in a word: the pill's (Earlier, Tomorrow, In 2 days), or Today.
function wordOf(model, row, pill) {
  if (row.time) return '';
  return pill || (model.day?.isToday ? W.today : '');
}

// A row lies behind when its day is before today, or when today says so.
const hasPassed = (model, row) => (Number.isInteger(model.day?.offset) && model.day.offset < 0) || (model.day?.isToday === true && row.passed === true);

function pillOf(model, row) {
  if (!model.day?.isToday) return model.day?.stateWord ?? '';
  if (row.passed) return W.earlier;
  return row.minutes !== null && Number.isFinite(model.nowMinutes) ? countdownWords(row.minutes - model.nowMinutes) : '';
}

/**
 * What the stop detail shows for one row of a model.
 * @param {object} model   from buildHud
 * @param {string} rowKey  the key of a row of the day on screen
 * @returns {{ key: string, rowIndex: number, mark: string, big: string, pill: string, title: string, facts: string[],
 *   where: string, point: { lat: number, lng: number }|null,
 *   pairs: Array<{ key: string, label: string, value: string }>, position: { n: number, of: number }, nextKey: string, prevKey: string,
 *   length: string, passed: boolean, word: string }|null}
 *   big is the time ('' when the row has none); length is how long the row takes ("About 45 min",
 *   '' when not known); passed says the row lies behind; word is the day of a row without a time
 *   ("Today", "Earlier", "Tomorrow"; '' for a row with a time); position is the 1-based place among the rows of the
 *   day, in the order of the day; nextKey and prevKey are the rows after and before it in that
 *   order, '' at the ends; where is how far off and which way the row lies from the phone ('' when
 *   that is not known); options are the planned ways to a stop (hud-options.js), none for any other
 *   row; before is where the plan has the traveller before a stop with ways (null when not known); journey says the stop is itself a journey (hud-rows.js); park is the title and venue of a stop at a theme park ({ title, venue }, null for any other row). null when the key is not a row of the model. Never throws.
 */
// The place the plan has the traveller at before a row: the nearest row above it that stores a
// place. After a ride the place is not known (a train row holds where it is boarded): null.
function priorOf(rows, rowIndex) {
  for (let i = rowIndex - 1; i >= 0; i -= 1) {
    const row = rows[i];
    if (!isObject(row)) continue;
    if (row.journey === true || row.kind === 'train') return null;
    if (isObject(row.point)) return { lat: row.point.lat, lng: row.point.lng, name: typeof row.title === 'string' ? row.title : '' };
  }
  return null;
}

// After a ride that ends within a walk of the stop (a transfer to the hotel, then lunch nearby) the
// rows say where the plan has the traveller (`before`, hud-rows.js): that place, named by the row
// above when it is that row's own.
function beforeOf(rows, rowIndex) {
  const before = rows[rowIndex]?.before;
  if (!isObject(before) || !Number.isFinite(before.lat) || !Number.isFinite(before.lng)) return null;
  const above = rows[rowIndex - 1];
  const own = isObject(above) && isObject(above.point) && above.point.lat === before.lat && above.point.lng === before.lng;
  return { lat: before.lat, lng: before.lng, name: own && typeof above.title === 'string' ? above.title : '' };
}

export function stopFacts(model, rowKey) {
  if (!isObject(model) || typeof rowKey !== 'string') return null;
  const rows = listOf(model.rows);
  const rowIndex = rows.findIndex((row) => isObject(row) && row.key === rowKey);
  if (rowIndex < 0) return null;
  const row = rows[rowIndex];
  const keyAt = (index) => (isObject(rows[index]) && typeof rows[index].key === 'string' ? rows[index].key : '');
  const pill = pillOf(model, row);
  return {
    key: row.key, rowIndex, mark: row.mark, big: row.time || '', pill, title: row.title, facts: listOf(row.facts),
    where: typeof row.where === 'string' ? row.where : '', point: isObject(row.point) ? row.point : null,
    pairs: listOf(row.detail), position: { n: rowIndex + 1, of: rows.length }, nextKey: keyAt(rowIndex + 1), prevKey: keyAt(rowIndex - 1),
    length: typeof row.length === 'string' ? row.length : '', passed: hasPassed(model, row), word: wordOf(model, row, pill),
    options: listOf(row.options), walkable: row.walkable !== false, before: isObject(row.before) ? row.before : null,
    journey: row.journey === true, prior: priorOf(rows, rowIndex) ?? beforeOf(rows, rowIndex),
    park: isObject(row.park) ? row.park : null,
  };
}

/**
 * The menu of a model for the page on screen (see menuOf).
 * @param {object} model   from buildHud, in state 'ready'
 * @param {boolean} home   whether the page on screen is Home
 */
export const menuFor = (model, home) => (isObject(model?.day) ? menuOf(model.day, home === true) : []);
