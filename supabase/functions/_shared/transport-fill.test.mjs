// Filling transport options: where a stop starts, which stops are asked for, and what is kept of
// an invented model answer. Invented trip.
import { describe, it, expect } from 'vitest';
import { flatStops, needsOf, batchOf, originOf, homeOf, isHomeTrip, buildPrompt, cleanOptions, writeOf, parseRequest, BATCH } from './transport-fill.mjs';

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
    expect(originOf(0, flat, STAYS, 'Lisbon, Portugal')).toEqual({ kind: 'home', name: 'home in Lisbon, Portugal', away: true });
    expect(originOf(0, flat, STAYS, 'Lisbon, Portugal', { homeTrip: true })).toEqual({ kind: 'home', name: 'home in Lisbon, Portugal' });
    expect(originOf(0, flat, STAYS, '')).toBeNull();
    expect(homeOf({ profile: { homeCity: 'Porto' } }, { home_city: 'Lisbon', home_country: 'Portugal' })).toBe('Porto, Portugal');
    expect(homeOf({}, null)).toBe('');
  });
  it('a later stop of a day: the stop before it', () => {
    expect(originOf(3, flat, STAYS, '')).toMatchObject({ kind: 'stop', name: 'Mill Cafe', lat: 10.1235, lng: 20.5 });
  });
  it('first stop of a day: the stay of the night before, else nothing; home on a trip in the home city', () => {
    expect(originOf(2, flat, STAYS, '')).toMatchObject({ kind: 'stay', name: 'Quay Hotel', address: 'Harbourtown' });
    // Where the evening before ended is not where the traveller slept.
    expect(originOf(4, flat, STAYS, 'Lisbon')).toBeNull();
    expect(originOf(4, flat, STAYS, 'Lisbon', { homeTrip: true })).toEqual({ kind: 'home', name: 'home in Lisbon' });
  });
  it('a morning after a night on the way starts where that journey arrives; a stay named Home with no place is the home city', () => {
    const night = flatStops([
      { day_number: 1, date: '2027-05-02', activities: [stop('n1', 0, 'Temple'), stop('n2', 1, 'Sleeper train Hanoi to Lao Cai', { category: 'transport' })] },
      { day_number: 2, date: '2027-05-03', activities: [stop('n3', 0, 'Sapa Market')] },
    ]);
    expect(originOf(2, night, [], 'Lisbon')).toMatchObject({ kind: 'ride' });
    const atHome = [{ name: 'Home', checkIn: '2027-05-02', checkOut: '2027-05-04', booked: true }];
    expect(originOf(1, night.slice(0, 1).concat(night.slice(2)), atHome, 'Singapore', { homeTrip: true })).toEqual({ kind: 'home', name: 'home in Singapore' });
    expect(originOf(0, night, atHome, 'Singapore', { dayOf: true, homeTrip: true })).toEqual({ kind: 'home', name: 'home in Singapore' });
    expect(originOf(0, night, [{ ...atHome[0], address: '1 Quay Road' }], 'Singapore', { dayOf: true })).toMatchObject({ kind: 'stay', name: 'Home', address: '1 Quay Road' });
  });
  it('knows a trip in the home city', () => {
    expect(isHomeTrip({ isHomeCityTrip: true, destination: { name: 'Sentosa' } }, 'Singapore')).toBe(true);
    expect(isHomeTrip({ destination: { name: 'Singapore' } }, 'Singapore')).toBe(true);
    expect(isHomeTrip({ destination: { name: 'lisbon ' } }, 'Lisbon, Portugal')).toBe(true);
    expect(isHomeTrip({ destination: { name: 'Shanghai' } }, 'Singapore')).toBe(false);
    expect(isHomeTrip({ multiCity: true, destination: { name: 'Singapore' } }, 'Singapore')).toBe(false);
    expect(isHomeTrip({ destination: { name: '' } }, '')).toBe(false);
    expect(isHomeTrip(null, 'Singapore')).toBe(false);
  });
  it('an imported trip abroad with no stay: mornings are skipped and the arrival is not planned as a ride from home', () => {
    const abroad = flatStops([
      { day_number: 1, date: '2026-12-19', activities: [stop('s1', 0, 'Airport transfer & hotel check-in', { category: 'transport' }), stop('s2', 1, 'Noodle House')] },
      { day_number: 2, date: '2026-12-20', activities: [stop('s3', 0, 'Yuyuan Garden'), stop('s4', 1, 'Tea House')] },
    ]);
    const { prompt, asked, skipped } = buildPrompt({ flat: abroad, batch: [0, 1, 2, 3], stays: [], home: 'Singapore', destination: 'Shanghai, China', currency: 'CNY', elders: false, homeTrip: isHomeTrip({ destination: { name: 'Shanghai' } }, 'Singapore') });
    expect([asked, skipped]).toEqual([[0, 1, 3], [2]]);
    expect(prompt.match(/HOME IS NOT WHERE THIS TRIP GOES/g)).toHaveLength(1);
    expect(prompt).toMatch(/i=0 .*FROM: home in Singapore \| HOME IS NOT WHERE THIS TRIP GOES/);
    const local = buildPrompt({ flat: abroad, batch: [0, 2], stays: [], home: 'Singapore', destination: 'Singapore', currency: 'SGD', elders: false, homeTrip: true });
    expect([local.asked, local.skipped]).toEqual([[0, 2], []]);
    expect(local.prompt).not.toContain('HOME IS NOT WHERE');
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
    expect([asked, skipped]).toEqual([[2, 3], [0, 4]]);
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

// The first stop of each day, planned again from the stay once the traveller has said where they stay.
describe('first stops from the stay', async () => {
  const { firstsOf, forgetWays } = await import('./transport-fill.mjs');
  const WHOLE = [{ name: 'Quay Hotel', address: '1 Quay Road', checkIn: '2027-05-01', checkOut: '2027-05-04' }];
  const tripId = '55555555-5555-4555-8555-555555555555';
  // A trip with no journey: day 1 opens with a cafe.
  const LOCAL = flatStops([
    { day_number: 1, date: '2027-05-01', activities: [stop('l1', 0, 'Cafe'), stop('l2', 1, 'Museum')] },
    { day_number: 2, date: '2027-05-02', activities: [stop('l3', 0, 'Bakery')] },
  ]);

  it('lists the first stop of each day that has a stay to start from, never a flight', () => {
    // Day 1 has no night before it in the stay: it is asked for only when the trip has no journey
    // (dayOf), and never when its first stop is itself a journey (here a taxi to the airport).
    expect(firstsOf(flat, WHOLE)).toEqual([2, 4]);
    expect(firstsOf(flat, WHOLE, true)).toEqual([2, 4]);
    expect(firstsOf(LOCAL, WHOLE)).toEqual([2]);
    expect(firstsOf(LOCAL, WHOLE, true)).toEqual([0, 2]);
    expect(firstsOf(flat, STAYS)).toEqual([2]);
    expect(firstsOf(flat, [])).toEqual([]);
    expect(firstsOf(flat, [{ name: 'No dates Inn' }], true)).toEqual([]);
    const flying = flatStops([{ day_number: 1, date: '2027-05-02', activities: [stop('f', 0, 'Flight TR892 to Harbourtown', { category: 'flight' })] }]);
    expect(firstsOf(flying, WHOLE, true)).toEqual([]);
  });
  it('starts day 1 from the stay of that day only when asked to', () => {
    expect(originOf(0, LOCAL, WHOLE, 'Lisbon', { homeTrip: true })).toEqual({ kind: 'home', name: 'home in Lisbon' });
    expect(originOf(0, LOCAL, WHOLE, 'Lisbon', { dayOf: true })).toMatchObject({ kind: 'stay', name: 'Quay Hotel', address: '1 Quay Road' });
    expect(originOf(1, LOCAL, WHOLE, 'Lisbon', { dayOf: true })).toMatchObject({ kind: 'stop', name: 'Cafe' });
    // A first stop that is the journey itself (a taxi to the airport) never starts from the stay of that day.
    expect(originOf(0, flat, WHOLE, 'Lisbon', { dayOf: true })).toEqual({ kind: 'home', name: 'home in Lisbon', away: true });
    const { prompt, asked } = buildPrompt({ flat: LOCAL, batch: [0, 2], stays: WHOLE, home: '', destination: 'Harbourtown', currency: 'EUR', elders: false, dayOf: true });
    expect(asked).toEqual([0, 2]);
    expect(prompt.match(/FROM: Quay Hotel, 1 Quay Road/g)).toHaveLength(2);
  });
  it('uses the stay of that day on the first day only: a later day with no stay the night before is left alone', () => {
    const days = flatStops(['01', '02', '03', '04', '05'].map((d, n) => ({ day_number: n + 1, date: `2027-05-${d}`, activities: [stop(`g${n}`, 0, `Place ${n}`)] })));
    const gap = [{ name: 'A Hotel', checkIn: '2027-05-01', checkOut: '2027-05-03' }, { name: 'B Hotel', checkIn: '2027-05-05', checkOut: '2027-05-07' }];
    expect(firstsOf(days, gap, true)).toEqual([0, 1, 2]);
    expect(originOf(4, days, gap, 'Lisbon', { dayOf: true })).toBeNull();
  });
  it('starts from the booked stay when two stays hold the same night', () => {
    const two = [{ name: 'Hotel A', checkIn: '2027-05-01', checkOut: '2027-05-04', booked: false }, { name: 'Hotel B', checkIn: '2027-05-01', checkOut: '2027-05-04', bookingRef: 'XYZ' }];
    expect(originOf(2, LOCAL, two, '').name).toBe('Hotel B');
    expect(originOf(2, LOCAL, [two[0]], '').name).toBe('Hotel A');
  });
  it('forgets the old way of the stops it plans again, and only of those', () => {
    const old = flatStops([{ day_number: 1, date: '2027-05-02', activities: [
      stop('a', 0, 'Cafe', { getting_there: 'Walk from dinner', transport_mode: 'walk', transport_duration: '5 min', transport_cost: 'Free', transport_options: [{ mode: 'walk' }] }),
      stop('b', 1, 'Museum', { getting_there: 'Bus 12', transport_mode: 'bus' }),
    ] }]);
    const fresh = forgetWays(old, [0]);
    expect(fresh[0].stop).toMatchObject({ id: 'a', title: 'Cafe', getting_there: '', transport_mode: '', transport_duration: '', transport_cost: '' });
    expect(fresh[1]).toBe(old[1]);
    expect(old[0].stop.getting_there).toBe('Walk from dinner');
    expect(buildPrompt({ flat: fresh, batch: [0], stays: WHOLE, home: '', destination: 'X', currency: 'EUR', elders: false }).prompt).not.toContain('Walk from dinner');
  });
  it('replaces all five fields with no guard when told to', () => {
    const ways = [{ mode: 'taxi', label: 'Taxi from Quay Hotel to Cafe', duration: '4 min', cost: '6' }];
    expect(writeOf(stop('x', 0, 'X', { getting_there: 'Walk from dinner' }), ways, true)).toEqual({
      patch: { transport_options: ways, getting_there: 'Taxi from Quay Hotel to Cafe', transport_mode: 'taxi', transport_duration: '4 min', transport_cost: '6' }, guard: [],
    });
  });
  it('takes firsts: true, and nothing else for it', () => {
    expect(parseRequest({ tripId, firsts: true })).toEqual({ ok: true, tripId, after: -1, firsts: true });
    expect(parseRequest({ tripId, firsts: true, after: 3 })).toEqual({ ok: true, tripId, after: 3, firsts: true });
    expect(parseRequest({ tripId })).toEqual({ ok: true, tripId, after: -1 });
    expect(parseRequest({ tripId, firsts: 'yes' }).ok).toBe(false);
  });
});
