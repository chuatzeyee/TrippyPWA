// The Dashboard card of the glasses (Even Realities G2 widget), its small readings: the fixed
// words, clean text the glasses can draw, the byte cap of a field, dates, and the wall clock of a
// zone. Pure: plain JS with no runtime APIs beyond Intl and Date, loadable by Deno, Node and the
// browser. No clock is read (the instant is passed in), no storage, no network.
//
// Nothing in _shared imports from the app, so the lines below that the app also has are written
// again here, and js/lib/trip-widget-parity.test.js proves the two sides agree:
//   hasGlyph     js/lib/hud-text.js defaultHasGlyph
//   widgetText   js/lib/hud-text.js hudSafe (on one clean line)
//   dateLine     js/lib/hud-rows.js dateLine
//   shortDate    js/lib/hud-rows.js shortDate
//   startWords   js/lib/trip-status.js statusText (an upcoming plan)
// This file holds none of the glyphs it removes: they are written as \u escapes.
import { DAY_MS, dateOnly, isoToUtc, isZone, line, pad2 } from './trip-calendar-text.mjs';

/** Every fixed English word of the card, in one place. The fixed screens use the words of js/lib/hud-rows.js HUD_WORDS. */
export const WIDGET_WORDS = Object.freeze({
  app: 'Trippy',
  starts: 'Starts', toBook: 'To book', bookBy: 'Book by', overdue: 'Overdue', stays: 'Stays', flights: 'Flights', more: 'More', of: 'of', left1: 'to book',
  dayLabel: 'Day', next: 'Next', tomorrow: 'Tomorrow', left: 'Left', tonight: 'Tonight', checkIn: 'Check in', stop: 'stop', day: 'day',
  ended: 'Ended', days: 'Days',
  trip: 'Trip', noneUpcoming: 'None upcoming',
  glasses: 'Glasses', notLinked: 'Not linked', step1: 'Step 1', step1Value: 'Trippy, Settings, Calendar, Copy link',
  step2: 'Step 2', step2Value: 'Phone, this app, Paste link',
  asOf: 'As of', utc: 'UTC', inWord: 'In', startsToday: 'Starts today',
});
const W = WIDGET_WORDS;

/** What a field with nothing in it carries: the widget keeps the old text of a box that gets no value. */
export const BLANK = ' ';

/** The most a field may weigh in UTF-8 bytes. A box of the widget takes 512; two lines of the card show far less. */
export const FIELD_BYTES = 120;

// ----- Text -----

// ponytail: a frozen copy of what the glasses font covers (pretext 0.1.4 metrics), by range, the
// same copy the plugin's tests use. Whether the widget draws with that font is an owner check.
const RANGES = [[0x20, 0x7e], [0xa0, 0x17f], [0x3041, 0x30ff], [0x4e00, 0x9fff], [0xff01, 0xff5e]];
const HOLES = new Set([0xa8, 0xaf, 0xb4, 0xb5, 0xb8, 0x108, 0x109, 0x16c, 0x16d, 0x17f]);
const SINGLES = new Set([0x2018, 0x2019, 0x201c, 0x201d, 0x20ac]);

/** Whether the glasses font is taken to have a glyph for a code point. */
export function hasGlyph(cp) {
  return SINGLES.has(cp) || (!HOLES.has(cp) && RANGES.some(([from, to]) => cp >= from && cp <= to));
}

const ELLIPSIS = /\u2026/g;
const CONTROLS = /[\u0000-\u001f\u007f-\u009f]/g;

/**
 * One clean line the glasses can draw: the copy rule applied (line), no ellipsis, control
 * characters as spaces, and "?" for every code point the font has no glyph for.
 * @param {unknown} value  a string or a number; anything else is ''
 * @returns {string}
 */
export function widgetText(value) {
  if (typeof value !== 'string' && !(typeof value === 'number' && Number.isFinite(value))) return '';
  const clean = line(String(value).replace(ELLIPSIS, '').replace(CONTROLS, ' ')).normalize('NFC');
  let out = '';
  for (const char of clean) out += hasGlyph(char.codePointAt(0)) ? char : '?';
  return out;
}

const bytesOf = (cp) => (cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4);

/** The longest start of a text within `maxBytes` of UTF-8. A code point is never split and nothing is added. */
export function capBytes(text, maxBytes) {
  let used = 0;
  let out = '';
  for (const char of String(text ?? '')) {
    used += bytesOf(char.codePointAt(0));
    if (used > maxBytes) break;
    out += char;
  }
  return out.trimEnd();
}

/**
 * A field of the answer: clean, within the byte cap, and one space when there is nothing to say.
 * The parts of a composed line are cleaned before they are joined (the joins are three spaces,
 * which a second cleaning would collapse), so this only trims and cuts.
 */
export const field = (text) => capBytes(typeof text === 'string' ? text.trim() : '', FIELD_BYTES) || BLANK;

// ----- Dates and counts -----

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "8 Feb" for a value that starts with a real calendar date; '' for anything else. */
export function shortDate(iso) {
  const instant = isoToUtc(dateOnly(iso));
  if (instant === null) return '';
  const date = new Date(instant);
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

/** "Mon 18 Jan" for a value that starts with a real calendar date; '' for anything else. */
export function dateLine(iso) {
  const instant = isoToUtc(dateOnly(iso));
  return instant === null ? '' : `${WEEKDAYS[new Date(instant).getUTCDay()]} ${shortDate(iso)}`;
}

/** Whole days from one 'YYYY-MM-DD' to another. */
export const daysBetween = (from, to) => Math.round((isoToUtc(to) - isoToUtc(from)) / DAY_MS);

/** "In 31 days", "Tomorrow", "Starts today": how far the first day is, in the words of the app. */
export function startWords(daysToGo) {
  if (daysToGo <= 0) return W.startsToday;
  return daysToGo === 1 ? W.tomorrow : `${W.inWord} ${daysToGo} ${W.day}s`;
}

/** "1 stop", "3 stops". */
export const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

// ----- The wall clock of a zone -----

const wallFormats = new Map(); // zone -> Intl.DateTimeFormat

function wallFormat(zone) {
  if (!wallFormats.has(zone)) {
    wallFormats.set(zone, new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }));
  }
  return wallFormats.get(zone);
}

/**
 * The date and the minute of the day a zone shows at an instant. The server runs in UTC, so
 * nothing here may use the zone of the machine.
 * @param {number} nowMs  epoch ms
 * @param {unknown} zone  an IANA zone; anything Intl rejects is read as UTC
 * @returns {{ date: string, minutes: number }} 'YYYY-MM-DD' and minutes after midnight
 */
export function wallIn(nowMs, zone) {
  const parts = Object.fromEntries(wallFormat(isZone(zone) ? zone : 'UTC').formatToParts(new Date(nowMs)).map((part) => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: (Number(parts.hour) % 24) * 60 + Number(parts.minute) };
}

/** 'HH:MM' of minutes after midnight. */
export const clockOf = (minutes) => `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;

/**
 * "As of 14:05 Sun 13 Dec": when the answer was made, on the clock of a zone. Without a zone the
 * clock is UTC and says so, so a wearer never reads it as the time on the wall.
 * @param {number} nowMs
 * @param {unknown} zone  an IANA zone, or anything else for UTC
 */
export function asOfLine(nowMs, zone) {
  const named = isZone(zone) && zone !== W.utc;
  const wall = wallIn(nowMs, named ? zone : W.utc);
  return [W.asOf, clockOf(wall.minutes), named ? '' : W.utc, dateLine(wall.date)].filter(Boolean).join(' ');
}
