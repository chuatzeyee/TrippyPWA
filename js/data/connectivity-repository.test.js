// connectivity-repository.js: the calls behind SIM and data. Written before the code. No network: the
// function call is handed in, and the profile repository is a stand-in.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({ profile: { data: null, error: null }, fetchProfile: vi.fn(), updateProfile: vi.fn() }));
vi.mock('./profile-repository.js', () => ({ fetchProfile: h.fetchProfile, updateProfile: h.updateProfile }));

import { fetchConnectivity, fetchHomePlan, saveHomePlan, cleanPlanText, CHECK_ERRORS } from './connectivity-repository.js';
import { block, japan } from '../../supabase/functions/_shared/connectivity.test-kit.mjs';
import { LIMITS } from '../../supabase/functions/_shared/connectivity.mjs';
import { cleanPlanText as settingsClean, CARRIER_MAX, PLAN_MAX } from '../settings/profile-fields.js';

const TRIP = '84aec494-9a43-4679-b8b9-b318a3162360';
const ok = (connectivity, remaining = 0, more = {}) => ({ data: { ok: true, connectivity, remaining, ...more }, error: null });
// What supabase-js gives for a non-2xx answer: the Response rides on context.
const httpError = (status, body) => ({ data: null, error: { message: 'Edge Function returned a non-2xx status code', context: { status, json: async () => body } } });
const calls = (invoke) => invoke.mock.calls.map(([name, opts]) => [name, opts.body]);

beforeEach(() => {
  h.profile = { data: null, error: null };
  h.fetchProfile.mockReset().mockImplementation(async () => h.profile);
  h.updateProfile.mockReset();
});

describe('fetchConnectivity', () => {
  it('asks the function once and returns the cleaned block', async () => {
    const invoke = vi.fn(async () => ok(block()));
    const result = await fetchConnectivity(TRIP, { invoke });
    expect(calls(invoke)).toEqual([['trip-connectivity', { tripId: TRIP }]]);
    expect(invoke.mock.calls[0][1].timeout).toBe(120_000);
    expect(result.error).toBeNull();
    expect(result.connectivity.countries.map((c) => c.code)).toEqual(['jp']);
    expect(result.connectivity.at).toBe('2026-12-08');
  });
  it('loops while countries remain, at most three calls, and forces only the first', async () => {
    const invoke = vi.fn(async () => ok(block(), 2));
    const result = await fetchConnectivity(TRIP, { invoke, force: true });
    expect(calls(invoke)).toEqual([
      ['trip-connectivity', { tripId: TRIP, force: true }], ['trip-connectivity', { tripId: TRIP }], ['trip-connectivity', { tripId: TRIP }],
    ]);
    expect(result).toMatchObject({ error: null });
    const two = vi.fn().mockResolvedValueOnce(ok(block(), 1)).mockResolvedValueOnce(ok(block({ countries: [japan(), { ...japan(), code: 'kr', name: 'South Korea' }] }), 0));
    const done = await fetchConnectivity(TRIP, { invoke: two });
    expect(two).toHaveBeenCalledTimes(2);
    expect(done.connectivity.countries.map((c) => c.code)).toEqual(['jp', 'kr']);
    const one = vi.fn(async () => ok(block(), 5));
    await fetchConnectivity(TRIP, { invoke: one, maxCalls: 1 });
    expect(one).toHaveBeenCalledTimes(1);
  });
  it('maps a refused call to the state the page shows: 429 is the daily limit', async () => {
    expect(await fetchConnectivity(TRIP, { invoke: async () => httpError(429, { ok: false, error: 'limit' }) })).toEqual({ connectivity: null, error: 'limit' });
    expect(await fetchConnectivity(TRIP, { invoke: async () => httpError(503, { ok: false, error: 'unavailable' }) })).toEqual({ connectivity: null, error: 'unavailable' });
    expect(await fetchConnectivity(TRIP, { invoke: async () => httpError(401, { ok: false, error: 'Unauthorized' }) })).toEqual({ connectivity: null, error: 'unauthorized' });
    expect(await fetchConnectivity(TRIP, { invoke: async () => httpError(500, { ok: false, error: 'failed' }) })).toEqual({ connectivity: null, error: 'failed' });
    expect(await fetchConnectivity(TRIP, { invoke: async () => httpError(400, { ok: false, error: 'tripId required' }) })).toEqual({ connectivity: null, error: 'failed' });
    // The status alone decides when the body cannot be read; the body alone when there is no status.
    expect(await fetchConnectivity(TRIP, { invoke: async () => ({ data: null, error: { context: { status: 429 } } }) })).toEqual({ connectivity: null, error: 'limit' });
    expect(await fetchConnectivity(TRIP, { invoke: async () => ({ data: { ok: false, error: 'limit' }, error: null }) })).toEqual({ connectivity: null, error: 'limit' });
    expect(await fetchConnectivity(TRIP, { invoke: async () => ({ data: null, error: { message: 'Failed to send a request' } }) })).toEqual({ connectivity: null, error: 'failed' });
    expect(CHECK_ERRORS).toEqual(['limit', 'unavailable', 'unauthorized', 'failed']);
  });
  it('a call that throws is a failed check, not an exception', async () => {
    expect(await fetchConnectivity(TRIP, { invoke: async () => { throw new Error('offline'); } })).toEqual({ connectivity: null, error: 'failed' });
  });
  it('keeps what an earlier call stored when a later one fails', async () => {
    const invoke = vi.fn().mockResolvedValueOnce(ok(block(), 1)).mockResolvedValueOnce(httpError(429, { ok: false, error: 'limit' }));
    const result = await fetchConnectivity(TRIP, { invoke });
    expect(result.error).toBe('limit');
    expect(result.connectivity.countries).toHaveLength(1);
  });
  it('a trip with no country abroad, or an answer that is not a block, gives no block and no error', async () => {
    expect(await fetchConnectivity(TRIP, { invoke: async () => ok(null) })).toEqual({ connectivity: null, error: null });
    expect(await fetchConnectivity(TRIP, { invoke: async () => ok({ v: 9, junk: true }) })).toEqual({ connectivity: null, error: null });
  });
  it('refuses a trip id that is not one without calling', async () => {
    const invoke = vi.fn();
    expect(await fetchConnectivity('', { invoke })).toEqual({ connectivity: null, error: 'failed' });
    expect(await fetchConnectivity(null, { invoke })).toEqual({ connectivity: null, error: 'failed' });
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe('fetchHomePlan', () => {
  it('reads the carrier and the plan from the profile row', async () => {
    h.profile = { data: { id: 'user-1', home_flag: 'sg', home_carrier: ' GOMO ', home_plan: '5G+ Value' }, error: null };
    expect(await fetchHomePlan()).toEqual({ carrier: 'GOMO', plan: '5G+ Value' });
    expect(h.fetchProfile).toHaveBeenCalledTimes(1);
  });
  it('gives empty text for a profile with no plan', async () => {
    h.profile = { data: { id: 'user-1', home_carrier: null, home_plan: null }, error: null };
    expect(await fetchHomePlan()).toEqual({ carrier: '', plan: '' });
    h.profile = { data: { id: 'user-1', home_carrier: '', home_plan: 'Orphan plan' }, error: null };
    expect(await fetchHomePlan()).toEqual({ carrier: '', plan: 'Orphan plan' });
  });
  it('gives null when the columns are not there yet, when the read fails or throws, and when nobody is signed in', async () => {
    h.profile = { data: { id: 'user-1', home_flag: 'sg' }, error: null };
    expect(await fetchHomePlan()).toBeNull();
    h.profile = { data: null, error: 'Not authenticated' };
    expect(await fetchHomePlan()).toBeNull();
    h.profile = { data: null, error: null };
    expect(await fetchHomePlan()).toBeNull();
    h.fetchProfile.mockRejectedValue(new Error('network'));
    expect(await fetchHomePlan()).toBeNull();
  });
});

describe('saveHomePlan', () => {
  it('writes the two columns through updateProfile, cleaned', async () => {
    h.updateProfile.mockResolvedValue({ error: null });
    expect(await saveHomePlan({ carrier: '  GOMO  ', plan: ' 5G+   Value ' })).toEqual({ error: null });
    expect(h.updateProfile).toHaveBeenCalledWith({ home_carrier: 'GOMO', home_plan: '5G+ Value' });
  });
  it('allows an empty plan and an empty carrier, and drops a plan that has no carrier', async () => {
    h.updateProfile.mockResolvedValue({ error: null });
    await saveHomePlan({ carrier: 'Singtel', plan: '' });
    await saveHomePlan({ carrier: '', plan: 'Left over' });
    await saveHomePlan({});
    expect(h.updateProfile.mock.calls.map(([fields]) => fields)).toEqual([
      { home_carrier: 'Singtel', home_plan: '' }, { home_carrier: '', home_plan: '' }, { home_carrier: '', home_plan: '' },
    ]);
  });
  it('refuses text over the limits without writing', async () => {
    expect(await saveHomePlan({ carrier: 'x'.repeat(41), plan: '' })).toEqual({ error: 'too_long' });
    expect(await saveHomePlan({ carrier: 'GOMO', plan: 'y'.repeat(61) })).toEqual({ error: 'too_long' });
    expect(h.updateProfile).not.toHaveBeenCalled();
  });
  it('hands back the error of a failed write, and of a write that throws', async () => {
    h.updateProfile.mockResolvedValue({ error: 'new row violates check constraint' });
    expect(await saveHomePlan({ carrier: 'GOMO', plan: '' })).toEqual({ error: 'new row violates check constraint' });
    h.updateProfile.mockRejectedValue(new Error('network'));
    expect(await saveHomePlan({ carrier: 'GOMO', plan: '' })).toEqual({ error: 'network' });
  });
});

describe('cleanPlanText', () => {
  it('trims, joins runs of spaces, and takes out control characters and angle brackets', () => {
    expect(cleanPlanText('  GOMO \t 5G+\n Value ')).toBe('GOMO 5G+ Value');
    expect(cleanPlanText('<b>GOMO</b>\u0000\u009f')).toBe('bGOMO/b');
    expect(cleanPlanText(null)).toBe('');
    expect(cleanPlanText(42)).toBe('');
  });
  it('cleans as the Settings fields do, so a plan saved from the trip page and one saved in Settings are stored alike', () => {
    const texts = ['  GOMO \t 5G+\n Value ', '<b>GOMO</b>\u0000\u009f', 'Singtel\u007f  Priority  Plus', '中华电信\u3000旅游', '', '   ', null, 42];
    for (const text of texts) expect(cleanPlanText(text), JSON.stringify(text)).toBe(settingsClean(text, 1000).value);
  });
  it('holds the limits Settings holds: a text one over is refused by both, never clipped', async () => {
    expect([CARRIER_MAX, PLAN_MAX]).toEqual([LIMITS.carrier, LIMITS.homePlan]);
    expect(await saveHomePlan({ carrier: 'c'.repeat(CARRIER_MAX + 1), plan: '' })).toEqual({ error: 'too_long' });
    expect(await saveHomePlan({ carrier: 'GOMO', plan: 'p'.repeat(PLAN_MAX + 1) })).toEqual({ error: 'too_long' });
    expect(settingsClean('c'.repeat(CARRIER_MAX + 1), CARRIER_MAX).ok).toBe(false);
    expect(h.updateProfile).not.toHaveBeenCalled();
  });
});
