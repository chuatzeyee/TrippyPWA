import { describe, it, expect } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { TRIP_SELECT, icloudStore } from './store.mjs';

const USER = '11111111-2222-4333-8444-555555555555';
const NOW = Date.parse('2026-12-12T10:00:00Z');
const iso = (ms) => new Date(ms).toISOString();
const LOCK = iso(NOW - 4_000);

/**
 * A stand-in for a supabase-js client: every chain is recorded as [table, [method, ...args], ...]
 * and resolves to what `answer(chain)` gives (default: no data, no error).
 */
function fakeClient(answer = () => ({ data: null, error: null })) {
  const chains = [];
  const builder = (chain) => new Proxy({}, {
    get(target, name) {
      if (name === 'then') return (resolve, reject) => Promise.resolve(answer(chain)).then(resolve, reject);
      return (...args) => { chain.push([name, ...args]); return builder(chain); };
    },
  });
  const calls = [];
  return {
    chains, calls,
    from: (table) => { const chain = [table]; chains.push(chain); return builder(chain); },
    rpc: (name, args) => { calls.push([name, args]); return Promise.resolve(answer(['rpc', name])); },
  };
}

/**
 * The real supabase-js client over an invented API that answers a counted request as PostgREST 13
 * does (checked against a real one): 204 or 200 with no body, and the count after the slash of
 * Content-Range ('0-0/1' for one row, '*\/0' for none). Every request is kept as the API sees it.
 */
function realClient(matched) {
  const requests = [];
  const fetch = async (url, init = {}) => {
    const at = new URL(String(url));
    const headers = new Headers(init.headers);
    const req = { method: init.method, path: at.pathname, query: Object.fromEntries(at.searchParams), prefer: headers.get('Prefer') ?? '', body: init.body ? JSON.parse(init.body) : null };
    requests.push(req);
    const n = matched(req);
    return new Response(null, { status: req.method === 'HEAD' ? 200 : 204, headers: { 'Content-Range': n > 0 ? `0-${n - 1}/${n}` : '*/0' } });
  };
  const client = createClient('https://project.example', 'service-key', { global: { fetch }, auth: { persistSession: false, autoRefreshToken: false } });
  return { client, requests };
}

const failing = () => ({ data: null, error: { code: '42P01', message: `relation missing for ${USER}`, details: 'row (secret)' } });

describe('icloudStore reads', () => {
  it('reads the connection and the credentials of one user', async () => {
    const client = fakeClient((chain) => ({ data: { table: chain[0] }, error: null }));
    const db = icloudStore(client);
    expect(await db.connection(USER)).toEqual({ table: 'icloud_connections' });
    expect(await db.credentials(USER)).toEqual({ table: 'icloud_credentials' });
    expect(client.chains[0]).toEqual(['icloud_connections', ['select', '*'], ['eq', 'user_id', USER], ['maybeSingle']]);
    expect(client.chains[1]).toEqual(['icloud_credentials', ['select', 'ciphertext, nonce, key_version'], ['eq', 'user_id', USER], ['maybeSingle']]);
  });

  it('reads the trips of that user only, with days and stops', async () => {
    const client = fakeClient(() => ({ data: [{ id: 't1' }], error: null }));
    expect(await icloudStore(client).trips(USER)).toEqual([{ id: 't1' }]);
    expect(client.chains[0]).toEqual(['trips', ['select', TRIP_SELECT], ['eq', 'user_id', USER]]);
    for (const column of ['id', 'user_id', 'title', 'status', 'start_date', 'end_date', 'timezone', 'wizard_state', 'extras', 'updated_at']) expect(TRIP_SELECT).toContain(column);
    expect(TRIP_SELECT).toContain('itinerary_days(*, activities(*))');
  });

  it('reads stored events page by page until a short page', async () => {
    const page = (n) => Array.from({ length: n }, (_, i) => ({ uid: `u${i}`, hash: 'h' }));
    const client = fakeClient((chain) => ({ data: chain.find((c) => c[0] === 'range')[1] === 0 ? page(1000) : page(3), error: null }));
    expect(await icloudStore(client).events(USER)).toHaveLength(1003);
    expect(client.chains.map((chain) => chain.find((c) => c[0] === 'range').slice(1))).toEqual([[0, 999], [1000, 1999]]);
    expect(client.chains[0].slice(0, 4)).toEqual(['icloud_events', ['select', 'uid, hash'], ['eq', 'user_id', USER], ['order', 'uid']]);
  });
});

describe('icloudStore writes', () => {
  it('writes, removes and clears event rows for one user', async () => {
    const client = fakeClient();
    const db = icloudStore(client);
    await db.putEvent(USER, 'a', 'h1');
    await db.dropEvent(USER, 'a');
    await db.clearEvents(USER);
    expect(client.chains).toEqual([
      ['icloud_events', ['upsert', { user_id: USER, uid: 'a', hash: 'h1' }, { onConflict: 'user_id,uid' }]],
      ['icloud_events', ['delete'], ['eq', 'user_id', USER], ['eq', 'uid', 'a']],
      ['icloud_events', ['delete'], ['eq', 'user_id', USER]],
    ]);
  });

  it('saves and deletes the connection and its password box', async () => {
    const client = fakeClient();
    const db = icloudStore(client);
    await db.saveConnection({ user_id: USER, status: 'updating' });
    await db.saveCredentials(USER, { ciphertext: 'c', nonce: 'n' });
    await db.deleteConnection(USER);
    expect(client.chains).toEqual([
      ['icloud_connections', ['upsert', { user_id: USER, status: 'updating' }, { onConflict: 'user_id' }]],
      ['icloud_credentials', ['upsert', { user_id: USER, ciphertext: 'c', nonce: 'n', key_version: 1 }, { onConflict: 'user_id' }]],
      ['icloud_connections', ['delete'], ['eq', 'user_id', USER]],
    ]);
  });

  it('changes the connection only while the lock is the caller\'s, and says whether a row was changed', async () => {
    const held = fakeClient(() => ({ count: 1, data: null, error: null }));
    expect(await icloudStore(held).updateConnection(USER, LOCK, { pending: 2 })).toBe(true);
    expect(held.chains[0]).toEqual(['icloud_connections', ['update', { pending: 2 }, { count: 'exact' }], ['eq', 'user_id', USER], ['eq', 'sync_started_at', LOCK]]);
    for (const count of [0, null, undefined]) {
      expect(await icloudStore(fakeClient(() => ({ count, data: null, error: null }))).updateConnection(USER, LOCK, { pending: 2 }), String(count)).toBe(false);
    }
  });

  it('asks whether the lock is still the caller\'s', async () => {
    const held = fakeClient(() => ({ count: 1, data: null, error: null }));
    expect(await icloudStore(held).holdsLock(USER, LOCK)).toBe(true);
    expect(held.chains[0]).toEqual(['icloud_connections', ['select', 'user_id', { count: 'exact', head: true }], ['eq', 'user_id', USER], ['eq', 'sync_started_at', LOCK]]);
    expect(await icloudStore(fakeClient(() => ({ count: 0, data: null, error: null }))).holdsLock(USER, LOCK)).toBe(false);
  });
});

// The first takeLock asked the API to return the changed row. A real API answered 400 every time
// (it filters what it returns by sync_started_at again), which no recording stand-in could show.
// These tests send the requests through the real client and hold their shape.
describe('icloudStore, the lock as the API sees it', () => {
  it('takes the lock with one counted update that asks for no row back', async () => {
    const { client, requests } = realClient(() => 1);
    expect(await icloudStore(client).takeLock(USER, NOW)).toBe(iso(NOW));
    expect(requests).toHaveLength(1);
    const [req] = requests;
    expect(req.method).toBe('PATCH');
    expect(req.path).toBe('/rest/v1/icloud_connections');
    expect(req.query).toEqual({ user_id: `eq.${USER}`, or: `(sync_started_at.is.null,sync_started_at.lt.${iso(NOW - 180_000)})` });
    expect(req.prefer).toContain('count=exact');
    expect(req.prefer).not.toContain('return=representation');
    expect(req.body).toEqual({ sync_started_at: iso(NOW), status: 'updating' });
  });

  it('does not get the lock when the update matched no row', async () => {
    const { client } = realClient(() => 0);
    expect(await icloudStore(client).takeLock(USER, NOW)).toBeNull();
  });

  it('updates under the lock and checks the lock with counted requests that return no row', async () => {
    const { client, requests } = realClient((req) => (req.query.sync_started_at === `eq.${LOCK}` ? 1 : 0));
    const db = icloudStore(client);
    expect(await db.updateConnection(USER, LOCK, { pending: 0, sync_started_at: null })).toBe(true);
    expect(await db.updateConnection(USER, iso(NOW - 1), { pending: 0 })).toBe(false);
    expect(await db.holdsLock(USER, LOCK)).toBe(true);
    expect(await db.holdsLock(USER, iso(NOW - 1))).toBe(false);
    expect(requests.map((r) => r.method)).toEqual(['PATCH', 'PATCH', 'HEAD', 'HEAD']);
    for (const req of requests) {
      expect(req.query.user_id).toBe(`eq.${USER}`);
      expect(req.prefer).toContain('count=exact');
      expect(req.prefer).not.toContain('return=representation');
    }
    expect(requests[0].query).toEqual({ user_id: `eq.${USER}`, sync_started_at: `eq.${LOCK}` });
    expect(requests[2].query).toEqual({ select: 'user_id', user_id: `eq.${USER}`, sync_started_at: `eq.${LOCK}` });
  });
});

describe('icloudStore sign-in tries', () => {
  it('has the database count and record a try in one call, for the user it is given', async () => {
    for (const answer of ['ok', 'user', 'all']) {
      const client = fakeClient(() => ({ data: answer, error: null }));
      expect(await icloudStore(client).tryAttempt(USER)).toBe(answer);
      expect(client.calls).toEqual([['icloud_attempt', { p_user_id: USER }]]);
      expect(client.chains).toEqual([]);
    }
  });

  it('fails for any answer that is not one of the three', async () => {
    for (const answer of [null, undefined, true, 'OK', '', 5, {}]) {
      const lines = [];
      const db = icloudStore(fakeClient(() => ({ data: answer, error: null })), (...parts) => lines.push(parts.join(' ')));
      await expect(db.tryAttempt(USER), String(answer)).rejects.toThrow('db_attempt');
      expect(lines).toEqual(['db_attempt no_answer']);
    }
  });
});

describe('icloudStore failures', () => {
  const calls = {
    connection: (db) => db.connection(USER), credentials: (db) => db.credentials(USER), trips: (db) => db.trips(USER), events: (db) => db.events(USER),
    put_event: (db) => db.putEvent(USER, 'a', 'h'), drop_event: (db) => db.dropEvent(USER, 'a'), clear_events: (db) => db.clearEvents(USER),
    update_connection: (db) => db.updateConnection(USER, LOCK, {}), holds_lock: (db) => db.holdsLock(USER, LOCK), save_connection: (db) => db.saveConnection({ user_id: USER }),
    save_credentials: (db) => db.saveCredentials(USER, { ciphertext: 'c', nonce: 'n' }), delete_connection: (db) => db.deleteConnection(USER),
    take_lock: (db) => db.takeLock(USER, NOW), attempt: (db) => db.tryAttempt(USER),
  };

  for (const [name, call] of Object.entries(calls)) {
    it(`${name} throws a short code and logs the database's code only`, async () => {
      const lines = [];
      const db = icloudStore(fakeClient(failing), (...parts) => lines.push(parts.join(' ')));
      const err = await call(db).catch((e) => e);
      expect(err).toBeInstanceOf(Error);
      expect(err.message).toBe(`db_${name}`);
      expect(lines.join('\n')).toContain(`db_${name} 42P01`);
      expect(lines.join('\n')).not.toMatch(/relation|secret|11111111/);
    });
  }

  it('reports a client that throws the same way', async () => {
    const client = { from: () => { throw new Error('socket closed with secret'); } };
    await expect(icloudStore(client).connection(USER)).rejects.toThrow('db_connection');
  });
});
