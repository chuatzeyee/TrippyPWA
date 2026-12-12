// iCalendar text (RFC 5545) for the events of trip-calendar.mjs: one feed with every event for a
// subscribed calendar, one calendar per event for a CalDAV PUT, and a hash to detect change.
// Pure: plain JS with no runtime APIs beyond Intl and Date, loadable by Deno, Node and the browser.
// It reads no clock: DTSTAMP comes from the event, so the same data gives the same bytes.
//
// An event that cannot be a valid VEVENT (no uid, or no real start) is refused, not written:
// eventLines gives [], eventIcs gives '' and calendarIcs leaves it out. A timed event with no end
// is written with DTSTART only, on purpose: RFC 5545 reads that as a moment with no length, which
// is what a stop with no known duration, a luggage deadline or a departure with no usable arrival
// is. No length is made up for it.
//
// Reminders (VALARM) take effect for the CalDAV writer. Calendar apps are reported to drop the
// alarms of a subscribed feed unless the reader changes a setting, so a feed promises none.
//
// The caldav option (eventLines and eventIcs, off by default) shapes an event for a PUT to iCloud:
// every event has an end, and every event closes with Apple's silent alarm. Both follow from the
// event alone, so eventHash does not take the option and one event keeps one hash.
import { isoToUtc, addDays, pad2, fnv1a, isZone } from './trip-calendar-text.mjs';

const PRODID = '-//Trippy//Trip calendar//EN';
const DEFAULT_DOMAIN = 'trippy.app';
const MAX_OCTETS = 75;

/**
 * A TEXT value: backslash, semicolon and comma escaped, a newline as \n, other control characters
 * out (C0, DEL and C1). The other line breaks of Unicode (next line, line and paragraph separator)
 * become a space, so a reader that splits on them cannot break a content line.
 */
const escapeText = (value) => String(value ?? '')
  .replace(/\r\n?/g, '\n')
  .replace(/[\t\u0085\u2028\u2029]/g, ' ')
  .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, '')
  .replace(/\\/g, '\\\\')
  .replace(/;/g, '\\;')
  .replace(/,/g, '\\,')
  .replace(/\n/g, '\\n');

/** A value that is not TEXT (a uid, a domain): no white space and no control characters. */
const bare = (value) => String(value ?? '').replace(/[\s\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, '');

/** A link as it is, or '' when it holds white space, a control character or anything outside ASCII: it is left out, never altered. */
const linkOf = (value) => (typeof value === 'string' && /^[\x21-\x7e]+$/.test(value) ? value : '');

const utf8Length = (codePoint) => (codePoint < 0x80 ? 1 : codePoint < 0x800 ? 2 : codePoint < 0x10000 ? 3 : 4);

/**
 * One content line as its physical lines: at most 75 octets of UTF-8 each, a continuation
 * starting with one space, and never a cut inside a character.
 * @param {string} contentLine
 * @returns {string[]}
 */
export function foldLine(contentLine) {
  const out = [];
  let current = '';
  let size = 0;
  for (const char of String(contentLine)) {
    const width = utf8Length(char.codePointAt(0));
    if (size + width > MAX_OCTETS) {
      out.push(current);
      current = ' ';
      size = 1;
    }
    current += char;
    size += width;
  }
  return [...out, current];
}

// DATE-TIME has four year digits: an instant outside the years 0001 to 9999 cannot be written.
const FIRST_INSTANT = new Date(0).setUTCFullYear(1, 0, 1);
const LAST_INSTANT = Date.UTC(9999, 11, 31, 23, 59, 59);
const isInstant = (ms) => typeof ms === 'number' && Number.isFinite(ms) && ms >= FIRST_INSTANT && ms <= LAST_INSTANT;

/** An instant as a UTC DATE-TIME; one that is not a number in the four-digit years is the epoch. */
const utcStamp = (ms) => {
  const d = new Date(isInstant(ms) ? ms : 0);
  return `${String(d.getUTCFullYear()).padStart(4, '0')}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}T${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}Z`;
};

const FLOATING = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d)$/;

/** The value of DTSTART or DTEND for a timed event: UTC for an instant, no suffix for a local time, '' for neither. */
function timeValue(value) {
  if (typeof value === 'number') return isInstant(value) ? utcStamp(value) : '';
  const m = typeof value === 'string' ? FLOATING.exec(value) : null;
  return m && isoToUtc(m[1]) !== null ? `${m[1].replace(/-/g, '')}T${m[2]}${m[3]}00` : '';
}

const QUARTER_MS = 15 * 60_000;

/** The time a quarter of an hour after a start, as the same kind of time (instant or local). */
function quarterAfter(start) {
  if (typeof start === 'number') return start + QUARTER_MS;
  const m = FLOATING.exec(start);
  return new Date(Date.UTC(0, 0, 1, Number(m[2]), Number(m[3])) + isoToUtc(m[1]) - Date.UTC(0, 0, 1) + QUARTER_MS).toISOString().slice(0, 16);
}

function whenLines(event, caldav) {
  if (event.allDay) {
    if (isoToUtc(event.start) === null) return [];
    const end = isoToUtc(event.end) !== null && event.end > event.start ? event.end : addDays(event.start, 1);
    return [`DTSTART;VALUE=DATE:${event.start.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${end.replace(/-/g, '')}`];
  }
  const start = timeValue(event.start);
  // An end is written only when it is the same kind of time as the start and after it.
  const later = typeof event.end === typeof event.start && event.end > event.start;
  const end = later ? timeValue(event.end) : '';
  if (!start) return [];
  if (end) return [`DTSTART:${start}`, `DTEND:${end}`];
  if (!caldav) return [`DTSTART:${start}`];
  // ponytail: iCloud refuses a PUT with neither DTEND nor DURATION, so a moment with no known
  // length is written as a quarter of an hour (as a length where the year 9999 leaves no room
  // for an end). Only the CalDAV writer does this; the feed keeps the start alone.
  const made = timeValue(quarterAfter(event.start));
  return [`DTSTART:${start}`, made ? `DTEND:${made}` : 'DURATION:PT15M'];
}

const coordinate = (n) => String(Math.round(n * 1e6) / 1e6);

function geoLine(geo) {
  const lat = geo?.lat;
  const lng = geo?.lng;
  const ok = typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  return ok ? `GEO:${coordinate(lat)};${coordinate(lng)}` : '';
}

function alarmLines(event) {
  const minutes = event.alarmMinutes;
  if (!Number.isInteger(minutes) || minutes < 0) return [];
  return ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(event.summary) || 'Reminder'}`, `TRIGGER:-PT${minutes}M`, 'END:VALARM'];
}

// Apple's own marker for "no alert": with it the iPhone does not add the account's default alert
// to an event written by another app. The date is the fixed one Apple uses.
const SILENT_ALARM = ['BEGIN:VALARM', 'ACTION:NONE', 'TRIGGER;VALUE=DATE-TIME:19760401T005545Z', 'END:VALARM'];

/**
 * The unfolded content lines of one VEVENT.
 * @param {object} event  an event of tripEvents
 * @param {{ stamp?: number, domain?: string, caldav?: boolean }} [options]  stamp: epoch ms for DTSTAMP and LAST-MODIFIED (the event's own by default);
 *   caldav: true (and only true) for a PUT to iCloud: an end on every event and the silent alarm last
 * @returns {string[]} [] for an event with no uid or no real start, which no calendar would accept
 */
export function eventLines(event, options) {
  const { stamp = event?.stamp, domain = DEFAULT_DOMAIN, caldav = false } = options ?? {};
  const forCaldav = caldav === true;
  const uid = bare(event?.uid);
  const when = uid ? whenLines(event, forCaldav) : [];
  if (!when.length) return [];
  const at = utcStamp(stamp);
  const text = (name, value) => (escapeText(value) ? `${name}:${escapeText(value)}` : '');
  return [
    'BEGIN:VEVENT',
    `UID:${uid}${bare(domain) ? `@${bare(domain)}` : ''}`,
    `DTSTAMP:${at}`,
    `LAST-MODIFIED:${at}`,
    ...when,
    text('SUMMARY', event.summary),
    text('LOCATION', event.location),
    text('DESCRIPTION', event.description),
    geoLine(event.geo),
    linkOf(event.url) ? `URL:${linkOf(event.url)}` : '',
    event.allDay ? 'TRANSP:TRANSPARENT' : '',
    ...alarmLines(event),
    ...(forCaldav ? SILENT_ALARM : []),
    'END:VEVENT',
  ].filter(Boolean);
}

const HEAD = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:${PRODID}`, 'CALSCALE:GREGORIAN'];
const fileText = (contentLines) => contentLines.flatMap(foldLine).map((l) => `${l}\r\n`).join('');

/**
 * The whole feed: one VCALENDAR with every event, in the order given.
 * @param {object[]} events
 * @param {{ name?: string, refreshMinutes?: number, domain?: string, zone?: string }} [options]
 *   zone: an IANA zone to name in X-WR-TIMEZONE, for a feed whose events share one known zone.
 *   Floating times (legs, and stops of a trip with no zone) carry no zone of their own; a calendar
 *   that cannot keep a floating time places it in this zone. Left out by default and when Intl
 *   does not accept the value.
 * @returns {string} CRLF line ends, lines folded at 75 octets
 */
export function calendarIcs(events, options) {
  const { name = 'Trippy', refreshMinutes = 60, domain = DEFAULT_DOMAIN, zone = '' } = options ?? {};
  const minutes = Number.isInteger(refreshMinutes) && refreshMinutes > 0 ? refreshMinutes : 60;
  const title = escapeText(name) || 'Trippy';
  return fileText([
    ...HEAD,
    `NAME:${title}`,
    `X-WR-CALNAME:${title}`,
    `REFRESH-INTERVAL;VALUE=DURATION:PT${minutes}M`,
    `X-PUBLISHED-TTL:PT${minutes}M`,
    isZone(zone) ? `X-WR-TIMEZONE:${zone}` : '',
    ...(Array.isArray(events) ? events : []).flatMap((event) => eventLines(event, { domain })),
    'END:VCALENDAR',
  ].filter(Boolean));
}

/**
 * A complete VCALENDAR holding one VEVENT: the body of a CalDAV PUT.
 * @param {object} event
 * @param {{ domain?: string, caldav?: boolean }} [options]  caldav: see eventLines; the default output is unchanged
 * @returns {string} '' for an event eventLines refuses
 */
export function eventIcs(event, options) {
  const { domain = DEFAULT_DOMAIN, caldav = false } = options ?? {};
  const own = eventLines(event, { domain, caldav });
  return own.length ? fileText([...HEAD, ...own, 'END:VCALENDAR']) : '';
}

/**
 * A short stable digest (16 hex characters, two FNV-1a passes) of what a calendar shows of an
 * event: every content line of eventIcs but DTSTAMP and LAST-MODIFIED. Those two follow the
 * trip's updated_at, which moves on every edit of the trip, so counting them would rewrite every
 * event after any change; pass withStamp to count them too.
 * @param {object} event
 * @param {{ withStamp?: boolean }} [options]
 * @returns {string}
 */
export function eventHash(event, options) {
  const { withStamp = false } = options ?? {};
  const content = eventLines(event, { domain: '' })
    .filter((l) => withStamp || !(l.startsWith('DTSTAMP:') || l.startsWith('LAST-MODIFIED:')))
    .join('\n');
  const hex = (n) => n.toString(16).padStart(8, '0');
  return hex(fnv1a(content)) + hex(fnv1a(content, 0x01000193 ^ content.length));
}
