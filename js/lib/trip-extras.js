// Pure helpers for trip "extras" (flights, stays, booking checklist).
// No DOM, no network: unit-tested in trip-extras.test.js.

const DAY_MS = 86400000;
const SOON_DAYS = 14;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

// URL.href keeps ' ( ) and backslashes in the path (and backslashes in the
// query), which can end a CSS url('...') string or escape its closing quote.
const CSS_UNSAFE = /['"()\\\s]/g;

// Only http(s) links may reach an href or a CSS url(). The result never
// contains quotes, parentheses, backslashes or whitespace (they are
// percent-encoded), so it cannot break out of a quoted HTML attribute or a
// url('...') value. Still HTML-escape it at the call site (for &).
export function safeUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.href.replace(CSS_UNSAFE, c => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
  } catch {
    return '';
  }
}

// 'YYYY-MM-DD' -> UTC epoch ms, or null if not a real calendar date.
export function isoToUtc(iso) {
  const m = typeof iso === 'string' ? ISO_DATE.exec(iso) : null;
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  return back.getUTCFullYear() === y && back.getUTCMonth() === mo - 1 && back.getUTCDate() === d ? t : null;
}

function shortDate(utcMs, withYear) {
  return new Date(utcMs).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC',
  }).replace('Sept', 'Sep'); // en-GB alone writes four letters for September
}

export function deadlineInfo(by, today = new Date()) {
  const t = isoToUtc(by);
  if (t === null) return null;
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const daysLeft = Math.round((t - todayUtc) / DAY_MS);
  const state = daysLeft < 0 ? 'overdue' : daysLeft <= SOON_DAYS ? 'soon' : 'later';
  const withYear = new Date(t).getUTCFullYear() !== today.getFullYear();
  return { state, daysLeft, label: `Book by ${shortDate(t, withYear)}` };
}

export function stayInfo(checkIn, checkOut) {
  const a = isoToUtc(checkIn);
  const b = isoToUtc(checkOut);
  if (a === null || b === null || b <= a) return null;
  const nights = Math.round((b - a) / DAY_MS);
  return { nights, label: `${shortDate(a)} to ${shortDate(b)} (${nights} night${nights === 1 ? '' : 's'})` };
}

// Earliest deadline first; undated items keep their order at the end.
export function sortChecklistItems(items) {
  return (items || [])
    .map((item, i) => ({ item, i, t: isoToUtc(item?.by) }))
    .sort((x, y) => {
      if (x.t !== null && y.t !== null) return x.t - y.t || x.i - y.i;
      if (x.t !== null) return -1;
      if (y.t !== null) return 1;
      return x.i - y.i;
    })
    .map(({ item }) => item);
}

/**
 * A stay counts as booked when it says so: the flag, a confirmation number, or a "Booked" or
 * "Pre-booked" badge (what document imports write). One rule for the card, Prep and re-planning.
 */
export function isBookedStay(stay) {
  return Boolean(stay && (stay.booked || String(stay.bookingRef ?? '').trim() || /^\s*pre-?\s*booked\s*$|^\s*booked\s*$/i.test(String(stay.badge ?? ''))));
}

export function isBookedLeg(leg) {
  return Boolean(leg && (leg.booked || leg.bookingRef));
}

// The one time line under a flight's route. A stored layover note folds in
// after a comma ("9h 50m incl. 1h 15m in Taipei" reads "9h 50m, 1h 15m in
// Taipei"); a connecting leg with no stored time says where it stops instead.
export function flightTimeLine(duration, viaStops = []) {
  const text = typeof duration === 'string' || typeof duration === 'number'
    ? String(duration).replace(/\s+/g, ' ').trim()
    : '';
  if (text) {
    return text
      .replace(/\s*\(\s*(?:including|incl\.?)\s+([^)]*?)\s*\)/gi, ', $1')
      .replace(/\s*,?\s*\b(?:including|incl\.?)\s+/gi, ', ');
  }
  const stops = (Array.isArray(viaStops) ? viaStops : []).filter(Boolean);
  if (!stops.length) return '';
  return `${stops.length === 1 ? '1 stop' : `${stops.length} stops`} via ${stops.join(', ')}`;
}

// "Photo: creator, licence, source" for a stored photo credit (extras.photoCredits).
export function photoCreditText(credit) {
  if (!credit || typeof credit !== 'object') return '';
  const parts = [credit.creator, credit.license, credit.via].map(v => String(v || '').trim()).filter(Boolean);
  return parts.length ? `Photo: ${parts.join(', ')}` : '';
}

// Minutes AI planning usually takes: one model call per 4 days at about 70
// seconds, plus the save (a 13-day packed trip measured 4m47s on 2026-11-15).
export function estimateGenerationMinutes(days) {
  const n = Math.max(1, Number(days) || 7);
  return Math.max(2, Math.round((Math.ceil(n / 4) * 70 + 20) / 60));
}

// --- Book-by dates from the plan's own tips --------------------------------------------------------

const LEAD_WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const LEAD_QTY = `(\\d{1,3}|${Object.keys(LEAD_WORDS).join('|')})`;
// "2 months in advance", "1-2 weeks ahead", "2 to 3 months in advance", "a week ahead". The number may not
// follow a digit or a point, so "1.5 weeks" never reads as 5.
const LEAD_RE = new RegExp(
  `(?<![\\d.,])\\b${LEAD_QTY}(?:\\s*(?:-|\\u2013|\\u2014|to|or)\\s*${LEAD_QTY})?\\s*(hour|day|week|month)s?\\s+(?:or more\\s+)?(?:in advance|ahead|beforehand)\\b`,
  'gi',
);
// The sentence must be about booking, so "arrive an hour ahead" is no deadline.
const LEAD_VERB = /\b(?:book|reserv|buy|purchas|ticket|order|secure|sells? out|sold out)/i;
// A clause saying booking is not needed. Only that clause is skipped ("No need to book the ferry, but
// reserve the restaurant 3 weeks ahead" still gives 3 weeks), and only booking counts: "No need to print
// tickets" or "A deposit is not required" says nothing about when to book.
const LEAD_NONE = /\b(?:no need|(?:do not|don'?t) need|not necessary) to (?:pre-?)?(?:book|reserve)\b|\bno (?:advance |prior )?(?:booking|reservation)s? (?:is |are )?(?:needed|required|necessary)\b|\b(?:booking|reservation)s? (?:is |are )?(?:not (?:needed|required|necessary)|unnecessary)\b/i;
// The same said of the item as a whole, the clause naming nothing else ("No need to book ahead", "No
// booking is needed"): then any lead time elsewhere in the note is no deadline either.
const LEAD_NONE_ALL = /^(?:(?:there is )?no need to (?:pre-?)?(?:book|reserve)(?: (?:ahead|in advance|tickets))?|no (?:advance |prior )?(?:booking|reservation)s? (?:is |are )?(?:needed|required|necessary)|(?:booking|reservation)s? (?:is |are )?(?:not (?:needed|required|necessary)|unnecessary))[.!]?$/i;
const LEAD_CAP_DAYS = 731;
const MAX_TRIP_DAY = 366;

const leadQty = (word) => (/^\d+$/.test(word) ? Number(word) : LEAD_WORDS[word.toLowerCase()] ?? NaN);

// Clauses: split at commas and at "but", "while" or "whereas", so a veto covers only its own clause.
const leadClauses = (sentence) => sentence.split(/\s*,\s*|\s+(?:but|while|whereas)\s+/i).filter((c) => c.trim());
// Parts joined by "and": the booking word must sit in the part with the lead time, so "Book tickets online
// and arrive an hour ahead" is no deadline.
const leadParts = (text) => text.split(/\s+and(?: then)?\s+/i);

function leadOf(m, text) {
  if (/\bup to\s*$/i.test(text.slice(0, m.index))) return null; // "on sale up to 3 months ahead" is no advice
  const n = Math.max(leadQty(m[1]), m[2] ? leadQty(m[2]) : 0);
  if (!Number.isFinite(n) || n < 1) return null;
  const unit = m[3].toLowerCase();
  const lead = unit === 'month' ? { months: n, days: 0 }
    : { months: 0, days: unit === 'week' ? n * 7 : unit === 'day' ? n : Math.ceil(n / 24) };
  return lead.months * 31 + lead.days > LEAD_CAP_DAYS ? null : lead;
}

// The longest lead time a note asks for, as { months, days }, or null.
function leadTime(note) {
  if (typeof note !== 'string' || !note.trim()) return null;
  const sentences = note.split(/(?<=[.!?;])\s+/);
  if (sentences.some((s) => leadClauses(s).some((c) => LEAD_NONE_ALL.test(c.trim())))) return null;
  let best = null;
  for (const sentence of sentences) {
    const kept = leadClauses(sentence).filter((c) => !LEAD_NONE.test(c)).join(', ');
    for (const part of leadParts(kept)) {
      if (!LEAD_VERB.test(part)) continue;
      for (const m of part.matchAll(LEAD_RE)) {
        const lead = leadOf(m, part);
        if (lead && (!best || lead.months * 31 + lead.days > best.months * 31 + best.days)) best = lead;
      }
    }
  }
  return best;
}

/**
 * The book-by date a checklist item's note implies: the date of its trip day less the lead time the note
 * gives ("Reserve 2-3 months in advance" takes 3 months). Months are calendar months, clamped to the end
 * of a shorter month. Null when the note names no lead time, says no booking is needed, or the day or the
 * trip start is missing or nonsense. The item's own `by` is not read: see bookByDate.
 * @param {{ note?: string, day?: number|string }} item
 * @param {string} startDate  the trip's 'YYYY-MM-DD' start
 * @returns {string|null} 'YYYY-MM-DD'
 */
export function leadTimeBy(item, startDate) {
  const start = isoToUtc(startDate);
  const day = Number(item?.day);
  if (start === null || !Number.isInteger(day) || day < 1 || day > MAX_TRIP_DAY) return null;
  const lead = leadTime(item?.note);
  if (!lead) return null;
  const on = new Date(start + (day - 1) * DAY_MS);
  const y = on.getUTCFullYear();
  const mo = on.getUTCMonth() - lead.months;
  const lastDay = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  const t = Date.UTC(y, mo, Math.min(on.getUTCDate(), lastDay)) - lead.days * DAY_MS;
  return new Date(t).toISOString().slice(0, 10);
}

/**
 * Whether a checklist note says the item needs no booking at all ("No need to book ahead, but arrive
 * early", "No booking required") and names no lead time that would contradict it.
 * @param {string} note
 */
export function saysNoBookingNeeded(note) {
  return typeof note === 'string' && LEAD_NONE.test(note) && !leadTime(note);
}

/** The item's own valid `by`, else the date its note implies (leadTimeBy), else null. */
export function bookByDate(item, startDate) {
  return isoToUtc(item?.by) !== null ? item.by : leadTimeBy(item, startDate);
}

const isoDay = (value) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : '');
const dayBefore = (iso) => (iso ? new Date(Date.parse(`${iso}T00:00:00Z`) - 86400000).toISOString().slice(0, 10) : '');
// A booked stay before one that only carries dates.
function stayOfNight(night, stays) {
  if (!night) return null;
  const held = (Array.isArray(stays) ? stays : []).filter((stay) => stay && typeof stay === 'object' && !Array.isArray(stay)
    && String(stay.name ?? '').trim() && isoDay(stay.checkIn) && isoDay(stay.checkIn) <= night && night < isoDay(stay.checkOut));
  return held.find(isBookedStay) || held[0] || null;
}

/**
 * The stay a day starts from, or null: the one with a name and dates that holds the night before
 * `date`; with `dayOf`, else the one that holds the night of `date` itself (for the first day of a
 * trip with no journey to arrive by, and no other day). The rule of the transport planner (stayFor in
 * supabase/functions/_shared/transport-fill.mjs); a parity test keeps the two the same.
 * @param {object[]} stays  extras.accommodation
 * @param {string} date     the day, YYYY-MM-DD
 * @param {boolean} [dayOf]
 * @returns {object|null}
 */
export function stayForDay(stays, date, dayOf = false) {
  return stayOfNight(dayBefore(isoDay(date)), stays) || (dayOf ? stayOfNight(isoDay(date), stays) : null);
}
