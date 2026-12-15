// The loop that asks fill-transport batch after batch: it ends when nothing is left, when a call
// fills nothing, on the limit and on a failure.
import { describe, it, expect, vi } from 'vitest';
import { fillTransport, needsTransport, missingCount } from './transport-fill.js';

const replies = (...list) => { const invoke = vi.fn(); list.forEach((reply) => invoke.mockResolvedValueOnce(reply)); return invoke; };
const ok = (filled, left, next, more = left > 0, skipped = 0, none = 0) => ({ data: { ok: true, filled, left, skipped, none, next, more }, error: null });
const store = new Map();
vi.stubGlobal('localStorage', { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) });
const trip = (id, ...options) => ({ id, itinerary_days: [{ activities: options.map((list) => ({ transport_options: list })) }] });

describe('fillTransport', () => {
  it('calls on past the last stop asked until nothing lies ahead', async () => {
    const invoke = replies(ok(20, 30, 19), ok(0, 30, 39), ok(20, 10, 59, false));
    const seen = [];
    expect(await fillTransport('t1', { invoke, total: 50, onProgress: (p) => seen.push(`${p.filled} of ${p.total}`) })).toEqual({ state: 'done', filled: 40, left: 10 });
    expect(seen).toEqual(['20 of 50', '20 of 50', '40 of 50']);
    expect(invoke.mock.calls.map(([, { body }]) => body)).toEqual([{ tripId: 't1' }, { tripId: 't1', after: 19 }, { tripId: 't1', after: 39 }]);
  });
  it('a run that writes nothing fails and the button stays', async () => {
    expect(await fillTransport('t2', { invoke: replies(ok(0, 3, 2, false)) })).toEqual({ state: 'failed', filled: 0, left: 3 });
    expect(needsTransport(trip('t2', [], [], []))).toBe(true);
    // Only stops with no known start: nothing to try again, the count is remembered.
    expect((await fillTransport('t7', { invoke: replies(ok(0, 2, 1, false, 2)) })).state).toBe('done');
    expect(needsTransport(trip('t7', [], []))).toBe(false);
  });
  it('a run where every stop left was rightly given no way is done, and the button does not come back for them', async () => {
    // Four errands (a desk, a room, an airport the traveller is already in): the planner answers each with no options.
    expect(await fillTransport('t9', { invoke: replies(ok(0, 4, 70, false, 0, 4)), total: 4 })).toEqual({ state: 'done', filled: 0, left: 4 });
    expect(needsTransport(trip('t9', [], [], [], []))).toBe(false);
    // Counted over the calls of a run, with the stops that had no known start.
    expect((await fillTransport('t10', { invoke: replies(ok(0, 5, 20, true, 1, 1), ok(0, 5, 40, false, 0, 3)) })).state).toBe('done');
    // One stop the planner said nothing of at all: that is still a failure.
    expect(await fillTransport('t11', { invoke: replies(ok(0, 4, 70, false, 0, 3)) })).toEqual({ state: 'failed', filled: 0, left: 4 });
    expect(needsTransport(trip('t11', [], [], [], []))).toBe(true);
  });
  it('a cursor that does not move ends the run', async () => {
    const invoke = replies(ok(5, 3, 4), ok(1, 2, 4), ok(2, 0, 9));
    expect(await fillTransport('t8', { invoke })).toEqual({ state: 'done', filled: 6, left: 2 });
    expect(invoke).toHaveBeenCalledTimes(2);
  });
  it('stops on the limit and on a failure', async () => {
    expect((await fillTransport('t3', { invoke: replies({ data: null, error: { context: { status: 429 } } }) })).state).toBe('limit');
    expect((await fillTransport('t4', { invoke: replies(ok(4, 9, 3), { data: null, error: { status: 502 } }) }))).toMatchObject({ state: 'failed', filled: 4 });
    expect((await fillTransport('t5', { invoke: vi.fn().mockRejectedValue(new Error('offline')) })).state).toBe('failed');
  });
  it('a trip needs transport when a stop has no options', () => {
    expect([missingCount(trip('t6', [], [{ mode: 'walk' }])), needsTransport(trip('t6', [], [{ mode: 'walk' }])), needsTransport(trip('t6', [{ mode: 'bus' }])), needsTransport(trip('t6', 'kept'))]).toEqual([1, true, false, false]);
  });
});
