// The three actions of the icloud-calendar function (connect, sync, disconnect) as functions of
// what they are given: handle(deps, userId, body) answers { status, body } and index.ts turns that
// into the HTTP reply.
// Not pure: it reads and writes through the store, the fetch, the clock and the sleep in `deps`.
// It reads no environment: the key arrives already imported (or null), which is what lets vitest
// drive every action against an invented iCloud (actions.test.mjs).
//
// The user id is the verified caller's, passed in by index.ts; nothing in a body names a user.
//
// What a refusal says, { ok: false, error } with a status. 503 is kept for "not set up" alone,
// because the app reads a 503 it has no word for as "not available yet":
//   400 action          no such action
//   400 consent         connect without consent: true (asked before anything else of the body)
//   400 invalid         the Apple ID is not an email, or the password is not an app-specific one
//   400 apple_refused   Apple answered 401; nothing is stored
//   404 not_connected   sync with no connection
//   429 limit           5 tries in the hour for this user, or 30 for everyone together
//   500 failed          the database failed
//   502 apple_busy      Apple answered 429 or 503 during the sign-in
//   502 apple_failed    Apple answered anything else that is not a success
//   503 unavailable     ICLOUD_KEY is missing or malformed, or the tries could not be counted
//
// A run is started under a lock: the sync_started_at the action wrote on the row. Connecting
// again writes a new one and disconnecting deletes the row, and either ends a run that is still
// going for the old connection (see run.mjs).
// The password lives in this module only as a local of connect and disconnect: it is sealed
// before it is stored, it is in no reply and no log line, and a reply holds nothing but ok,
// error, state and calendarRemoved.
import { basicAuth } from '../_shared/caldav.mjs';
import { appleIdOf, appPasswordOf, attemptAllowed, connectionRow, syncGate } from '../_shared/icloud-plan.mjs';
import { open, seal } from '../_shared/secret-box.mjs';
import { appleSender, createCalendar, discover, removeCalendar } from './apple.mjs';
import { runSync } from './run.mjs';

const defaultLog = (name, detail) => console.log(`icloud-calendar: ${name}${detail === undefined || detail === '' ? '' : ` ${detail}`}`);
const realSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const CODE = /^[A-Za-z0-9_]{1,40}$/;
const codeOf = (err) => (typeof err?.message === 'string' && CODE.test(err.message) ? err.message : 'failed');

const ok = (fields = {}, status = 200) => ({ status, body: { ok: true, ...fields } });
const refuse = (status, error) => ({ status, body: { ok: false, error } });

/** How an answer from Apple that ends a sign-in is told to the app. */
function appleRefusal(result) {
  if (result.kind === 'auth') return refuse(400, 'apple_refused');
  if (result.kind === 'wait') return refuse(502, 'apple_busy');
  return refuse(502, 'apple_failed');
}

/** A step that may fail without stopping the action: its failure is logged by name, and `fallback` is its answer. */
async function attempt(io, name, task, fallback) {
  try {
    return await task();
  } catch (err) {
    io.log(name, codeOf(err));
    return fallback;
  }
}

/** Starts a run for the user in the background, under the lock the caller just wrote on the row. */
const startRun = (io, userId, lock) => io.background(() => runSync({ ...io, unseal: (stored) => open(stored, io.key, userId) }, userId, lock));

/**
 * Counts this try against the limits, in one step with its record, so tries sent at the same
 * moment cannot all pass. Null when it may go on; closed when the database cannot say.
 */
async function attemptGate(io, userId) {
  try {
    const answer = await io.db.tryAttempt(userId);
    if (attemptAllowed(answer)) return null;
    io.log('attempts_limit', answer === 'all' ? 'all' : 'user');
    return refuse(429, 'limit');
  } catch (err) {
    io.log('attempts_failed', codeOf(err));
    return refuse(503, 'unavailable');
  }
}

/**
 * Stores a new connection: the row, the sealed password, and no memory of events written to an older calendar.
 * @returns {Promise<string>} the lock of the row, for the run that follows
 */
async function store(io, userId, { appleId, password, homeUrl, calendarUrl, previous }) {
  const box = await seal(password, io.key, userId);
  const row = connectionRow({ userId, appleId, homeUrl, calendarUrl, previous, now: io.now() });
  await io.db.saveConnection(row);
  await io.db.saveCredentials(userId, box);
  await io.db.clearEvents(userId);
  return row.sync_started_at;
}

/**
 * After a connection could not be stored: the calendar just made is removed, and what was there
 * before is put back whole, the row with its own password. When there was none, or the old
 * password cannot go back with the old row, no connection is left: the old Apple ID with the new
 * password would be a connection that Apple can only refuse.
 */
async function undo(io, userId, send, { auth, homeUrl, calendarUrl, previous, previousBox }) {
  await removeCalendar(send, { auth, calendarUrl, homeUrl });
  await attempt(io, 'undo_failed', async () => {
    if (!previous || !previousBox) return io.db.deleteConnection(userId);
    await io.db.saveConnection(previous);
    return io.db.saveCredentials(userId, previousBox);
  }, null);
}

async function connect(io, userId, body) {
  if (!io.key) return refuse(503, 'unavailable');
  if (body.consent !== true) return refuse(400, 'consent');
  const appleId = appleIdOf(body.appleId);
  const password = appPasswordOf(body.appPassword);
  if (!appleId || !password) return refuse(400, 'invalid');
  const limited = await attemptGate(io, userId);
  if (limited) return limited;

  const send = appleSender(io);
  const auth = basicAuth(appleId, password);
  const found = await discover(send, auth);
  if (found.kind !== 'ok') return appleRefusal(found);
  let previous;
  let previousBox;
  try {
    previous = await io.db.connection(userId);
    previousBox = previous ? await io.db.credentials(userId) : null;
  } catch (err) {
    io.log('connect_failed', codeOf(err));
    return refuse(500, 'failed');
  }
  const made = await createCalendar(send, { auth, homeUrl: found.homeUrl, id: io.uuid() });
  if (made.kind !== 'ok') return appleRefusal(made);

  const facts = { appleId, password, homeUrl: found.homeUrl, calendarUrl: made.calendarUrl, previous, previousBox };
  let lock;
  try {
    lock = await store(io, userId, facts);
  } catch (err) {
    io.log('connect_failed', codeOf(err));
    await undo(io, userId, send, { auth, ...facts });
    return refuse(500, 'failed');
  }
  // The calendar this one replaces, when it is in the same account: without this, connecting again
  // after a changed password would leave a second, stale Trippy calendar on the phone.
  if (previous?.apple_id === appleId && previous.calendar_url && previous.calendar_url !== made.calendarUrl) {
    const removed = await removeCalendar(send, { auth, calendarUrl: previous.calendar_url, homeUrl: previous.home_url });
    io.log('old_calendar', removed ? 'removed' : 'kept');
  }
  await startRun(io, userId, lock);
  return ok();
}

async function sync(io, userId) {
  let lock;
  try {
    const conn = await io.db.connection(userId);
    if (!conn) return refuse(404, 'not_connected');
    const gate = syncGate(conn, io.now());
    if (gate !== 'go') return ok({ state: gate });
    if (!io.key) return refuse(503, 'unavailable');
    // A conditional update: of two calls at once, one gets the row.
    lock = await io.db.takeLock(userId, io.now());
    if (!lock) return ok({ state: 'updating' });
  } catch (err) {
    io.log('sync_failed', codeOf(err));
    return refuse(500, 'failed');
  }
  await startRun(io, userId, lock);
  return ok({ state: 'updating' }, 202);
}

/** The Authorization value of the stored password, to remove the calendar with. Null when the password cannot be opened. */
async function storedAuth(io, userId, conn) {
  if (!io.key) return null;
  const stored = await io.db.credentials(userId);
  return stored ? basicAuth(conn.apple_id, await open(stored, io.key, userId)) : null;
}

async function disconnect(io, userId, body) {
  try {
    const conn = await io.db.connection(userId);
    if (!conn) return ok({ calendarRemoved: false });
    const auth = body.removeCalendar === true ? await attempt(io, 'remove_calendar_failed', () => storedAuth(io, userId, conn), null) : null;
    // The row goes before the calendar. A run that is still going then finds no row: it stops, and
    // it cannot answer the missing calendar by making a new one after the user was told it is gone.
    await io.db.deleteConnection(userId);
    const calendarRemoved = auth ? await removeCalendar(appleSender(io), { auth, calendarUrl: conn.calendar_url, homeUrl: conn.home_url }) : false;
    return ok({ calendarRemoved });
  } catch (err) {
    io.log('disconnect_failed', codeOf(err));
    return refuse(500, 'failed');
  }
}

const ACTIONS = new Map([['connect', connect], ['sync', sync], ['disconnect', disconnect]]);

/**
 * One call of the function.
 * @param {{ db: object, fetch: typeof fetch, key: CryptoKey|null, background: (task: () => Promise<unknown>) => Promise<void>,
 *   now?: () => number, sleep?: (ms: number) => Promise<void>, uuid?: () => string, appUrl?: string,
 *   log?: (name: string, detail?: string|number) => void }} deps
 *   db: see store.mjs; key: from ICLOUD_KEY, null when it is missing or malformed; background: runs
 *   a task after the reply when the runtime can, else before it
 * @param {string} userId  the verified caller
 * @param {unknown} body  the parsed JSON body: { action: 'connect'|'sync'|'disconnect', ... }
 * @returns {Promise<{ status: number, body: object }>}
 */
export async function handle(deps, userId, body) {
  const action = body && typeof body === 'object' && !Array.isArray(body) ? ACTIONS.get(body.action) : undefined;
  if (!action) return refuse(400, 'action');
  const io = {
    ...deps, now: deps.now ?? Date.now, sleep: deps.sleep ?? realSleep, uuid: deps.uuid ?? (() => globalThis.crypto.randomUUID()),
    appUrl: deps.appUrl ?? '', log: deps.log ?? defaultLog,
  };
  return action(io, userId, body);
}
