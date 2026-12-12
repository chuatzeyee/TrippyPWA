import { describe, it, expect, vi, afterEach } from 'vitest';
import { importKey, open, seal } from '../_shared/secret-box.mjs';
import { handle } from './actions.mjs';
import { APPLE_ID, AUTH, CAL, HOME, NEW_CAL, NOW, PASSWORD, USER, fakeDeps, onNth, reply } from './run.test-kit.mjs';

const KEY = await importKey(Buffer.from(new Uint8Array(32).fill(5)).toString('base64'));
const iso = (ms) => new Date(ms).toISOString();
const CONNECT = { action: 'connect', appleId: APPLE_ID, appPassword: PASSWORD, consent: true };
const SECRETS = [PASSWORD, PASSWORD.replace(/-/g, ''), AUTH, AUTH.slice(6)];

/** The deps of an action: those of a run, the key, and background work that is kept to be run by the test. */
function setup(options = {}) {
  const made = fakeDeps(options);
  const tasks = [];
  const deps = { ...made.deps, unseal: undefined, key: 'key' in options ? options.key : KEY, background: async (task) => { tasks.push(task); } };
  return { ...made, deps, tasks };
}

/** Store options with the password sealed as the function stores it. */
const sealedDb = async (over = {}) => ({ credentials: await seal(PASSWORD, KEY, USER), ...over });

afterEach(() => { vi.restoreAllMocks(); });

describe('handle', () => {
  it('refuses an unknown action or a body that is not an object', async () => {
    const { deps, apple } = setup();
    for (const body of [null, [], 'connect', {}, { action: 'drop' }, { action: 'constructor' }]) {
      expect(await handle(deps, USER, body)).toEqual({ status: 400, body: { ok: false, error: 'action' } });
    }
    expect(apple.requests).toEqual([]);
  });
});

describe('connect', () => {
  it('finds the account, makes the calendar, stores the sealed password and starts a run', async () => {
    const { deps, apple, state, tasks } = setup({ db: { connection: null, credentials: null } });
    expect(await handle(deps, USER, CONNECT)).toEqual({ status: 200, body: { ok: true } });
    expect(apple.requests.map((r) => r.method)).toEqual(['PROPFIND', 'PROPFIND', 'MKCALENDAR']);
    expect(state.connection).toEqual({
      user_id: USER, apple_id: APPLE_ID, status: 'updating', home_url: HOME, calendar_url: NEW_CAL, generation: 1, consent_at: iso(NOW + 700),
      last_sync_at: null, last_error: null, next_attempt_at: null, sync_started_at: iso(NOW + 700), fingerprint: null, pending: 0,
    });
    expect(Object.keys(state.credentials).sort()).toEqual(['ciphertext', 'nonce']);
    expect(JSON.stringify(state.credentials)).not.toContain(PASSWORD);
    expect(await open(state.credentials, KEY, USER)).toBe(PASSWORD);
    expect(state.attempts).toHaveLength(1);
    expect(tasks).toHaveLength(1);

    await tasks[0]();
    expect(apple.count('PUT')).toBeGreaterThan(5);
    expect(apple.requests.filter((r) => r.method === 'PUT').every((r) => r.url.startsWith(NEW_CAL) && r.headers.Authorization === AUTH)).toBe(true);
    expect(state.connection).toMatchObject({ status: 'connected', pending: 0, sync_started_at: null });
  });

  it('takes the password without hyphens and in upper case, and the Apple ID in any case', async () => {
    const { deps, state, apple } = setup({ db: { connection: null, credentials: null } });
    const body = { ...CONNECT, appleId: ` ${APPLE_ID.toUpperCase()} `, appPassword: PASSWORD.replace(/-/g, '').toUpperCase() };
    expect((await handle(deps, USER, body)).status).toBe(200);
    expect(apple.requests[0].headers.Authorization).toBe(AUTH);
    expect(state.connection.apple_id).toBe(APPLE_ID);
    expect(await open(state.credentials, KEY, USER)).toBe(PASSWORD);
  });

  it('is not available without a key, and asks Apple nothing', async () => {
    const { deps, apple, state } = setup({ key: null, db: { connection: null } });
    expect(await handle(deps, USER, CONNECT)).toEqual({ status: 503, body: { ok: false, error: 'unavailable' } });
    expect(apple.requests).toEqual([]);
    expect(state.attempts).toEqual([]);
  });

  it('refuses a bad Apple ID, a password that is not app-specific, and missing consent', async () => {
    const { deps, apple, state } = setup({ db: { connection: null } });
    const invalid = { status: 400, body: { ok: false, error: 'invalid' } };
    expect(await handle(deps, USER, { ...CONNECT, appleId: 'jo' })).toEqual(invalid);
    expect(await handle(deps, USER, { ...CONNECT, appPassword: 'MyRealPassword1!' })).toEqual(invalid);
    expect(await handle(deps, USER, { ...CONNECT, appPassword: undefined })).toEqual(invalid);
    for (const consent of [undefined, false, 'true', 1]) {
      expect(await handle(deps, USER, { ...CONNECT, consent })).toEqual({ status: 400, body: { ok: false, error: 'consent' } });
      // Consent is asked first: a body with no consent and a bad Apple ID is told about the consent.
      expect(await handle(deps, USER, { ...CONNECT, consent, appleId: 'jo', appPassword: 'x' })).toEqual({ status: 400, body: { ok: false, error: 'consent' } });
    }
    expect(apple.requests).toEqual([]);
    expect(state.attempts).toEqual([]);
    expect(state.connection).toBeNull();
  });

  it('allows five tries an hour, counting every try', async () => {
    const recent = [NOW - 3000, NOW - 2000, NOW - 1000, NOW - 500];
    const { deps, apple, state } = setup({ db: { connection: null, attempts: [NOW - 4_000_000, ...recent] }, rules: [onNth('PROPFIND', 1, reply(401))] });
    expect((await handle(deps, USER, CONNECT)).body.error).toBe('apple_refused');
    expect(state.attempts).toHaveLength(6);
    const before = apple.requests.length;
    expect(await handle(deps, USER, CONNECT)).toEqual({ status: 429, body: { ok: false, error: 'limit' } });
    expect(apple.requests).toHaveLength(before);
  });

  it('lets no more than five of many tries sent at the same moment reach Apple', async () => {
    const { deps, apple, state } = setup({ db: { connection: null, credentials: null }, rules: [(req) => (req.method === 'PROPFIND' ? reply(401) : undefined)] });
    const replies = await Promise.all(Array.from({ length: 40 }, () => handle(deps, USER, CONNECT)));
    const words = replies.map((r) => r.body.error);
    expect(words.filter((w) => w === 'apple_refused')).toHaveLength(5);
    expect(words.filter((w) => w === 'limit')).toHaveLength(35);
    expect(apple.requests).toHaveLength(5);
    expect(state.attempts).toHaveLength(5);
    expect(state.calls.filter((name) => name === 'tryAttempt')).toHaveLength(40); // one call each: the count and the record are one step
  });

  it('answers the same when everyone together has used up the hour', async () => {
    const { deps, apple, lines } = setup({ db: { connection: null, allTries: 30 } });
    expect(await handle(deps, USER, CONNECT)).toEqual({ status: 429, body: { ok: false, error: 'limit' } });
    expect(apple.requests).toEqual([]);
    expect(lines).toEqual(['attempts_limit all']);
  });

  it('fails closed when the try cannot be counted', async () => {
    const { deps, apple, state } = setup({ db: { connection: null, fail: ['tryAttempt'] } });
    expect(await handle(deps, USER, CONNECT)).toEqual({ status: 503, body: { ok: false, error: 'unavailable' } });
    expect(apple.requests).toEqual([]);
    expect(state.connection).toBeNull();
    const odd = setup({ db: { connection: null } });
    odd.deps.db.tryAttempt = async () => true; // anything but the plain 'ok'
    expect((await handle(odd.deps, USER, CONNECT)).status).toBe(429);
    expect(odd.apple.requests).toEqual([]);
  });

  it('stores nothing when Apple refuses the sign-in', async () => {
    const { deps, state, tasks } = setup({ db: { connection: null, credentials: null }, rules: [onNth('PROPFIND', 1, reply(401))] });
    expect(await handle(deps, USER, CONNECT)).toEqual({ status: 400, body: { ok: false, error: 'apple_refused' } });
    expect(state.connection).toBeNull();
    expect(state.credentials).toBeNull();
    expect(tasks).toEqual([]);
  });

  it('stores nothing when Apple is busy, broken, or the calendar cannot be made', async () => {
    const cases = [
      [onNth('PROPFIND', 1, reply(503)), 502, 'apple_busy'],
      [onNth('PROPFIND', 2, reply(500)), 502, 'apple_failed'],
      [onNth('MKCALENDAR', 1, reply(403)), 502, 'apple_failed'],
      [onNth('MKCALENDAR', 1, reply(401)), 400, 'apple_refused'],
      [onNth('MKCALENDAR', 1, reply(429)), 502, 'apple_busy'],
    ];
    for (const [rule, status, error] of cases) {
      const { deps, state, tasks } = setup({ db: { connection: null, credentials: null }, rules: [rule] });
      expect(await handle(deps, USER, CONNECT), error).toEqual({ status, body: { ok: false, error } });
      expect(state.connection).toBeNull();
      expect(state.credentials).toBeNull();
      expect(tasks).toEqual([]);
    }
  });

  it('connecting again moves one generation on, clears what was written and removes the calendar it replaces', async () => {
    const { deps, apple, state } = setup({ db: { connection: { generation: 3, status: 'auth_failed', fingerprint: 'f' }, events: [{ uid: 'a', hash: '1' }] } });
    expect((await handle(deps, USER, CONNECT)).status).toBe(200);
    expect(state.connection).toMatchObject({ generation: 4, status: 'updating', calendar_url: NEW_CAL, fingerprint: null });
    expect(state.events.size).toBe(0);
    expect(apple.requests.map((r) => `${r.method} ${r.url}`).slice(2)).toEqual([`MKCALENDAR ${NEW_CAL}`, `DELETE ${CAL}`]);
  });

  it('leaves the old calendar alone when the Apple ID is another one, or the new one could not be stored', async () => {
    const other = setup({ db: { connection: { apple_id: 'someone@icloud.com' } } });
    expect((await handle(other.deps, USER, CONNECT)).status).toBe(200);
    expect(other.apple.count('DELETE')).toBe(0);
    const broken = setup({ db: { fail: ['saveCredentials'] } });
    expect(await handle(broken.deps, USER, CONNECT)).toEqual({ status: 500, body: { ok: false, error: 'failed' } });
    expect(broken.apple.requests.filter((r) => r.method === 'DELETE').map((r) => r.url)).toEqual([NEW_CAL]);
    expect(broken.tasks).toEqual([]);
  });

  it('removes the half-made connection when a first sign-in cannot be stored', async () => {
    const { deps, state, apple } = setup({ db: { connection: null, credentials: null, fail: ['saveCredentials'] } });
    expect((await handle(deps, USER, CONNECT)).status).toBe(500);
    expect(state.connection).toBeNull();
    expect(apple.requests.filter((r) => r.method === 'DELETE').map((r) => r.url)).toEqual([NEW_CAL]);
  });

  it('puts the old connection back whole, password included, when the new one cannot be stored', async () => {
    const old = await seal('aaaa-bbbb-cccc-dddd', KEY, USER);
    const before = { apple_id: 'old@icloud.com', generation: 2, status: 'connected', sync_started_at: null };
    const { deps, state, tasks } = setup({ db: { connection: before, credentials: old, fail: ['clearEvents'] } });
    expect(await handle(deps, USER, CONNECT)).toEqual({ status: 500, body: { ok: false, error: 'failed' } });
    expect(state.connection).toMatchObject({ ...before, calendar_url: CAL });
    expect(state.credentials).toMatchObject(old);
    expect(await open(state.credentials, KEY, USER)).toBe('aaaa-bbbb-cccc-dddd');
    expect(tasks).toEqual([]);
  });

  it('leaves no connection when the old password cannot be put back with the old row', async () => {
    const { deps, state } = setup({ db: { connection: { apple_id: 'old@icloud.com' }, credentials: null, fail: ['clearEvents'] } });
    expect((await handle(deps, USER, CONNECT)).status).toBe(500);
    expect(state.connection).toBeNull();
    expect(state.credentials).toBeNull();
  });

  it('answers only a missing key or a count that failed with 503, so the app does not call a busy Apple "not available"', async () => {
    const worlds = [{ rules: [onNth('PROPFIND', 1, reply(503))] }, { rules: [onNth('MKCALENDAR', 1, reply(500))] }, { db: { fail: ['connection'] } }, { db: { fail: ['saveConnection'] } }];
    for (const options of worlds) {
      const { deps } = setup({ ...options, db: { connection: null, credentials: null, ...(options.db ?? {}) } });
      const answer = await handle(deps, USER, CONNECT);
      expect(answer.status).not.toBe(503);
      expect(answer.body.error).not.toBe('unavailable');
    }
  });

  it('starts its run under the lock it wrote, which ends a run that was going for the old connection', async () => {
    const { runSync } = await import('./run.mjs');
    const { deps, state, tasks, apple } = setup({ db: await sealedDb({ connection: { generation: 1, sync_started_at: iso(NOW - 10_000) } }) });
    expect((await handle(deps, USER, CONNECT)).status).toBe(200);
    const sent = apple.requests.length;
    // The run that was going when the user connected again: it holds the old lock.
    expect(await runSync({ ...deps, unseal: async () => PASSWORD }, USER, iso(NOW - 10_000))).toEqual({ kind: 'gone' });
    expect(apple.requests).toHaveLength(sent);
    expect(state.patches).toEqual([]);
    await tasks[0]();
    expect(state.connection).toMatchObject({ status: 'connected', calendar_url: NEW_CAL, generation: 2, sync_started_at: null });
    expect(apple.requests.slice(sent).every((r) => r.method === 'PUT' && r.url.startsWith(NEW_CAL))).toBe(true);
  });
});

describe('sync', () => {
  const SYNC = { action: 'sync' };
  it('answers 404 with no connection', async () => {
    const { deps } = setup({ db: { connection: null } });
    expect(await handle(deps, USER, SYNC)).toEqual({ status: 404, body: { ok: false, error: 'not_connected' } });
  });

  it('says so and starts nothing when Apple refused the password, a wait is on, or a run is going', async () => {
    const cases = [
      [{ status: 'auth_failed', sync_started_at: null }, 'auth_failed'],
      [{ status: 'waiting', sync_started_at: null, next_attempt_at: iso(NOW + 60_000) }, 'waiting'],
      [{ status: 'updating', sync_started_at: iso(NOW - 60_000) }, 'updating'],
    ];
    for (const [connection, state] of cases) {
      const made = setup({ db: { connection } });
      expect(await handle(made.deps, USER, SYNC), state).toEqual({ status: 200, body: { ok: true, state } });
      expect(made.tasks).toEqual([]);
      expect(made.state.calls).not.toContain('takeLock');
    }
  });

  it('takes the lock, starts a run and answers 202', async () => {
    const { deps, state, tasks, apple } = setup({ db: await sealedDb({ connection: { status: 'connected', sync_started_at: null } }) });
    expect(await handle(deps, USER, SYNC)).toEqual({ status: 202, body: { ok: true, state: 'updating' } });
    expect(state.connection).toMatchObject({ status: 'updating', sync_started_at: iso(NOW) });
    expect(apple.requests).toEqual([]);
    await tasks[0]();
    expect(apple.count('PUT')).toBeGreaterThan(5);
    expect(state.connection).toMatchObject({ status: 'connected', sync_started_at: null });
  });

  it('runs again after a wait is over or a run went stale', async () => {
    for (const connection of [{ status: 'waiting', sync_started_at: null, next_attempt_at: iso(NOW - 1) }, { status: 'updating', sync_started_at: iso(NOW - 200_000) }, { status: 'error', sync_started_at: null }]) {
      const { deps, tasks } = setup({ db: { connection } });
      expect((await handle(deps, USER, SYNC)).status).toBe(202);
      expect(tasks).toHaveLength(1);
    }
  });

  it('lets only one of two calls at once start a run', async () => {
    const { deps, tasks } = setup({ db: { connection: { status: 'connected', sync_started_at: null } } });
    const [a, b] = await Promise.all([handle(deps, USER, SYNC), handle(deps, USER, SYNC)]);
    expect([a.status, b.status].sort()).toEqual([200, 202]);
    expect(tasks).toHaveLength(1);
  });

  it('is not available without a key, and reports a database failure', async () => {
    const noKey = setup({ key: null, db: { connection: { sync_started_at: null } } });
    expect(await handle(noKey.deps, USER, SYNC)).toEqual({ status: 503, body: { ok: false, error: 'unavailable' } });
    expect(noKey.state.calls).not.toContain('takeLock');
    for (const name of ['connection', 'takeLock']) {
      const down = setup({ db: { connection: { sync_started_at: null }, fail: [name] } });
      expect(await handle(down.deps, USER, SYNC)).toEqual({ status: 500, body: { ok: false, error: 'failed' } });
      expect(down.tasks).toEqual([]);
    }
  });
});

describe('disconnect', () => {
  it('deletes the connection and leaves the calendar when not asked to remove it', async () => {
    const { deps, apple, state } = setup({ db: await sealedDb() });
    expect(await handle(deps, USER, { action: 'disconnect', removeCalendar: false })).toEqual({ status: 200, body: { ok: true, calendarRemoved: false } });
    expect(apple.requests).toEqual([]);
    expect(state.connection).toBeNull();
    expect(state.credentials).toBeNull();
  });

  it('removes the calendar when asked, after the connection is deleted, and takes 404 as removed', async () => {
    const order = [];
    const { deps, apple, state } = setup({ db: await sealedDb({ before: (name) => { order.push(name); } }), rules: [(req) => { order.push(req.method); return undefined; }] });
    expect(await handle(deps, USER, { action: 'disconnect', removeCalendar: true })).toEqual({ status: 200, body: { ok: true, calendarRemoved: true } });
    expect(apple.requests.map((r) => `${r.method} ${r.url}`)).toEqual([`DELETE ${CAL}`]);
    expect(apple.requests[0].headers.Authorization).toBe(AUTH);
    expect(state.connection).toBeNull();
    // The row goes first: a run that is still going then finds no row and cannot make the calendar again.
    expect(order).toEqual(['connection', 'credentials', 'deleteConnection', 'DELETE']);
    const gone = setup({ db: await sealedDb(), rules: [onNth('DELETE', 1, reply(404))] });
    expect((await handle(gone.deps, USER, { action: 'disconnect', removeCalendar: true })).body).toEqual({ ok: true, calendarRemoved: true });
  });

  it('still disconnects when the calendar cannot be removed', async () => {
    const cases = [
      { rules: [onNth('DELETE', 1, reply(401))] }, { rules: [onNth('DELETE', 1, reply(500))] }, { rules: [onNth('DELETE', 1, new Error('down'))] },
      { key: null }, { db: { credentials: { ciphertext: 'AAAA', nonce: 'AAAA' } } }, { db: { credentials: null } },
      { db: { connection: { calendar_url: 'https://evil.example/cal/' } } }, { db: { fail: ['credentials'] } },
    ];
    for (const options of cases) {
      const { deps, apple, state } = setup({ ...options, db: { ...(await sealedDb()), ...(options.db ?? {}) } });
      expect(await handle(deps, USER, { action: 'disconnect', removeCalendar: true }), JSON.stringify(options.db ?? {})).toEqual({ status: 200, body: { ok: true, calendarRemoved: false } });
      expect(state.connection).toBeNull();
      expect(apple.requests.some((r) => r.url.includes('evil'))).toBe(false);
    }
  });

  it('removes the calendar only for a real true', async () => {
    const { deps, apple } = setup({ db: await sealedDb() });
    expect((await handle(deps, USER, { action: 'disconnect', removeCalendar: 'yes' })).body).toEqual({ ok: true, calendarRemoved: false });
    expect(apple.requests).toEqual([]);
  });

  it('is fine when there is nothing to disconnect, and reports a database failure', async () => {
    const none = setup({ db: { connection: null } });
    expect(await handle(none.deps, USER, { action: 'disconnect' })).toEqual({ status: 200, body: { ok: true, calendarRemoved: false } });
    const down = setup({ db: { ...(await sealedDb()), fail: ['deleteConnection'] } });
    expect(await handle(down.deps, USER, { action: 'disconnect', removeCalendar: true })).toEqual({ status: 500, body: { ok: false, error: 'failed' } });
    expect(down.apple.requests).toEqual([]); // nothing is removed at Apple while the connection still stands
  });

  it('ends a run that is going: it sends nothing more and makes no calendar', async () => {
    const { runSync } = await import('./run.mjs');
    const going = iso(NOW - 20_000);
    const { deps, apple, state } = setup({ db: await sealedDb({ connection: { sync_started_at: going } }) });
    expect((await handle(deps, USER, { action: 'disconnect', removeCalendar: true })).body).toEqual({ ok: true, calendarRemoved: true });
    const sent = apple.requests.length;
    expect(await runSync({ ...deps, unseal: async () => PASSWORD }, USER, going)).toBeNull();
    expect(apple.requests).toHaveLength(sent);
    expect(apple.count('MKCALENDAR')).toBe(0);
    expect(state.connection).toBeNull();
  });
});

describe('no reply and no log line holds a secret', () => {
  const bodies = [CONNECT, { ...CONNECT, consent: false }, { ...CONNECT, appleId: 'x' }, { action: 'sync' }, { action: 'disconnect', removeCalendar: true }, { action: PASSWORD }];
  const worlds = {
    fine: {},
    refused: { rules: [(req) => reply(401, {}, `no ${PASSWORD}`)] },
    busy: { rules: [(req) => reply(503, { 'Retry-After': '60' })] },
    thrown: { rules: [() => new Error(`boom ${PASSWORD} ${AUTH}`)] },
    dbDown: { db: { fail: ['saveConnection', 'deleteConnection', 'takeLock'] } },
    fresh: { db: { connection: null, credentials: null } },
  };

  for (const [name, options] of Object.entries(worlds)) {
    it(`${name}`, async () => {
      const spies = ['log', 'info', 'warn', 'error', 'debug'].map((level) => vi.spyOn(console, level).mockImplementation(() => {}));
      const replies = [];
      const said = [];
      for (const body of bodies) {
        const { deps, tasks, lines, state } = setup({ ...options, db: { connection: { sync_started_at: null }, ...(options.db ?? {}) } });
        replies.push(await handle(deps, USER, body));
        for (const task of tasks) await task();
        said.push(lines, state.patches, state.connection);
      }
      const all = JSON.stringify({ replies, said, console: spies.flatMap((spy) => spy.mock.calls) });
      for (const secret of SECRETS) expect(all.includes(secret), `${name} leaked ${secret.slice(0, 4)}`).toBe(false);
      expect(JSON.stringify({ replies, lines: said.filter(Array.isArray), console: spies.flatMap((spy) => spy.mock.calls) })).not.toContain(APPLE_ID);
      for (const { body } of replies) expect(Object.keys(body).every((key) => ['ok', 'error', 'state', 'calendarRemoved'].includes(key))).toBe(true);
    });
  }
});
