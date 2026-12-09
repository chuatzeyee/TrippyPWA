import { describe, it, expect } from 'vitest';
import { diffDay, dayRows, changeCount, stopKey, timeMinutes } from './day-diff.js';

const stop = (venue, time, extra = {}) => ({ title: `Visit ${venue}`, venue_name: venue, start_time: time, ...extra });

describe('stopKey', () => {
  it('matches venues regardless of case, accents, spacing and punctuation', () => {
    expect(stopKey({ venue_name: '  Café  de Flore! ' })).toBe(stopKey({ venue_name: 'cafe de flore' }));
  });
  it('falls back to the title when there is no venue', () => {
    expect(stopKey({ venue_name: '', title: 'Check in' })).toBe('check in');
    expect(stopKey({})).toBe('');
  });
});

describe('timeMinutes', () => {
  it('reads 24 hour and 12 hour times', () => {
    expect(timeMinutes('09:30')).toBe(570);
    expect(timeMinutes('9:30 PM')).toBe(1290);
    expect(timeMinutes('12:15 AM')).toBe(15);
    expect(timeMinutes('19:30:00')).toBe(1170);
    expect(timeMinutes('')).toBeNull();
    expect(timeMinutes('noon')).toBeNull();
  });
});

describe('diffDay', () => {
  it('sorts stops into added, removed, moved and kept', () => {
    const current = [stop('Museum', '09:00'), stop('Park', '13:00'), stop('Old Cafe', '16:00')];
    const proposed = [stop('museum', '9:00 AM'), stop('Park', '15:00'), stop('Hotel Lobby', '18:00')];
    const d = diffDay(current, proposed);
    expect(d.kept.map((a) => a.venue_name)).toEqual(['museum']);
    expect(d.moved).toEqual([{ activity: proposed[1], from: '13:00', to: '15:00' }]);
    expect(d.added.map((a) => a.venue_name)).toEqual(['Hotel Lobby']);
    expect(d.removed.map((a) => a.venue_name)).toEqual(['Old Cafe']);
    expect(d.clashes).toEqual([]);
  });

  it('lists clashes with their reason, and still places the stop', () => {
    const current = [stop('Ramen Bar', '19:30', { origin: 'user' })];
    const proposed = [stop('Ramen Bar', '17:00', { origin: 'user', clash: true, clashReason: 'Dinner booking at 19:30' })];
    const d = diffDay(current, proposed);
    expect(d.clashes).toEqual([{ activity: proposed[0], reason: 'Dinner booking at 19:30' }]);
    expect(d.moved).toHaveLength(1);
  });

  it('gives a clash a plain reason when the proposal has none', () => {
    const d = diffDay([], [stop('X', '10:00', { clash: true })]);
    expect(d.clashes[0].reason).toBe('Clashes with a booking');
  });

  it('matches repeated venues one to one', () => {
    const current = [stop('Hotel', '08:00'), stop('Hotel', '21:00')];
    const proposed = [stop('Hotel', '08:00')];
    const d = diffDay(current, proposed);
    expect(d.kept).toHaveLength(1);
    expect(d.removed).toEqual([current[1]]);
  });

  it('prefers the same time when a venue repeats', () => {
    const current = [stop('Hotel', '08:00'), stop('Hotel', '21:00')];
    const proposed = [stop('Hotel', '21:00')];
    const d = diffDay(current, proposed);
    expect(d.kept).toEqual([proposed[0]]);
    expect(d.removed).toEqual([current[0]]);
  });

  it('tells two stops at one venue apart by their title when no time matches', () => {
    const current = [stop('Apartment kitchen', '08:30', { title: 'Breakfast at Home' }), stop('Apartment kitchen', '19:30', { title: 'Cook Dinner' })];
    const proposed = [stop('Apartment kitchen', '20:30', { title: 'Cook Dinner' })];
    const d = diffDay(current, proposed);
    expect(d.removed).toEqual([current[0]]);
    expect(d.moved).toEqual([{ activity: proposed[0], from: '19:30', to: '20:30' }]);
  });

  it('copes with missing lists and does not change its input', () => {
    const current = Object.freeze([Object.freeze(stop('A', '10:00'))]);
    expect(() => diffDay(current, undefined)).not.toThrow();
    expect(diffDay(current, undefined).removed).toHaveLength(1);
    expect(diffDay(null, null)).toEqual({ added: [], removed: [], moved: [], kept: [], clashes: [] });
  });
});

describe('dayRows', () => {
  const read = (rows) => rows.map((r) => `${r.state} ${r.activity.start_time} ${r.activity.venue_name}`);

  it('gives the day in place, in time order: a removed stop stays in its slot, before the stop added there', () => {
    const current = [stop('Museum', '09:00'), stop('Park', '13:00'), stop('Old Cafe', '16:00')];
    const proposed = [stop('museum', '9:00 AM'), stop('Tea House', '16:00'), stop('Park', '15:00')];
    const rows = dayRows(current, proposed);
    expect(read(rows)).toEqual(['kept 9:00 AM museum', 'changed 15:00 Park', 'removed 16:00 Old Cafe', 'added 16:00 Tea House']);
    expect(rows[1]).toEqual({ state: 'changed', activity: proposed[2], was: current[1], retimed: true, repriced: false });
    expect(rows[2].activity).toBe(current[2]);
  });

  it('marks another cost as a change, at the same time or a new one, and not a currency alone', () => {
    const current = [stop('Museum', '09:00', { cost_amount: 240, cost_currency: 'HKD' }), stop('Park', '13:00', { cost_amount: 0 }), stop('Pier', '17:00', { cost_amount: 10, cost_currency: null })];
    const proposed = [stop('Museum', '09:00', { cost_amount: 120, cost_currency: 'HKD' }), stop('Park', '14:00', { cost_amount: 30 }), stop('Pier', '17:00', { cost_amount: 10, cost_currency: 'HKD' })];
    const rows = dayRows(current, proposed);
    expect(rows.map((r) => [r.state, Boolean(r.retimed), Boolean(r.repriced)])).toEqual([['changed', false, true], ['changed', true, true], ['kept', false, false]]);
    expect(rows[0].was).toBe(current[0]);
  });

  it('counts what diffDay counts, and one more for a stop that only costs something else', () => {
    const current = [stop('Museum', '09:00', { cost_amount: 240 }), stop('Park', '13:00'), stop('Old Cafe', '16:00')];
    const proposed = [stop('Museum', '09:00', { cost_amount: 240 }), stop('Park', '15:00'), stop('Tea House', '16:00')];
    const d = diffDay(current, proposed);
    expect(changeCount(dayRows(current, proposed))).toBe(d.added.length + d.removed.length + d.moved.length);
    expect(changeCount(dayRows(current, proposed))).toBe(3);
    expect(changeCount(dayRows(current, [{ ...proposed[0], cost_amount: 100 }, ...proposed.slice(1)]))).toBe(4);
    expect(changeCount(dayRows(current, current))).toBe(0);
  });

  it('removes the first and moves the second of two stops at one venue', () => {
    const current = [stop('Apartment kitchen', '08:30', { title: 'Breakfast at Home' }), stop('Museum', '11:00'), stop('Apartment kitchen', '19:30', { title: 'Cook Dinner' })];
    const rows = dayRows(current, [current[1], { ...current[2], start_time: '20:30' }]);
    expect(rows.map((r) => `${r.state} ${r.activity.start_time} ${r.activity.title}`)).toEqual(['removed 08:30 Breakfast at Home', 'kept 11:00 Visit Museum', 'changed 20:30 Cook Dinner']);
    expect(rows[2].was).toBe(current[2]);
  });

  it('pairs by id alone when asked: a stop goes on as itself or not at all, and a stop with no id is new', () => {
    const current = [stop('Home', '08:30', { id: 'a', title: 'Breakfast' }), stop('Home', '19:30', { id: 'b', title: 'Dinner' })];
    // Dinner moves to the hour breakfast was at, breakfast goes, and a new stop arrives at the same venue.
    const proposed = [{ ...current[1], start_time: '08:30' }, stop('Home', '19:30', { title: 'Dinner' })];
    const rows = dayRows(current, proposed, { byId: true });
    expect(rows.map((r) => `${r.state} ${r.activity.start_time} ${r.activity.id || 'new'}`)).toEqual(['removed 08:30 a', 'changed 08:30 b', 'added 19:30 new']);
    expect(rows[1].was).toBe(current[1]);
    // A stop that is given another venue is one removed and one added, as without ids.
    expect(dayRows(current, [current[0], { ...current[1], venue_name: 'Bistro' }], { byId: true }).map((r) => r.state)).toEqual(['kept', 'removed', 'added']);
  });

  it('keeps a stop without a clock time after the stop it follows', () => {
    const current = [stop('Hotel', '08:00'), stop('Stroll', 'Morning'), stop('Lunch', '12:00')];
    const rows = dayRows(current, [...current, stop('Bakery', '07:30')]);
    expect(rows.map((r) => r.activity.venue_name)).toEqual(['Bakery', 'Hotel', 'Stroll', 'Lunch']);
  });

  it('copes with missing lists and does not change its input', () => {
    const current = Object.freeze([Object.freeze(stop('A', '10:00'))]);
    expect(dayRows(current, undefined)).toEqual([{ state: 'removed', activity: current[0] }]);
    expect(dayRows(null, [current[0]])).toEqual([{ state: 'added', activity: current[0] }]);
    expect(dayRows(null, null)).toEqual([]);
  });
});
