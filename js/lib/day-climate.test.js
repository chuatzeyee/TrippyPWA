import { describe, it, expect } from 'vitest';
import { tempAt, tempShifts } from './day-climate.js';

const sapporo = { lowC: -12, highC: -4, sunrise: '07:03', sunset: '16:23' };
const clock = (total) => `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
const everyQuarterHour = Array.from({ length: 96 }, (_, index) => clock(index * 15));

describe('tempAt', () => {
  it('is the low at sunrise and the high at 14:30', () => {
    expect(tempAt(sapporo, '07:03')).toBeCloseTo(-12, 5);
    expect(tempAt(sapporo, '14:30')).toBeCloseTo(-4, 5);
    expect(tempAt(sapporo, '07:10')).toBeCloseTo(-12, 0);
    expect(tempAt(sapporo, '14:15')).toBeCloseTo(-4, 0);
  });
  it('never leaves the range of the day', () => {
    for (const time of everyQuarterHour) {
      const estimate = tempAt(sapporo, time);
      expect(estimate).toBeGreaterThanOrEqual(-12);
      expect(estimate).toBeLessThanOrEqual(-4);
    }
  });
  it('rises from sunrise to the peak and falls after it', () => {
    const morning = ['07:03', '09:00', '11:00', '13:00', '14:30'].map((time) => tempAt(sapporo, time));
    const evening = ['14:30', '16:23', '19:00', '23:59'].map((time) => tempAt(sapporo, time));
    expect(morning).toEqual([...morning].sort((a, b) => a - b));
    expect(evening).toEqual([...evening].sort((a, b) => b - a));
    expect(new Set(morning).size).toBe(morning.length);
  });
  it('is still falling toward the low before sunrise, with no jump at midnight', () => {
    expect(tempAt(sapporo, '05:00')).toBeGreaterThan(-12);
    expect(tempAt(sapporo, '05:00')).toBeLessThan(tempAt(sapporo, '01:00'));
    expect(Math.abs(tempAt(sapporo, '23:59') - tempAt(sapporo, '00:00'))).toBeLessThan(0.1);
  });
  it('falls back to 06:00 and 18:00 when the sun times are missing', () => {
    const noSun = { lowC: 10, highC: 20 };
    expect(tempAt(noSun, '06:00')).toBeCloseTo(10, 5);
    expect(tempAt(noSun, '14:30')).toBeCloseTo(20, 5);
    expect(tempAt({ ...noSun, sunrise: null, sunset: null }, '10:00')).toBe(tempAt(noSun, '10:00'));
    expect(tempAt({ ...noSun, sunrise: 'dawn', sunset: '25:00' }, '10:00')).toBe(tempAt(noSun, '10:00'));
    expect(tempAt({ ...noSun, sunrise: '06:00', sunset: '18:00' }, '10:00')).toBe(tempAt(noSun, '10:00'));
  });
  it('peaks an hour before an early sunset', () => {
    const shortDay = { lowC: -10, highC: 0, sunrise: '10:30', sunset: '13:30' };
    expect(tempAt(shortDay, '12:30')).toBeCloseTo(0, 5);
    expect(tempAt(shortDay, '14:30')).toBeLessThan(0);
  });
  it('reads a sunset after midnight as the end of the day, so the peak stays at 14:30 (Reykjavik, 21 June)', () => {
    const midsummer = { lowC: 8, highC: 14, sunrise: '02:55', sunset: '00:04' };
    expect(tempAt(midsummer, '02:55')).toBeCloseTo(8, 5);
    expect(tempAt(midsummer, '14:30')).toBeCloseTo(14, 5);
    expect(tempAt(midsummer, '06:00')).toBeLessThan(tempAt(midsummer, '12:00'));
    expect(tempAt(midsummer, '20:00')).toBeLessThan(14);
    expect(tempAt(midsummer, '20:00')).toBeGreaterThan(tempAt(midsummer, '00:04'));
    expect(tempShifts(midsummer).map((shift) => shift.direction)).toEqual(['warmer']);
    expect(tempShifts(midsummer)[0].time > '08:00').toBe(true);
  });
  it('stays in range when the sun times make no sense', () => {
    const odd = { lowC: 0, highC: 10, sunrise: '15:00', sunset: '09:00' };
    for (const time of everyQuarterHour) {
      const estimate = tempAt(odd, time);
      expect(estimate).toBeGreaterThanOrEqual(0);
      expect(estimate).toBeLessThanOrEqual(10);
    }
  });
  it('is the one figure all day when low and high match', () => {
    expect(tempAt({ lowC: 7, highC: 7 }, '03:00')).toBe(7);
    expect(tempAt({ lowC: 7, highC: 7 }, '15:00')).toBe(7);
  });
  it('reads figures stored as text and a pair stored the wrong way round', () => {
    expect(tempAt({ lowC: '10', highC: '20' }, '14:30')).toBeCloseTo(20, 5);
    expect(tempAt({ lowC: 20, highC: 10 }, '06:00')).toBeCloseTo(10, 5);
  });
  it.each([
    ['no weather', undefined, '10:00'],
    ['no low', { highC: 5 }, '10:00'],
    ['a high in words', { lowC: 1, highC: 'mild' }, '10:00'],
    ['no time', { lowC: 1, highC: 9 }, null],
    ['a time off the clock', { lowC: 1, highC: 9 }, '24:10'],
    ['a time in words', { lowC: 1, highC: 9 }, 'noon'],
  ])('is null for %s', (_name, weather, time) => {
    expect(() => tempAt(weather, time)).not.toThrow();
    expect(tempAt(weather, time)).toBeNull();
  });
});

describe('tempShifts', () => {
  it('reports the morning warming of a -12 to -4 day', () => {
    const shifts = tempShifts(sapporo);
    expect(shifts).toHaveLength(1);
    expect(shifts[0]).toMatchObject({ tempC: -7, direction: 'warmer' });
    expect(shifts[0].time > '09:00' && shifts[0].time < '13:00').toBe(true);
    expect(tempAt(sapporo, shifts[0].time)).toBeCloseTo(-7, 0);
  });
  it('has none when the spread is under 5 degrees', () => {
    expect(tempShifts({ lowC: 3, highC: 5, sunrise: '06:40', sunset: '17:50' })).toEqual([]);
    expect(tempShifts({ lowC: 3, highC: 7.9 })).toEqual([]);
  });
  it('reports each 5 degree step up and then down on a day with a wide spread', () => {
    const shifts = tempShifts({ lowC: 5, highC: 20, sunrise: '06:00', sunset: '18:00' });
    expect(shifts.map((shift) => [shift.tempC, shift.direction])).toEqual([
      [10, 'warmer'], [15, 'warmer'], [20, 'warmer'], [15, 'colder'], [10, 'colder'],
    ]);
    const times = shifts.map((shift) => shift.time);
    expect(times).toEqual([...times].sort());
    expect(times.every((time) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time))).toBe(true);
    expect(shifts[2].time).toBe('14:30');
  });
  it('starts from the figure at the first stop when a start time is given', () => {
    const day = { lowC: 5, highC: 20, sunrise: '06:00', sunset: '18:00' };
    const shifts = tempShifts(day, { from: '14:30' });
    expect(shifts.map((shift) => [shift.tempC, shift.direction])).toEqual([[15, 'colder'], [10, 'colder']]);
    expect(shifts.every((shift) => shift.time > '14:30')).toBe(true);
  });
  it('stops at the end time given', () => {
    const day = { lowC: 5, highC: 20, sunrise: '06:00', sunset: '18:00' };
    const shifts = tempShifts(day, { from: '06:00', to: '12:00' });
    expect(shifts.length).toBeGreaterThan(0);
    expect(shifts.every((shift) => shift.direction === 'warmer' && shift.time <= '12:00')).toBe(true);
  });
  it('starts at 06:00 when there is no sunrise and no start time', () => {
    const shifts = tempShifts({ lowC: 0, highC: 6 });
    expect(shifts).toHaveLength(1);
    expect(shifts[0]).toMatchObject({ tempC: 5, direction: 'warmer' });
  });
  it('ignores a start or end time that is not a clock time', () => {
    expect(tempShifts(sapporo, { from: 'morning', to: null })).toEqual(tempShifts(sapporo));
  });
  it('has none when the end is before the start', () => {
    expect(tempShifts(sapporo, { from: '18:00', to: '09:00' })).toEqual([]);
  });
  it.each([
    ['no weather', undefined],
    ['null', null],
    ['no high', { lowC: -3 }],
    ['figures in words', { lowC: 'cold', highC: 'mild' }],
  ])('is an empty list for %s', (_name, weather) => {
    expect(() => tempShifts(weather)).not.toThrow();
    expect(tempShifts(weather)).toEqual([]);
  });
  it('does not change what it is given', () => {
    const day = Object.freeze({ ...sapporo });
    expect(() => tempShifts(day)).not.toThrow();
  });
});
