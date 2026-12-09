// day-now-row.js: which day holds the clock marker and what it reads, and the timer that moves it.
import { describe, it, expect } from 'vitest';
import { liveDayClock, nowTimeFor, msToNextMinute, everyMinute } from './day-now-row.js';

const day = (n, date) => ({ day_number: n, date, activities: [] });
const OSLO = {
  start_date: '2026-11-10', end_date: '2026-11-13', timezone: 'Europe/Oslo',
  itinerary_days: [day(1, '2026-11-10'), day(2, '2026-11-11'), day(3, '2026-11-12'), day(4, '2026-11-13')],
};
const at = (trip, now, deviceZone = 'Asia/Singapore') => liveDayClock(trip, trip.itinerary_days, now, deviceZone);

describe('liveDayClock', () => {
  it('gives the row dated today in the zone of the trip and the clock of that zone', () => {
    expect(at(OSLO, '2026-11-12T12:40:00Z')).toEqual({ index: 2, time: '13:40' });
    expect(at(OSLO, '2026-11-12T12:40:59Z')).toEqual({ index: 2, time: '13:40' });
    expect(at(OSLO, '2026-11-12T12:41:00Z', 'America/New_York')).toEqual({ index: 2, time: '13:41' });
  });
  it('changes day at the midnight of the trip, not of the device', () => {
    expect(at(OSLO, '2026-11-12T22:59:00Z')).toEqual({ index: 2, time: '23:59' });
    expect(at(OSLO, '2026-11-12T23:00:00Z')).toEqual({ index: 3, time: '00:00' });
    expect(at(OSLO, '2026-11-09T23:00:00Z')).toEqual({ index: 0, time: '00:00' });
  });
  it('gives nothing before the trip, after it, or without dates', () => {
    expect(at(OSLO, '2026-11-09T22:59:00Z')).toBeNull();
    expect(at(OSLO, '2026-11-13T23:00:00Z')).toBeNull();
    expect(at({ ...OSLO, start_date: null, end_date: null }, '2026-11-12T12:40:00Z')).toBeNull();
  });
  it('gives nothing on a live day that has no row of its own', () => {
    const short = { ...OSLO, itinerary_days: [day(1, '2026-11-10'), day(2, '2026-11-11'), day(3, '2026-11-13')] };
    expect(at(short, '2026-11-12T12:40:00Z')).toBeNull();
    expect(at({ ...OSLO, itinerary_days: null }, '2026-11-12T12:40:00Z')).toBeNull();
    expect(liveDayClock(OSLO, undefined, '2026-11-12T12:40:00Z', 'UTC')).toBeNull();
  });
  it('reads the device zone for a trip that names no zone, as the status of the trip does', () => {
    const plain = { ...OSLO, timezone: null };
    expect(at(plain, '2026-11-12T12:40:00Z', 'Asia/Singapore')).toEqual({ index: 2, time: '20:40' });
  });
});

describe('nowTimeFor', () => {
  const now = '2026-11-12T12:40:00Z';
  it('gives the clock to the row of the live day and to no other row of the trip', () => {
    expect(OSLO.itinerary_days.map((row) => nowTimeFor(OSLO, row, now, 'Asia/Singapore'))).toEqual(['', '', '13:40', '']);
  });
  it('gives nothing to a row that is not the trip\'s own, to no row, and on a trip that is not under way', () => {
    expect(nowTimeFor(OSLO, { ...OSLO.itinerary_days[2] }, now, 'Asia/Singapore')).toBe('');
    expect(nowTimeFor(OSLO, undefined, now, 'Asia/Singapore')).toBe('');
    expect(nowTimeFor({ ...OSLO, itinerary_days: null }, OSLO.itinerary_days[2], now, 'Asia/Singapore')).toBe('');
    expect(OSLO.itinerary_days.map((row) => nowTimeFor(OSLO, row, '2026-11-20T12:40:00Z', 'Asia/Singapore'))).toEqual(['', '', '', '']);
    expect(OSLO.itinerary_days.map((row) => nowTimeFor(OSLO, row, '2026-11-01T12:40:00Z', 'Asia/Singapore'))).toEqual(['', '', '', '']);
  });
});

describe('msToNextMinute', () => {
  it('is the time left of the minute, and a whole minute on the stroke', () => {
    expect(msToNextMinute(Date.parse('2026-11-12T12:40:00.000Z'))).toBe(60000);
    expect(msToNextMinute(Date.parse('2026-11-12T12:40:00.001Z'))).toBe(59999);
    expect(msToNextMinute(Date.parse('2026-11-12T12:40:42.500Z'))).toBe(17500);
    expect(msToNextMinute(Date.parse('2026-11-12T12:40:59.999Z'))).toBe(1);
    expect(msToNextMinute(new Date('2026-11-12T12:40:30Z'))).toBe(30000);
  });
});

describe('everyMinute', () => {
  // A clock by hand: `run` moves it to the time the pending timer is due and fires it.
  function handClock(start) {
    const state = { now: Date.parse(start), due: null, fn: null, set: 0, cleared: 0 };
    return {
      state,
      now: () => state.now,
      set: (fn, ms) => { state.fn = fn; state.due = state.now + ms; state.set += 1; return state.set; },
      clear: (id) => { if (id === state.set) { state.fn = null; state.cleared += 1; } },
      run: () => { const fn = state.fn; state.fn = null; state.now = state.due; fn(); },
    };
  }
  it('ticks on each stroke of the minute with one timer at a time', () => {
    const clock = handClock('2026-11-12T12:40:42.500Z');
    const ticks = [];
    everyMinute(() => ticks.push(new Date(clock.now()).toISOString().slice(11, 19)), clock);
    expect(ticks).toEqual([]);
    clock.run(); clock.run(); clock.run();
    expect(ticks).toEqual(['12:41:00', '12:42:00', '12:43:00']);
    expect(clock.state.set).toBe(4);
  });
  it('lines up again after a late timer', () => {
    const clock = handClock('2026-11-12T12:40:00.000Z');
    const ticks = [];
    everyMinute(() => ticks.push(clock.now()), clock);
    clock.state.due += 90500;   // the page slept through a minute and a half
    clock.run(); clock.run();
    expect(new Date(ticks[1]).toISOString()).toBe('2026-11-12T12:43:00.000Z');
  });
  it('stops: the pending timer is cleared and a tick that throws does not end the clock', () => {
    const clock = handClock('2026-11-12T12:40:10Z');
    let count = 0;
    const stop = everyMinute(() => { count += 1; if (count === 1) throw new Error('first tick'); }, clock);
    expect(() => clock.run()).toThrow('first tick');
    expect(clock.state.fn).not.toBeNull();
    clock.run();
    expect(count).toBe(2);
    stop();
    expect(clock.state.fn).toBeNull();
    expect(clock.state.cleared).toBe(1);
  });
});
