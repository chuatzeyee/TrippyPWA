// Shared by run.test.mjs and apple.test.mjs: an invented iCloud that answers CalDAV requests from
// memory, an in-memory store with the methods of store.mjs, and a clock that only moves when the
// run sleeps. Invented data only.
import { basicAuth } from '../_shared/caldav.mjs';
import { sameInstant } from '../_shared/icloud-plan.mjs';
import { sampleTrip } from '../_shared/trip-calendar.test-kit.mjs';

export const USER = '11111111-2222-4333-8444-555555555555';
export const APPLE_ID = 'jo.tan@icloud.com';
export const PASSWORD = 'qwer-tyui-opas-dfgh';
export const AUTH = basicAuth(APPLE_ID, PASSWORD);
export const NOW = Date.parse('2026-12-12T10:00:00Z');
export const LOCK = new Date(NOW).toISOString(); // the lock of the run under test: the row's sync_started_at
export const ROOT = 'https://caldav.icloud.com/';
export const PRINCIPAL = 'https://caldav.icloud.com/1234567/principal/';
export const HOME = 'https://p42-caldav.icloud.com/1234567/calendars/';
export const CAL = `${HOME}0A1B2C3D-0000-4000-8000-ABCDEFABCDEF/`;
export const NEW_ID = '9f8e7d6c-1111-4222-8333-0123456789ab';
export const NEW_CAL = `${HOME}${NEW_ID.toUpperCase()}/`;

const multistatus = (prop) => `<?xml version="1.0" encoding="UTF-8"?><multistatus xmlns="DAV:"><response><href>/</href><propstat><prop>${prop}</prop><status>HTTP/1.1 200 OK</status></propstat></response></multistatus>`;
export const principalXml = (href = '/1234567/principal/') => multistatus(`<current-user-principal><href>${href}</href></current-user-principal>`);
export const homeXml = (href = 'https://p42-caldav.icloud.com:443/1234567/calendars/') => multistatus(`<calendar-home-set xmlns="urn:ietf:params:xml:ns:caldav"><href xmlns="DAV:">${href}</href></calendar-home-set>`);

/** A reply for the invented iCloud: a status, with headers and a body when given. */
export const reply = (status, headers = {}, body = null) => ({ status, headers, body });

/**
 * An invented iCloud. `rules` are tried in order: each is (request, seen) -> reply or undefined,
 * where `seen` is every request so far, this one included. With no rule answering, discovery
 * works, a PUT answers 201, a DELETE 204 and MKCALENDAR 201.
 */
export function fakeApple(rules = []) {
  const requests = [];
  const standard = (req) => {
    if (req.method === 'PROPFIND') return reply(207, {}, req.body.includes('calendar-home-set') ? homeXml() : principalXml());
    return reply({ PUT: 201, DELETE: 204, MKCALENDAR: 201 }[req.method] ?? 405);
  };
  const fetch = async (url, init = {}) => {
    const req = { url: String(url), method: init.method, headers: { ...(init.headers || {}) }, body: init.body ?? null, redirect: init.redirect };
    requests.push(req);
    const answer = rules.map((rule) => rule(req, requests)).find(Boolean) ?? standard(req);
    if (answer instanceof Error) throw answer;
    const bodyless = [204, 304].includes(answer.status) || (answer.status >= 300 && answer.status < 400);
    return new Response(bodyless ? null : (answer.body ?? ''), { status: answer.status, headers: answer.headers });
  };
  return { fetch, requests, count: (method) => requests.filter((r) => r.method === method).length };
}

/** The nth request of a method (counting from 1) gets this reply. */
export const onNth = (method, n, answer) => (req, seen) => (req.method === method && seen.filter((r) => r.method === method).length === n ? answer : undefined);

/**
 * A store as store.mjs gives, in memory. `fail` names methods that throw; `before` is called with
 * (name, state) ahead of every call, which is how a test changes the row in the middle of a run;
 * `now` is the clock sign-in tries are counted by; `allTries` stands for the tries of everyone else.
 */
export function fakeDb({
  connection = {}, credentials = { ciphertext: 'c', nonce: 'n' }, trips = [sampleTrip()], events = [], attempts = [], fail = [], before = () => {},
  now = () => NOW, allTries = 0,
} = {}) {
  const state = {
    connection: connection === null ? null : {
      user_id: USER, apple_id: APPLE_ID, status: 'updating', home_url: HOME, calendar_url: CAL, generation: 1, fingerprint: null, pending: 0,
      last_sync_at: null, last_error: null, next_attempt_at: null, sync_started_at: new Date(NOW).toISOString(), ...connection,
    },
    credentials, trips, events: new Map(events.map((e) => [e.uid, e.hash])), attempts, patches: [], calls: [],
  };
  const method = (name, run) => async (...args) => {
    state.calls.push(name);
    await before(name, state);
    if (fail.includes(name)) throw new Error(`db_${name}`);
    return run(...args);
  };
  const db = {
    connection: method('connection', () => (state.connection ? { ...state.connection } : null)),
    credentials: method('credentials', () => state.credentials),
    trips: method('trips', () => state.trips),
    events: method('events', () => [...state.events].map(([uid, hash]) => ({ uid, hash }))),
    putEvent: method('putEvent', (userId, uid, hash) => {
      if (!state.connection) throw new Error('db_putEvent'); // the foreign key of migration 029
      state.events = new Map([...state.events, [uid, hash]]);
    }),
    dropEvent: method('dropEvent', (userId, uid) => { state.events = new Map([...state.events].filter(([key]) => key !== uid)); }),
    clearEvents: method('clearEvents', () => { state.events = new Map(); }),
    holdsLock: method('holdsLock', (userId, lock) => Boolean(state.connection) && sameInstant(state.connection.sync_started_at, lock)),
    updateConnection: method('updateConnection', (userId, lock, patch) => {
      if (!state.connection || !sameInstant(state.connection.sync_started_at, lock)) return false;
      state.patches = [...state.patches, patch];
      state.connection = { ...state.connection, ...patch };
      return true;
    }),
    tryAttempt: method('tryAttempt', () => {
      const recent = state.attempts.filter((at) => at > now() - 3_600_000).length;
      if (recent >= 5) return 'user';
      if (recent + allTries >= 30) return 'all';
      state.attempts = [...state.attempts, now()];
      return 'ok';
    }),
    saveConnection: method('saveConnection', (row) => { state.connection = { ...row }; }),
    saveCredentials: method('saveCredentials', (userId, box) => { state.credentials = { ...box }; }),
    deleteConnection: method('deleteConnection', () => { state.connection = null; state.credentials = null; state.events = new Map(); }),
    takeLock: method('takeLock', (userId, at) => {
      const started = Date.parse(state.connection?.sync_started_at ?? '');
      if (!state.connection || at - started < 180_000) return null;
      state.connection = { ...state.connection, sync_started_at: new Date(at).toISOString(), status: 'updating' };
      return state.connection.sync_started_at;
    }),
  };
  return { db, state };
}

/** A clock that moves only when the run sleeps, and by `perRequest` for each request made (see fakeDeps). */
export function fakeClock({ start = NOW, perRequest = 0 } = {}) {
  const clock = { at: start, sleeps: [], perRequest };
  return {
    clock,
    now: () => clock.at,
    sleep: async (ms) => { clock.sleeps.push(ms); clock.at += ms; },
  };
}

/** Everything a run needs, with every log line kept. */
export function fakeDeps({ rules = [], db: dbOptions = {}, clock: clockOptions = {}, unseal } = {}) {
  const apple = fakeApple(rules);
  const time = fakeClock(clockOptions);
  const { db, state } = fakeDb({ now: time.now, ...dbOptions });
  const lines = [];
  const deps = {
    fetch: async (url, init) => { time.clock.at += time.clock.perRequest; return apple.fetch(url, init); }, db, now: time.now, sleep: time.sleep, uuid: () => NEW_ID, appUrl: 'https://example.com/app/',
    unseal: unseal ?? (async () => PASSWORD), log: (...parts) => { lines.push(parts.join(' ')); },
  };
  return { deps, apple, state, clock: time.clock, lines };
}
