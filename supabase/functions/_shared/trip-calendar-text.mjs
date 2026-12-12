// The small readings the trip calendar (trip-calendar.mjs) rests on: dates, clock times, the zone
// of a trip, clean text, tick keys and a short hash. Pure: plain JS with no runtime APIs beyond
// Intl and Date, loadable by Deno, Node and the browser. It reads no clock, no storage, no network.
// Its only state is a memo of which zone names Intl accepts, which changes no result.
//
// Nothing in _shared imports from the app, so the few lines below that the app also has are
// written again here, and js/lib/trip-calendar-parity.test.js proves the two sides agree:
//   isoToUtc          js/lib/trip-extras.js isoToUtc
//   clockMinutes      js/lib/day-order.js startMinutes
//   sortStops         js/lib/day-order.js sortDayActivities
//   plainDashes       js/lib/plain-text.js plainDashes
//   tripZoneOf        js/lib/trip-status.js tripZone (null where that one falls back to the device)
//   checklistKey      js/lib/tick-keys.js checklistKey
//   legacyChecklistKey js/lib/tick-keys.js legacyChecklistKey
// This file holds none of the glyphs it removes: they are written as \u escapes.

export const DAY_MS = 86_400_000;
export const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
export const rows = (v) => (Array.isArray(v) ? v.filter(isObject) : []);
export const pad2 = (n) => String(n).padStart(2, '0');

// ----- Dates and clock times -----

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** 'YYYY-MM-DD' to UTC epoch ms, or null when it is not a real calendar date. */
export function isoToUtc(iso) {
  const m = typeof iso === 'string' ? ISO_DATE.exec(iso) : null;
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  return back.getUTCFullYear() === y && back.getUTCMonth() === mo - 1 && back.getUTCDate() === d ? t : null;
}

/** 'YYYY-MM-DD' when the value starts with a real calendar date (a date or a timestamp column), else ''. */
export function dateOnly(value) {
  if (typeof value !== 'string') return '';
  const day = value.slice(0, 10);
  return isoToUtc(day) === null ? '' : day;
}

/** The date `days` after a valid 'YYYY-MM-DD'. */
export const addDays = (iso, days) => new Date(isoToUtc(iso) + days * DAY_MS).toISOString().slice(0, 10);

// A leading 'H:MM' or 'HH:MM' (optionally with seconds and am/pm). Anything after it (the end of
// a '09:00-10:00' range) is ignored.
const TIME_PREFIX_RE = /^\s*(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*([ap])\.?\s*m\b\.?)?/i;

/** Minutes after midnight of a value that begins with a clock time, or null. */
export function clockMinutes(value) {
  const m = TIME_PREFIX_RE.exec(String(value ?? ''));
  if (!m) return null;
  let hours = Number(m[1]);
  const minutes = Number(m[2]);
  const meridiem = m[3]?.toLowerCase();
  if (meridiem && (hours < 1 || hours > 12)) return null;
  if (meridiem === 'p' && hours < 12) hours += 12;
  if (meridiem === 'a' && hours === 12) hours = 0;
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/** 'HH:MM' of minutes after midnight. */
export const clockText = (minutes) => `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;

const SLOT_START_MINUTES = { morning: 0, afternoon: 720, evening: 1020 };
const bySortOrder = (a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0);

/**
 * A day's activities in display order (a new array): timed ones by start time, an untimed one
 * right after the timed one listed before it, or at the start of its time slot.
 */
export function sortStops(list) {
  let previousTimed = null;
  return (Array.isArray(list) ? [...list] : [])
    .sort(bySortOrder)
    .map((activity, position) => {
      const own = clockMinutes(activity.start_time);
      if (own !== null) previousTimed = own;
      const key = own ?? previousTimed ?? SLOT_START_MINUTES[activity.time_slot] ?? 0;
      return { activity, key, position };
    })
    .sort((a, b) => a.key - b.key || a.position - b.position)
    .map(({ activity }) => activity);
}

// ----- Zones -----

const zoneOk = new Map(); // zone -> whether Intl accepts it

/** Whether Intl accepts the value as a time zone. */
export function isZone(zone) {
  if (typeof zone !== 'string' || !zone) return false;
  if (!zoneOk.has(zone)) {
    let ok = true;
    try { new Intl.DateTimeFormat('en-CA', { timeZone: zone }); } catch { ok = false; }
    zoneOk.set(zone, ok);
  }
  return zoneOk.get(zone);
}

/** The zone a trip lives in: trips.timezone, else the first destination's, each only if Intl accepts it, else null. */
export function tripZoneOf(trip) {
  const ws = trip?.wizard_state;
  const first = ws?.multiCity ? ws?.destinations?.[0] : ws?.destination;
  return [trip?.timezone, first?.timezone].find(isZone) || null;
}

// ----- Text -----

/** js/lib/plain-text.js plainDashes, line for line. */
export function plainDashes(value) {
  return String(value ?? '')
    .replace(/^[\u00b7\u2022]\s*(?=\S)/, '')
    .replace(/\n[ \t]*[\u00b7\u2022][ \t]*(?=\S)/g, '\n')
    .replace(/^\s*\u2022\s*$/, '')
    .replace(/\s*[\u00b7\u2022]$/, '')
    .replace(/(\d|\b[AaPp][Mm])\s*[\u2012-\u2015]\s*(?=\d)/g, '$1 to ')
    .replace(/\b([A-Z]{3})\s*[\u2012-\u2015]\s*(?=[A-Z]{3}\b)/g, '$1 to ')
    .replace(/\s+[\u2012-\u2015\u00b7\u2022]\s+/g, ', ')
    .replace(/[\u2012-\u2015]/g, '-')
    .replace(/(l)?\s*[\u00b7\u2022]\s*(l)?/gi, (all, before, after) => (before && after && all.length === 3 ? all : `${before ?? ''}, ${after ?? ''}`))
    .replace(/(?:,\s*){2,}/g, ', ');
}

const asString = (value) => String(value ?? '');

// The glyphs plainDashes leaves alone and a calendar must not show either. The other shapes of a
// bullet (hyphenation point, bullet operator, black circle, white bullet, triangular bullet, hyphen
// bullet: the list of js/views/copy-rules.test.js) are read as a bullet first, so plainDashes treats
// them as one. A right arrow reads "to", any other arrow is a space, an ellipsis is three full stops.
const plainGlyphs = (value) => plainDashes(asString(value).replace(/[\u2027\u2219\u25cf\u25e6\u2023\u2043]/g, '\u2022'))
  .replace(/\s*[\u2192\u2794\u279c\u27f6\u21d2\u21e8]\s*/g, ' to ')
  .replace(/[\u2190-\u21ff\u2794-\u27bf\u27f5-\u27ff]/g, ' ')
  .replace(/\u2026/g, '...');

const asText = (value) => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');

/** One clean line: banned glyphs out, every run of white space one space, trimmed. */
export const line = (value) => plainGlyphs(asText(value).replace(/\s+/g, ' ').trim()).replace(/\s+/g, ' ').trim();

/** Clean text that keeps its line breaks: each line cleaned and trimmed, empty lines dropped. */
export const lines = (value) => plainGlyphs(asText(value).replace(/\r\n?/g, '\n').trim()).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');

/**
 * `text` within `max` characters: whole lines while they fit, else the first line cut at a word.
 * A word cut that would keep less than half of the room (a long note with no spaces, as Chinese
 * and Japanese are written) gives way to a cut at the limit, never inside a surrogate pair.
 */
export function capLines(text, max = 1500) {
  if (text.length <= max) return text;
  const kept = text.split('\n').reduce((out, l) => (out.done || out.text.length + l.length + (out.text ? 1 : 0) > max
    ? { ...out, done: true } : { text: out.text ? `${out.text}\n${l}` : l, done: false }), { text: '', done: false }).text;
  if (kept) return kept;
  const atWord = text.slice(0, max + 1).replace(/\s+\S*$/, '');
  const atLimit = text.slice(0, max).replace(/[\ud800-\udbff]$/, '');
  return (atWord.length <= max && atWord.length > max / 2 ? atWord : atLimit).trim();
}

// ----- Keys and hashes -----

/** FNV-1a over the UTF-16 units of a text, as an unsigned 32-bit number. */
export function fnv1a(text, seed = 0x811c9dc5) {
  let h = seed;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A short base-36 hash, for uids. */
export const shortHash = (text) => fnv1a(String(text)).toString(36);

/** The key of a booking checklist tick: group, label and deadline hashed together. */
export const checklistKey = (group, item) => `ck-${fnv1a(`${group || ''}|${item?.label || ''}|${item?.by || ''}`).toString(36)}`;

/** The key ticks were saved under before checklistKey existed. */
export const legacyChecklistKey = (item) => (item?.label || '').toLowerCase().replace(/[^a-z0-9]/g, '-');

/** Whether a checklist item is ticked in extras.prep.ticks.checklist: its own key decides, else the legacy one. */
export function isTicked(checklist, group, item) {
  const stored = isObject(checklist) ? checklist : {};
  const key = checklistKey(group, item);
  return Object.hasOwn(stored, key) ? Boolean(stored[key]) : Boolean(stored[legacyChecklistKey(item)]);
}

/** A uid part that is printable ASCII with no white space and at most 200 characters; a changed one gains a hash of the original. */
export function asciiUid(value) {
  const raw = String(value);
  const safe = raw.replace(/[^A-Za-z0-9._-]/g, '-');
  return safe === raw && raw.length <= 200 ? raw : `${safe.slice(0, 180)}-${shortHash(raw)}`;
}
