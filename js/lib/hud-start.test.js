// Where a planned journey starts: which ways there are offered, which place of the plan the start
// is looked for round, and the answer of a find. Invented places.
import { describe, it, expect } from 'vitest';
import { startWays, startOf, readStartAnswer, startAway, START_RULE } from './hud-start.js';
import { dayRows } from './hud-rows.js';

describe('startWays', () => {
  it('offers a walk up to 3 km, transit and drive from 1 km, and all three without a reading', () => {
    expect(START_RULE).toEqual({ walkMaxM: 3000, rideMinM: 1000 });
    expect(startWays(400)).toEqual(['walk']);
    expect(startWays(2000)).toEqual(['walk', 'transit', 'drive']);
    expect(startWays(3001)).toEqual(['transit', 'drive']);
    expect(startWays(null)).toEqual(['walk', 'transit', 'drive']);
  });
});

describe('startOf', () => {
  it('is the boarding point of a public way and the named pick-up of a ride, and nothing else', () => {
    expect(startOf({ kind: 'public', mode: 'train', board: 'Kita Station', pickup: '' })).toEqual({ name: 'Kita Station', mode: 'train' });
    expect(startOf({ kind: 'private', mode: 'taxi', board: '', pickup: 'Harbour Hotel' })).toEqual({ name: 'Harbour Hotel', mode: 'taxi' });
    expect([startOf({ kind: 'private', mode: 'taxi', board: '', pickup: '' }), startOf({ kind: 'walk', mode: 'walk', board: '', pickup: '' }), startOf({ kind: 'public', mode: 'bus', board: '' })]).toEqual([null, null, null]);
  });
});

describe('the place before a stop (the anchor of a find)', () => {
  const way = [{ mode: 'train', label: 'Train from Kita Station to Minami', duration: '12 min' }];
  const stop = (id, start_time, more = {}) => ({ id, title: `Stop ${id}`, start_time, sort_order: 0, ...more });
  const rowsOf = (activities) => dayRows({
    trip: { start_date: '2027-05-01', extras: { accommodation: [{ name: 'Inn', checkIn: '2027-04-30', checkOut: '2027-05-02', lat: 43.05, lng: 141.35 }] }, itinerary_days: [] },
    day: { date: '2027-05-01', activities }, date: '2027-05-01', deviceToday: '2027-04-01', nowMinutes: null, refs: false,
  });
  const beforeOf = (rows, id) => rows.find((row) => row.key === `stop:${id}`).before ?? null;

  it('is the stop before it that day, else the stay of the night, and unknown after a ride', () => {
    const rows = rowsOf([
      stop('a', '09:00', { transport_options: way }),
      stop('b', '10:00', { latitude: 43.06, longitude: 141.36 }),
      stop('c', '11:00', { transport_options: way, latitude: 43.2, longitude: 141.5 }),
      stop('d', '12:00', { category: 'transport', title: 'Train to Otaru' }),
      stop('e', '13:00', { transport_options: way }),
    ]);
    expect(beforeOf(rows, 'a')).toEqual({ lat: 43.05, lng: 141.35 });
    expect(beforeOf(rows, 'c')).toEqual({ lat: 43.06, lng: 141.36 });
    expect(beforeOf(rows, 'e')).toBeNull();
    expect(Object.hasOwn(rows.find((row) => row.key === 'stop:b'), 'before')).toBe(false);
  });
});

describe('readStartAnswer and startAway', () => {
  it('reads a place, a refusal and an unlinked answer, and nothing else', () => {
    const to = { lat: 43.0687, lng: 141.3508, name: 'Kita Station' };
    expect(readStartAnswer({ v: 1, linked: true, ok: true, to })).toEqual({ kind: 'found', to });
    expect(readStartAnswer({ v: 1, linked: true, ok: false, reason: 'unfound' })).toEqual({ kind: 'refused', reason: 'unfound' });
    expect(readStartAnswer({ v: 1, linked: false })).toEqual({ kind: 'unlinked' });
    expect([readStartAnswer({ v: 1, linked: true, ok: true }), readStartAnswer({ v: 1, linked: true, ok: true, to: { lat: 0, lng: 0, name: 'x' } }), readStartAnswer(null)]).toEqual([null, null, null]);
    expect(startAway({ lat: 43.05, lng: 141.3508 }, to).words).toBe('2.1 km N');
  });
});

describe('a ride from where the traveller is', () => {
  it('has no start to find', () => {
    expect(startOf({ kind: 'private', mode: 'taxi', pickup: 'home' })).toBeNull();
    expect(startOf({ kind: 'private', mode: 'taxi', pickup: 'the hotel' })).toBeNull();
    expect(startOf({ kind: 'private', mode: 'taxi', pickup: 'New Chitose Airport' })).toEqual({ name: 'New Chitose Airport', mode: 'taxi' });
  });
});
