import { describe, it, expect } from 'vitest';
import { diffDay, stopKey, timeMinutes } from './day-diff.js';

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

  it('copes with missing lists and does not change its input', () => {
    const current = Object.freeze([Object.freeze(stop('A', '10:00'))]);
    expect(() => diffDay(current, undefined)).not.toThrow();
    expect(diffDay(current, undefined).removed).toHaveLength(1);
    expect(diffDay(null, null)).toEqual({ added: [], removed: [], moved: [], kept: [], clashes: [] });
  });
});
