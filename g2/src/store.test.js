import { describe, it, expect } from 'vitest';
import { STORE_KEY, parseEnvelope, trimFeed, loadEnvelope, saveEnvelope, clearEnvelope } from './store.js';
import { fetchFeed, isFeed } from './sync.js';
import { sampleFeed } from '../../js/lib/hud-test-kit.js';
import { fakeBridge, fakeFeed, TOKEN, ORIGIN } from './test-kit.js';

const envelope = (over = {}) => ({ v: 1, link: TOKEN, syncedAt: 1000, feed: sampleFeed(), ...over });
const memory = () => {
  const items = new Map();
  return { items, getItem: (key) => items.get(key) ?? null, setItem: (key, value) => { items.set(key, value); }, removeItem: (key) => { items.delete(key); } };
};

describe('the cache envelope', () => {
  it('round trips through the Even app storage and reads back whole', async () => {
    const bridge = fakeBridge();
    expect(await saveEnvelope(bridge, null, envelope(), '2027-03-11')).toBe('full');
    expect(await loadEnvelope(bridge, null)).toEqual(envelope());
  });

  it('treats a missing key, broken text, another version and a malformed link as nothing', () => {
    for (const text of ['', '{', 'null', '[]', JSON.stringify({ v: 2, link: TOKEN }), JSON.stringify({ v: 1, link: 'short' }), 42]) {
      expect(parseEnvelope(text)).toBe(null);
    }
    expect(parseEnvelope(JSON.stringify({ v: 1, link: TOKEN, syncedAt: 'x', feed: 'text' }))).toEqual({ v: 1, link: TOKEN, syncedAt: null, feed: null });
  });

  it('keeps only the days from today on when the store refuses the whole trip', async () => {
    const whole = JSON.stringify(envelope());
    const bridge = fakeBridge({ maxBytes: whole.length - 200 });
    expect(await saveEnvelope(bridge, null, envelope(), '2027-03-12')).toBe('trimmed');
    const kept = await loadEnvelope(bridge, null);
    expect(kept.feed.trip.itinerary_days.map((day) => day.date)).toEqual(['2027-03-12']);
    expect(kept.feed.trip.extras).toEqual(envelope().feed.trip.extras);
  });

  it('falls back to the second copy when the Even app storage takes nothing', async () => {
    const bridge = fakeBridge({ maxBytes: 10 });
    const backup = memory();
    expect(await saveEnvelope(bridge, backup, envelope(), '2027-03-11')).toBe('backup');
    expect(await loadEnvelope(bridge, backup)).toEqual(envelope());
    expect(await saveEnvelope(bridge, null, envelope(), '2027-03-11')).toBe('none');
  });

  it('prefers the later sync of the same link, and survives a store that throws', async () => {
    const bridge = fakeBridge({ stored: { [STORE_KEY]: JSON.stringify(envelope({ syncedAt: 1000 })) } });
    const backup = memory();
    backup.setItem(STORE_KEY, JSON.stringify(envelope({ syncedAt: 2000 })));
    expect((await loadEnvelope(bridge, backup)).syncedAt).toBe(2000);
    const broken = { getItem: async () => { throw new Error('no store'); }, setItem: async () => { throw new Error('no store'); } };
    expect(await loadEnvelope(broken, null)).toBe(null);
    expect(await saveEnvelope(broken, null, envelope(), '2027-03-11')).toBe('none');
  });

  it('forgets both copies', async () => {
    const bridge = fakeBridge();
    const backup = memory();
    await saveEnvelope(bridge, backup, envelope(), '2027-03-11');
    await clearEnvelope(bridge, backup);
    expect(await loadEnvelope(bridge, backup)).toBe(null);
  });

  it('trimFeed leaves a feed without days alone', () => {
    expect(trimFeed({ v: 1, linked: false }, '2027-03-11')).toEqual({ v: 1, linked: false });
    expect(trimFeed(null, '2027-03-11')).toBe(null);
  });
});

describe('fetchFeed', () => {
  const url = `${ORIGIN}/functions/v1/trip-calendar/${TOKEN}.json`;

  it('reads a feed with a plain request that needs no preflight', async () => {
    const seen = [];
    const server = fakeFeed(sampleFeed());
    const result = await fetchFeed(url, (address, init) => { seen.push(init); return server.fetch(address); });
    expect(result).toEqual({ ok: true, feed: sampleFeed() });
    expect(seen[0]).toMatchObject({ method: 'GET', cache: 'no-cache', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
    expect(seen[0].headers).toBeUndefined();
  });

  it('reads the not linked answer as an answer', async () => {
    expect(await fetchFeed(url, fakeFeed({ v: 1, linked: false }).fetch)).toEqual({ ok: true, feed: { v: 1, linked: false } });
  });

  it('calls everything else a failure, never an answer', async () => {
    expect(await fetchFeed(url, fakeFeed('offline').fetch)).toEqual({ ok: false, reason: 'network' });
    expect(await fetchFeed(url, fakeFeed('down').fetch)).toEqual({ ok: false, reason: 'status' });
    expect(await fetchFeed(url, fakeFeed('calendar').fetch)).toEqual({ ok: false, reason: 'type' });
    for (const body of [null, [], 'text', {}, { v: 2, linked: true, trip: null }, { v: 1, linked: 'yes' }, { v: 1, linked: true }, { v: 1, linked: true, trip: [] }]) {
      expect(await fetchFeed(url, fakeFeed(body).fetch)).toEqual({ ok: false, reason: 'body' });
      expect(isFeed(body)).toBe(false);
    }
    expect(await fetchFeed('', fakeFeed(sampleFeed()).fetch)).toEqual({ ok: false, reason: 'address' });
  });
});
