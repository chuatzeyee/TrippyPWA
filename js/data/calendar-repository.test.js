// calendar-repository.js: the calls behind the Calendar section of Settings. Written before the code.
// No network: the client is handed in, and it records every call.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({ user: { id: 'user-1' }, warn: vi.fn(), error: vi.fn() }));
vi.mock('../lib/supabase.js', () => ({ supabase: null, getUser: () => h.user }));
vi.mock('../lib/logger.js', () => ({ logger: { warn: h.warn, error: h.error, info: vi.fn() } }));

import {
  readFeed, startFeed, resetFeed, stopFeed, setFeedRefs, feedUrls, FEED_MADE_EVENT, readIcloud, connectIcloud, syncIcloud, disconnectIcloud,
  hasIcloudFlag, setIcloudFlag, lazySyncIcloud, ICLOUD_LAZY_MIN_MS,
} from './calendar-repository.js';

const TOKEN = 'ab'.repeat(32);
const BASE = 'https://abcdefgh.supabase.co';
const FEED = { token: TOKEN, show_refs: false, created_at: '2026-12-10T02:00:00Z' };
const ICLOUD = { apple_id: 'jamie@icloud.com', status: 'connected', last_sync_at: '2026-12-12T06:05:00Z', last_error: null, next_attempt_at: null, pending: 0 };
const SECRET = 'abcd-efgh-ijkl-mnop';

/** A client whose every table read, write and RPC ends in `answer`, and which keeps what was asked. */
function client(answer = { data: null, error: null }, invoke = vi.fn(async () => ({ data: { ok: true }, error: null }))) {
  const calls = [];
  const chain = (table) => {
    const q = { table, steps: [] };
    const step = (name) => (...args) => { q.steps.push([name, ...args]); return api; };
    const api = { select: step('select'), eq: step('eq'), delete: step('delete'), update: step('update'), maybeSingle: async () => answer, then: (ok, no) => Promise.resolve(answer).then(ok, no) };
    calls.push(q);
    return api;
  };
  return { calls, from: vi.fn(chain), rpc: vi.fn(async () => answer), functions: { invoke } };
}
const memory = (seed = {}) => {
  const map = new Map(Object.entries(seed));
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k), map };
};
const httpError = (status, body) => ({ data: null, error: { message: 'Edge Function returned a non-2xx status code', context: { status, json: async () => body } } });
const logged = () => JSON.stringify([h.warn.mock.calls, h.error.mock.calls]);

beforeEach(() => {
  h.user = { id: 'user-1' };
  h.warn.mockReset();
  h.error.mockReset();
});

describe('the calendar link', () => {
  it('readFeed selects the caller\'s own row and gives it cleaned', async () => {
    const db = client({ data: { ...FEED, user_id: 'user-1', last_fetched_at: null }, error: null });
    expect(await readFeed({ client: db })).toEqual({ data: { token: TOKEN, show_refs: false }, error: null });
    expect(db.from).toHaveBeenCalledWith('calendar_feeds');
    expect(db.calls[0].steps).toEqual([['select', 'token, show_refs'], ['eq', 'user_id', 'user-1']]);
  });
  it('no row is no link, and a row without a usable link is no link', async () => {
    expect(await readFeed({ client: client() })).toEqual({ data: null, error: null });
    expect(await readFeed({ client: client({ data: { token: 'nope', show_refs: true }, error: null }) })).toEqual({ data: null, error: null });
  });
  it('a table that does not exist yet is "unavailable", never a crash', async () => {
    for (const code of ['PGRST205', '42P01']) {
      expect(await readFeed({ client: client({ data: null, error: { code, message: 'relation does not exist' } }) })).toEqual({ data: null, error: 'unavailable' });
    }
    expect(await readFeed({ client: client({ data: null, error: { code: 'XX000', message: 'boom' } }) })).toEqual({ data: null, error: 'failed' });
    const thrower = { from: () => { throw new Error('offline'); } };
    expect(await readFeed({ client: thrower })).toEqual({ data: null, error: 'failed' });
  });
  it('signed out, nothing is asked', async () => {
    h.user = null;
    const db = client();
    expect(await readFeed({ client: db })).toEqual({ data: null, error: 'not-signed-in' });
    expect(await startFeed({ client: db })).toEqual({ data: null, error: 'not-signed-in' });
    expect(await stopFeed({ client: db })).toEqual({ error: 'not-signed-in' });
    expect(db.from).not.toHaveBeenCalled();
    expect(db.rpc).not.toHaveBeenCalled();
  });
  it('startFeed and resetFeed call their functions and read the row, as an object or as a list of one', async () => {
    const one = client({ data: FEED, error: null });
    expect(await startFeed({ client: one })).toEqual({ data: { token: TOKEN, show_refs: false }, error: null });
    expect(one.rpc).toHaveBeenCalledWith('calendar_feed_start');
    const list = client({ data: [{ ...FEED, show_refs: true }], error: null });
    expect(await resetFeed({ client: list })).toEqual({ data: { token: TOKEN, show_refs: true }, error: null });
    expect(list.rpc).toHaveBeenCalledWith('calendar_feed_reset');
  });
  it('startFeed tells the page that the link exists, and only then', async () => {
    const dispatchEvent = vi.fn();
    vi.stubGlobal('window', { dispatchEvent });
    try {
      await startFeed({ client: client({ data: null, error: { code: 'XX000', message: 'boom' } }) });
      await resetFeed({ client: client({ data: FEED, error: null }) });
      expect(dispatchEvent).not.toHaveBeenCalled();
      await startFeed({ client: client({ data: FEED, error: null }) });
      expect(dispatchEvent).toHaveBeenCalledTimes(1);
      expect(dispatchEvent.mock.calls[0][0].type).toBe(FEED_MADE_EVENT);
      expect(JSON.stringify(dispatchEvent.mock.calls[0][0].detail ?? null)).not.toContain(TOKEN); // the news carries no link
    } finally { vi.unstubAllGlobals(); }
  });
  it('a function that does not exist yet is "unavailable"; an answer without a link is a failure', async () => {
    for (const code of ['PGRST202', '42883']) {
      expect(await startFeed({ client: client({ data: null, error: { code, message: 'no function' } }) })).toEqual({ data: null, error: 'unavailable' });
    }
    expect(await resetFeed({ client: client({ data: null, error: null }) })).toEqual({ data: null, error: 'failed' });
    expect(await resetFeed({ client: client({ data: null, error: { code: '42501', message: 'Not authenticated' } }) })).toEqual({ data: null, error: 'failed' });
  });
  it('stopFeed deletes the caller\'s own row', async () => {
    const db = client();
    expect(await stopFeed({ client: db })).toEqual({ error: null });
    expect(db.calls[0]).toEqual({ table: 'calendar_feeds', steps: [['delete'], ['eq', 'user_id', 'user-1']] });
    expect(await stopFeed({ client: client({ data: null, error: { code: 'XX000', message: 'boom' } }) })).toEqual({ error: 'failed' });
  });
  it('setFeedRefs writes show_refs alone, as a boolean', async () => {
    const db = client();
    expect(await setFeedRefs(true, { client: db })).toEqual({ error: null });
    expect(db.calls[0]).toEqual({ table: 'calendar_feeds', steps: [['update', { show_refs: true }], ['eq', 'user_id', 'user-1']] });
    const off = client();
    await setFeedRefs('yes', { client: off });
    expect(off.calls[0].steps[0]).toEqual(['update', { show_refs: false }]);
  });
  it('never logs the link', async () => {
    await readFeed({ client: client({ data: null, error: { code: 'XX000', message: `row ${TOKEN}` } }) });
    await startFeed({ client: client({ data: null, error: { code: 'XX000', message: `row ${TOKEN}` } }) });
    expect(logged()).not.toContain(TOKEN);
  });
});

describe('feedUrls', () => {
  it('builds the three addresses of one link', () => {
    const https = `${BASE}/functions/v1/trip-calendar/${TOKEN}.ics`;
    const webcal = `webcal://abcdefgh.supabase.co/functions/v1/trip-calendar/${TOKEN}.ics`;
    expect(feedUrls(TOKEN, BASE)).toEqual({ https, webcal, google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}` });
    expect(feedUrls(TOKEN, `${BASE}/`).https).toBe(https);
  });
  it('is null for a link that is not 64 hex characters or a base that is not a web address', () => {
    expect(feedUrls('abc', BASE)).toBeNull();
    expect(feedUrls(`${TOKEN}"><script>`, BASE)).toBeNull();
    expect(feedUrls(TOKEN.toUpperCase(), BASE)).toBeNull();
    expect(feedUrls(TOKEN, '')).toBeNull();
    expect(feedUrls(TOKEN, 'javascript:alert(1)')).toBeNull();
    expect(feedUrls(null, BASE)).toBeNull();
  });
});

describe('iCloud Calendar', () => {
  it('readIcloud selects the six columns of the caller\'s own row and sets the flag of this account', async () => {
    const storage = memory();
    const db = client({ data: ICLOUD, error: null });
    expect(await readIcloud({ client: db, storage })).toEqual({ data: ICLOUD, error: null });
    expect(db.calls[0]).toEqual({ table: 'icloud_connections', steps: [['select', 'apple_id, status, last_sync_at, last_error, next_attempt_at, pending, sync_started_at'], ['eq', 'user_id', 'user-1']] });
    expect(hasIcloudFlag('user-1', storage)).toBe(true);
    expect(hasIcloudFlag('user-2', storage)).toBe(false);
  });
  it('no row clears the flag; a failed read leaves it alone', async () => {
    const storage = memory();
    setIcloudFlag('user-1', true, storage);
    await readIcloud({ client: client({ data: null, error: { code: 'XX000', message: 'boom' } }), storage });
    expect(hasIcloudFlag('user-1', storage)).toBe(true);
    expect(await readIcloud({ client: client(), storage })).toEqual({ data: null, error: null });
    expect(hasIcloudFlag('user-1', storage)).toBe(false);
  });
  it('a table that does not exist yet is "unavailable"', async () => {
    expect(await readIcloud({ client: client({ data: null, error: { code: 'PGRST205', message: 'no table' } }), storage: memory() })).toEqual({ data: null, error: 'unavailable' });
  });
  it('connectIcloud posts the three values once and sets the flag', async () => {
    const storage = memory();
    const db = client();
    expect(await connectIcloud({ appleId: 'jamie@icloud.com', appPassword: SECRET, consent: true }, { client: db, storage })).toEqual({ error: null });
    expect(db.functions.invoke.mock.calls).toEqual([['icloud-calendar', { body: { action: 'connect', appleId: 'jamie@icloud.com', appPassword: SECRET, consent: true } }]]);
    expect(hasIcloudFlag('user-1', storage)).toBe(true);
  });
  it('without the tick nothing is sent', async () => {
    const db = client();
    expect(await connectIcloud({ appleId: 'jamie@icloud.com', appPassword: SECRET }, { client: db, storage: memory() })).toEqual({ error: 'consent' });
    expect(db.functions.invoke).not.toHaveBeenCalled();
  });
  it('a refusal comes back as its short word, and the password is never logged or stored', async () => {
    const storage = memory();
    const cases = [
      [httpError(400, { ok: false, error: 'apple_refused' }), 'apple_refused'],
      [httpError(429, { ok: false, error: 'limit' }), 'limit'],
      [httpError(429, null), 'limit'],
      [httpError(503, { ok: false, error: 'unavailable' }), 'unavailable'],
      [httpError(404, null), 'unavailable'], // the function is not deployed yet
      [httpError(503, null), 'unavailable'],
      // A busy Apple or a database error is a failed try, not a missing feature.
      [httpError(503, { ok: false, error: 'apple_busy' }), 'failed'],
      [httpError(503, { ok: false, error: 'apple_failed' }), 'failed'],
      [httpError(503, { ok: false, error: 'failed' }), 'failed'],
      [httpError(400, { ok: false, error: 'invalid' }), 'failed'],
      [httpError(400, { ok: false, error: 'consent' }), 'consent'],
      [httpError(500, { ok: false, error: `${SECRET} leaked` }), 'failed'],
      [{ data: { ok: false, error: 'apple_refused' }, error: null }, 'apple_refused'],
      [{ data: null, error: { message: 'Failed to send a request' } }, 'failed'],
    ];
    for (const [answer, word] of cases) {
      const db = client(undefined, vi.fn(async () => answer));
      expect(await connectIcloud({ appleId: 'jamie@icloud.com', appPassword: SECRET, consent: true }, { client: db, storage })).toEqual({ error: word });
    }
    const thrower = client(undefined, vi.fn(async () => { throw new Error(`network ${SECRET}`); }));
    expect(await connectIcloud({ appleId: 'jamie@icloud.com', appPassword: SECRET, consent: true }, { client: thrower, storage })).toEqual({ error: 'failed' });
    expect(logged()).not.toContain(SECRET);
    expect(logged()).not.toContain('jamie');
    expect(JSON.stringify([...storage.map])).not.toContain(SECRET);
    expect(hasIcloudFlag('user-1', storage)).toBe(false);
  });
  it('syncIcloud gives the state the server names', async () => {
    const db = client(undefined, vi.fn(async () => ({ data: { ok: true, state: 'updating' }, error: null })));
    expect(await syncIcloud({ client: db, storage: memory() })).toEqual({ data: { state: 'updating' }, error: null });
    expect(db.functions.invoke.mock.calls).toEqual([['icloud-calendar', { body: { action: 'sync' } }]]);
  });
  it('a sync that finds no connection clears the flag', async () => {
    const storage = memory();
    setIcloudFlag('user-1', true, storage);
    const db = client(undefined, vi.fn(async () => httpError(404, { ok: false, error: 'not_connected' })));
    expect(await syncIcloud({ client: db, storage })).toEqual({ data: null, error: 'not_connected' });
    expect(hasIcloudFlag('user-1', storage)).toBe(false);
  });
  it('disconnectIcloud says whether the calendar went too, and clears the flag', async () => {
    const storage = memory();
    setIcloudFlag('user-1', true, storage);
    const db = client(undefined, vi.fn(async () => ({ data: { ok: true, calendarRemoved: false }, error: null })));
    expect(await disconnectIcloud({ removeCalendar: true }, { client: db, storage })).toEqual({ data: { calendarRemoved: false }, error: null });
    expect(db.functions.invoke.mock.calls).toEqual([['icloud-calendar', { body: { action: 'disconnect', removeCalendar: true } }]]);
    expect(hasIcloudFlag('user-1', storage)).toBe(false);
    const keep = client(undefined, vi.fn(async () => ({ data: { ok: true, calendarRemoved: false }, error: null })));
    await disconnectIcloud({}, { client: keep, storage });
    expect(keep.functions.invoke.mock.calls[0][1].body).toEqual({ action: 'disconnect', removeCalendar: false });
  });
  it('a failed disconnect keeps the flag', async () => {
    const storage = memory();
    setIcloudFlag('user-1', true, storage);
    const db = client(undefined, vi.fn(async () => httpError(500, { ok: false, error: 'failed' })));
    expect(await disconnectIcloud({ removeCalendar: false }, { client: db, storage })).toEqual({ data: null, error: 'failed' });
    expect(hasIcloudFlag('user-1', storage)).toBe(true);
  });
  it('a database error behind Update now or Disconnect is a failed try: the connection is not hidden as not available', async () => {
    const storage = memory();
    setIcloudFlag('user-1', true, storage);
    const db = client(undefined, vi.fn(async () => httpError(503, { ok: false, error: 'failed' })));
    expect(await syncIcloud({ client: db, storage })).toEqual({ data: null, error: 'failed' });
    expect(await disconnectIcloud({ removeCalendar: true }, { client: db, storage })).toEqual({ data: null, error: 'failed' });
    expect(hasIcloudFlag('user-1', storage)).toBe(true);
  });
  it('signed out, nothing is sent', async () => {
    h.user = null;
    const db = client();
    expect(await syncIcloud({ client: db, storage: memory() })).toEqual({ data: null, error: 'not-signed-in' });
    expect(await connectIcloud({ appleId: 'a@b.co', appPassword: SECRET, consent: true }, { client: db, storage: memory() })).toEqual({ error: 'not-signed-in' });
    expect(db.functions.invoke).not.toHaveBeenCalled();
  });
});

describe('the flag and the lazy update', () => {
  it('the flag belongs to one account and survives a storage that is closed', () => {
    const storage = memory();
    expect(hasIcloudFlag('user-1', storage)).toBe(false);
    setIcloudFlag('user-1', true, storage);
    expect(hasIcloudFlag('user-1', storage)).toBe(true);
    setIcloudFlag('user-1', false, storage);
    expect(hasIcloudFlag('user-1', storage)).toBe(false);
    const closed = { getItem: () => { throw new Error('closed'); }, setItem: () => { throw new Error('closed'); }, removeItem: () => { throw new Error('closed'); } };
    expect(() => setIcloudFlag('user-1', true, closed)).not.toThrow();
    expect(hasIcloudFlag('user-1', closed)).toBe(false);
    expect(hasIcloudFlag('user-1', memory({ trippy_icloud: 'not json' }))).toBe(false);
  });
  it('does nothing without the flag, signed out or offline', async () => {
    const sync = vi.fn(async () => ({ data: { state: 'updating' }, error: null }));
    expect(await lazySyncIcloud({ now: 1_000_000, storage: memory(), sync })).toBe('skipped');
    const storage = memory();
    setIcloudFlag('user-1', true, storage);
    expect(await lazySyncIcloud({ now: 1_000_000, storage, sync, online: false })).toBe('skipped');
    h.user = null;
    expect(await lazySyncIcloud({ now: 1_000_000, storage, sync })).toBe('skipped');
    expect(sync).not.toHaveBeenCalled();
  });
  it('asks at most once every ten minutes, and the time is kept on the device', async () => {
    expect(ICLOUD_LAZY_MIN_MS).toBe(600_000);
    const storage = memory();
    setIcloudFlag('user-1', true, storage);
    const sync = vi.fn(async () => ({ data: { state: 'updating' }, error: null }));
    expect(await lazySyncIcloud({ now: 1_000_000, storage, sync })).toBe('sent');
    expect(await lazySyncIcloud({ now: 1_000_000 + 599_999, storage, sync })).toBe('skipped');
    expect(await lazySyncIcloud({ now: 1_000_000 + 600_000, storage, sync })).toBe('sent');
    expect(sync).toHaveBeenCalledTimes(2);
    expect(hasIcloudFlag('user-1', storage)).toBe(true);
  });
  it('never rejects: a failure is silent', async () => {
    const storage = memory();
    setIcloudFlag('user-1', true, storage);
    expect(await lazySyncIcloud({ now: 1_000_000, storage, sync: async () => { throw new Error('down'); } })).toBe('failed');
    expect(await lazySyncIcloud({ now: 9_000_000, storage, sync: async () => ({ data: null, error: 'failed' }) })).toBe('failed');
  });
});
