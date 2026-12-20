import { describe, it, expect } from 'vitest';
import { KEYS, OLD_KEY, parseEnvelope, parseLinkRecord, parseChoice, parseList, parseTripRecord, trimTrip, loadState, saveItem, saveTrip, clearState, clearTrips } from './store.js';
import { DEFAULT_SETTINGS } from './settings.js';
import { sampleFeed, sampleTrip, sampleTripList, LIVE_ID, SEOUL_ID } from '../../js/lib/hud-test-kit.js';
import { fakeBridge, TOKEN, OTHER_TOKEN } from './test-kit.js';

const TODAY = '2027-03-11';
const record = (id = LIVE_ID, syncedAt = 1000, over = {}) => ({ v: 1, id, syncedAt, refs: false, trip: sampleTrip({ id, ...over }) });
const linkRecord = (over = {}) => ({ v: 2, link: TOKEN, refused: false, ...over });
const listRecord = (over = {}) => ({ v: 1, syncedAt: 1000, refs: false, auto: LIVE_ID, trips: sampleTripList(), tempUnit: 'C', ...over });
const memory = (stored = {}) => {
  const items = new Map(Object.entries(stored));
  return { items, getItem: (key) => items.get(key) ?? null, setItem: (key, value) => { items.set(key, value); }, removeItem: (key) => { items.delete(key); } };
};
const texts = (values) => Object.fromEntries(Object.entries(values).map(([key, value]) => [key, JSON.stringify(value)]));
const oldEnvelope = (over = {}) => ({ [OLD_KEY]: JSON.stringify({ v: 1, link: TOKEN, syncedAt: 1000, feed: sampleFeed(), ...over }) });

describe('the stored state', () => {
  it('nothing stored: not linked, automatic, the default settings', async () => {
    expect(await loadState(fakeBridge(), null, TODAY)).toEqual({
      link: '', refused: false, settings: DEFAULT_SETTINGS, choice: { v: 1, tripId: null }, list: null, slots: { a: null, b: null }, migrated: false,
    });
  });

  it('round trips every key through the Even app storage', async () => {
    const bridge = fakeBridge();
    expect(await saveItem(bridge, null, KEYS.link, linkRecord())).toBe('full');
    await saveItem(bridge, null, KEYS.settings, { v: 1, rail: 'dots', tapGap: 400, dim: false });
    await saveItem(bridge, null, KEYS.choice, { v: 1, tripId: SEOUL_ID });
    await saveItem(bridge, null, KEYS.list, listRecord());
    expect(await saveTrip(bridge, null, 'a', record(), TODAY)).toBe('full');
    expect(await saveTrip(bridge, null, 'b', record(SEOUL_ID, 2000), TODAY)).toBe('full');
    expect(await loadState(bridge, null, TODAY)).toEqual({
      link: TOKEN, refused: false, settings: { v: 1, rail: 'dots', tapGap: 400, dim: false, location: false, directions: false, diagnostics: false }, choice: { v: 1, tripId: SEOUL_ID },
      list: listRecord(), slots: { a: record(), b: record(SEOUL_ID, 2000) }, migrated: false,
    });
  });

  it('reads a missing key, broken text, another version and a malformed link as nothing', () => {
    for (const text of ['', '{', 'null', '[]', 42, JSON.stringify({ v: 1, link: TOKEN }), JSON.stringify({ v: 2, link: 'short' })]) expect(parseLinkRecord(text)).toBe(null);
    for (const text of ['', '{', JSON.stringify({ v: 1, tripId: 7 }), JSON.stringify({ v: 2, tripId: SEOUL_ID })]) expect(parseChoice(text)).toEqual({ v: 1, tripId: null });
    expect(parseList(JSON.stringify({ v: 1, trips: 'x' }))).toBe(null);
    expect(parseList(JSON.stringify({ v: 1, syncedAt: 'x', auto: 7, trips: [{ id: LIVE_ID }, { title: 'no id' }, null] }))).toEqual({ v: 1, syncedAt: null, refs: false, auto: null, trips: [{ id: LIVE_ID }], tempUnit: 'C' });
    // The temperature unit: kept for the exact letter F; a list stored before it existed reads as Celsius.
    expect(parseList(JSON.stringify(listRecord({ tempUnit: 'F' }))).tempUnit).toBe('F');
    const { tempUnit, ...old } = listRecord();
    expect(tempUnit).toBe('C');
    expect(parseList(JSON.stringify(old))).toEqual(listRecord());
    for (const unit of ['f', 'K', 1, null, true]) expect(parseList(JSON.stringify(listRecord({ tempUnit: unit }))).tempUnit).toBe('C');
    for (const text of ['', JSON.stringify({ v: 1, id: LIVE_ID, trip: [] }), JSON.stringify({ v: 1, id: '', trip: {} })]) expect(parseTripRecord(text)).toBe(null);
    expect(parseEnvelope(JSON.stringify({ v: 1, link: TOKEN, syncedAt: 'x', feed: 'text' }))).toEqual({ v: 1, link: TOKEN, syncedAt: null, feed: null });
  });

  it('keeps only the days from today on when the store refuses the whole trip', async () => {
    const whole = JSON.stringify(record());
    const bridge = fakeBridge({ stored: texts({ [KEYS.link]: linkRecord() }), maxBytes: whole.length - 200 });
    expect(await saveTrip(bridge, null, 'a', record(), '2027-03-12')).toBe('trimmed');
    const kept = (await loadState(bridge, null, TODAY)).slots.a;
    expect(kept.trip.itinerary_days.map((day) => day.date)).toEqual(['2027-03-12']);
    expect(kept.trip.extras).toEqual(sampleTrip().extras);
    expect(trimTrip(null, TODAY)).toBe(null);
    expect(trimTrip({ id: 'x' }, TODAY)).toEqual({ id: 'x' });
  });

  it('falls back to the second copy when the Even app storage takes nothing', async () => {
    const bridge = fakeBridge({ maxBytes: 10 });
    const backup = memory();
    expect(await saveItem(bridge, backup, KEYS.link, linkRecord())).toBe('backup');
    expect(await saveTrip(bridge, backup, 'a', record(), TODAY)).toBe('backup');
    expect(await loadState(bridge, backup, TODAY)).toMatchObject({ link: TOKEN, slots: { a: record(), b: null } });
    expect(await saveTrip(bridge, null, 'a', record(), TODAY)).toBe('none');
  });

  it('prefers the later read of a trip, the whole copy over the smaller one, and never two slots with one trip', async () => {
    const bridge = fakeBridge({ stored: texts({ [KEYS.link]: linkRecord(), [KEYS.a]: record(LIVE_ID, 1000), [KEYS.b]: record(SEOUL_ID, 500) }) });
    const backup = memory(texts({ [KEYS.link]: linkRecord(), [KEYS.a]: record(LIVE_ID, 2000, { title: 'Later' }), [KEYS.b]: record(LIVE_ID, 3000, { title: 'Latest' }) }));
    const state = await loadState(bridge, backup, TODAY);
    expect(state.slots).toEqual({ a: record(LIVE_ID, 3000, { title: 'Latest' }), b: null });
  });

  it('ignores a second copy made for another link, and survives a store that throws', async () => {
    const bridge = fakeBridge({ stored: texts({ [KEYS.link]: linkRecord() }) });
    const backup = memory(texts({ [KEYS.link]: linkRecord({ link: OTHER_TOKEN }), [KEYS.a]: record(), [KEYS.list]: listRecord(), [KEYS.choice]: { v: 1, tripId: SEOUL_ID } }));
    expect(await loadState(bridge, backup, TODAY)).toMatchObject({ link: TOKEN, list: null, slots: { a: null, b: null }, choice: { tripId: null } });
    const broken = { getItem: async () => { throw new Error('no store'); }, setItem: async () => { throw new Error('no store'); } };
    expect(await loadState(broken, null, TODAY)).toMatchObject({ link: '', list: null });
    expect(await saveItem(broken, null, KEYS.link, linkRecord())).toBe('none');
  });

  it('unlink forgets everything but the settings, in both copies', async () => {
    const stored = texts({ [KEYS.link]: linkRecord(), [KEYS.settings]: { v: 1, rail: 'dots', tapGap: 400, dim: true }, [KEYS.choice]: { v: 1, tripId: SEOUL_ID }, [KEYS.list]: listRecord(), [KEYS.a]: record(), [KEYS.b]: record(SEOUL_ID) });
    const bridge = fakeBridge({ stored });
    const backup = memory(stored);
    await clearState(bridge, backup);
    expect(await loadState(bridge, backup, TODAY)).toEqual({
      link: '', refused: false, settings: { v: 1, rail: 'dots', tapGap: 400, dim: true, location: false, directions: false, diagnostics: false }, choice: { v: 1, tripId: null }, list: null, slots: { a: null, b: null }, migrated: false,
    });
    expect([...bridge.items.values()].join('') + [...backup.items.values()].join('')).not.toContain(TOKEN);
  });

  it('a refused link keeps the link and the settings and forgets the trips', async () => {
    const stored = texts({ [KEYS.link]: linkRecord({ refused: true }), [KEYS.choice]: { v: 1, tripId: SEOUL_ID }, [KEYS.list]: listRecord(), [KEYS.a]: record() });
    const bridge = fakeBridge({ stored });
    await clearTrips(bridge, null);
    expect(await loadState(bridge, null, TODAY)).toMatchObject({ link: TOKEN, refused: true, choice: { tripId: null }, list: null, slots: { a: null, b: null } });
  });
});

describe('carrying over the envelope of the first version', () => {
  it('a linked trip: the link, the trip in slot a, a list naming it, and the old key emptied', async () => {
    const bridge = fakeBridge({ stored: oldEnvelope() });
    const state = await loadState(bridge, null, TODAY);
    expect(state).toMatchObject({
      link: TOKEN, refused: false, migrated: true, choice: { tripId: null },
      list: { v: 1, syncedAt: 1000, refs: false, auto: 'trip-1', trips: [] },
      slots: { a: { v: 1, id: 'trip-1', syncedAt: 1000, refs: false, trip: sampleTrip() }, b: null },
    });
    expect(bridge.items.get(OLD_KEY)).toBe('');
    expect(JSON.parse(bridge.items.get(KEYS.link))).toEqual(linkRecord());
    // The next launch reads the new keys and finds the same state.
    expect(await loadState(bridge, null, TODAY)).toEqual({ ...state, migrated: false });
  });

  it('keeps the booking reference switch of the old feed', async () => {
    const state = await loadState(fakeBridge({ stored: oldEnvelope({ feed: sampleFeed({ refs: true }) }) }), null, TODAY);
    expect(state.list.refs).toBe(true);
    expect(state.slots.a.refs).toBe(true);
  });

  it('a link the server had refused stays refused; a link never read has no list; no trip has no slot', async () => {
    expect(await loadState(fakeBridge({ stored: oldEnvelope({ feed: { v: 1, linked: false } }) }), null, TODAY)).toMatchObject({ link: TOKEN, refused: true, list: null, slots: { a: null, b: null } });
    expect(await loadState(fakeBridge({ stored: oldEnvelope({ feed: null, syncedAt: null }) }), null, TODAY)).toMatchObject({ link: TOKEN, refused: false, list: null });
    expect(await loadState(fakeBridge({ stored: oldEnvelope({ feed: sampleFeed({ trip: null }) }) }), null, TODAY)).toMatchObject({ link: TOKEN, list: { auto: null, trips: [] }, slots: { a: null, b: null } });
  });

  it('reads the old envelope from the second copy too, the later of the two', async () => {
    const backup = memory(oldEnvelope({ syncedAt: 2000 }));
    const state = await loadState(fakeBridge({ stored: oldEnvelope() }), backup, TODAY);
    expect(state.slots.a.syncedAt).toBe(2000);
    expect(backup.items.has(OLD_KEY)).toBe(false);
  });

  it('keeps the old key while the new keys do not read back from the Even app storage', async () => {
    const stored = oldEnvelope();
    const bridge = fakeBridge({ stored });
    const setItem = bridge.setItem.bind(bridge);
    bridge.setItem = async (key, value) => (key === KEYS.a ? false : setItem(key, value));
    const backup = memory();
    const state = await loadState(bridge, backup, TODAY);
    expect(state).toMatchObject({ link: TOKEN, migrated: true, slots: { a: { id: 'trip-1' } } });
    expect(bridge.items.get(OLD_KEY)).toBe(stored[OLD_KEY]);
    // The trip is still found on the next launch, from the second copy.
    expect((await loadState(bridge, backup, TODAY)).slots.a.id).toBe('trip-1');
  });

  it('is not done when a new link is already stored', async () => {
    const bridge = fakeBridge({ stored: { ...oldEnvelope({ link: OTHER_TOKEN }), ...texts({ [KEYS.link]: linkRecord() }) } });
    expect(await loadState(bridge, null, TODAY)).toMatchObject({ link: TOKEN, migrated: false, slots: { a: null, b: null } });
  });
});
