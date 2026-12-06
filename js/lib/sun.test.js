import { describe, it, expect } from 'vitest';
import { sunTimes } from './sun.js';

const minutes = (clock) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
const TOLERANCE = 3;   // minutes: published tables differ by a minute or two with the horizon model

/** Asserts a 'HH:MM' value within the tolerance of the published time. */
function expectNear(actual, expected) {
  expect(actual).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/);
  expect(Math.abs(minutes(actual) - minutes(expected)), `${actual} against ${expected}`).toBeLessThanOrEqual(TOLERANCE);
}

describe('sunTimes: known places', () => {
  it.each([
    ['Sapporo in January', { lat: 43.06, lng: 141.35, date: '2027-01-14', timeZone: 'Asia/Tokyo' }, '07:03', '16:23'],
    ['Singapore at the March equinox', { lat: 1.35, lng: 103.82, date: '2027-03-20', timeZone: 'Asia/Singapore' }, '07:10', '19:16'],
    ['Melbourne at the June solstice (southern winter)', { lat: -37.81, lng: 144.96, date: '2026-06-21', timeZone: 'Australia/Melbourne' }, '07:35', '17:08'],
    ['New Delhi, a zone on the half hour', { lat: 28.61, lng: 77.21, date: '2027-03-20', timeZone: 'Asia/Kolkata' }, '06:26', '18:32'],
    ['New York in summer time', { lat: 40.71, lng: -74.01, date: '2026-07-04', timeZone: 'America/New_York' }, '05:29', '20:31'],
  ])('%s', (_name, input, sunrise, sunset) => {
    const times = sunTimes(input);
    expectNear(times.sunrise, sunrise);
    expectNear(times.sunset, sunset);
  });
});

describe('sunTimes: zones', () => {
  it('prints the wall clock of the zone given, not of the device', () => {
    const place = { lat: 28.61, lng: 77.21, date: '2027-03-20' };
    const utc = sunTimes({ ...place, timeZone: 'UTC' });
    const local = sunTimes({ ...place, timeZone: 'Asia/Kolkata' });
    expect(minutes(local.sunrise) - minutes(utc.sunrise)).toBe(330);
    expect(minutes(local.sunset) - minutes(utc.sunset)).toBe(330);
  });
  it('follows the clock change on the day summer time starts', () => {
    const newYork = { lat: 40.71, lng: -74.01, timeZone: 'America/New_York' };
    const before = sunTimes({ ...newYork, date: '2026-03-07' });
    const after = sunTimes({ ...newYork, date: '2026-03-08' });
    expectNear(before.sunrise, '06:20');
    expectNear(after.sunrise, '07:18');
    expectNear(after.sunset, '18:55');
  });
  it('reads a date that carries a time', () => {
    const place = { lat: 43.06, lng: 141.35, timeZone: 'Asia/Tokyo' };
    expect(sunTimes({ ...place, date: '2027-01-14T00:00:00Z' })).toEqual(sunTimes({ ...place, date: '2027-01-14' }));
  });
  it('reads coordinates stored as text', () => {
    const base = { date: '2027-01-14', timeZone: 'Asia/Tokyo' };
    expect(sunTimes({ ...base, lat: '43.06', lng: '141.35' })).toEqual(sunTimes({ ...base, lat: 43.06, lng: 141.35 }));
  });
});

describe('sunTimes: no sunrise or sunset', () => {
  const tromso = { lat: 69.65, lng: 18.96, timeZone: 'Europe/Oslo' };
  it('has null fields in the polar night', () => {
    expect(sunTimes({ ...tromso, date: '2026-12-21' })).toEqual({ sunrise: null, sunset: null });
  });
  it('has null fields under the midnight sun', () => {
    expect(sunTimes({ ...tromso, date: '2026-06-21' })).toEqual({ sunrise: null, sunset: null });
  });
  it('has times again at the equinox', () => {
    const times = sunTimes({ ...tromso, date: '2027-03-20' });
    expect(times.sunrise).toMatch(/^0[56]:/);
    expect(times.sunset).toMatch(/^1[78]:/);
  });
});

describe('sunTimes: bad input', () => {
  const good = { lat: 43.06, lng: 141.35, date: '2027-01-14', timeZone: 'Asia/Tokyo' };
  it.each([
    ['nothing', undefined],
    ['null', null],
    ['text', 'Sapporo'],
    ['no latitude', { ...good, lat: null }],
    ['a blank longitude', { ...good, lng: '' }],
    ['a latitude off the globe', { ...good, lat: 91 }],
    ['a longitude off the globe', { ...good, lng: -181 }],
    ['a latitude that is not a number', { ...good, lat: NaN }],
    ['no date', { ...good, date: null }],
    ['a date that is not one', { ...good, date: '2027-02-30' }],
    ['a date in words', { ...good, date: 'tomorrow' }],
    ['no zone', { ...good, timeZone: undefined }],
    ['a zone Intl rejects', { ...good, timeZone: 'Mars/Olympus' }],
  ])('is null for %s', (_name, input) => {
    expect(() => sunTimes(input)).not.toThrow();
    expect(sunTimes(input)).toBeNull();
  });
});
