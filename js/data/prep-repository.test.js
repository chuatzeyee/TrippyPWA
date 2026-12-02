import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mergeTicks, applyTick, syncTicksOnOpen, pushTick, STORE_OF } from './prep-repository.js';

describe('mergeTicks (device ticks into the trip, once)', () => {
  it('the trip wins; the device only fills keys the trip has never had', () => {
    const trip = { quick: { flights: false }, checklist: {}, entryDone: { a: true } };
    const device = { quick: { flights: true, accommodation: true }, checklist: { 'ck-1': true }, entryDone: {} };
    const { ticks, changed } = mergeTicks(trip, device);
    expect(ticks).toEqual({ quick: { flights: false, accommodation: true }, checklist: { 'ck-1': true }, entryDone: { a: true } });
    expect(changed).toBe(true);
  });
  it('nothing new on the device: unchanged', () => {
    expect(mergeTicks({ quick: { flights: true } }, { quick: { flights: true } }).changed).toBe(false);
  });
  it('reads a missing or broken trip value as no ticks', () => {
    expect(mergeTicks(null, { quick: { x: true } }).ticks.quick).toEqual({ x: true });
    expect(mergeTicks('junk', {}).ticks).toEqual({ quick: {}, checklist: {}, entryDone: {} });
  });
});

describe('applyTick', () => {
  it('sets one key in one store, new objects only', () => {
    const before = { quick: { a: true }, checklist: {}, entryDone: {} };
    const after = applyTick(before, 'checklist', 'ck-9', true);
    expect(after.checklist).toEqual({ 'ck-9': true });
    expect(before.checklist).toEqual({});
  });
  it('knows the event store names', () => {
    expect(STORE_OF['trip-quick']).toBe('quick');
    expect(STORE_OF['entry-done']).toBe('entryDone');
    expect(STORE_OF.checklist).toBe('checklist');
  });
});

describe('syncTicksOnOpen', () => {
  let saved, local;
  const deps = () => ({
    readDevice: () => ({ quick: { flights: true }, checklist: {}, entryDone: {} }),
    writeDevice: (id, ticks) => { local = ticks; },
    changeExtras: vi.fn(async (id, change) => { saved = change({ prep: { ticks: { quick: { transport: true } } }, other: 1 }); return { error: null }; }),
  });
  beforeEach(() => { saved = null; local = null; });
  it('saves device-only ticks to the trip and mirrors the merged ticks on the device', async () => {
    const d = deps();
    await syncTicksOnOpen({ id: 't1', extras: { prep: { ticks: { quick: { transport: true } } } } }, { canEdit: true, ...d });
    expect(local.quick).toEqual({ flights: true, transport: true });
    expect(saved).toEqual({ other: 1, prep: { ticks: { quick: { transport: true, flights: true }, checklist: {}, entryDone: {} } } });
  });
  it('a viewer only mirrors, never writes', async () => {
    const d = deps();
    await syncTicksOnOpen({ id: 't1', extras: {} }, { canEdit: false, ...d });
    expect(d.changeExtras).not.toHaveBeenCalled();
    expect(local.quick).toEqual({ flights: true });
  });
});

describe('pushTick', () => {
  it('writes the one changed tick onto a fresh read of the trip', async () => {
    let out;
    const changeExtras = vi.fn(async (id, change) => { out = change({ prep: { ticks: { quick: { flights: true } } } }); return { error: null }; });
    await pushTick('t1', { store: 'entry-done', key: 'k', checked: true }, { changeExtras });
    expect(out.prep.ticks).toEqual({ quick: { flights: true }, checklist: {}, entryDone: { k: true } });
  });
  it('ignores events it cannot place', async () => {
    const changeExtras = vi.fn();
    expect(await pushTick('t1', { store: 'nope', key: 'k' }, { changeExtras })).toBe(false);
    expect(changeExtras).not.toHaveBeenCalled();
  });
});
