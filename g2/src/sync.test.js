import { describe, it, expect } from 'vitest';
import { fetchFeed, readAnswer, isFeed } from './sync.js';
import { sampleFeed, sampleFeed2, sampleTrip, sampleTripList, LIVE_ID, SEOUL_ID } from '../../js/lib/hud-test-kit.js';
import { fakeFeed, ORIGIN, TOKEN } from './test-kit.js';

const url = `${ORIGIN}/functions/v1/trip-calendar/${TOKEN}.json?v=2`;

describe('readAnswer', () => {
  it('reads a version 2 body: the list, the automatic id, the pick and the one whole trip', () => {
    expect(readAnswer(sampleFeed2())).toEqual({
      version: 2, linked: true, refs: false, auto: LIVE_ID, pick: 'auto', trips: sampleTripList(), trip: sampleTrip({ id: LIVE_ID }), tempUnit: 'C',
    });
    expect(readAnswer(sampleFeed2({ refs: true, pick: 'id', auto: null, trip: null }))).toMatchObject({ refs: true, pick: 'id', auto: null, trip: null });
  });

  it('reads a version 1 body (the function before its deploy) as one trip with no list', () => {
    expect(readAnswer(sampleFeed())).toEqual({ version: 1, linked: true, refs: false, auto: 'trip-1', pick: 'auto', trips: [], trip: sampleTrip(), tempUnit: 'C' });
    expect(readAnswer(sampleFeed({ trip: null }))).toMatchObject({ version: 1, auto: null, trips: [], trip: null });
  });

  it('reads the temperature unit: Fahrenheit for the exact letter in a version 2 body, Celsius for all else', () => {
    expect(readAnswer(sampleFeed2({ tempUnit: 'F' })).tempUnit).toBe('F');
    for (const tempUnit of ['C', 'f', 'K', '', null, undefined, 1, true, ['F'], { unit: 'F' }]) expect([tempUnit, readAnswer(sampleFeed2({ tempUnit })).tempUnit]).toEqual([tempUnit, 'C']);
    expect(readAnswer(sampleFeed2()).tempUnit).toBe('C');
    // Version 1 never says it: a function before its deploy reads as Celsius whatever it holds.
    expect(readAnswer(sampleFeed({ tempUnit: 'F' })).tempUnit).toBe('C');
    expect(readAnswer({ v: 2, linked: false, tempUnit: 'F' })).toEqual({ version: 2, linked: false });
  });

  it('reads not linked in both versions', () => {
    expect(readAnswer({ v: 1, linked: false })).toEqual({ version: 1, linked: false });
    expect(readAnswer({ v: 2, linked: false })).toEqual({ version: 2, linked: false });
  });

  it('keeps five keys of a list entry, drops an entry with no id, and holds at most 20', () => {
    const trips = [
      { id: SEOUL_ID, title: 'Seoul', start_date: '2027-03-20', end_date: '2027-03-23', timezone: 'Asia/Seoul', user_id: 'someone', reference: 'ABC' },
      { title: 'No id' }, null, 'text', { id: 7, title: 'A number' }, { id: LIVE_ID, title: 'No zone', start_date: '2027-03-10', end_date: '2027-03-14' },
    ];
    expect(readAnswer(sampleFeed2({ trips })).trips).toEqual([
      { id: SEOUL_ID, title: 'Seoul', start_date: '2027-03-20', end_date: '2027-03-23', timezone: 'Asia/Seoul' },
      { id: LIVE_ID, title: 'No zone', start_date: '2027-03-10', end_date: '2027-03-14' },
    ]);
    const many = Array.from({ length: 30 }, (unused, i) => ({ id: `id-${i}`, title: `Trip ${i}`, start_date: '2027-03-10', end_date: '2027-03-11' }));
    expect(readAnswer(sampleFeed2({ trips: many })).trips).toHaveLength(20);
  });

  it('refuses everything else', () => {
    for (const body of [null, [], 'text', {}, { v: 3, linked: true, trip: null, trips: [] }, { v: 1, linked: 'yes' }, { v: 1, linked: true }, { v: 1, linked: true, trip: [] },
      { v: 2, linked: true, trip: null }, { v: 2, linked: true, trip: 'x', trips: [] }]) {
      expect(readAnswer(body)).toBe(null);
    }
    expect(isFeed(sampleFeed())).toBe(true);
    expect(isFeed(sampleFeed2())).toBe(false);
  });
});

describe('fetchFeed', () => {
  it('reads a feed with a plain request that needs no preflight and sends no header of its own', async () => {
    const seen = [];
    const server = fakeFeed(sampleFeed2());
    const result = await fetchFeed(url, (address, init) => { seen.push(init); return server.fetch(address); });
    expect(result).toEqual({ ok: true, answer: readAnswer(sampleFeed2()) });
    expect(seen[0]).toMatchObject({ method: 'GET', cache: 'no-cache', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
    expect(seen[0].headers).toBeUndefined();
  });

  it('reads the not linked answer as an answer', async () => {
    expect(await fetchFeed(url, fakeFeed({ v: 2, linked: false }).fetch)).toEqual({ ok: true, answer: { version: 2, linked: false } });
  });

  it('calls everything else a failure, never an answer', async () => {
    expect(await fetchFeed(url, fakeFeed('offline').fetch)).toEqual({ ok: false, reason: 'network' });
    expect(await fetchFeed(url, fakeFeed('down').fetch)).toEqual({ ok: false, reason: 'status' });
    expect(await fetchFeed(url, fakeFeed('calendar').fetch)).toEqual({ ok: false, reason: 'type' });
    expect(await fetchFeed(url, fakeFeed({ v: 2, linked: true }).fetch)).toEqual({ ok: false, reason: 'body' });
    expect(await fetchFeed('', fakeFeed(sampleFeed2()).fetch)).toEqual({ ok: false, reason: 'address' });
  });
});
