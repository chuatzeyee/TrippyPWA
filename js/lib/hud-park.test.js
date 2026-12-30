// The rides of a theme park for the glasses: the answer of the park function read against good,
// odd and hostile bodies, the stop as it is asked for, and the rows of the list. Invented rides.
import { describe, it, expect } from 'vitest';
import { readParkAnswer, parkStop, rideId, queueWords, parkName, rideRows, PARK_LIMITS, PARK_WORDS, setParkRule, isParkStop } from './hud-park.js';
import { isThemePark } from '../../supabase/functions/_shared/park-guide.mjs';
import { defaultHasGlyph } from './hud-text.js';
import { dayRows } from './hud-rows.js';
import { stopFacts, buildHud } from './hud-model.js';
import { placedTrip, tokyo, TOKYO } from './hud-test-kit.js';

const RIDE = { name: 'Comet Coaster', wait: 15, state: 'open', lat: 32.79, lng: 130.73 };
const good = (more = {}) => ({ v: 1, linked: true, ok: true, park: { name: 'Hinokuni Theme Park', tz: 'Asia/Tokyo' }, open: true, at: 1800000000000, rides: [RIDE], ...more });
const withRide = (change) => good({ rides: [{ ...RIDE, ...change }] });

describe('readParkAnswer', () => {
  it('reads the rides as sent: the park, whether it is open, when the feed is from, and each ride', () => {
    const rides = [RIDE, { name: 'Tea Cups', wait: null, state: 'down', lat: -33.5, lng: 151.2 }, { name: 'Log Flume', wait: null, state: 'closed', lat: 1.25, lng: 103.82 }, { name: 'Ghost Manor', wait: null, state: 'unknown', lat: 1.26, lng: 103.83 }];
    expect(readParkAnswer(good({ rides }))).toEqual({ kind: 'rides', park: { name: 'Hinokuni Theme Park', tz: 'Asia/Tokyo' }, open: true, at: 1800000000000, rides });
    expect(readParkAnswer(good({ open: false, at: null, rides: [] }))).toEqual({ kind: 'rides', park: { name: 'Hinokuni Theme Park', tz: 'Asia/Tokyo' }, open: false, at: null, rides: [] });
    expect(readParkAnswer(withRide({ wait: 0 })).rides[0].wait).toBe(0);
  });

  it('reads a link that is not known, and each refusal by its reason', () => {
    expect(readParkAnswer({ v: 1, linked: false })).toEqual({ kind: 'unlinked' });
    for (const reason of ['none', 'service', 'setup']) expect(readParkAnswer({ v: 1, linked: true, ok: false, reason })).toEqual({ kind: 'refused', reason });
    for (const reason of ['busy', 'far', '', undefined, 3]) expect(readParkAnswer({ v: 1, linked: true, ok: false, reason })).toBeNull();
  });

  it('a state it does not know reads as unknown, and only an open ride keeps a queue', () => {
    expect(readParkAnswer(withRide({ state: 'refurbishment', wait: null })).rides[0]).toEqual({ ...RIDE, wait: null, state: 'unknown' });
    expect(readParkAnswer(withRide({ state: 'OPEN' })).rides[0]).toEqual({ ...RIDE, wait: null, state: 'unknown' });
    expect(readParkAnswer(withRide({ state: 'down', wait: 20 })).rides[0].wait).toBeNull();
    expect(readParkAnswer(withRide({ state: 'closed', wait: 5 })).rides[0].wait).toBeNull();
  });

  it('cuts a long name to 80 characters, whole characters, on one line', () => {
    const long = `${'Wild '.repeat(30)}Mouse`;
    const [ride] = readParkAnswer(withRide({ name: long })).rides;
    expect([...ride.name]).toHaveLength(PARK_LIMITS.name);
    expect(readParkAnswer(withRide({ name: '  Sky \n Wheel\t' })).rides[0].name).toBe('Sky Wheel');
    expect([...readParkAnswer(withRide({ name: '\u{1F3A2}'.repeat(200) })).rides[0].name]).toHaveLength(PARK_LIMITS.name);
    expect([...readParkAnswer(good({ park: { name: 'P'.repeat(500), tz: 'Asia/Tokyo' } })).park.name]).toHaveLength(PARK_LIMITS.name);
  });

  it('takes thirty rides and refuses thirty-one', () => {
    const rides = (count) => Array.from({ length: count }, (unused, i) => ({ ...RIDE, name: `Ride ${i}` }));
    expect(readParkAnswer(good({ rides: rides(30) })).rides).toHaveLength(30);
    expect(readParkAnswer(good({ rides: rides(31) }))).toBeNull();
  });

  it('is null for anything that is not the contract', () => {
    const bad = [
      null, undefined, 'rides', 7, [], [good()], {}, { v: 2, linked: true, ok: true }, { ...good(), v: '1' }, { ...good(), linked: 'true' }, { ...good(), ok: 1 }, { v: 1, linked: true },
      good({ park: null }), good({ park: [] }), good({ park: { name: 7, tz: 'Asia/Tokyo' } }), good({ park: { name: 'Park' } }), good({ park: { name: 'Park', tz: null } }),
      good({ open: 'yes' }), good({ open: undefined }), good({ at: '1800000000000' }), good({ at: -1 }), good({ at: 0 }), good({ at: 1.5 }), good({ at: Infinity }), good({ at: undefined }),
      good({ rides: null }), good({ rides: {} }), good({ rides: 'none' }), good({ rides: [null] }), good({ rides: [[]] }), good({ rides: ['Comet Coaster'] }),
      withRide({ name: 7 }), withRide({ name: '' }), withRide({ name: '   ' }), withRide({ name: undefined }), withRide({ state: 1 }), withRide({ state: undefined }), withRide({ state: null }),
      withRide({ wait: '15' }), withRide({ wait: -1 }), withRide({ wait: 15.5 }), withRide({ wait: 1441 }), withRide({ wait: NaN }), withRide({ wait: undefined }), withRide({ wait: Infinity }),
      withRide({ lat: 91 }), withRide({ lat: '32.79' }), withRide({ lat: null }), withRide({ lng: 181 }), withRide({ lng: NaN }), withRide({ lat: 0, lng: 0 }), withRide({ lat: undefined }),
      good({ rides: [RIDE, { ...RIDE, lat: 200 }] }),
    ];
    expect(bad.map((body) => readParkAnswer(body)).filter((read) => read !== null)).toEqual([]);
  });

  it('hands on nothing but the fields of the contract, and changes nothing it was given', () => {
    const body = good({ extra: 'x', rides: [{ ...RIDE, id: 'secret', __proto__: { evil: true }, html: '<b>' }], park: { name: 'Park', tz: 'Asia/Tokyo', id: 'p1' } });
    const before = JSON.stringify(body);
    const read = readParkAnswer(body);
    expect(Object.keys(read)).toEqual(['kind', 'park', 'open', 'at', 'rides']);
    expect([Object.keys(read.park), Object.keys(read.rides[0])]).toEqual([['name', 'tz'], ['name', 'wait', 'state', 'lat', 'lng']]);
    expect(JSON.stringify(body)).toBe(before);
  });
});

describe('the stop as it is asked for', () => {
  it('is the title, the venue and the place of the plan, the texts cut to 120 characters', () => {
    expect(parkStop({ title: 'Hinokuni Theme Park', venue: 'Hinokuni Bay Resort' }, { lat: 32.7906, lng: 130.7335 })).toEqual({ title: 'Hinokuni Theme Park', venue: 'Hinokuni Bay Resort', lat: 32.7906, lng: 130.7335 });
    expect(parkStop({ title: 'T'.repeat(300), venue: '' }, null)).toEqual({ title: 'T'.repeat(PARK_LIMITS.text), venue: '', lat: null, lng: null });
  });

  it('has both figures of a place or neither, and is nothing for a row that names nothing', () => {
    for (const point of [null, undefined, {}, { lat: 32.79 }, { lat: 91, lng: 0 }, { lat: 0, lng: 0 }, { lat: '1', lng: '2' }]) expect(parkStop({ title: 'Water Park', venue: '' }, point)).toEqual({ title: 'Water Park', venue: '', lat: null, lng: null });
    for (const park of [null, undefined, 'park', [], {}, { title: '', venue: '  ' }, { title: 7 }]) expect(parkStop(park, { lat: 1, lng: 2 })).toBeNull();
  });

  it('a row of the day says it is at a park by the list of names the server keeps, and stop facts hand that on', () => {
    // No stop is a park until the rule is handed in, and a rule that throws says no.
    setParkRule(null);
    expect(isParkStop({ title: 'Hinokuni Theme Park' })).toBe(false);
    setParkRule(() => { throw new Error('x'); });
    expect(isParkStop({ title: 'Hinokuni Theme Park' })).toBe(false);
    setParkRule(isThemePark);
    const trip = placedTrip();
    const day = { ...trip.itinerary_days[1], activities: trip.itinerary_days[1].activities.map((stop) => (stop.id === 'b4' ? { ...stop, title: 'Hinokuni Theme Park', venue_name: 'Hinokuni Bay Resort' } : stop.id === 'b2' ? { ...stop, title: 'Train to Legoland' } : stop)) };
    const rows = dayRows({ trip, day, date: day.date, deviceToday: day.date, nowMinutes: 600, refs: false });
    expect(rows.filter((row) => row.park).map((row) => [row.key, row.park])).toEqual([['stop:b4', { title: 'Hinokuni Theme Park', venue: 'Hinokuni Bay Resort' }]]);
    const model = buildHud({ feed: { v: 2, linked: true, refs: false, trip: { ...trip, itinerary_days: trip.itinerary_days.map((entry) => (entry.id === 'd2' ? day : entry)) } }, now: tokyo('2027-03-11', '10:00'), deviceZone: TOKYO, syncedAt: tokyo('2027-03-11', '09:00') });
    expect(stopFacts(model, 'stop:b4').park).toEqual({ title: 'Hinokuni Theme Park', venue: 'Hinokuni Bay Resort' });
    expect([stopFacts(model, 'stop:b3').park, stopFacts(model, 'stop:b1').park]).toEqual([null, null]);
  });
});

describe('the rows of the list', () => {
  const rides = readParkAnswer(good({ rides: [RIDE, { ...RIDE, name: 'Ghost Manor', wait: null }, { ...RIDE, name: 'Tea Cups', wait: null, state: 'down' }, { ...RIDE, name: 'Log Flume', wait: null, state: 'closed' }, { ...RIDE, name: 'Parade', wait: null, state: 'unknown' }] })).rides;

  it('says a queue as minutes, or the word of the state, and nothing for a ride that says neither', () => {
    expect(rides.map(queueWords)).toEqual(['15 min', '', 'Down', 'Closed', '']);
    expect([queueWords(null), queueWords({ state: 'open', wait: 0 })]).toEqual(['', '0 min']);
  });

  it('has no distance without a reading, and the straight line with one', () => {
    expect(rideRows(rides, { hasGlyph: defaultHasGlyph }).map((row) => row.away)).toEqual(['', '', '', '', '']);
    const from = { lat: RIDE.lat - 0.001, lng: RIDE.lng };
    expect(rideRows(rides, { hasGlyph: defaultHasGlyph, from })[0]).toEqual({ id: rideId(RIDE), name: 'Comet Coaster', queue: '15 min', away: '110 m' });
    expect(rideRows(rides, { hasGlyph: defaultHasGlyph, from: { lat: RIDE.lat - 0.02, lng: RIDE.lng } })[0].away).toBe('2.2 km');
    expect(rideRows(null, { hasGlyph: defaultHasGlyph })).toEqual([]);
  });

  it('shows a name only when the font has every character of it: else the plain word, never question marks', () => {
    const noKanji = (code) => code < 0x2e80;
    expect(parkName('Space Mountain', noKanji)).toBe('Space Mountain');
    expect(parkName('\u30b9\u30da\u30fc\u30b9 Mountain', noKanji)).toBe(PARK_WORDS.ride);
    expect(parkName('\u30b9\u30da\u30fc\u30b9', noKanji, 'Hinokuni')).toBe('Hinokuni');
    expect([parkName(undefined, noKanji), parkName(7, noKanji)]).toEqual([PARK_WORDS.ride, PARK_WORDS.ride]);
    const [row] = rideRows([{ ...RIDE, name: '\u5b87\u5b99\u5c71' }], { hasGlyph: noKanji });
    expect([row.name, row.name.includes('?')]).toEqual([PARK_WORDS.ride, false]);
  });

  it('tells two rides apart by name and place', () => {
    expect(rideId(RIDE)).toBe('Comet Coaster|32.79000|130.73000');
    expect(rideId({ ...RIDE, lat: 32.79001 })).not.toBe(rideId(RIDE));
  });
});
