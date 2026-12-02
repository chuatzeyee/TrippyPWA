import { describe, it, expect, vi } from 'vitest';
import { proposeReplan, confirmReplan, toRpcDays, replanErrorCode } from './replan-repository.js';

const httpError = (status) => ({ data: null, error: { name: 'FunctionsHttpError', context: { status } } });
const proposal = [{ day_number: 2, title: 'Day two', theme: 'Old town', activities: [
  { title: 'Train', venue_name: 'Kyoto Station', start_time: '09:00', clash: false },
  { title: 'Dinner', venue_name: 'Ramen Bar', start_time: '7:30 PM', clash: true, clashReason: 'Booked table', time_slot: 'evening' },
] }];

describe('replanErrorCode', () => {
  it('maps statuses to friendly codes', () => {
    expect(replanErrorCode(409)).toBe('past');
    expect(replanErrorCode(429)).toBe('limit');
    expect(replanErrorCode(401)).toBe('forbidden');
    expect(replanErrorCode(403)).toBe('forbidden');
    expect(replanErrorCode(400)).toBe('failed');
    expect(replanErrorCode(502)).toBe('failed');
    expect(replanErrorCode(0)).toBe('failed');
  });
});

describe('proposeReplan', () => {
  it('asks replan-days for the days and returns the proposal', async () => {
    const invoke = vi.fn(async () => ({ data: { ok: true, days: proposal }, error: null }));
    const out = await proposeReplan('t1', [2], { invoke });
    expect(invoke).toHaveBeenCalledWith('replan-days', { body: { tripId: 't1', days: [2] } });
    expect(out).toEqual({ data: proposal, error: null });
  });

  it('maps error statuses', async () => {
    for (const [status, code] of [[409, 'past'], [429, 'limit'], [403, 'forbidden'], [502, 'failed']]) {
      const out = await proposeReplan('t1', [2], { invoke: async () => httpError(status) });
      expect(out).toEqual({ data: null, error: code });
    }
  });

  it('treats a throw or a bad answer as failed', async () => {
    expect(await proposeReplan('t1', [2], { invoke: async () => { throw new Error('net'); } })).toEqual({ data: null, error: 'failed' });
    expect(await proposeReplan('t1', [2], { invoke: async () => ({ data: { ok: false }, error: null }) })).toEqual({ data: null, error: 'failed' });
    expect(await proposeReplan('t1', [2], { invoke: async () => ({ data: { ok: true, days: 'x' }, error: null }) })).toEqual({ data: null, error: 'failed' });
  });

  it('refuses bad input without calling', async () => {
    const invoke = vi.fn();
    expect((await proposeReplan('', [1], { invoke })).error).toBe('failed');
    expect((await proposeReplan('t1', [], { invoke })).error).toBe('failed');
    expect((await proposeReplan('t1', [0, 'x'], { invoke })).error).toBe('failed');
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe('toRpcDays', () => {
  it('drops clash markers and fills order and time slot, without changing the input', () => {
    const before = JSON.stringify(proposal);
    const out = toRpcDays(proposal);
    expect(JSON.stringify(proposal)).toBe(before);
    expect(out[0].day_number).toBe(2);
    expect(out[0].title).toBe('Day two');
    const [a, b] = out[0].activities;
    expect(a).not.toHaveProperty('clash');
    expect(b).not.toHaveProperty('clashReason');
    expect(a.sort_order).toBe(0);
    expect(b.sort_order).toBe(1);
    expect(a.time_slot).toBe('morning');
    expect(b.time_slot).toBe('evening');
  });

  it('derives the slot from the start time', () => {
    const slot = (t) => toRpcDays([{ day_number: 1, activities: [{ start_time: t }] }])[0].activities[0].time_slot;
    expect(slot('13:00')).toBe('afternoon');
    expect(slot('18:00')).toBe('evening');
    expect(slot('')).toBe('morning');
  });
});

describe('confirmReplan', () => {
  it('replaces the days through the RPC, marking local writes', async () => {
    const rpc = vi.fn(async () => ({ data: { days: 1, activities: 2 }, error: null }));
    const withLocalWrite = vi.fn(async (keys, write) => write());
    const out = await confirmReplan('t1', proposal, { rpc, withLocalWrite, localKeys: ['a1', 'day:d2'] });
    expect(out).toEqual({ error: null });
    expect(withLocalWrite).toHaveBeenCalledWith(['a1', 'day:d2'], expect.any(Function));
    expect(rpc).toHaveBeenCalledWith('replace_days', { p_trip_id: 't1', p_days: toRpcDays(proposal) });
  });

  it('maps RPC errors', async () => {
    const run = (error) => confirmReplan('t1', proposal, { rpc: async () => ({ data: null, error }), withLocalWrite: (k, w) => w() });
    expect(await run({ code: '42501', message: 'not allowed' })).toEqual({ error: 'forbidden' });
    expect(await run({ code: '22023', message: 'day 2 is in the past' })).toEqual({ error: 'past' });
    expect(await run({ code: '22023', message: 'too many stops' })).toEqual({ error: 'failed' });
    expect(await confirmReplan('t1', proposal, { rpc: async () => { throw new Error('x'); }, withLocalWrite: (k, w) => w() })).toEqual({ error: 'failed' });
  });

  it('refuses an empty proposal', async () => {
    const rpc = vi.fn();
    expect(await confirmReplan('t1', [], { rpc, withLocalWrite: (k, w) => w() })).toEqual({ error: 'failed' });
    expect(rpc).not.toHaveBeenCalled();
  });
});
