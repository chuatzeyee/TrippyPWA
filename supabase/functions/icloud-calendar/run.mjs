// One run of the iCloud calendar writer: reads what the calendar should hold, works out the
// difference from what was written before, and sends it to iCloud one request at a time.
// Not pure: it reads and writes through the store, the fetch, the clock and the sleep it is given
// ({ fetch, db, now, sleep }), which is what lets vitest drive it against an invented iCloud
// (run.test.mjs). The decisions are in ../_shared/icloud-plan.mjs, the requests in
// ../_shared/caldav.mjs, and everything sent to Apple goes through the sender of ./apple.mjs.
//
// A run ends in exactly one result, and outcomeUpdate turns it into the row update that also
// clears the lock, whatever happened:
//   done     everything written; the fingerprint is stored with the day
//   budget   100 seconds spent; the rest is left pending for the next call
//   auth     Apple refused the password (401); stop
//   wait     Apple asked for a pause (429 or 503); stop at once
//   missing  the calendar was gone, was made again, and was gone again
//   error    anything else, as a short code
//   gone     the row is no longer this run's; nothing is written on it
//
// A run belongs to one lock: the sync_started_at its caller wrote on the row. A new sign-in
// writes another and a disconnect deletes the row. The run asks whether the lock is still its own
// before every request for an event and before it makes a calendar, and every change to the row
// is made only under that lock, so a run that was overtaken stops without a trace: it cannot
// carry on with a password that was deleted, leave a new calendar behind, or undo what the
// sign-in wrote.
//
// A calendar removed on the phone is noticed three ways: a write answers 404; a removal answers
// 404 and one look at the calendar (PROPFIND) finds it gone; or, with nothing to send, the one
// look a day finds it gone. It is then made again, once in a run.
//
// What is logged: short names and status codes. Never the password, the Authorization header, the
// Apple ID, a request body or an answer from Apple.
import { allowedHost, basicAuth, calendarRequest, deleteRequest, eventUrl, putRequest } from '../_shared/caldav.mjs';
import { calendarTrips, tripEvents } from '../_shared/trip-calendar.mjs';
import { BUDGET_MS, desiredEvents, doneStamp, errorCode, isWorkLeft, outcomeUpdate, sameInstant, syncPlan } from '../_shared/icloud-plan.mjs';
import { appleSender, createCalendar, discover, removeCalendar } from './apple.mjs';

const CODE = /^[A-Za-z0-9_]{1,40}$/;
const defaultLog = (name, detail) => console.log(`icloud-calendar: ${name}${detail === undefined || detail === '' ? '' : ` ${detail}`}`);
const realSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The code of an error thrown on purpose by this code ('db_events', 'caldav_host'); 'failed' for any other, whose message is not trusted. */
const codeOf = (err) => (typeof err?.message === 'string' && CODE.test(err.message) ? err.message : 'failed');

/** The work of a plan in order: removals first, then writes. */
const queueOf = (plan) => [...plan.remove.map((uid) => ({ op: 'remove', uid })), ...plan.write.map((uid) => ({ op: 'write', uid }))];

/** The last part of a calendar's address, '' when there is none. */
const lastPart = (url) => new URL(url).pathname.split('/').filter(Boolean).pop() ?? '';

/** The result that ends a run whose row is no longer its own. */
const GONE = { stop: { kind: 'gone' } };

/** One look at the calendar, as a piece of work. */
const LOOK = { op: 'look' };

/** Whether the row is still this run's. */
const held = (run) => run.db.holdsLock(run.userId, run.lock);

/** The events still to send: what `pending` counts. */
const pendingOf = (run) => run.queue.filter((work) => work.op !== 'look').length;

/** The run with its first piece of work done, and the calendar known to be there. */
const advanced = (run) => ({ run: { ...run, seen: true, queue: run.queue.slice(1) } });

/**
 * Finds the account again after Apple moved it, and stores where it is now. Done once in a run.
 * @returns {Promise<{ run: object } | { stop: object }>} the run as it now stands, or the result that ends it
 */
async function rediscover(run) {
  if (run.rediscovered) return { stop: { kind: 'error', code: 'redirect' } };
  const found = await discover(run.send, run.auth);
  if (found.kind !== 'ok') return { stop: found };
  const calendarUrl = allowedHost(run.calendarUrl) ? `${found.homeUrl}${lastPart(run.calendarUrl)}/` : null;
  if (!(await run.db.updateConnection(run.userId, run.lock, { home_url: found.homeUrl, calendar_url: calendarUrl }))) return GONE;
  return { run: { ...run, rediscovered: true, homeUrl: found.homeUrl, calendarUrl } };
}

/** MKCALENDAR under the home of the run, looking the account up again when Apple has moved it. */
async function makeCalendar(run) {
  const made = await createCalendar(run.send, { auth: run.auth, homeUrl: run.homeUrl, id: run.uuid() });
  if (made.kind !== 'moved') return { run, made };
  const found = await rediscover(run);
  if (found.stop) return { run, made: found.stop };
  const again = await createCalendar(run.send, { auth: run.auth, homeUrl: found.run.homeUrl, id: run.uuid() });
  return { run: found.run, made: again.kind === 'moved' ? { kind: 'error', code: 'redirect' } : again };
}

/**
 * Writes the calendar just made on the row. When the row does not take it (the write failed, or
 * the row is no longer this run's) the calendar is removed again, so none is left in iCloud that
 * nothing points to.
 * @returns {Promise<boolean>} whether the row now points to the calendar; rethrows a failed write
 */
async function recordCalendar(run, calendarUrl, generation) {
  const unmake = async () => run.log('calendar_unmade', (await removeCalendar(run.send, { auth: run.auth, calendarUrl, homeUrl: run.homeUrl })) ? 'removed' : 'kept');
  let recorded;
  try {
    recorded = await run.db.updateConnection(run.userId, run.lock, { calendar_url: calendarUrl, generation, fingerprint: null });
  } catch (err) {
    await unmake();
    throw err;
  }
  if (!recorded) await unmake();
  return recorded;
}

/**
 * Makes the calendar again, one generation on, and plans every event into it. Done once in a run,
 * and only while the row is still this run's: after a disconnect nothing may be made.
 * @returns {Promise<{ run: object } | { stop: object }>}
 */
async function recreate(start) {
  if (start.recreated) return { stop: { kind: 'missing' } };
  if (!(await held(start))) return GONE;
  const located = allowedHost(start.homeUrl) ? { run: start } : await rediscover(start);
  if (located.stop) return located;
  const { run, made } = await makeCalendar(located.run);
  if (made.kind !== 'ok') return { stop: made };
  const generation = run.generation + 1;
  if (!(await recordCalendar(run, made.calendarUrl, generation))) return GONE;
  // The rows of the old calendar. Their hashes name that calendar, so one that stayed would be written again, not trusted.
  await run.db.clearEvents(run.userId);
  run.log('calendar_made', generation);
  const desired = desiredEvents(run.events, generation, made.calendarUrl);
  return { run: { ...run, recreated: true, seen: true, generation, calendarUrl: made.calendarUrl, desired, queue: queueOf(syncPlan(desired.hashes, [])) } };
}

/** Asks whether the calendar is still there. Gone (404): it is made again. */
async function look(run) {
  const answer = await run.send(calendarRequest({ auth: run.auth, url: run.calendarUrl }), 'look');
  if (answer.stop?.kind === 'moved') return rediscover(run);
  if (answer.stop) return { stop: answer.stop };
  if (answer.status === 404) return recreate(run);
  if (answer.status >= 200 && answer.status <= 299) return advanced(run);
  return { stop: { kind: 'error', code: `look_${answer.status}` } };
}

/**
 * The first piece of work of the queue: a removal, a write or a look.
 * @returns {Promise<{ run: object } | { stop: object }>} the run to carry on with (the same work
 *   still first when it must be tried again), or the result that ends it
 */
async function step(run) {
  const { op, uid } = run.queue[0];
  if (op === 'look') return look(run);
  const name = op === 'remove' ? 'delete' : 'put';
  const req = op === 'remove'
    ? deleteRequest({ auth: run.auth, url: eventUrl(run.calendarUrl, uid) })
    : putRequest({ auth: run.auth, calendarUrl: run.calendarUrl, uid, ics: run.desired.texts[uid] });
  const answer = await run.send(req, name);
  if (answer.stop?.kind === 'moved') return rediscover(run);
  if (answer.stop) return { stop: answer.stop };
  if (op === 'remove' && [200, 204, 404].includes(answer.status)) {
    await run.db.dropEvent(run.userId, uid);
    // 404 is what a removed event answers, and also every event of a removed calendar. Unless
    // the calendar was already seen in this run, it is looked at before the work goes on.
    if (answer.status !== 404 || run.seen) return advanced(run);
    return { run: { ...run, queue: [LOOK, ...run.queue.slice(1)] } };
  }
  if (op === 'write' && [200, 201, 204].includes(answer.status)) {
    await run.db.putEvent(run.userId, uid, run.desired.hashes[uid]);
    return advanced(run);
  }
  if (op === 'write' && answer.status === 404) return recreate(run);
  return { stop: { kind: 'error', code: `${name}_${answer.status}` } };
}

/** The next piece of work, when the row is still this run's. A row with no usable calendar address gets its calendar first. */
async function next(run) {
  if (!allowedHost(run.calendarUrl)) return recreate(run);
  return (await held(run)) ? step(run) : GONE;
}

/** Works through the queue until it is empty, the budget is spent or something ends the run. */
async function work(first, io) {
  const started = io.now();
  let run = first;
  while (run.queue.length) {
    if (io.now() - started >= BUDGET_MS) return { kind: 'budget', pending: pendingOf(run) };
    const after = await next(run);
    if (after.stop) return { ...after.stop, pending: pendingOf(run) };
    run = after.run;
  }
  return { kind: 'done', fingerprint: doneStamp(run.desired.hashes, run.today) };
}

/** Everything up to the result. Null when the account has no connection. */
async function attempt(io, userId, lock) {
  const { db } = io;
  const conn = await db.connection(userId);
  if (!conn) return null;
  if (!sameInstant(conn.sync_started_at, lock)) return { kind: 'gone' };
  const stored = await db.credentials(userId);
  if (!stored) return { kind: 'error', code: 'credentials' };
  const auth = basicAuth(conn.apple_id, await io.unseal(stored));

  const today = new Date(io.now()).toISOString().slice(0, 10);
  const events = calendarTrips(await db.trips(userId), { today }).flatMap((trip) => tripEvents(trip, { appUrl: io.appUrl, refs: true }));
  const generation = Number.isInteger(conn.generation) && conn.generation > 0 ? conn.generation : 1;
  const desired = desiredEvents(events, generation, conn.calendar_url);
  const plan = syncPlan(desired.hashes, await db.events(userId));
  const idle = !isWorkLeft(plan);
  const stamp = doneStamp(desired.hashes, today);
  // Nothing differs from what was written before, and the calendar was seen today: no request is
  // made to Apple. On another day, or after a run that stored no fingerprint, one look is.
  if (idle && conn.fingerprint === stamp) return { kind: 'done', fingerprint: stamp };
  const run = {
    userId, lock, db, auth, events, desired, generation, today, uuid: io.uuid, log: io.log, send: appleSender(io),
    homeUrl: conn.home_url, calendarUrl: conn.calendar_url, queue: idle ? [LOOK] : queueOf(plan), seen: false, recreated: false, rediscovered: false,
  };
  return work(run, io);
}

/**
 * Runs once for one user and writes the outcome on the connection row, when the row is still the
 * run's. Never throws.
 * @param {{ fetch: typeof fetch, db: object, now?: () => number, sleep?: (ms: number) => Promise<void>,
 *   unseal: (stored: { ciphertext: string, nonce: string }) => Promise<string>, uuid?: () => string, appUrl?: string,
 *   log?: (name: string, detail?: string|number) => void }} deps  db: see store.mjs; unseal: opens the stored password
 * @param {string} userId  the verified caller, never an id from a request body
 * @param {string} lock  the sync_started_at the caller wrote on the row when it started this run
 * @returns {Promise<object|null>} the result (see the header); null when there is no connection
 */
export async function runSync(deps, userId, lock) {
  const io = {
    ...deps, now: deps.now ?? Date.now, sleep: deps.sleep ?? realSleep, uuid: deps.uuid ?? (() => globalThis.crypto.randomUUID()),
    appUrl: deps.appUrl ?? '', log: deps.log ?? defaultLog,
  };
  let result;
  try {
    result = await attempt(io, userId, lock);
  } catch (err) {
    result = { kind: 'error', code: codeOf(err) };
  }
  if (!result) return null;
  io.log('run', result.kind === 'error' ? errorCode(result.code) : result.kind);
  if (result.kind === 'gone') return result;
  try {
    if (!(await io.db.updateConnection(userId, lock, outcomeUpdate(result, io.now())))) io.log('finish', 'gone');
  } catch (err) {
    // The lock then stays until it goes stale (three minutes), after which the next call runs again.
    io.log('finish_failed', codeOf(err));
  }
  return result;
}
