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
 * The days of the trip for the All days list. A live trip starts with today, then the days after
 * it, then the days before it, nearest first; any other trip runs from day 1.
 * @param {object} frame  from dayFrame
 * @param {(date: string, dayNumber: number) => string} titleOf
 */
export function daysList(frame, titleOf) {
  const { dayCount, start, today } = frame;
  const numbers = Array.from({ length: dayCount }, (unused, i) => i + 1);
  const todayNumber = today ? daysBetween(start, today) + 1 : 0;
  const ordered = todayNumber
    ? [...numbers.filter((n) => n >= todayNumber), ...numbers.filter((n) => n < todayNumber).reverse()]
    : numbers;
  // ponytail: a trip longer than 20 days (the list limit of the glasses) loses its farthest days
  // here; page the list when such a trip turns up.
  return ordered.slice(0, HUD_LIMITS.listItems).map((dayNumber) => {
    const date = addDays(start, dayNumber - 1);
    return {
      date, dayNumber, lead: date === today ? W.today : `${W.day} ${dayNumber}`, dateLine: dateLine(date), title: titleOf(date, dayNumber),
      isToday: date === today, isShown: date === frame.date, offset: offsetOf(frame, date),
    };
  });
}

function nextDayLabel(frame, day) {
  if (day.isToday) return W.tomorrow;
  const away = daysBetween(frame.refDate, day.nextDate);
  if (away === 1) return W.tomorrow;
  return away === 0 && frame.phase === 'live' ? W.today : W.nextDay;
}

/**
 * The menu of a day view, without the items that lead nowhere. On today the next stop is first, so
 * tap, tap reaches it; on any other day the next day is first, so tap, tap walks forward.
 * @returns {Array<{ id: 'next'|'nextDay'|'stops'|'days'|'trips', label: string }>}
 */
export function menuOf(frame, day, rows, nextIndex) {
  const nextDay = day.nextDate ? [{ id: 'nextDay', label: nextDayLabel(frame, day) }] : [];
  return [
    ...(day.isToday && nextIndex >= 0 ? [{ id: 'next', label: W.nextStop }] : []),
    ...nextDay,
    ...(rows.length ? [{ id: 'stops', label: W.stops }] : []),
    { id: 'days', label: W.allDays },
    { id: 'trips', label: W.trips },
  ];
}

/** The pairs of the menu card, as [label, value]; a pair with no value is left out. */
export function summaryOf({ title, day, next, countdown, ahead }) {
  return [
    [W.trip, title],
    [W.day, `${day.dayNumber} ${W.of} ${day.dayCount}${GAP}${day.dateLine}`],
    ...(next ? [[W.next, [next.time, countdown].filter(Boolean).join(GAP)], ['', next.title]] : []),
    ...(day.isToday ? [[W.ahead, String(ahead)]] : []),
  ].filter((pair) => pair[1]);
}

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
 *   pairs: Array<{ label: string, value: string }>, position: { n: number, of: number }, nextKey: string }|null}
 *   big is the time ('' when the row has none); position is the 1-based place in model.list (n is 0
 *   for a row the list dropped); nextKey is the key of the list entry after it, '' after the last.
 *   null when the key is not a row of the model. Never throws.
 */
export function stopFacts(model, rowKey) {
  if (!isObject(model) || typeof rowKey !== 'string') return null;
  const rows = listOf(model.rows);
  const rowIndex = rows.findIndex((row) => isObject(row) && row.key === rowKey);
  if (rowIndex < 0) return null;
  const row = rows[rowIndex];
  const list = listOf(model.list);
  const at = list.findIndex((entry) => entry?.rowIndex === rowIndex);
  const after = at >= 0 ? rows[list[at + 1]?.rowIndex] : null;
  return {
    key: row.key, rowIndex, mark: row.mark, big: row.time || '', pill: pillOf(model, row), title: row.title, facts: listOf(row.facts),
    pairs: listOf(row.detail), position: { n: at + 1, of: list.length }, nextKey: after?.key ?? '',
  };
}
