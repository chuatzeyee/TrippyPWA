import { describe, it, expect } from 'vitest';
import { eventHash, eventIcs, tripEvents } from './trip-calendar.mjs';
import { sampleTrip } from './trip-calendar.test-kit.mjs';
import {
  ATTEMPT_LIMIT, ATTEMPT_LIMIT_ALL, LOCK_MS, appleIdOf, appPasswordOf, attemptAllowed, calendarKey, connectionRow, desiredEvents, doneStamp,
  errorCode, fingerprint, isWorkLeft, maskAppleId, outcomeUpdate, sameInstant, syncGate, syncPlan,
} from './icloud-plan.mjs';

const NOW = Date.parse('2026-12-12T10:00:00Z');
const iso = (ms) => new Date(ms).toISOString();
const EVENTS = tripEvents(sampleTrip(), { appUrl: 'https://example.com/app/', refs: true });

describe('appleIdOf', () => {
  it('takes an email, trimmed and in lower case', () => {
    expect(appleIdOf('  Jo.Tan@iCloud.com ')).toBe('jo.tan@icloud.com');
    expect(appleIdOf('a@b.co')).toBe('a@b.co');
  });

  it('refuses what is not an email of 3 to 254 characters', () => {
    const long = `${'a'.repeat(250)}@b.co`;
    for (const value of ['', 'jo', 'jo@', '@icloud.com', 'jo@icloud', 'jo tan@icloud.com', 'jo@@icloud.com', 'jo@icloud.com\nx', 'jo:x@icloud.com', long, null, undefined, 42, {}]) {
      expect(appleIdOf(value), String(value)).toBe('');
    }
  });
});

describe('appPasswordOf', () => {
  it('takes 16 letters with or without the three hyphens, and gives the hyphenated lower-case form', () => {
    expect(appPasswordOf('abcd-efgh-ijkl-mnop')).toBe('abcd-efgh-ijkl-mnop');
    expect(appPasswordOf('abcdefghijklmnop')).toBe('abcd-efgh-ijkl-mnop');
    expect(appPasswordOf(' ABCD-EFGH-IJKL-MNOP\n')).toBe('abcd-efgh-ijkl-mnop');
    expect(appPasswordOf('AbCdEfGhIjKlMnOp')).toBe('abcd-efgh-ijkl-mnop');
  });

  it('refuses anything else, such as an account password', () => {
    for (const value of ['', 'abcd-efgh-ijkl-mno', 'abcd-efgh-ijkl-mnopq', 'abcd-efgh-ijkl-mno1', 'abcde-fgh-ijkl-mnop', 'abcd efgh ijkl mnop', 'abcd-efghijkl-mnop', 'MyPassword123!', null, undefined, 1234567890123456, ['abcdefghijklmnop']]) {
      expect(appPasswordOf(value), String(value)).toBe('');
    }
  });
});

describe('maskAppleId', () => {
  it('shows the first character and the domain only', () => {
    expect(maskAppleId('jo.tan@icloud.com')).toBe('j***@icloud.com');
    expect(maskAppleId('a@me.com')).toBe('a***@me.com');
  });

  it('gives nothing for what is not an email', () => {
    for (const value of ['', 'jo', '@icloud.com', null, undefined, 7]) expect(maskAppleId(value)).toBe('');
  });
});

describe('desiredEvents', () => {
  it('maps every event to its hash and its CalDAV text under the generation domain', () => {
    const { hashes, texts } = desiredEvents(EVENTS, 3);
    expect(Object.keys(hashes).length).toBeGreaterThan(5);
    expect(Object.keys(hashes).sort()).toEqual(EVENTS.map((e) => e.uid).sort());
    for (const event of EVENTS) {
      expect(hashes[event.uid]).toBe(eventHash(event));
      expect(texts[event.uid]).toBe(eventIcs(event, { domain: 'g3.trippy.app', caldav: true }));
      expect(texts[event.uid].replace(/\r\n /g, '')).toContain(`UID:${event.uid}@g3.trippy.app`);
    }
  });

  it('leaves out an event that cannot be written, and takes anything that is not a list as empty', () => {
    const { hashes, texts } = desiredEvents([{ uid: '', start: null }, null, EVENTS[0]], 1);
    expect(Object.keys(hashes)).toEqual([EVENTS[0].uid]);
    expect(Object.keys(texts)).toEqual([EVENTS[0].uid]);
    expect(desiredEvents(null, 1)).toEqual({ hashes: {}, texts: {} });
  });

  it('refuses a generation that is not a positive whole number', () => {
    for (const g of [0, -1, 1.5, '2', null, undefined]) expect(() => desiredEvents(EVENTS, g)).toThrow('generation');
  });

  it('does not change what it is given', () => {
    const frozen = Object.freeze(EVENTS.map((e) => Object.freeze({ ...e })));
    expect(() => desiredEvents(frozen, 1)).not.toThrow();
  });
});

describe('syncPlan', () => {
  const hashes = { a: '1111', b: '2222', c: '3333' };
  it('writes what is new or changed and removes what is no longer wanted, sorted', () => {
    const stored = [{ uid: 'b', hash: '2222' }, { uid: 'c', hash: 'old' }, { uid: 'z', hash: '9' }, { uid: 'd', hash: '4' }];
    expect(syncPlan(hashes, stored)).toEqual({ remove: ['d', 'z'], write: ['a', 'c'] });
  });

  it('is empty when nothing differs', () => {
    const plan = syncPlan(hashes, [{ uid: 'a', hash: '1111' }, { uid: 'b', hash: '2222' }, { uid: 'c', hash: '3333' }]);
    expect(plan).toEqual({ remove: [], write: [] });
    expect(isWorkLeft(plan)).toBe(false);
    expect(isWorkLeft({ remove: ['x'], write: [] })).toBe(true);
    expect(isWorkLeft({ remove: [], write: ['x'] })).toBe(true);
  });

  it('writes everything when nothing is stored, and skips stored rows that are not rows', () => {
    expect(syncPlan(hashes, [])).toEqual({ remove: [], write: ['a', 'b', 'c'] });
    expect(syncPlan(hashes, null)).toEqual({ remove: [], write: ['a', 'b', 'c'] });
    expect(syncPlan({}, [null, { uid: 7 }, { uid: 'x', hash: 'h' }])).toEqual({ remove: ['x'], write: [] });
  });

  it('is not fooled by a uid named like an object member', () => {
    expect(syncPlan({ a: '1' }, [{ uid: 'constructor', hash: 'h' }])).toEqual({ remove: ['constructor'], write: ['a'] });
    expect(syncPlan(Object.fromEntries([['toString', '1']]), [])).toEqual({ remove: [], write: ['toString'] });
  });
});

describe('fingerprint', () => {
  it('is 16 hex characters and does not depend on order', () => {
    const print = fingerprint({ a: '1', b: '2' });
    expect(print).toMatch(/^[0-9a-f]{16}$/);
    expect(fingerprint({ b: '2', a: '1' })).toBe(print);
  });

  it('changes with any uid or hash', () => {
    const print = fingerprint({ a: '1', b: '2' });
    expect(fingerprint({ a: '1', b: '3' })).not.toBe(print);
    expect(fingerprint({ a: '1', c: '2' })).not.toBe(print);
    expect(fingerprint({ a: '1' })).not.toBe(print);
    expect(fingerprint({ a: '12', b: '' })).not.toBe(fingerprint({ a: '1', b: '2' }));
    expect(fingerprint({})).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe('attemptAllowed', () => {
  it('allows five tries an hour for a user and thirty for everyone', () => {
    expect(ATTEMPT_LIMIT).toBe(5);
    expect(ATTEMPT_LIMIT_ALL).toBe(30);
  });

  it('lets a try through only on the plain ok of the database, and is closed for anything else', () => {
    expect(attemptAllowed('ok')).toBe(true);
    for (const answer of ['user', 'all', 'OK', '', null, undefined, true, 1, {}, ['ok']]) expect(attemptAllowed(answer), String(answer)).toBe(false);
  });
});

describe('calendarKey', () => {
  const CAL = 'https://p42-caldav.icloud.com/1234567/calendars/0A1B2C3D-0000-4000-8000-ABCDEFABCDEF/';
  it('is 8 hex characters that stay the same when Apple moves the account to another host', () => {
    expect(calendarKey(CAL)).toMatch(/^[0-9a-f]{8}$/);
    expect(calendarKey(CAL.replace('p42-', 'p99-'))).toBe(calendarKey(CAL));
    expect(calendarKey(CAL.slice(0, -1))).toBe(calendarKey(CAL));
  });

  it('differs for another calendar, and is empty for no address', () => {
    expect(calendarKey(CAL.replace('0A1B', '0A1C'))).not.toBe(calendarKey(CAL));
    for (const value of [null, undefined, '', 'not a url', 42, 'https://caldav.icloud.com/']) expect(calendarKey(value), String(value)).toBe('');
  });
});

describe('desiredEvents for one calendar', () => {
  const CAL = 'https://p42-caldav.icloud.com/1234567/calendars/0A1B2C3D-0000-4000-8000-ABCDEFABCDEF/';
  it('marks every hash with the calendar, so what was written to another calendar is written again', () => {
    const here = desiredEvents(EVENTS, 1, CAL);
    const there = desiredEvents(EVENTS, 1, CAL.replace('0A1B', '0A1C'));
    for (const event of EVENTS) {
      expect(here.hashes[event.uid]).toBe(`${eventHash(event)}.${calendarKey(CAL)}`);
      expect(there.hashes[event.uid]).not.toBe(here.hashes[event.uid]);
    }
    expect(here.texts).toEqual(desiredEvents(EVENTS, 1).texts);
    const stored = Object.entries(here.hashes).map(([uid, hash]) => ({ uid, hash }));
    expect(isWorkLeft(syncPlan(here.hashes, stored))).toBe(false);
    expect(syncPlan(there.hashes, stored).write).toHaveLength(EVENTS.length);
  });

  it('leaves the hash plain when the calendar has no address yet', () => {
    expect(desiredEvents(EVENTS, 1, null).hashes).toEqual(desiredEvents(EVENTS, 1).hashes);
  });
});

describe('doneStamp', () => {
  it('is the fingerprint with the day the calendar was last seen', () => {
    expect(doneStamp({ a: '1' }, '2026-12-12')).toBe(`${fingerprint({ a: '1' })}.2026-12-12`);
    expect(doneStamp({ a: '1' }, '2026-12-13')).not.toBe(doneStamp({ a: '1' }, '2026-12-12'));
    expect(doneStamp({ a: '2' }, '2026-12-12')).not.toBe(doneStamp({ a: '1' }, '2026-12-12'));
  });

  it('refuses a day that is not a date', () => {
    for (const day of ['', 'today', '2026-1-2', null, undefined, 20261212]) expect(() => doneStamp({}, day)).toThrow('day');
  });
});

describe('sameInstant', () => {
  it('compares two times however they are written', () => {
    expect(sameInstant('2026-12-12T10:00:00.000Z', '2026-12-12T10:00:00+00:00')).toBe(true);
    expect(sameInstant('2026-12-12T18:00:00.123+08:00', '2026-12-12T10:00:00.123Z')).toBe(true);
    expect(sameInstant('2026-12-12T10:00:00.000Z', '2026-12-12T10:00:00.001Z')).toBe(false);
  });

  it('is false when either is missing or not a time', () => {
    for (const [a, b] of [[null, null], ['', ''], ['x', 'x'], [null, '2026-12-12T10:00:00Z'], ['2026-12-12T10:00:00Z', undefined]]) expect(sameInstant(a, b)).toBe(false);
  });
});

describe('syncGate', () => {
  const row = { status: 'connected', next_attempt_at: null, sync_started_at: null };
  it('lets a resting connection go', () => {
    expect(syncGate(row, NOW)).toBe('go');
    expect(syncGate({ ...row, status: 'error' }, NOW)).toBe('go');
  });

  it('stops when Apple refused the password', () => {
    expect(syncGate({ ...row, status: 'auth_failed', sync_started_at: iso(NOW) }, NOW)).toBe('auth_failed');
  });

  it('waits until the time Apple asked for', () => {
    expect(syncGate({ ...row, status: 'waiting', next_attempt_at: iso(NOW + 1000) }, NOW)).toBe('waiting');
    expect(syncGate({ ...row, status: 'waiting', next_attempt_at: iso(NOW - 1000) }, NOW)).toBe('go');
    expect(syncGate({ ...row, status: 'waiting', next_attempt_at: 'soon' }, NOW)).toBe('go');
  });

  it('holds off while a run under three minutes old is going', () => {
    expect(LOCK_MS).toBe(180_000);
    expect(syncGate({ ...row, status: 'updating', sync_started_at: iso(NOW - 179_000) }, NOW)).toBe('updating');
    expect(syncGate({ ...row, status: 'updating', sync_started_at: iso(NOW - 181_000) }, NOW)).toBe('go');
  });
});

describe('connectionRow', () => {
  const args = { userId: 'u1', appleId: 'jo@icloud.com', homeUrl: 'https://p42-caldav.icloud.com/1/calendars/', calendarUrl: 'https://p42-caldav.icloud.com/1/calendars/A/', now: NOW };
  it('starts at generation 1, updating, with the consent time', () => {
    expect(connectionRow({ ...args, previous: null })).toEqual({
      user_id: 'u1', apple_id: 'jo@icloud.com', status: 'updating', home_url: args.homeUrl, calendar_url: args.calendarUrl, generation: 1,
      consent_at: iso(NOW), last_sync_at: null, last_error: null, next_attempt_at: null, sync_started_at: iso(NOW), fingerprint: null, pending: 0,
    });
  });

  it('moves one generation past the previous connection', () => {
    expect(connectionRow({ ...args, previous: { generation: 4 } }).generation).toBe(5);
    expect(connectionRow({ ...args, previous: { generation: 'x' } }).generation).toBe(1);
  });
});

describe('errorCode', () => {
  it('keeps a short plain code', () => {
    expect(errorCode('put_507')).toBe('put_507');
    expect(errorCode('Something Odd: jo@icloud.com!')).toBe('something_odd_jo_icloud_com_');
    expect(errorCode('x'.repeat(90))).toHaveLength(40);
    expect(errorCode('')).toBe('failed');
    expect(errorCode(null)).toBe('failed');
  });
});

describe('outcomeUpdate', () => {
  it('all done: connected, stamped, fingerprint stored, nothing pending', () => {
    expect(outcomeUpdate({ kind: 'done', fingerprint: 'abcdabcdabcdabcd' }, NOW)).toEqual({
      status: 'connected', last_sync_at: iso(NOW), fingerprint: 'abcdabcdabcdabcd', pending: 0, last_error: null, next_attempt_at: null, sync_started_at: null,
    });
  });

  it('budget spent: connected, the rest pending, no fingerprint stored', () => {
    expect(outcomeUpdate({ kind: 'budget', pending: 12, fingerprint: 'abcdabcdabcdabcd' }, NOW)).toEqual({
      status: 'connected', fingerprint: null, pending: 12, last_error: null, next_attempt_at: null, sync_started_at: null,
    });
  });

  it('refused by Apple: auth_failed', () => {
    expect(outcomeUpdate({ kind: 'auth', pending: 3 }, NOW)).toEqual({
      status: 'auth_failed', fingerprint: null, pending: 3, last_error: 'apple_refused', next_attempt_at: null, sync_started_at: null,
    });
  });

  it('asked to wait: waiting until now plus the seconds given', () => {
    expect(outcomeUpdate({ kind: 'wait', retryAfter: 600, pending: 2 }, NOW)).toEqual({
      status: 'waiting', fingerprint: null, pending: 2, last_error: 'apple_busy', next_attempt_at: iso(NOW + 600_000), sync_started_at: null,
    });
    expect(outcomeUpdate({ kind: 'wait', retryAfter: 5 }, NOW).next_attempt_at).toBe(iso(NOW + 60_000));
    expect(outcomeUpdate({ kind: 'wait', retryAfter: 1e9 }, NOW).next_attempt_at).toBe(iso(NOW + 7_200_000));
    expect(outcomeUpdate({ kind: 'wait' }, NOW).next_attempt_at).toBe(iso(NOW + 1_800_000));
  });

  it('calendar gone twice: error calendar_missing', () => {
    expect(outcomeUpdate({ kind: 'missing', pending: 4 }, NOW)).toMatchObject({ status: 'error', last_error: 'calendar_missing', pending: 4, sync_started_at: null, fingerprint: null });
  });

  it('any other failure: error with a short code', () => {
    expect(outcomeUpdate({ kind: 'error', code: 'put_507', pending: 1 }, NOW)).toMatchObject({ status: 'error', last_error: 'put_507', pending: 1, sync_started_at: null });
    expect(outcomeUpdate({ kind: 'error', code: 'x'.repeat(80) }, NOW).last_error).toHaveLength(40);
    expect(outcomeUpdate({ kind: 'what' }, NOW)).toMatchObject({ status: 'error', last_error: 'failed', sync_started_at: null });
    expect(outcomeUpdate(null, NOW)).toMatchObject({ status: 'error', last_error: 'failed', sync_started_at: null });
  });

  it('always clears the lock and keeps pending a whole number of zero or more', () => {
    for (const kind of ['done', 'budget', 'auth', 'wait', 'missing', 'error', 'other']) {
      const update = outcomeUpdate({ kind, pending: -3.5, fingerprint: 'f' }, NOW);
      expect(update.sync_started_at).toBeNull();
      expect(update.pending).toBe(0);
    }
  });
});
