// Filling transport options: where a stop starts, which stops are asked for, and what is kept of
// an invented model answer. Invented trip.
import { describe, it, expect } from 'vitest';
import { flatStops, needsOf, batchOf, originOf, homeOf, buildPrompt, cleanOptions, writeOf, parseRequest, BATCH } from './transport-fill.mjs';

const stop = (id, sort_order, title, more = {}) => ({ id, sort_order, title, transport_options: [], getting_there: '', transport_mode: '', transport_duration: '', transport_cost: '', ...more });
const DAYS = [
  { day_number: 2, date: '2027-05-02', activities: [stop('b2', 1, 'Harbour Museum'), stop('b1', 0, 'Breakfast', { venue_name: 'Mill Cafe', latitude: 10.12345678, longitude: 20.5 })] },
  { day_number: 1, date: '2027-05-01', activities: [stop('a1', 0, 'Taxi to Harbour Airport T1'), stop('a2', 1, 'Dinner', { transport_options: [{ mode: 'walk', label: 'Walk to the quay', duration: '5 min', cost: 'Free' }] })] },
  { day_number: 3, date: '2027-05-03', activities: [stop('c1', 0, 'Castle')] },
];
const STAYS = [{ name: 'Quay Hotel', city: 'Harbourtown', checkIn: '2027-05-01', checkOut: '2027-05-02' }];
const flat = flatStops(DAYS);

describe('the origin rule', () => {
  it('orders the stops by day and sort order', () => {
    expect(flat.map((entry) => entry.stop.id)).toEqual(['a1', 'a2', 'b1', 'b2', 'c1']);
  });
  it('first stop of the trip: home at city level, or nothing', () => {
    expect(originOf(0, flat, STAYS, 'Lisbon, Portugal')).toEqual({ kind: 'home', name: 'home in Lisbon, Portugal' });
    expect(originOf(0, flat, STAYS, '')).toBeNull();
    expect(homeOf({ profile: { homeCity: 'Porto' } }, { home_city: 'Lisbon', home_country: 'Portugal' })).toBe('Porto, Portugal');
    expect(homeOf({}, null)).toBe('');
  });
  it('a later stop of a day: the stop before it', () => {
    expect(originOf(3, flat, STAYS, '')).toMatchObject({ kind: 'stop', name: 'Mill Cafe', lat: 10.1235, lng: 20.5 });
  });
  it('first stop of a day: the stay of the night before, else the last stop of the day before', () => {
    expect(originOf(2, flat, STAYS, '')).toMatchObject({ kind: 'stay', name: 'Quay Hotel', address: 'Harbourtown' });
    expect(originOf(4, flat, STAYS, '')).toMatchObject({ kind: 'stop', name: 'Harbour Museum' });
  });
});

describe('fill only what is empty', () => {
  it('needs only the stops without options, and a batch ends with a day', () => {
    expect(needsOf(flat).map((i) => flat[i].stop.id)).toEqual(['a1', 'b1', 'b2', 'c1']);
    const long = flatStops([1, 2].map((n) => ({ day_number: n, activities: Array.from({ length: 23 }, (unused, i) => stop(`${n}-${i}`, i, 'Stop')) })));
    expect(batchOf(long, needsOf(long))).toHaveLength(23);
    // The cursor: a later call starts past the last stop asked, and a stored value that is not a list is left alone.
    expect(batchOf(long, needsOf(long), 22)).toEqual(Array.from({ length: 23 }, (unused, i) => 23 + i));
    expect(batchOf(long, needsOf(long), 45)).toEqual([]);
    expect(needsOf(flatStops([{ day_number: 1, activities: [stop('n', 0, 'N', { transport_options: null }), stop('k', 1, 'K', { transport_options: 'kept' })] }]))).toEqual([0]);
    expect(BATCH.max).toBe(26);
  });
  it('the prompt names only those stops, skips one with no start, and flags a ride', () => {
    const { prompt, asked, skipped } = buildPrompt({ flat, batch: needsOf(flat), stays: STAYS, home: '', destination: 'Harbourtown', currency: 'EUR', elders: false });
    expect([asked, skipped]).toEqual([[2, 3, 4], [0]]);
    expect(prompt).not.toContain('Dinner');
    const home = buildPrompt({ flat, batch: [0], stays: [], home: 'Lisbon', destination: '', currency: '', elders: true });
    expect(home.prompt).toContain('FROM: home in Lisbon');
    expect(home.prompt).toContain('THIS STOP IS THE JOURNEY');
  });
  it('cleans an invented model answer', () => {
    const answer = { stops: [
      { i: 2, recommended: 'private', options: [
        { mode: 'Walk', label: 'Walk to <b>Mill Cafe</b>', duration: '40 min', cost: 'Free' },
        { mode: 'bus', label: 'Bus 12 from Mill Lane \u2013 north to Harbour Gate \u00b7 daily', duration: '6 min', cost: '\u20ac1.80' },
        { mode: 'taxi', label: `Taxi from Quay Hotel to Mill Cafe ${'x'.repeat(200)}`, duration: '4 min', cost: '\u20ac6-9' },
        { mode: 'uber', label: 'Uber', duration: '4 min', cost: '\u20ac7' },
      ] },
      { i: 1, recommended: 'walk', options: [{ mode: 'walk', label: 'Walk', duration: '2 min', cost: 'Free' }] },
      { i: 3, recommended: 'walk', options: [{ mode: 7, label: null, duration: '', cost: '' }] },
      'junk',
    ] };
    const cleaned = cleanOptions(answer, [2, 3, 4]);
    expect([...cleaned.keys()]).toEqual([2]);
    const ways = cleaned.get(2);
    expect(ways.map((way) => way.mode)).toEqual(['taxi', 'bus']);
    expect(ways[1].label).toBe('Bus 12 from Mill Lane - north to Harbour Gate, daily');
    expect(ways[0].label).toHaveLength(120);
    expect(cleanOptions(null, [1]).size).toBe(0);
  });
  it('writes the one-way fields only when all four are empty', () => {
    const ways = [{ mode: 'taxi', label: 'Taxi from A to B', duration: '4 min', cost: '6' }];
    expect(writeOf(stop('x', 0, 'X'), ways)).toEqual({ patch: { transport_options: ways, getting_there: 'Taxi from A to B', transport_mode: 'taxi', transport_duration: '4 min', transport_cost: '6' }, guard: ['getting_there', 'transport_mode', 'transport_duration', 'transport_cost'] });
    expect(writeOf(stop('x', 0, 'X', { getting_there: 'By tram' }), ways)).toEqual({ patch: { transport_options: ways }, guard: [] });
  });
  it('takes a trip id only', () => {
    expect(parseRequest({ tripId: '55555555-5555-4555-8555-555555555555' }).ok).toBe(true);
    expect(parseRequest({ tripId: 'x' }).ok).toBe(false);
    const tripId = '55555555-5555-4555-8555-555555555555';
    expect([parseRequest({ tripId }).after, parseRequest({ tripId, after: 19 }).after, parseRequest({ tripId, after: 2001 }).ok, parseRequest({ tripId, after: '3' }).ok]).toEqual([-1, 19, false, false]);
  });
});

describe('the start after a journey', () => {
  it('is where the journey ends, without the place it was boarded', () => {
    const flat = flatStops([{ day_number: 1, date: '2030-03-01', activities: [
      { id: 'a', sort_order: 0, title: 'Flight to Porto', category: 'flight', venue_name: 'Lisbon Airport', latitude: 38.77, longitude: -9.13 },
      { id: 'b', sort_order: 1, title: 'Riverside walk' }] }]);
    expect(originOf(1, flat, [], '')).toEqual({ kind: 'ride', name: 'where the journey "Flight to Porto" ends' });
  });
});
