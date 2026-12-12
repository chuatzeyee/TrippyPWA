import { describe, it, expect, vi, afterEach } from 'vitest';
import { eventHash, tripEvents } from '../_shared/trip-calendar.mjs';
import { sampleTrip } from '../_shared/trip-calendar.test-kit.mjs';
import { calendarKey, doneStamp } from '../_shared/icloud-plan.mjs';
import { importKey, open, seal } from '../_shared/secret-box.mjs';
import { runSync } from './run.mjs';
import { APPLE_ID, AUTH, CAL, HOME, LOCK, NEW_CAL, NOW, PASSWORD, USER, fakeDeps, homeXml, onNth, reply } from './run.test-kit.mjs';

const EVENTS = tripEvents(sampleTrip(), { appUrl: 'https://example.com/app/', refs: true });
const UIDS = EVENTS.map((e) => e.uid).sort();
// What the rows of a finished run hold: the hash of each event, marked with the calendar it was written to.
const hashesFor = (calendarUrl) => Object.fromEntries(EVENTS.map((e) => [e.uid, `${eventHash(e)}.${calendarKey(calendarUrl)}`]));
const HASHES = hashesFor(CAL);
const STORED = UIDS.map((uid) => ({ uid, hash: HASHES[uid] }));
const TODAY = '2026-12-12';
const STAMP = doneStamp(HASHES, TODAY);
const iso = (ms) => new Date(ms).toISOString();
const last = (list) => list[list.length - 1];

afterEach(() => { vi.restoreAllMocks(); });

describe('runSync, the happy path', () => {
  it('writes every event once, serially, and records the run', async () => {
    const { deps, apple, state, clock } = fakeDeps();
    const result = await runSync(deps, USER, LOCK);
    expect(result).toEqual({ kind: 'done', fingerprint: STAMP });
    expect(apple.requests.map((r) => r.method)).toEqual(UIDS.map(() => 'PUT'));
    expect(apple.requests.map((r) => r.url)).toEqual(UIDS.map((uid) => `${CAL}${encodeURIComponent(uid)}.ics`));
    expect(Object.fromEntries(state.events)).toEqual(HASHES);
    expect(clock.sleeps).toEqual(UIDS.slice(1).map(() => 350));
    expect(last(state.patches)).toEqual({
      status: 'connected', last_sync_at: iso(clock.at), fingerprint: STAMP, pending: 0, last_error: null, next_attempt_at: null, sync_started_at: null,
    });
  });

  it('sends each event as a CalDAV text under the generation, with no conditions and no followed redirects', async () => {
    const { deps, apple } = fakeDeps({ db: { connection: { generation: 4 } } });
    await runSync(deps, USER, LOCK);
    for (const req of apple.requests) {
      expect(req.headers).toEqual({ Authorization: AUTH, 'Content-Type': 'text/calendar; charset=utf-8' });
      expect(req.redirect).toBe('manual');
      expect(req.body.replace(/\r\n /g, '')).toContain('@g4.trippy.app');
      expect(req.body).toContain('ACTION:NONE');
    }
  });

  it('writes booking references and the link to the app', async () => {
    const { deps, apple } = fakeDeps();
    await runSync(deps, USER, LOCK);
    const all = apple.requests.map((r) => r.body).join('').replace(/\r\n /g, '');
    expect(all).toContain('FLYREF77');
    expect(all).toContain('https://example.com/app/');
  });

  it('makes no request at all when nothing changed', async () => {
    const first = fakeDeps();
    await runSync(first.deps, USER, LOCK);
    expect(first.state.connection.fingerprint).toBe(STAMP);
    const again = fakeDeps({ db: { connection: { fingerprint: STAMP, status: 'connected' }, events: STORED } });
    const result = await runSync(again.deps, USER, LOCK);
    expect(result.kind).toBe('done');
    expect(again.apple.requests).toEqual([]);
    expect(again.clock.sleeps).toEqual([]);
    expect(last(again.state.patches)).toMatchObject({ status: 'connected', pending: 0, sync_started_at: null, fingerprint: STAMP });
  });

  it('removes first, then writes only what is new or changed', async () => {
    const stored = [...STORED.slice(2), { uid: UIDS[1], hash: 'old' }, { uid: 'gone-1', hash: 'x' }, { uid: 'gone/2', hash: 'y' }];
    const { deps, apple, state } = fakeDeps({ db: { events: stored } });
    await runSync(deps, USER, LOCK);
    expect(apple.requests.map((r) => `${r.method} ${r.url.slice(CAL.length)}`)).toEqual([
      'DELETE gone-1.ics', 'DELETE gone%2F2.ics', `PUT ${UIDS[0]}.ics`, `PUT ${UIDS[1]}.ics`,
    ]);
    expect(Object.fromEntries(state.events)).toEqual(HASHES);
  });

  it('takes a 404 on a removal as done, after one look that finds the calendar still there', async () => {
    const stored = [...STORED, { uid: 'gone-1', hash: 'x' }, { uid: 'gone-2', hash: 'y' }];
    const { deps, apple, state } = fakeDeps({ rules: [(req) => (req.method === 'DELETE' ? reply(404) : undefined)], db: { events: stored } });
    const result = await runSync(deps, USER, LOCK);
    expect(result).toEqual({ kind: 'done', fingerprint: STAMP });
    expect(apple.requests.map((r) => r.method)).toEqual(['DELETE', 'PROPFIND', 'DELETE']);
    expect(apple.requests[1]).toMatchObject({ url: CAL, redirect: 'manual' });
    expect(apple.requests[1].headers).toMatchObject({ Authorization: AUTH, Depth: '0' });
    expect(Object.fromEntries(state.events)).toEqual(HASHES);
  });

  it('writes again what the rows say was written to another calendar', async () => {
    const other = hashesFor(NEW_CAL);
    const { deps, apple, state } = fakeDeps({ db: { events: UIDS.map((uid) => ({ uid, hash: other[uid] })) } });
    expect((await runSync(deps, USER, LOCK)).kind).toBe('done');
    expect(apple.count('PUT')).toBe(UIDS.length);
    expect(Object.fromEntries(state.events)).toEqual(HASHES);
  });

  it('does nothing for an account with no connection', async () => {
    const { deps, apple, state } = fakeDeps({ db: { connection: null } });
    expect(await runSync(deps, USER, LOCK)).toBeNull();
    expect(apple.requests).toEqual([]);
    expect(state.patches).toEqual([]);
  });

  it('empties the calendar when no trip is left', async () => {
    const { deps, apple, state } = fakeDeps({ db: { trips: [], events: [{ uid: 'a', hash: '1' }, { uid: 'b', hash: '2' }] } });
    const result = await runSync(deps, USER, LOCK);
    expect(result.kind).toBe('done');
    expect(apple.requests.map((r) => r.method)).toEqual(['DELETE', 'DELETE']);
    expect(state.events.size).toBe(0);
  });
});

describe('runSync, with nothing to send', () => {
  const idle = (connection = {}, rules = []) => fakeDeps({ rules, db: { connection: { status: 'connected', ...connection }, events: STORED } });

  it('looks at the calendar once when it was last seen on another day, and then rests for the day', async () => {
    for (const fingerprint of [doneStamp(HASHES, '2026-12-11'), null, 'something else']) {
      const { deps, apple, state } = idle({ fingerprint });
      expect(await runSync(deps, USER, LOCK)).toEqual({ kind: 'done', fingerprint: STAMP });
      expect(apple.requests.map((r) => `${r.method} ${r.url}`)).toEqual([`PROPFIND ${CAL}`]);
      expect(state.connection).toMatchObject({ status: 'connected', fingerprint: STAMP, pending: 0, sync_started_at: null });
    }
  });

  it('makes the calendar again and writes everything when it was removed on the phone', async () => {
    const { deps, apple, state } = idle({ fingerprint: doneStamp(HASHES, '2026-12-11') }, [(req) => (req.url.startsWith(CAL) ? reply(404) : undefined)]);
    expect((await runSync(deps, USER, LOCK)).kind).toBe('done');
    expect(apple.requests.map((r) => r.method)).toEqual(['PROPFIND', 'MKCALENDAR', ...UIDS.map(() => 'PUT')]);
    expect(apple.requests.slice(2).every((r) => r.url.startsWith(NEW_CAL))).toBe(true);
    expect(state.connection).toMatchObject({ calendar_url: NEW_CAL, generation: 2, status: 'connected', fingerprint: doneStamp(hashesFor(NEW_CAL), TODAY) });
    expect(Object.fromEntries(state.events)).toEqual(hashesFor(NEW_CAL));
  });

  it('makes the calendar again when only a removal was left and the calendar is gone', async () => {
    const { deps, apple, state } = fakeDeps({ rules: [(req) => (req.url.startsWith(CAL) ? reply(404) : undefined)], db: { events: [...STORED, { uid: 'gone-1', hash: 'x' }] } });
    expect((await runSync(deps, USER, LOCK)).kind).toBe('done');
    expect(apple.requests.map((r) => r.method)).toEqual(['DELETE', 'PROPFIND', 'MKCALENDAR', ...UIDS.map(() => 'PUT')]);
    expect(Object.fromEntries(state.events)).toEqual(hashesFor(NEW_CAL));
  });

  it('does not look when a removal or a write already showed the calendar is there', async () => {
    const { deps, apple } = fakeDeps({ rules: [onNth('DELETE', 2, reply(404))], db: { events: [...STORED, { uid: 'gone-1', hash: 'x' }, { uid: 'gone-2', hash: 'y' }] } });
    expect((await runSync(deps, USER, LOCK)).kind).toBe('done');
    expect(apple.requests.map((r) => r.method)).toEqual(['DELETE', 'DELETE']);
  });

  it('stops as any request does when Apple refuses, asks for a pause or answers something else', async () => {
    const cases = [[reply(401), { status: 'auth_failed' }], [reply(503, { 'Retry-After': '90' }), { status: 'waiting', next_attempt_at: iso(NOW + 90_000) }], [reply(500), { status: 'error', last_error: 'look_500' }]];
    for (const [answer, row] of cases) {
      const { deps, apple, state } = idle({ fingerprint: null }, [onNth('PROPFIND', 1, answer)]);
      await runSync(deps, USER, LOCK);
      expect(apple.requests).toHaveLength(1);
      expect(state.connection).toMatchObject({ ...row, fingerprint: null, sync_started_at: null });
    }
  });
});

describe('runSync, overtaken by a disconnect or a new sign-in', () => {
  /** Changes the row at the nth write of an event row, as another call of the function would. */
  const atPut = (n, change) => {
    let puts = 0;
    return (name, state) => {
      if (name !== 'putEvent') return;
      puts += 1;
      if (puts === n) change(state);
    };
  };
  const disconnect = (state) => { state.connection = null; state.credentials = null; state.events = new Map(); };

  it('sends nothing more after a disconnect and writes nothing on a row that is gone', async () => {
    const { deps, apple, state, lines } = fakeDeps({ db: { before: atPut(2, disconnect) } });
    const result = await runSync(deps, USER, LOCK);
    expect(apple.requests.map((r) => r.method)).toEqual(['PUT', 'PUT']);
    expect(result.kind).toBe('error'); // the event row could not be written: its connection is gone
    expect(state.connection).toBeNull();
    expect(state.patches).toEqual([]);
    expect(lines).toContain('finish gone');
  });

  it('does not make a new calendar when the old one was removed by the disconnect', async () => {
    let gone = false;
    const before = (name, state) => { if (name === 'holdsLock' && gone) disconnect(state); };
    const rules = [(req, seen) => { if (req.method === 'PUT' && seen.length === 3) { gone = true; return reply(404); } return undefined; }];
    const { deps, apple, state } = fakeDeps({ rules, db: { before } });
    const result = await runSync(deps, USER, LOCK);
    expect(result).toMatchObject({ kind: 'gone' });
    expect(apple.requests.map((r) => r.method)).toEqual(['PUT', 'PUT', 'PUT']);
    expect(apple.count('MKCALENDAR')).toBe(0);
    expect(state.patches).toEqual([]);
  });

  it('stops when a new sign-in took the row, and leaves the row as the sign-in wrote it', async () => {
    const signIn = (state) => { state.connection = { ...state.connection, calendar_url: NEW_CAL, generation: 2, sync_started_at: iso(NOW + 5_000), status: 'updating' }; state.events = new Map(); };
    const { deps, apple, state, lines } = fakeDeps({ db: { before: atPut(3, signIn) } });
    const result = await runSync(deps, USER, LOCK);
    expect(result).toEqual({ kind: 'gone', pending: UIDS.length - 3 });
    expect(apple.requests).toHaveLength(3);
    expect(state.patches).toEqual([]);
    expect(state.connection).toMatchObject({ calendar_url: NEW_CAL, generation: 2, sync_started_at: iso(NOW + 5_000), status: 'updating' });
    // The one row the old run still wrote is marked with the old calendar, so the new run writes that event again.
    expect([...state.events.values()].every((hash) => hash.endsWith(`.${calendarKey(CAL)}`))).toBe(true);
    expect(lines).toContain('run gone');
  });

  it('does nothing at all when it was started with a lock that is not the row\'s', async () => {
    const { deps, apple, state } = fakeDeps({ db: { connection: { sync_started_at: iso(NOW + 1) } } });
    expect(await runSync(deps, USER, LOCK)).toEqual({ kind: 'gone' });
    expect(apple.requests).toEqual([]);
    expect(state.patches).toEqual([]);
    expect(state.calls).toEqual(['connection']);
  });

  it('removes the calendar it just made when the row was taken meanwhile', async () => {
    let made = false;
    const before = (name, state) => { if (name === 'updateConnection' && made) state.connection = { ...state.connection, sync_started_at: iso(NOW + 9_000) }; };
    const rules = [(req) => (req.url.startsWith(CAL) ? reply(404) : undefined), (req) => { if (req.method === 'MKCALENDAR') made = true; return undefined; }];
    const { deps, apple, state, lines } = fakeDeps({ rules, db: { before } });
    expect(await runSync(deps, USER, LOCK)).toMatchObject({ kind: 'gone' });
    expect(apple.requests.map((r) => `${r.method} ${r.url.startsWith(NEW_CAL) ? 'new' : 'old'}`)).toEqual(['PUT old', 'MKCALENDAR new', 'DELETE new']);
    expect(last(apple.requests).url).toBe(NEW_CAL);
    expect(state.connection).toMatchObject({ calendar_url: CAL, generation: 1 });
    expect(state.calls).not.toContain('clearEvents');
    expect(lines).toContain('calendar_unmade removed');
  });
});

describe('runSync, when Apple says stop', () => {
  it('stops at once on a 503 and waits as long as Retry-After says', async () => {
    const { deps, apple, state, clock } = fakeDeps({ rules: [onNth('PUT', 3, reply(503, { 'Retry-After': '120' }))] });
    const result = await runSync(deps, USER, LOCK);
    expect(result).toEqual({ kind: 'wait', retryAfter: 120, pending: UIDS.length - 2 });
    expect(apple.requests).toHaveLength(3);
    expect(state.events.size).toBe(2);
    expect(last(state.patches)).toEqual({
      status: 'waiting', fingerprint: null, pending: UIDS.length - 2, last_error: 'apple_busy', next_attempt_at: iso(clock.at + 120_000), sync_started_at: null,
    });
  });

  it('waits half an hour on a 429 with no Retry-After, and at most two hours', async () => {
    const plain = fakeDeps({ rules: [onNth('PUT', 1, reply(429))] });
    await runSync(plain.deps, USER, LOCK);
    expect(plain.apple.requests).toHaveLength(1);
    expect(last(plain.state.patches).next_attempt_at).toBe(iso(NOW + 1_800_000));
    const long = fakeDeps({ rules: [onNth('PUT', 1, reply(429, { 'Retry-After': '86400' }))] });
    await runSync(long.deps, USER, LOCK);
    expect(last(long.state.patches).next_attempt_at).toBe(iso(NOW + 7_200_000));
  });

  it('marks auth_failed on a 401 and stops', async () => {
    const { deps, apple, state } = fakeDeps({ rules: [onNth('PUT', 2, reply(401, { 'WWW-Authenticate': 'Basic realm="x"' }, 'Unauthorized'))] });
    const result = await runSync(deps, USER, LOCK);
    expect(result).toEqual({ kind: 'auth', pending: UIDS.length - 1 });
    expect(apple.requests).toHaveLength(2);
    expect(last(state.patches)).toMatchObject({ status: 'auth_failed', sync_started_at: null, fingerprint: null, pending: UIDS.length - 1 });
  });

  it('reports any other answer as an error with a short code', async () => {
    const { deps, apple, state } = fakeDeps({ rules: [onNth('PUT', 1, reply(507, {}, 'quota'))] });
    await runSync(deps, USER, LOCK);
    expect(apple.requests).toHaveLength(1);
    expect(last(state.patches)).toMatchObject({ status: 'error', last_error: 'put_507', sync_started_at: null });
    const removal = fakeDeps({ rules: [onNth('DELETE', 1, reply(500))], db: { events: [{ uid: 'gone', hash: 'x' }] } });
    await runSync(removal.deps, USER, LOCK);
    expect(last(removal.state.patches)).toMatchObject({ status: 'error', last_error: 'delete_500' });
  });

  it('reports a request that could not be made as a network error', async () => {
    const { deps, state } = fakeDeps({ rules: [onNth('PUT', 2, new Error(`connect failed for ${AUTH}`))] });
    await runSync(deps, USER, LOCK);
    expect(last(state.patches)).toMatchObject({ status: 'error', last_error: 'network', sync_started_at: null });
  });
});

describe('runSync, the time budget', () => {
  it('stops when 100 seconds are spent, leaves the rest pending, and the next run carries on', async () => {
    const first = fakeDeps({ clock: { perRequest: 30_000 } });
    const result = await runSync(first.deps, USER, LOCK);
    const done = first.apple.requests.length;
    expect(done).toBe(4); // each answer takes 30 seconds: after the fourth, 121 seconds are spent
    expect(result).toEqual({ kind: 'budget', pending: UIDS.length - done });
    expect(last(first.state.patches)).toEqual({ status: 'connected', fingerprint: null, pending: UIDS.length - done, last_error: null, next_attempt_at: null, sync_started_at: null });

    const stored = [...first.state.events].map(([uid, hash]) => ({ uid, hash }));
    const second = fakeDeps({ db: { events: stored, connection: { status: 'connected', pending: UIDS.length - done } } });
    expect((await runSync(second.deps, USER, LOCK)).kind).toBe('done');
    expect(second.apple.requests.map((r) => r.url)).toEqual(UIDS.slice(done).map((uid) => `${CAL}${encodeURIComponent(uid)}.ics`));
    expect(Object.fromEntries(second.state.events)).toEqual(HASHES);
  });
});

describe('runSync, a calendar removed on the phone', () => {
  it('makes a new calendar once, one generation on, and writes everything into it', async () => {
    const { deps, apple, state } = fakeDeps({ rules: [(req) => (req.url.startsWith(CAL) ? reply(404) : undefined)], db: { events: STORED.slice(3) } });
    const result = await runSync(deps, USER, LOCK);
    expect(result.kind).toBe('done');
    expect(apple.count('MKCALENDAR')).toBe(1);
    const made = apple.requests.find((r) => r.method === 'MKCALENDAR');
    expect(made.url).toBe(NEW_CAL);
    expect(made.body).toContain('<D:displayname>Trippy</D:displayname>');
    const puts = apple.requests.filter((r) => r.method === 'PUT' && r.url.startsWith(NEW_CAL));
    expect(puts.map((r) => r.url)).toEqual(UIDS.map((uid) => `${NEW_CAL}${encodeURIComponent(uid)}.ics`));
    for (const put of puts) expect(put.body.replace(/\r\n /g, '')).toContain('@g2.trippy.app');
    expect(state.calls).toContain('clearEvents');
    expect(state.connection).toMatchObject({ calendar_url: NEW_CAL, generation: 2, status: 'connected', pending: 0, last_error: null });
    expect(Object.fromEntries(state.events)).toEqual(hashesFor(NEW_CAL));
  });

  it('removes the new calendar again when it cannot be recorded, so none is left behind', async () => {
    const { deps, apple, state, lines } = fakeDeps({ rules: [(req) => (req.method === 'PUT' && req.url.startsWith(CAL) ? reply(404) : undefined)], db: { fail: ['updateConnection'] } });
    const result = await runSync(deps, USER, LOCK);
    expect(result).toMatchObject({ kind: 'error', code: 'db_updateConnection' });
    expect(apple.requests.map((r) => r.method)).toEqual(['PUT', 'MKCALENDAR', 'DELETE']);
    expect(last(apple.requests).url).toBe(NEW_CAL);
    expect(state.connection).toMatchObject({ calendar_url: CAL, generation: 1 });
    expect(lines).toContain('calendar_unmade removed');
  });

  it('gives up with calendar_missing on a second 404', async () => {
    const { deps, apple, state } = fakeDeps({ rules: [(req) => (req.method === 'PUT' ? reply(404) : undefined)] });
    const result = await runSync(deps, USER, LOCK);
    expect(result).toEqual({ kind: 'missing', pending: UIDS.length });
    expect(apple.count('MKCALENDAR')).toBe(1);
    expect(apple.count('PUT')).toBe(2);
    expect(last(state.patches)).toMatchObject({ status: 'error', last_error: 'calendar_missing', sync_started_at: null });
  });

  it('gives up when the new calendar cannot be made', async () => {
    const { deps, state } = fakeDeps({ rules: [(req) => (req.method === 'PUT' ? reply(404) : undefined), onNth('MKCALENDAR', 1, reply(403))] });
    await runSync(deps, USER, LOCK);
    expect(last(state.patches)).toMatchObject({ status: 'error', last_error: 'mkcalendar_403' });
    expect(state.connection.generation).toBe(1);
  });

  it('makes a calendar when the row has none', async () => {
    const { deps, apple, state } = fakeDeps({ db: { connection: { calendar_url: null } } });
    expect((await runSync(deps, USER, LOCK)).kind).toBe('done');
    expect(apple.requests[0].method).toBe('MKCALENDAR');
    expect(state.connection).toMatchObject({ calendar_url: NEW_CAL, generation: 2 });
  });
});

describe('runSync, where the password may go', () => {
  const MOVED_HOME = 'https://p99-caldav.icloud.com/1234567/calendars/';
  const movedCal = CAL.replace(HOME, MOVED_HOME);

  it('looks the account up again when Apple moves it to another of its hosts', async () => {
    const rules = [
      (req) => (req.method === 'PUT' && req.url.startsWith(CAL) ? reply(301, { Location: req.url.replace('p42-', 'p99-') }) : undefined),
      (req) => (req.method === 'PROPFIND' && req.body.includes('calendar-home-set') ? reply(207, {}, homeXml(MOVED_HOME)) : undefined),
    ];
    const { deps, apple, state } = fakeDeps({ rules });
    expect((await runSync(deps, USER, LOCK)).kind).toBe('done');
    expect(apple.count('PROPFIND')).toBe(2);
    expect(apple.requests.filter((r) => r.method === 'PUT' && r.url.startsWith(movedCal))).toHaveLength(UIDS.length);
    expect(state.connection).toMatchObject({ home_url: MOVED_HOME, calendar_url: movedCal, generation: 1, status: 'connected' });
  });

  it('stops on a second move in one run', async () => {
    const rules = [(req) => (req.method === 'PUT' ? reply(302, { Location: req.url.replace(/p\d+-/, 'p99-') }) : undefined)];
    const { deps, apple, state } = fakeDeps({ rules });
    await runSync(deps, USER, LOCK);
    expect(apple.count('PUT')).toBe(2);
    expect(last(state.patches)).toMatchObject({ status: 'error', last_error: 'redirect' });
  });

  it('never follows a redirect to a host that is not Apple', async () => {
    const { deps, apple, state } = fakeDeps({ rules: [onNth('PUT', 1, reply(302, { Location: 'https://evil.example/steal' }))] });
    await runSync(deps, USER, LOCK);
    expect(apple.requests).toHaveLength(1);
    expect(last(state.patches)).toMatchObject({ status: 'error', last_error: 'redirect_host' });
  });

  it('never sends a request to a stored address that is not Apple', async () => {
    const { deps, apple, state } = fakeDeps({ db: { connection: { calendar_url: 'https://evil.example/cal/', home_url: 'https://evil.example/home/' } } });
    await runSync(deps, USER, LOCK);
    expect(apple.requests.every((r) => /^https:\/\/(p\d+-)?caldav\.icloud\.com\//.test(r.url))).toBe(true);
    expect(apple.requests.some((r) => r.url.includes('evil'))).toBe(false);
    expect(state.connection.calendar_url).toBe(NEW_CAL);
  });

  it('refuses a calendar home that Apple places on another host', async () => {
    const rules = [
      onNth('PUT', 1, reply(301, { Location: CAL.replace('p42-', 'p99-') })),
      (req) => (req.method === 'PROPFIND' && req.body.includes('calendar-home-set') ? reply(207, {}, homeXml('https://evil.example/1234567/calendars/')) : undefined),
    ];
    const { deps, apple, state } = fakeDeps({ rules });
    await runSync(deps, USER, LOCK);
    expect(apple.requests.some((r) => r.url.includes('evil'))).toBe(false);
    expect(last(state.patches)).toMatchObject({ status: 'error', last_error: 'no_home' });
  });
});

describe('runSync, failures of its own', () => {
  it('reports a password that cannot be opened, with no request made', async () => {
    const key = await importKey(Buffer.from(new Uint8Array(32).fill(7)).toString('base64'));
    const box = await seal(PASSWORD, key, 'someone-else');
    const { deps, apple, state } = fakeDeps({ db: { credentials: box }, unseal: (cred) => open(cred, key, USER) });
    await runSync(deps, USER, LOCK);
    expect(apple.requests).toEqual([]);
    expect(last(state.patches)).toMatchObject({ status: 'error', last_error: 'secret_box_open_failed', sync_started_at: null });
  });

  it('opens the stored password with the real box', async () => {
    const key = await importKey(Buffer.from(new Uint8Array(32).fill(7)).toString('base64'));
    const { deps, apple } = fakeDeps({ db: { credentials: await seal(PASSWORD, key, USER) }, unseal: (cred) => open(cred, key, USER) });
    expect((await runSync(deps, USER, LOCK)).kind).toBe('done');
    expect(apple.requests[0].headers.Authorization).toBe(AUTH);
  });

  it('reports missing credentials', async () => {
    const { deps, apple, state } = fakeDeps({ db: { credentials: null } });
    await runSync(deps, USER, LOCK);
    expect(apple.requests).toEqual([]);
    expect(last(state.patches)).toMatchObject({ status: 'error', last_error: 'credentials' });
  });

  it('clears the lock when the database fails part way', async () => {
    for (const name of ['credentials', 'trips', 'events', 'putEvent']) {
      const { deps, state } = fakeDeps({ db: { fail: [name] } });
      const result = await runSync(deps, USER, LOCK);
      expect(result, name).toMatchObject({ kind: 'error', code: `db_${name}` });
      expect(last(state.patches), name).toMatchObject({ status: 'error', last_error: `db_${name.toLowerCase()}`, sync_started_at: null });
    }
  });

  it('does not throw when even the last write fails', async () => {
    const { deps } = fakeDeps({ db: { fail: ['updateConnection'] } });
    await expect(runSync(deps, USER, LOCK)).resolves.toMatchObject({ kind: 'done' });
  });
});

describe('runSync keeps secrets out of everything it says', () => {
  const scenarios = {
    happy: {},
    refused: { rules: [onNth('PUT', 1, reply(401, {}, `no ${APPLE_ID}`))] },
    busy: { rules: [onNth('PUT', 2, reply(503, { 'Retry-After': '60' }, `busy ${AUTH}`))] },
    recreated: { rules: [(req) => (req.url.startsWith(CAL) ? reply(404) : undefined)] },
    moved: { rules: [onNth('PUT', 1, reply(301, { Location: CAL.replace('p42-', 'p99-') }))] },
    hostile: { rules: [onNth('PUT', 1, reply(302, { Location: `https://evil.example/?a=${encodeURIComponent(AUTH)}` }))] },
    thrown: { rules: [onNth('PUT', 1, new Error(`boom ${PASSWORD} ${AUTH} ${APPLE_ID}`))] },
    broken: { rules: [onNth('PUT', 1, reply(500, {}, `error for ${APPLE_ID} ${PASSWORD}`))] },
    dbDown: { db: { fail: ['putEvent'] } },
  };
  const secrets = [PASSWORD, PASSWORD.replace(/-/g, ''), AUTH, AUTH.slice(6), APPLE_ID, APPLE_ID.split('@')[0]];

  for (const [name, options] of Object.entries(scenarios)) {
    it(`${name}: no log line, result or row update holds the password, the header or the Apple ID`, async () => {
      const spies = ['log', 'info', 'warn', 'error', 'debug'].map((level) => vi.spyOn(console, level).mockImplementation(() => {}));
      const { deps, state, lines } = fakeDeps(options);
      const result = await runSync(deps, USER, LOCK);
      const said = JSON.stringify({ lines, result, patches: state.patches, console: spies.flatMap((spy) => spy.mock.calls) });
      expect(lines.length).toBeGreaterThan(0);
      for (const secret of secrets) expect(said.includes(secret), `${name} leaked ${secret.slice(0, 4)}`).toBe(false);
      expect(said).not.toMatch(/BEGIN:VCALENDAR|multistatus|FLYREF77/);
    });
  }

  it('logs through console with short names and status codes when no logger is given', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const { deps } = fakeDeps();
    await runSync({ ...deps, log: undefined }, USER, LOCK);
    expect(spy.mock.calls.length).toBeGreaterThan(0);
    for (const call of spy.mock.calls) expect(call.join(' ')).toMatch(/^icloud-calendar: [a-z_]+( [a-z0-9_]+)?$/);
  });
});
