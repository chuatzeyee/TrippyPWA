// The facts version 2 of the glasses answer adds: the typical weather of a day, the coordinates of
// a stay and the temperature unit of the account. Version 1 gets none of them, and a version 2
// answer with none of them is pinned to the bytes it had before they were added. Invented trips only.
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { zonedInstant } from './trip-calendar.mjs';
import { sampleTrip, TRIP_ID } from './trip-calendar.test-kit.mjs';
import { NOT_LINKED_BODY_2, glassesAnswer, glassesAnswer2, tempUnitOf, trimTrip } from './trip-glasses.mjs';

const sha = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const at = (date, time) => zonedInstant(date, time, 'Asia/Tokyo');
const NOW = at('2027-01-14', '09:38');
const LATER_ID = '99999999-2222-4333-8444-555555555555';
const second = () => sampleTrip({ id: LATER_ID, title: 'Later in Lakeside', start_date: '2027-02-01', end_date: '2027-02-03' });
const both = () => [second(), sampleTrip()];

/** sampleTrip with a weather on each day (by day number) and fields added to each stay (by position). */
function withFacts({ weather = {}, stays = [] } = {}, over = {}) {
  const base = sampleTrip(over);
  return {
    ...base,
    extras: { ...base.extras, accommodation: base.extras.accommodation.map((stay, index) => ({ ...stay, ...(stays[index] ?? {}) })) },
    itinerary_days: base.itinerary_days.map((day) => (Object.hasOwn(weather, day.day_number) ? { ...day, weather: weather[day.day_number] } : day)),
  };
}
const WINTER = { 1: { condition: 'snow', highC: -3, lowC: -9 }, 2: { condition: 'partly cloudy', highC: 1, lowC: -6 } };
const HOTEL = [{ lat: 43.068712, lng: 141.350789 }];
const dayOf = (trip, number) => trip.itinerary_days.find((day) => day.day_number === number);
const v2 = (trip) => trimTrip(trip, { version: 2 });
/** The weather version 2 sends for a day that stores `weather`. */
const sent = (weather) => dayOf(v2(withFacts({ weather: { 1: weather } })), 1).weather;
/** The first stay version 2 sends when the stored one gains `fields`. */
const stay = (fields, options = {}) => trimTrip(withFacts({ stays: [fields] }), { version: 2, ...options }).extras.accommodation[0];

// Taken from the code as it stood before the three additions (a scratch run on the kit trips):
// do not edit a hash to make this pass, find what changed the answer.
const PINS_2 = [
  { name: 'a trip going on, references off', trips: both, nowMs: NOW, refs: false, tripId: '', length: 3653,
    body: '3ecc8971db64ad50730842e062a4865ce923e4a4af2c83aa3c568a06b07cdf2f', tagged: '183a552f11c59d1a8d6e9adb0fdd74481fbb895a131da2f084990745170899bb' },
  { name: 'a trip going on, references on', trips: both, nowMs: NOW, refs: true, tripId: '', length: 3762,
    body: '3c8a9f149260d30d40141e1974de6477651ec43f67e66a26cd5c809ad3822edb', tagged: '4db414ab49567a4dabbce8c28a931b44bdeea3fbaf111cb859ae8cb2ef667cf7' },
  { name: 'the later trip asked by id', trips: both, nowMs: NOW, refs: false, tripId: LATER_ID, length: 3649,
    body: 'a09a931ee73b44c9c48f1bd20e45ebe1cd8221b401fb2b147bab31b12f52b91c', tagged: 'cfce07e6ee61ea8951e744b70786ac7bda9d1c78ee149b855112d3bdb0216808' },
  { name: 'between two trips, references on', trips: both, nowMs: at('2027-01-20', '12:00'), refs: true, tripId: '', length: 3760,
    body: '09fba541bab118b8dd0076d9a31524ec013aeb0f676f14430c72e51663e77242', tagged: 'fefa8f60677db12b5800e95a67cabec9fc29971555899dc2165431811bc4142e' },
  { name: 'after every trip', trips: both, nowMs: at('2028-01-01', '00:00'), refs: false, tripId: '', length: 124,
    body: '48927b77afd16ba21f29a1786b53670d6d45faaf112fabcbcfc5cbfe4dddaeb7', tagged: '0392169f729d9a5cd424cb0ead03e6c337bcb88f34032cad2ed1022018bb41d4' },
  { name: 'no trips at all', trips: () => [], nowMs: NOW, refs: false, tripId: '', length: 124,
    body: 'b45161a0925c57b06b2ea4ee9b83262da7e707e414ea474d82b6634a92792d0b', tagged: '0392169f729d9a5cd424cb0ead03e6c337bcb88f34032cad2ed1022018bb41d4' },
];

describe('version 2 without the new facts, byte for byte', () => {
  for (const pin of PINS_2) {
    it(`answers as before: ${pin.name}`, () => {
      for (const tempUnit of [undefined, 'C', 'f', 'K', '', null, true]) {
        const answer = glassesAnswer2(pin.trips(), { nowMs: pin.nowMs, refs: pin.refs, tripId: pin.tripId, tempUnit });
        expect(answer.body, String(tempUnit)).toHaveLength(pin.length);
        expect(sha(answer.body), String(tempUnit)).toBe(pin.body);
        expect(sha(answer.tagged), String(tempUnit)).toBe(pin.tagged);
      }
    });
  }

  it('keeps its fixed body for a missing link', () => {
    expect(NOT_LINKED_BODY_2).toBe('{"v":2,"linked":false}');
  });
});

describe('version 1 never carries the new facts', () => {
  const rich = () => withFacts({ weather: WINTER, stays: HOTEL });

  it('answers the same bytes for a trip with weather and stay coordinates as for one without', () => {
    for (const refs of [false, true]) {
      const plain = glassesAnswer([second(), sampleTrip()], { nowMs: NOW, refs });
      const answer = glassesAnswer([second(), rich()], { nowMs: NOW, refs, tempUnit: 'F', version: 2 });
      expect(answer.body).toBe(plain.body);
      expect(answer.tagged).toBe(plain.tagged);
    }
    // The first pin of trip-glasses.v1-pin.test.mjs, met by the trip that holds the new facts.
    const pinned = glassesAnswer([second(), rich()], { nowMs: NOW, refs: false });
    expect(pinned.body).toHaveLength(3285);
    expect(sha(pinned.body)).toBe('6edf0b84eee95b0c2b2973167071291ee6dcf220706cf5d4fd7667f7b168614e');
    expect(sha(pinned.tagged)).toBe('843582d4db109c938f5964103585b772fdc60a8a20122bdd4b8fa3fdaf6692ae');
    expect(pinned.body).not.toMatch(/"weather"|"lat"|"lng"|"tempUnit"|lowC|highC/);
  });

  it('trims the same for no option, version 1 and anything that is not the number 2', () => {
    const plain = JSON.stringify(trimTrip(sampleTrip()));
    for (const options of [undefined, {}, { version: 1 }, { version: '2' }, { version: 3 }, { version: true }, { version: null }]) {
      expect(JSON.stringify(trimTrip(rich(), options)), JSON.stringify(options)).toBe(plain);
    }
    expect(JSON.stringify(trimTrip(rich(), { refs: true, version: 1 }))).toBe(JSON.stringify(trimTrip(sampleTrip(), { refs: true })));
  });
});

describe('the typical weather of a day, version 2', () => {
  it('sends low, high and condition in that order, between the title and the stops', () => {
    const day = dayOf(v2(withFacts({ weather: WINTER })), 1);
    expect(Object.keys(day)).toEqual(['id', 'day_number', 'date', 'title', 'weather', 'activities']);
    expect(JSON.stringify(day.weather)).toBe('{"lowC":-9,"highC":-3,"condition":"snow"}');
    expect(dayOf(v2(withFacts({ weather: WINTER })), 2).weather).toEqual({ lowC: -6, highC: 1, condition: 'partly cloudy' });
  });

  it('leaves the key out for a day that stores none, and for a trip that stores none', () => {
    const trimmed = v2(withFacts({ weather: WINTER }));
    expect(Object.keys(dayOf(trimmed, 3))).toEqual(['id', 'day_number', 'title', 'activities']);
    expect(JSON.stringify(v2(sampleTrip()))).toBe(JSON.stringify(trimTrip(sampleTrip())));
    for (const none of [null, undefined, {}, [], 'snow', 7, true, [{ lowC: 1 }]]) expect(sent(none), JSON.stringify(none)).toBeUndefined();
  });

  it('keeps numbers as stored, unrounded, and reads a number held in text', () => {
    expect(sent({ lowC: -9, highC: -3 })).toEqual({ lowC: -9, highC: -3 });
    expect(sent({ lowC: '-9', highC: ' 3.5 ' })).toEqual({ lowC: -9, highC: 3.5 });
    // Unrounded, so the whole degree the glasses print is the one the app prints (2.45 is 2, not 3).
    expect(sent({ lowC: -9.44, highC: 3.25 })).toEqual({ lowC: -9.44, highC: 3.25 });
    expect(sent({ lowC: -0.45, highC: 2.45 })).toEqual({ lowC: -0.45, highC: 2.45 });
    expect(sent({ lowC: -0, highC: '-0' })).toEqual({ lowC: 0, highC: 0 });
    expect(sent({ lowC: 0, highC: 0 })).toEqual({ lowC: 0, highC: 0 });
    expect(sent({ lowC: -90, highC: 60 })).toEqual({ lowC: -90, highC: 60 });
    expect(JSON.stringify(sent({ lowC: -0, highC: 2 }))).toBe('{"lowC":0,"highC":2}');
  });

  it('drops a temperature that is out of range or not a number, and keeps the other', () => {
    for (const bad of [-91, 61, -90.01, 60.01, NaN, Infinity, null, undefined, true, false, {}, [], [5], '', '  ', 'cold', '5C']) {
      expect(sent({ lowC: bad, highC: -3, condition: 'snow' }), String(bad)).toEqual({ highC: -3, condition: 'snow' });
      expect(sent({ lowC: -9, highC: bad }), String(bad)).toEqual({ lowC: -9 });
    }
  });

  it('sends nothing when only a condition is stored: a sky with no temperature says nothing', () => {
    expect(sent({ condition: 'snow' })).toBeUndefined();
    expect(sent({ condition: 'snow', lowC: 'cold', highC: null })).toBeUndefined();
    expect(Object.keys(dayOf(v2(withFacts({ weather: { 1: { condition: 'snow' } } })), 1))).toEqual(['id', 'day_number', 'date', 'title', 'activities']);
  });

  it('trims a condition, cuts it to 40 code points and never through a character', () => {
    expect(sent({ lowC: 1, condition: '  light snow  ' })).toEqual({ lowC: 1, condition: 'light snow' });
    const long = `${'\u{20000}'.repeat(39)}ab`;
    const cut = sent({ lowC: 1, condition: long }).condition;
    expect([...cut]).toHaveLength(40);
    expect(cut).toBe(`${'\u{20000}'.repeat(39)}a`);
    expect(sent({ lowC: 1, condition: `${'x'.repeat(39)} tail` }).condition).toBe('x'.repeat(39));
    for (const none of ['', '   ', null, 7, true, { secret: 'inside' }, ['snow']]) expect(sent({ lowC: 1, condition: none }), String(none)).toEqual({ lowC: 1 });
  });

  it('never lets an unlisted key inside weather leave', () => {
    const text = JSON.stringify(v2(withFacts({ weather: { 1: { lowC: -9, highC: -3, condition: 'snow', note: 'secret-note', high: -3, source: { secret: 'inside' } } } })));
    expect(text).not.toMatch(/secret|"note":"secret|"high"|"source"/);
    expect(JSON.parse(text).itinerary_days.find((day) => day.day_number === 1).weather).toEqual({ lowC: -9, highC: -3, condition: 'snow' });
  });

  it('does not change what it is given', () => {
    const row = withFacts({ weather: { ...WINTER, 3: { lowC: '2', highC: 99, condition: '  fog  ', note: 'x' } }, stays: HOTEL });
    const before = JSON.stringify(row);
    v2(row);
    glassesAnswer2([row], { nowMs: NOW, tempUnit: 'F' });
    expect(JSON.stringify(row)).toBe(before);
  });
});

describe('the coordinates of a stay, version 2', () => {
  it('sends both, rounded to five decimals, after the stay keys and before the reference', () => {
    expect(stay({ lat: 43.068712, lng: 141.350789 })).toEqual({ name: 'Hotel Snowline', address: '1 Ice Road, Northtown', checkIn: '2027-01-13', checkOut: '2027-01-15', booked: true, lat: 43.06871, lng: 141.35079 });
    expect(Object.keys(stay(HOTEL[0], { refs: true }))).toEqual(['name', 'address', 'checkIn', 'checkOut', 'booked', 'lat', 'lng', 'bookingRef']);
    expect(Object.keys(stay(HOTEL[0]))).toEqual(['name', 'address', 'checkIn', 'checkOut', 'booked', 'lat', 'lng']);
    expect(stay({ lat: -33.8567844, lng: -151.2152967 })).toMatchObject({ lat: -33.85678, lng: -151.2153 });
    expect(stay({ lat: 0, lng: 141.35 })).toMatchObject({ lat: 0, lng: 141.35 });
    expect(stay({ lat: 90, lng: -180 })).toMatchObject({ lat: 90, lng: -180 });
  });

  it('sends neither when one is missing, not a number, out of range, or both are 0', () => {
    const bad = [
      { lat: 43.06 }, { lng: 141.35 }, { lat: '43.06', lng: 141.35 }, { lat: 43.06, lng: '141.35' }, { lat: null, lng: 141.35 }, { lat: NaN, lng: 141.35 },
      { lat: 43.06, lng: Infinity }, { lat: 90.01, lng: 141.35 }, { lat: -91, lng: 0 }, { lat: 43.06, lng: 180.01 }, { lat: 43.06, lng: -181 },
      { lat: 0, lng: 0 }, { lat: -0, lng: 0 }, { lat: true, lng: true }, { lat: [43.06], lng: [141.35] }, { latitude: 43.06, longitude: 141.35 },
    ];
    for (const fields of bad) {
      expect(stay(fields), JSON.stringify(fields)).toEqual({ name: 'Hotel Snowline', address: '1 Ice Road, Northtown', checkIn: '2027-01-13', checkOut: '2027-01-15', booked: true });
    }
  });

  it('leaves a stay with no coordinates as it was', () => {
    const trimmed = v2(withFacts({ stays: HOTEL }));
    expect(trimmed.extras.accommodation[1]).toEqual(trimTrip(sampleTrip()).extras.accommodation[1]);
    expect(trimmed.extras.accommodation[1]).not.toHaveProperty('lat');
  });
});

describe('the coordinates of a stop, both versions', () => {
  it('are sent as stored, unrounded, and the same in version 1 and version 2', () => {
    const base = sampleTrip();
    const row = { ...base, itinerary_days: base.itinerary_days.map((day) => ({ ...day, activities: day.activities.map((stop) => (stop.id === 'act-1' ? { ...stop, latitude: 43.0686718, longitude: 141.3507552 } : stop)) })) };
    const stops = (trimmed) => trimmed.itinerary_days.flatMap((day) => day.activities);
    const one = stops(trimTrip(row));
    const two = stops(v2(row));
    expect(two).toEqual(one);
    expect(two.find((stop) => stop.id === 'act-1')).toMatchObject({ latitude: 43.0686718, longitude: 141.3507552 });
    expect(two.find((stop) => stop.id === 'act-2')).toMatchObject({ latitude: 43.0621, longitude: 141.3544 });
    expect(two.find((stop) => stop.id === 'act-5')).not.toHaveProperty('latitude');
    expect(JSON.stringify(two)).not.toMatch(/"lat"|"lng"/);
  });
});

describe('tempUnitOf', () => {
  it('answers F only for the exact envelope of the profile', () => {
    expect(tempUnitOf({ v: 1, values: { temperatureUnit: 'F' }, at: '2026-12-01T00:00:00Z' })).toBe('F');
    expect(tempUnitOf({ values: { temperatureUnit: 'F' } })).toBe('F');
  });

  it('answers C for everything else, and never throws', () => {
    const others = [
      null, undefined, {}, [], 'F', 7, true, { values: null }, { values: 'F' }, { values: [] }, { values: {} }, { temperatureUnit: 'F' },
      { values: { temperatureUnit: 'C' } }, { values: { temperatureUnit: 'f' } }, { values: { temperatureUnit: 'K' } }, { values: { temperatureUnit: ' F' } },
      { values: { temperatureUnit: ['F'] } }, { values: { temperatureUnit: null } }, [{ values: { temperatureUnit: 'F' } }], { values: [{ temperatureUnit: 'F' }] },
    ];
    for (const prefs of others) expect(tempUnitOf(prefs), JSON.stringify(prefs)).toBe('C');
    expect(tempUnitOf()).toBe('C');
  });
});

describe('glassesAnswer2 with the new facts', () => {
  const rows = () => [second(), withFacts({ weather: WINTER, stays: HOTEL })];
  const KEYS = ['v', 'linked', 'generatedAt', 'refs', 'auto', 'pick', 'trips', 'trip'];

  it('writes tempUnit last and only for F, in the body and in the tagged text', () => {
    const f = glassesAnswer2(rows(), { nowMs: NOW, tempUnit: 'F' });
    expect(Object.keys(JSON.parse(f.body))).toEqual([...KEYS, 'tempUnit']);
    expect(Object.keys(JSON.parse(f.tagged))).toEqual([...KEYS.filter((key) => key !== 'generatedAt'), 'tempUnit']);
    expect(f.body.endsWith(',"tempUnit":"F"}')).toBe(true);
    expect(f.tagged.endsWith(',"tempUnit":"F"}')).toBe(true);
    for (const tempUnit of [undefined, 'C', 'f', 'K', '', null, true, ['F']]) {
      const c = glassesAnswer2(rows(), { nowMs: NOW, tempUnit });
      expect(Object.keys(JSON.parse(c.body)), String(tempUnit)).toEqual(KEYS);
      expect(c.body).not.toContain('tempUnit');
      expect(c.tagged).not.toContain('tempUnit');
    }
  });

  it('moves the tag when the unit moves, and changes nothing else', () => {
    const c = glassesAnswer2(rows(), { nowMs: NOW });
    const f = glassesAnswer2(rows(), { nowMs: NOW, tempUnit: 'F' });
    expect(f.tagged).not.toBe(c.tagged);
    const { tempUnit, ...rest } = JSON.parse(f.body);
    expect(tempUnit).toBe('F');
    expect(JSON.stringify(rest)).toBe(c.body);
    // Celsius only in the feed: the unit converts nothing.
    expect(JSON.parse(f.body).trip.itinerary_days.find((day) => day.day_number === 1).weather).toEqual({ lowC: -9, highC: -3, condition: 'snow' });
  });

  it('writes tempUnit for F even with no trip, and never into the body of a missing link', () => {
    expect(JSON.parse(glassesAnswer2([], { nowMs: NOW, tempUnit: 'F' }).body)).toEqual({ v: 2, linked: true, generatedAt: '2027-01-14T00:38:00.000Z', refs: false, auto: null, pick: 'auto', trips: [], trip: null, tempUnit: 'F' });
    expect(NOT_LINKED_BODY_2).not.toContain('tempUnit');
  });

  it('carries the weather and the stay coordinates in the whole trip, never in the list', () => {
    const parsed = JSON.parse(glassesAnswer2(rows(), { nowMs: NOW }).body);
    expect(parsed.trip.id).toBe(TRIP_ID);
    expect(parsed.trip).toEqual(trimTrip(rows()[1], { refs: false, version: 2 }));
    expect(parsed.trip.extras.accommodation[0]).toMatchObject({ lat: 43.06871, lng: 141.35079 });
    expect(JSON.stringify(parsed.trips)).not.toMatch(/weather|lat|lng/);
    expect(parsed.trips.every((entry) => Object.keys(entry).join() === 'id,title,start_date,end_date,timezone')).toBe(true);
  });

  it('moves the tag of a trip when its weather or a stay coordinate changes', () => {
    const plain = glassesAnswer2(both(), { nowMs: NOW }).tagged;
    expect(glassesAnswer2([second(), withFacts({ weather: WINTER })], { nowMs: NOW }).tagged).not.toBe(plain);
    expect(glassesAnswer2([second(), withFacts({ stays: HOTEL })], { nowMs: NOW }).tagged).not.toBe(plain);
    expect(glassesAnswer2([second(), withFacts({ weather: { 1: { condition: 'snow' } }, stays: [{ lat: 0, lng: 0 }] })], { nowMs: NOW }).tagged).toBe(plain);
  });
});
