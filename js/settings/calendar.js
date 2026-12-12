// The Calendar section of Settings as facts and words: which state each of its two parts is in (the
// calendar link, and iCloud Calendar), and what the page says and offers in each. Pure: values in,
// values out, the time handed in as `now`. No DOM, no storage, no network. Clock text comes from
// js/lib/locale.js alone, so it follows the time format the user chose.
import { formatClock, getLocale } from '../lib/locale.js';

/** The states of the calendar link, the first part. */
export const FEED_STATES = Object.freeze(['loading', 'unavailable', 'offline', 'off', 'on', 'error']);
/** The states of iCloud Calendar, the second part. */
export const ICLOUD_STATES = Object.freeze(['loading', 'unavailable', 'offline', 'off', 'form', 'connecting', 'connected', 'updating', 'waiting', 'auth_failed', 'error']);

export const FEED_LABEL = 'Show my trips in my calendar';
export const ICLOUD_LABEL = 'Write my trips into iCloud Calendar';
export const NOT_YET = 'This is not available yet.';
export const NEEDS_CONNECTION = 'This needs a connection.';

/** A run of the server that has said nothing for this long did not finish: the server takes a new one from then on. */
export const UPDATE_STALE_MS = 180_000;

/**
 * The section's state before anything is read. A new object each time.
 * feed.busy is '', 'start', 'reset' or 'stop'; feed.refs is how the save of the references switch went
 * ('', 'saving', 'saved' or 'error'); icloud.busy is '', 'connect', 'sync' or 'disconnect'.
 * feedMessage is the line under the link, message the line under iCloud Calendar.
 * The form keeps the Apple ID, the tick and the reason of a failed try (icloud.error, a sentence).
 * The password is never part of it.
 * @param {{ user: string, feed: object|null, icloud: object|null }|null} [kept] keepCalendar() of an earlier visit
 * @param {string} [userId] the account now signed in: what was kept for another account is not used
 */
export function startCalendar(kept = null, userId = '') {
  const mine = Boolean(userId) && kept?.user === userId ? kept : null;
  return {
    feed: { load: 'loading', row: mine?.feed ?? null, busy: '', refs: '' },
    icloud: { load: 'loading', row: mine?.icloud ?? null, form: false, busy: '', appleId: '', consent: false, error: '' },
    message: '',
    feedMessage: '',
  };
}

/**
 * What the page remembers between visits of one session, so the link is still shown when Settings is
 * opened without a connection. It lives in the page's memory alone and is never written to the device.
 * A part that was read replaces what was kept (also when it was read as empty); a part that was not keeps it.
 * @param {{ user: string, feed: object|null, icloud: object|null }|null} kept what was kept so far
 * @param {string} userId  the account signed in; without one nothing is kept
 * @param {object} calendar the section's state now
 * @returns {{ user: string, feed: object|null, icloud: object|null }|null} a new object
 */
export function keepCalendar(kept, userId, calendar) {
  if (!userId) return null;
  const before = kept?.user === userId ? kept : { feed: null, icloud: null };
  const rowOf = (part, old) => (part?.load === 'ready' ? part.row ?? null : old ?? null);
  return { user: userId, feed: rowOf(calendar?.feed, before.feed), icloud: rowOf(calendar?.icloud, before.icloud) };
}

/**
 * An iPhone, an iPad or a Mac: the devices whose calendar app opens a calendar link by itself.
 * @param {{ userAgent?: string, platform?: string, maxTouchPoints?: number }} [facts]
 */
export function isAppleDevice({ userAgent = '', platform = '' } = {}) {
  return /\b(iPhone|iPad|iPod|Macintosh)\b/.test(String(userAgent)) || /^(iPhone|iPad|iPod|Mac)/.test(String(platform));
}

/**
 * The state of the calendar link.
 * @param {{ online?: boolean, load?: 'loading'|'ready'|'unavailable'|'error', row?: object|null }} [facts]
 *   load  how the read went; 'unavailable' when the server does not have this yet
 *   row   the link's row, null when there is none
 */
export function feedState({ online = true, load = 'loading', row = null } = {}) {
  if (load === 'unavailable') return 'unavailable';
  if (row) return 'on'; // a link already read works without a connection
  if (!online) return 'offline';
  if (load === 'ready') return 'off';
  return load === 'error' ? 'error' : 'loading';
}

const timeOf = (iso) => {
  const time = typeof iso === 'string' && iso ? Date.parse(iso) : NaN;
  return Number.isFinite(time) ? time : null;
};

/**
 * The state of iCloud Calendar.
 * @param {{ online?: boolean, load?: string, row?: object|null, form?: boolean, busy?: string }} [facts]
 *   row   the connection: status, next_attempt_at and the rest; null when not connected
 *   form  the connect form is open
 * @param {number} now ms
 */
export function icloudState({ online = true, load = 'loading', row = null, form = false, busy = '' } = {}, now = 0) {
  if (load === 'unavailable') return 'unavailable';
  if (form) return busy === 'connect' ? 'connecting' : 'form';
  if (!row) {
    if (!online) return 'offline';
    if (load === 'ready') return 'off';
    return load === 'error' ? 'error' : 'loading';
  }
  if (row.status === 'auth_failed') return 'auth_failed';
  if (busy === 'sync') return 'updating';
  if (row.status === 'updating') {
    // A run that began long ago and never reported back did not finish: "Update now" is offered again.
    const began = timeOf(row.sync_started_at);
    return began !== null && now - began >= UPDATE_STALE_MS ? 'error' : 'updating';
  }
  const resumes = timeOf(row.next_attempt_at);
  if (row.status === 'waiting' && resumes !== null && resumes > now) return 'waiting';
  return row.status === 'error' ? 'error' : 'connected';
}

/**
 * "j***@icloud.com": the first letter and the domain; '' for anything that is not an email address.
 * This is the mask in use: the page draws the Apple ID from the row it reads. The server's module
 * (supabase/functions/_shared/icloud-plan.mjs) has a function of the same name that nothing calls.
 */
export function maskAppleId(appleId) {
  const match = /^([^\s@])[^\s@]*(@[^\s@]+\.[^\s@]+)$/.exec(String(appleId ?? '').trim());
  return match ? `${match[1]}***${match[2]}` : '';
}

const clockOf = (date) => formatClock(`${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`);
const dayOf = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** "3 Dec". Where the home locale writes a short date in numbers alone ("03/12"), the month is written out, so day and month cannot be mixed up. */
function dateOf(date) {
  const text = (month) => new Intl.DateTimeFormat(getLocale(), { day: 'numeric', month }).format(date);
  const short = text('short');
  return /\p{L}/u.test(short) ? short : text('long');
}

/** "Updated today 14:05", "Updated yesterday 23:40" or "Updated 3 Dec, 09:00", in the device's zone; '' without a time. */
export function updatedText(iso, now) {
  const time = timeOf(iso);
  if (time === null) return '';
  const then = new Date(time);
  const days = Math.round((dayOf(new Date(now)) - dayOf(then)) / 86400000);
  if (days === 0) return `Updated today ${clockOf(then)}`;
  if (days === 1) return `Updated yesterday ${clockOf(then)}`;
  return `Updated ${dateOf(then)}, ${clockOf(then)}`;
}

/** The clock time updating carries on at; '' without a time. */
export function resumeText(iso) {
  const time = timeOf(iso);
  return time === null ? '' : clockOf(new Date(time));
}

const CONNECT_ERRORS = Object.freeze({
  apple_refused: 'Apple did not accept that email and password. Check that it is an app-specific password.',
  limit: 'Too many tries. Try again in an hour.',
  unavailable: NOT_YET,
});
const CONNECT_FAILED = 'Could not connect. Try again.';

/** Why connecting did not work, in words. */
export function connectErrorText(code) {
  return Object.hasOwn(CONNECT_ERRORS, code) ? CONNECT_ERRORS[code] : CONNECT_FAILED;
}

/** Whether Connect may be pressed: both fields hold something and the box is ticked. */
export function canConnect({ appleId = '', appPassword = '', consent = false } = {}) {
  return String(appleId).trim() !== '' && String(appPassword).trim() !== '' && consent === true;
}

const FEED_OFF = Object.freeze([
  'Your calendar app keeps itself up to date from a private link.',
  'Anyone who has the link can read your trips.',
]);
const FEED_APPLE = Object.freeze([
  'Tap Add to Calendar, then Subscribe.',
  'On the next screen, choose iCloud as the account so your Mac shows it too, and leave Remove Alarms off so alerts arrive.',
  'The Calendar app decides how often it updates.',
]);
const FEED_OTHER = Object.freeze(['Copy the link and add it to your calendar app. Google Calendar adds it from a computer and updates about once a day.']);
const FEED_NOTICE = Object.freeze({ unavailable: NOT_YET, offline: NEEDS_CONNECTION, error: 'Your calendar link could not be loaded.' });

/**
 * The sentences under the label of the calendar link.
 * @param {string} state a value of feedState()
 * @param {{ apple?: boolean }} [facts] apple: isAppleDevice()
 * @returns {string[]}
 */
export function feedHelp(state, { apple = false } = {}) {
  if (state === 'off') return [...FEED_OFF];
  if (state === 'on') return [...(apple ? FEED_APPLE : FEED_OTHER)];
  return Object.hasOwn(FEED_NOTICE, state) ? [FEED_NOTICE[state]] : [];
}

const ICLOUD_OFF = Object.freeze([
  'Trippy adds a calendar named Trippy to your iCloud and keeps it up to date.',
  'It carries alerts for trains, flights and bookings.',
  'Use this or the link above, not both. With both on, each trip shows twice.',
]);
const ICLOUD_NOTICE = Object.freeze({ unavailable: NOT_YET, offline: NEEDS_CONNECTION });

function connectedAs(row) {
  const masked = maskAppleId(row?.apple_id);
  return masked ? `Connected as ${masked}` : 'Connected';
}

function waitingText(row) {
  const clock = resumeText(row?.next_attempt_at);
  return `Apple asked Trippy to wait. Updating carries on at about ${clock}.`;
}

function pendingText(row) {
  const left = Number.isInteger(row?.pending) && row.pending > 0 ? row.pending : 0;
  if (!left) return '';
  return left === 1 ? '1 event still to write' : `${left} events still to write`;
}

/**
 * The lines under the label of iCloud Calendar, first line first. The Apple ID is always masked and
 * the server's error code is never shown.
 * @param {object} facts what icloudState() takes
 * @param {number} now ms
 * @returns {string[]}
 */
export function icloudLines(facts, now) {
  const state = icloudState(facts, now);
  const row = facts?.row ?? null;
  if (Object.hasOwn(ICLOUD_NOTICE, state)) return [ICLOUD_NOTICE[state]];
  if (state === 'off' || state === 'form' || state === 'connecting') return [...ICLOUD_OFF];
  if (state === 'auth_failed') return ['Apple no longer accepts the password. Connect again with a new one.'];
  if (state === 'error') return row ? [connectedAs(row), 'The last update did not finish. Try again.'] : ['Your iCloud Calendar details could not be loaded.'];
  if (state === 'updating') return [connectedAs(row), 'Updating your calendar now.'];
  if (state === 'waiting') return [connectedAs(row), pendingText(row), waitingText(row)].filter(Boolean); // the wait sentence stays last: it carries the mark
  if (state === 'connected') return [connectedAs(row), updatedText(row?.last_sync_at, now), pendingText(row)].filter(Boolean);
  return [];
}

const action = (key, label, more = {}) => ({ key, label, primary: false, danger: false, disabled: false, ...more });

/**
 * The buttons of iCloud Calendar in one state, in order.
 * @param {string} state a value of icloudState()
 * @param {{ row?: boolean, online?: boolean, busy?: string }} [facts]
 *   row     false when the 'error' is a failed read and not a failed update
 *   online  false turns off everything that needs the server
 *   busy    a request is on its way: everything is off until it answers
 * @returns {Array<{ key: string, label: string, primary: boolean, danger: boolean, disabled: boolean }>}
 */
export function icloudActions(state, { row = true, online = true, busy = '' } = {}) {
  const off = !online || Boolean(busy);
  const update = action('icloud-sync', 'Update now', { disabled: off || state === 'updating' });
  const disconnect = action('icloud-disconnect', 'Disconnect', { danger: true, disabled: off });
  if (state === 'off') return [action('icloud-open', 'Connect iCloud Calendar', { disabled: off })];
  if (state === 'connected' || state === 'updating') return [update, disconnect];
  if (state === 'waiting') return [disconnect];
  if (state === 'auth_failed') return [action('icloud-open', 'Connect again', { primary: true, disabled: off }), disconnect];
  if (state === 'error') return row ? [update, disconnect] : [action('calendar-retry', 'Try again')];
  return [];
}
