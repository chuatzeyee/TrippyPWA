// The two additions of feed version 2 in the model: the typical weather of a day and where a row
// lies from the phone. Invented trips and invented positions only.
import { describe, it, expect, afterAll } from 'vitest';
import { buildHud, stopFacts } from './hud-model.js';
import { dayRows } from './hud-rows.js';
import { sampleFeed, placedFeed, placedTrip, PLACES, tokyo, TOKYO } from './hud-test-kit.js';

const MACHINE_ZONE = process.env.TZ;
process.env.TZ = 'UTC';
afterAll(() => {
  if (MACHINE_ZONE === undefined) delete process.env.TZ; else process.env.TZ = MACHINE_ZONE;
});

const DAY2_NOON = tokyo('2027-03-11', '12:00');
const hud = (over = {}, feed = placedFeed()) => buildHud({ feed, now: DAY2_NOON, deviceZone: TOKYO, ...over });
const rowOf = (model, key) => model.rows.find((row) => row.key === key);
// A fix 400 m south and 400 m west of the lunch stop (b3), so the stop lies to the north east.
const M = 111195;
const NEAR_LUNCH = { lat: PLACES.b3.latitude - 400 / M, lng: PLACES.b3.longitude - 400 / (M * Math.cos((PLACES.b3.latitude * Math.PI) / 180)), accuracy: 20, heading: 214, ageMs: 4000 };
const AT_LUNCH = { lat: PLACES.b3.latitude + 30 / M, lng: PLACES.b3.longitude, accuracy: 15, heading: null, ageMs: 4000 };
// Every string and number of a model, to look for something that must not be in it.
const everything = (model) => JSON.stringify(model);

describe('the point of a row', () => {
  const trip = placedTrip();
  const rows = (date) => dayRows({ trip, day: trip.itinerary_days.find((day) => day.date === date), date, deviceToday: date, nowMinutes: 720, refs: false });
  const day2 = rows('2027-03-11');
  const point = (key) => day2.find((row) => row.key === key).point;

  it('a stop has the place its plan stores, unrounded', () => {
    expect(point('stop:b1')).toEqual({ lat: 33.5930, lng: 130.4107 });
    expect(point('stop:b3')).toEqual({ lat: 32.8031, lng: 130.7079 });
  });

  it('a stop with none, with 0,0 or with a place that is no number has none', () => {
    expect(point('train:b2')).toBeNull();
    expect(point('stop:b5')).toBeNull();
    const odd = placedTrip();
    const day = { ...odd.itinerary_days[1], activities: [{ ...odd.itinerary_days[1].activities[0], latitude: '33.59', longitude: 130.41 }, { ...odd.itinerary_days[1].activities[2], latitude: 95, longitude: 130 }] };
    expect(dayRows({ trip: odd, day, date: '2027-03-11', deviceToday: '2027-03-11', nowMinutes: 720, refs: false }).filter((row) => row.kind === 'stop').map((row) => row.point)).toEqual([null, null]);
  });

  it('a train ride has the place of its stop, where it is boarded', () => {
    const withStation = placedTrip();
    const day = { ...withStation.itinerary_days[1], activities: withStation.itinerary_days[1].activities.map((entry) => (entry.id === 'b2' ? { ...entry, latitude: 33.5897, longitude: 130.4207 } : entry)) };
    const row = dayRows({ trip: withStation, day, date: '2027-03-11', deviceToday: '2027-03-11', nowMinutes: 720, refs: false }).find((entry) => entry.key === 'train:b2');
    expect(row).toMatchObject({ kind: 'train', point: { lat: 33.5897, lng: 130.4207 } });
  });

  it('a check in and a check out have the place of their stay; luggage and a deadline have none', () => {
    expect(point('checkin:1')).toEqual({ lat: 32.80612, lng: 130.70583 });
    expect(point('checkout:0')).toBeNull();
    expect(rows('2027-03-14').find((row) => row.key === 'checkout:1').point).toEqual({ lat: 32.80612, lng: 130.70583 });
    expect(day2.filter((row) => row.kind === 'luggage' || row.kind === 'bookby').map((row) => row.point)).toEqual([null, null]);
    expect(day2.every((row) => 'point' in row)).toBe(true);
  });
});

describe('where a row lies', () => {
  it('each row with a place says how far and which way; the rest say nothing', () => {
    const model = hud({ position: NEAR_LUNCH });
    expect(rowOf(model, 'stop:b3').where).toBe('About 600 m NE');
    expect(rowOf(model, 'stop:b1').where).toBe('About 92 km N');
    expect(rowOf(model, 'checkin:1').where).toMatch(/^About \d00 m( [NSEW]{1,2})?$/);
    expect(model.rows.filter((row) => !row.point).map((row) => row.where)).toEqual(['', '', '', '', '']);
    expect(model.rows.every((row) => typeof row.where === 'string')).toBe(true);
  });

  it('says Here at the stop', () => {
    const model = hud({ position: AT_LUNCH });
    expect(rowOf(model, 'stop:b3').where).toBe('Here');
    expect(stopFacts(model, 'stop:b3')).toMatchObject({ where: 'Here', point: { lat: 32.8031, lng: 130.7079 } });
    expect(stopFacts(model, 'train:b2')).toMatchObject({ where: '', point: null });
  });

  it('a passed row and a row of another day still say it', () => {
    expect(rowOf(hud({ position: NEAR_LUNCH, now: tokyo('2027-03-11', '18:00') }), 'stop:b3')).toMatchObject({ passed: true, where: 'About 600 m NE' });
    const ahead = hud({ position: NEAR_LUNCH, date: '2027-03-14' });
    expect(rowOf(ahead, 'checkout:1').where).toMatch(/^About/);
  });

  it('no fix, a stale one, a rough one or one that is no position: the model is the model without one', () => {
    const plain = hud();
    expect(plain.rows.map((row) => row.where).join('')).toBe('');
    for (const position of [null, undefined, { ...NEAR_LUNCH, ageMs: 180001 }, { ...NEAR_LUNCH, accuracy: 1200 }, { ...NEAR_LUNCH, lat: 0, lng: 0 }, { ...NEAR_LUNCH, lat: 'x' }, 'here', 7]) {
      expect(hud({ position })).toEqual(plain);
    }
  });

  it('a trip with no places is the same model with any fix', () => {
    const feed = sampleFeed();
    const plain = buildHud({ feed, now: DAY2_NOON, deviceZone: TOKYO });
    expect(buildHud({ feed, now: DAY2_NOON, deviceZone: TOKYO, position: NEAR_LUNCH, tempUnit: 'F' })).toEqual(plain);
    expect(plain.rows.map((row) => [row.point, row.where])).toEqual(plain.rows.map(() => [null, '']));
    expect(plain.day.weather).toBeNull();
    expect(plain.days.map((day) => day.weather)).toEqual(['', '', '', '', '']);
  });

  it('the position never leaves: no part of the model holds it, the heading or the accuracy', () => {
    const odd = { lat: PLACES.b3.latitude - 0.00412345, lng: PLACES.b3.longitude - 0.00467891, accuracy: 23.4567, heading: 214.3456, ageMs: 4321 };
    const model = hud({ position: odd });
    expect(rowOf(model, 'stop:b3').where).toMatch(/^About/);
    const text = everything(model);
    for (const secret of [String(odd.lat), String(odd.lng), '32.79897', '130.70322', '23.4567', '214.3456', '4321']) expect([secret, text.includes(secret)]).toEqual([secret, false]);
    expect(text).not.toMatch(/"position"|"heading"|"accuracy"|"ageMs"/);
    expect(everything(stopFacts(model, 'stop:b3'))).not.toMatch(/32\.79|130\.703/);
  });

  it('the fix handed in is not changed', () => {
    const fix = Object.freeze({ ...NEAR_LUNCH });
    expect(() => hud({ position: fix })).not.toThrow();
  });
});

describe('the typical weather of a day', () => {
  it('the day on screen carries its range and the word for its sky, from its own itinerary row', () => {
    expect(hud().day.weather).toEqual({ range: '-1° to 9°', sky: 'Snow' });
    expect(hud({ date: '2027-03-10' }).day.weather).toEqual({ range: '6° to 14°', sky: 'Pt. Cloudy' });
  });

  it('a day with no estimate, or with a condition alone, has none', () => {
    expect(hud({ date: '2027-03-12' }).day.weather).toBeNull();
    expect(hud({ date: '2027-03-13' }).day.weather).toBeNull();
    const feed = placedFeed({}, { itinerary_days: placedTrip().itinerary_days.map((day) => ({ ...day, weather: { condition: 'snow' } })) });
    expect(hud({}, feed).day.weather).toBeNull();
    expect(hud({}, feed).days.map((day) => day.weather).join('')).toBe('');
  });

  it('every listed day carries its range', () => {
    expect(hud().days.map((day) => day.weather)).toEqual(['6° to 14°', '-1° to 9°', '', '', '']);
  });

  it('the menu card says Typical right after the day, and nothing when there is no range', () => {
    const labels = (model) => model.summary.map(([label]) => label);
    expect(hud().summary.slice(0, 3)).toEqual([['Trip', 'Kyushu in spring'], ['Day', '2 of 5   Thu 11 Mar'], ['Typical', '-1° to 9°']]);
    expect(labels(hud())).toEqual(['Trip', 'Day', 'Typical', 'Next', '', 'Ahead']);
    expect(labels(hud({ date: '2027-03-12' }))).toEqual(['Trip', 'Day']);
    expect(labels(hud({ date: '2027-03-10' }))).toEqual(['Trip', 'Day', 'Typical']);
    for (const date of ['2027-03-10', '2027-03-11', '2027-03-12', '2027-03-13', '2027-03-14']) expect(hud({ date }).summary.length).toBeLessThanOrEqual(6);
  });

  it('Fahrenheit changes the words of the weather and nothing else', () => {
    const [c, f] = [hud({ position: NEAR_LUNCH }), hud({ position: NEAR_LUNCH, tempUnit: 'F' })];
    expect(f.day.weather).toEqual({ range: '30°F to 48°F', sky: 'Snow' });
    expect(f.days.map((day) => day.weather)).toEqual(['43°F to 57°F', '30°F to 48°F', '', '', '']);
    expect(f.summary[2]).toEqual(['Typical', '30°F to 48°F']);
    const strip = (model) => ({ ...model, day: { ...model.day, weather: null }, days: model.days.map((day) => ({ ...day, weather: '' })), summary: model.summary.filter(([label]) => label !== 'Typical') });
    expect(strip(f)).toEqual(strip(c));
    for (const unit of ['f', 'C', '', null, 'K']) expect(hud({ tempUnit: unit }).day.weather.range).toBe('-1° to 9°');
  });

  it('a fixed screen has no weather and no place', () => {
    const model = buildHud({ feed: null, now: DAY2_NOON, deviceZone: TOKYO, position: NEAR_LUNCH, tempUnit: 'F' });
    expect(model).toMatchObject({ state: 'not-linked', day: null, days: [], rows: [], summary: [] });
  });
});
