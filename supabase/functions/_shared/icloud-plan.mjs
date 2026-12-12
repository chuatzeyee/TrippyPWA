// The decisions of the iCloud calendar writer, with no I/O: what the calendar should hold, what
// to write and remove to get there, whether anything changed since the last run, what a sign-in
// must look like, when a run may start, and what a finished run writes on its row.
// Pure: plain JS with no runtime APIs beyond Date (used only to format a time it is given),
// loadable by Deno, Node and the browser. It reads no clock (now is an argument), no storage and
// no network, and never changes what it is given.
import { eventHash, eventIcs } from './trip-calendar.mjs';
import { fnv1a } from './trip-calendar-text.mjs';
import { RETRY_AFTER } from './caldav.mjs';

// The two limits on sign-in tries are counted in the database, in one step with the record of
// the try (icloud_attempt() of migration 029, whose text test holds it to these numbers).
export const ATTEMPT_LIMIT = 5;            // sign-in tries per user in an hour
export const ATTEMPT_LIMIT_ALL = 30;       // sign-in tries of everyone together in an hour
export const LOCK_MS = 180_000;             // a run younger than this is taken to be still going
export const PAUSE_MS = 350;                // between two requests to Apple
export const BUDGET_MS = 100_000;           // of work in one run
export const ERROR_CODE_MAX = 40;           // icloud_connections.last_error

const EMAIL = /^[^\s@:]+@[^\s@:]+\.[^\s@:.]+$/;
const APP_PASSWORD = /^(?:[a-z]{16}|[a-z]{4}-[a-z]{4}-[a-z]{4}-[a-z]{4})$/;
const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const iso = (ms) => new Date(ms).toISOString();

/** An Apple ID as stored: an email of 3 to 254 characters, trimmed, in lower case; '' when it is not one. */
export function appleIdOf(value) {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return text.length >= 3 && text.length <= 254 && EMAIL.test(text) ? text : '';
}

/**
 * An app-specific password as Apple writes it: 16 letters, with or without the three hyphens.
 * @param {unknown} value
 * @returns {string} 'abcd-efgh-ijkl-mnop' (lower case, hyphenated); '' for anything else, which
 *   keeps an Apple Account password from ever being stored or sent
 */
export function appPasswordOf(value) {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!APP_PASSWORD.test(text)) return '';
  return text.replace(/-/g, '').match(/.{4}/g).join('-');
}

/** An Apple ID for display: 'j***@icloud.com'; '' when it is not an email. */
export function maskAppleId(value) {
  const id = appleIdOf(value);
  return id ? `${id[0]}***${id.slice(id.lastIndexOf('@'))}` : '';
}

/**
 * A short name (8 hex characters) for one calendar, from the last part of its address: the id it
 * was made under, which stays when Apple moves the account to another host. '' for no address.
 */
export function calendarKey(calendarUrl) {
  const part = typeof calendarUrl === 'string' ? (/^https:\/\/[^/?#]+\/(?:[^?#]*\/)?([^/?#]+)\/?$/.exec(calendarUrl) ?? [])[1] : '';
  return part ? fnv1a(part).toString(16).padStart(8, '0') : '';
}

/**
 * What the calendar should hold.
 * @param {object[]} events  from tripEvents (refs on)
 * @param {number} generation  of the calendar: it is part of every UID, so a calendar made again
 *   never reuses a UID that iCloud remembers as deleted
 * @param {string|null} [calendarUrl]  the calendar the events go to. Its key is part of every
 *   hash, so a row that records a write to another calendar (an older one, or one a run that was
 *   overtaken still wrote to) never counts as written here.
 * @returns {{ hashes: Record<string, string>, texts: Record<string, string> }} by event uid: the
 *   change hash, and the body of the PUT. An event that cannot be written is left out of both.
 */
export function desiredEvents(events, generation, calendarUrl = null) {
  if (!Number.isInteger(generation) || generation < 1) throw new TypeError('icloud-plan: generation must be a positive whole number');
  const domain = `g${generation}.trippy.app`;
  const key = calendarKey(calendarUrl);
  const hashOf = (event) => (key ? `${eventHash(event)}.${key}` : eventHash(event));
  const pairs = (Array.isArray(events) ? events : []).filter(isObject)
    .map((event) => ({ uid: event.uid, text: eventIcs(event, { domain, caldav: true }), event }))
    .filter(({ text }) => text);
  return {
    hashes: Object.fromEntries(pairs.map(({ uid, event }) => [uid, hashOf(event)])),
    texts: Object.fromEntries(pairs.map(({ uid, text }) => [uid, text])),
  };
}

/**
 * The work that turns what is stored into what is wanted.
 * @param {Record<string, string>} hashes  wanted: uid -> hash
 * @param {Array<{ uid: string, hash: string }>} stored  icloud_events rows
 * @returns {{ remove: string[], write: string[] }} uids, each list sorted
 */
export function syncPlan(hashes, stored) {
  const wanted = new Map(Object.entries(isObject(hashes) ? hashes : {}));
  const have = new Map((Array.isArray(stored) ? stored : []).filter((row) => isObject(row) && typeof row.uid === 'string').map((row) => [row.uid, row.hash]));
  return {
    remove: [...have.keys()].filter((uid) => !wanted.has(uid)).sort(),
    write: [...wanted.keys()].filter((uid) => have.get(uid) !== wanted.get(uid)).sort(),
  };
}

/** Whether a plan holds any work. */
export const isWorkLeft = (plan) => plan.remove.length + plan.write.length > 0;

/** A short digest (16 hex characters) of the wanted uid and hash pairs, whatever their order. */
export function fingerprint(hashes) {
  const content = JSON.stringify(Object.entries(isObject(hashes) ? hashes : {}).map(([uid, hash]) => [uid, String(hash)]).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
  const hex = (n) => n.toString(16).padStart(8, '0');
  return hex(fnv1a(content)) + hex(fnv1a(content, 0x01000193 ^ content.length));
}

/**
 * What a finished run stores as its fingerprint: the fingerprint and the day (UTC) the calendar
 * was last seen at Apple. A run with nothing to send makes no request while this still matches,
 * so a calendar removed on the phone is noticed within a day, at the cost of one request.
 * @param {Record<string, string>} hashes  wanted: uid -> hash
 * @param {string} day  'YYYY-MM-DD'
 */
export function doneStamp(hashes, day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new TypeError('icloud-plan: day must be YYYY-MM-DD');
  return `${fingerprint(hashes)}.${day}`;
}

/** Whether the database let a sign-in try through: only on its plain 'ok'. Closed for anything else. */
export const attemptAllowed = (answer) => answer === 'ok';

/** Whether two written times are the same instant (one ending in Z and one ending in +00:00 can be). False when either is not a time. */
export function sameInstant(a, b) {
  const [x, y] = [a, b].map((value) => (typeof value === 'string' ? Date.parse(value) : NaN));
  return Number.isFinite(x) && x === y;
}

/**
 * Whether a run may start now.
 * @param {{ status?: string, next_attempt_at?: string|null, sync_started_at?: string|null }} row  icloud_connections
 * @param {number} now  epoch ms
 * @returns {'auth_failed'|'waiting'|'updating'|'go'}
 */
export function syncGate(row, now) {
  if (row?.status === 'auth_failed') return 'auth_failed';
  if (Date.parse(row?.next_attempt_at ?? '') > now) return 'waiting';
  if (now - Date.parse(row?.sync_started_at ?? '') < LOCK_MS) return 'updating';
  return 'go';
}

/**
 * The icloud_connections row a sign-in writes. A run is taken to have started (sync_started_at),
 * so a second call does not start another.
 * @param {{ userId: string, appleId: string, homeUrl: string, calendarUrl: string, previous: { generation?: number }|null, now: number }} facts
 */
export function connectionRow({ userId, appleId, homeUrl, calendarUrl, previous, now }) {
  const before = Number.isInteger(previous?.generation) && previous.generation > 0 ? previous.generation : 0;
  return {
    user_id: userId, apple_id: appleId, status: 'updating', home_url: homeUrl, calendar_url: calendarUrl, generation: before + 1,
    consent_at: iso(now), last_sync_at: null, last_error: null, next_attempt_at: null, sync_started_at: iso(now), fingerprint: null, pending: 0,
  };
}

/** A short code fit for last_error: lower-case letters, digits and underscores, at most 40; 'failed' when empty. */
export function errorCode(value) {
  const code = typeof value === 'string' ? value.toLowerCase().replace(/[^a-z0-9_]+/g, '_').slice(0, ERROR_CODE_MAX) : '';
  return code || 'failed';
}

/**
 * What a finished run writes on its icloud_connections row. The lock (sync_started_at) is cleared
 * whatever happened, and the fingerprint is kept only by a run that finished everything, so any
 * other run is looked at again next time.
 * @param {{ kind: 'done'|'budget'|'auth'|'wait'|'missing'|'error', pending?: number, fingerprint?: string, retryAfter?: number, code?: string }} result
 *   retryAfter: seconds, for 'wait'
 * @param {number} now  epoch ms
 * @returns {object} the columns to update
 */
export function outcomeUpdate(result, now) {
  const kind = isObject(result) ? result.kind : '';
  const pending = Number.isFinite(result?.pending) ? Math.max(0, Math.floor(result.pending)) : 0;
  const rest = { fingerprint: null, pending, last_error: null, next_attempt_at: null, sync_started_at: null };
  if (kind === 'done') return { ...rest, status: 'connected', last_sync_at: iso(now), fingerprint: String(result.fingerprint ?? ''), pending: 0 };
  if (kind === 'budget') return { ...rest, status: 'connected' };
  if (kind === 'wait') {
    const asked = Number.isFinite(result.retryAfter) ? result.retryAfter : RETRY_AFTER.fallback;
    const seconds = Math.min(RETRY_AFTER.max, Math.max(RETRY_AFTER.min, asked));
    return { ...rest, status: 'waiting', last_error: 'apple_busy', next_attempt_at: iso(now + seconds * 1000) };
  }
  if (kind === 'auth') return { ...rest, status: 'auth_failed', last_error: 'apple_refused' };
  if (kind === 'missing') return { ...rest, status: 'error', last_error: 'calendar_missing' };
  return { ...rest, status: 'error', last_error: errorCode(kind === 'error' ? result.code : '') };
}
