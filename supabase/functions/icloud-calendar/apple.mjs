// Talking to iCloud CalDAV for the iCloud calendar writer: one sender that every request goes
// through, discovery, making the Trippy calendar and removing it.
// Not pure: it makes requests through the fetch it is given and waits through the sleep it is
// given. It reads no clock but the one it is given, no storage and no environment. Plain .mjs so
// that vitest can drive it with an invented iCloud (apple.test.mjs).
//
// Three rules hold for every request, in the sender, whoever built it:
//   the address must pass allowedHost, or nothing is sent ('caldav_host');
//   redirects are never followed by fetch (redirect: 'manual'), so the password cannot be carried
//   to an address nobody checked;
//   a pause of PAUSE_MS separates any two requests.
// What is logged: the name of the request and the status code, when it is not a success. Never the
// address, a header, a body or what Apple answered.
import {
  CALDAV_ROOT, allowedHost, calendarHomeUrl, deleteRequest, homeSetRequest, mkcalendarRequest, principalRequest, principalUrl, resolveHref,
  retryAfterSeconds, withSlash,
} from '../_shared/caldav.mjs';
import { PAUSE_MS } from '../_shared/icloud-plan.mjs';

export const REQUEST_TIMEOUT_MS = 15_000;
const MAX_ANSWER = 200_000; // characters of an answer that are read
const MAX_MOVES = 2;        // redirects followed, by hand, during discovery
const REDIRECTS = [301, 302, 303, 307, 308];
const CALENDAR_ID = /\/[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}\/$/;

/** What an answer means for the run when it is not about the request itself; null when the caller decides. */
function stopOf(status, headers, requestUrl, now) {
  if (status === 401) return { kind: 'auth' };
  if (status === 429 || status === 503) return { kind: 'wait', retryAfter: retryAfterSeconds(headers.get('retry-after'), now) };
  if (REDIRECTS.includes(status)) {
    const url = resolveHref(headers.get('location'), requestUrl);
    return url ? { kind: 'moved', url } : { kind: 'error', code: 'redirect_host' };
  }
  return null;
}

/** The text of an answer, '' when it is too long to be one of Apple's. */
async function textOf(res) {
  const text = await res.text();
  return text.length <= MAX_ANSWER ? text : '';
}

/**
 * The one way out to Apple.
 * @param {{ fetch: typeof fetch, sleep: (ms: number) => Promise<void>, now: () => number, log: (name: string, detail?: string|number) => void }} io
 * @returns {(req: { method: string, url: string, headers: object, body: string|null }, name: string, options?: { text?: boolean }) =>
 *   Promise<{ status: number, text: string, stop: object|null }>} status 0 when no answer came;
 *   text only when asked for; stop: see stopOf. Rejects with 'caldav_host' before sending anywhere else.
 */
export function appleSender({ fetch, sleep, now, log }) {
  let sent = 0;
  return async function send(req, name, { text = false } = {}) {
    if (!allowedHost(req?.url)) throw new Error('caldav_host');
    if (sent > 0) await sleep(PAUSE_MS);
    sent += 1;
    try {
      const res = await fetch(req.url, {
        method: req.method, headers: req.headers, body: req.body ?? undefined, redirect: 'manual', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      const body = text && res.status === 207 ? await textOf(res) : '';
      // An unread body is let go so the connection is freed; failing to do so changes nothing about the answer.
      if (!res.bodyUsed) await res.body?.cancel().catch(() => {});
      if (res.status < 200 || res.status > 299) log(name, res.status);
      return { status: res.status, text: body, stop: stopOf(res.status, res.headers, req.url, now()) };
    } catch {
      // The reason is not logged: a fetch error may repeat the address or a header.
      log(name, 'network');
      return { status: 0, text: '', stop: { kind: 'error', code: 'network' } };
    }
  };
}

/** One PROPFIND of discovery, following a move to another allowed host by hand, a few times at most. */
async function ask(send, build, url, name) {
  let at = url;
  for (let moves = 0; moves <= MAX_MOVES; moves += 1) {
    const answer = await send(build(at), name, { text: true });
    if (answer.stop?.kind !== 'moved') return { ...answer, url: at };
    at = answer.stop.url;
  }
  return { status: 0, text: '', stop: { kind: 'error', code: 'redirect' }, url: at };
}

/**
 * Finds where an account's calendars live.
 * @param {ReturnType<typeof appleSender>} send
 * @param {string} auth  the Authorization value
 * @returns {Promise<{ kind: 'ok', homeUrl: string } | { kind: 'auth' } | { kind: 'wait', retryAfter: number } | { kind: 'error', code: string }>}
 */
export async function discover(send, auth) {
  const first = await ask(send, (url) => principalRequest({ auth, url }), CALDAV_ROOT, 'principal');
  if (first.stop) return first.stop;
  if (first.status !== 207) return { kind: 'error', code: `principal_${first.status}` };
  const principal = principalUrl(first.text, first.url);
  if (!principal) return { kind: 'error', code: 'no_principal' };

  const second = await ask(send, (url) => homeSetRequest({ auth, url }), principal, 'home');
  if (second.stop) return second.stop;
  if (second.status !== 207) return { kind: 'error', code: `home_${second.status}` };
  const homeUrl = calendarHomeUrl(second.text, second.url);
  return homeUrl ? { kind: 'ok', homeUrl } : { kind: 'error', code: 'no_home' };
}

/**
 * Makes the Trippy calendar.
 * @param {ReturnType<typeof appleSender>} send
 * @param {{ auth: string, homeUrl: string, id: string }} facts  id: a new UUID
 * @returns {Promise<{ kind: 'ok', calendarUrl: string } | { kind: 'missing' } | { kind: 'auth' } | { kind: 'wait', retryAfter: number }
 *   | { kind: 'moved', url: string } | { kind: 'error', code: string }>} missing: the home is not there
 */
export async function createCalendar(send, { auth, homeUrl, id }) {
  const req = mkcalendarRequest({ auth, homeUrl, id });
  const answer = await send(req, 'mkcalendar');
  if (answer.stop) return answer.stop;
  if (answer.status === 201) return { kind: 'ok', calendarUrl: req.url };
  if (answer.status === 404) return { kind: 'missing' };
  return { kind: 'error', code: `mkcalendar_${answer.status}` };
}

/**
 * Removes a calendar Trippy made. Only an address shaped like one (an upper-case UUID as its last
 * part, under the home when the home is known) is ever deleted, so a damaged row cannot make this
 * delete the calendar home or someone's own calendar.
 * @param {ReturnType<typeof appleSender>} send
 * @param {{ auth: string, calendarUrl: string|null, homeUrl?: string|null }} facts
 * @returns {Promise<boolean>} true when it is gone (204, or 404: already gone); never throws
 */
export async function removeCalendar(send, { auth, calendarUrl, homeUrl = null }) {
  try {
    if (!allowedHost(calendarUrl) || !CALENDAR_ID.test(new URL(calendarUrl).pathname)) return false;
    if (homeUrl && !calendarUrl.startsWith(withSlash(homeUrl))) return false;
    const answer = await send(deleteRequest({ auth, url: calendarUrl }), 'remove_calendar');
    return [200, 204, 404].includes(answer.status);
  } catch {
    return false;
  }
}
