import { describe, it, expect } from 'vitest';
import { bookingFacts, factsByDay, affectedDays, factsPrompt, dayOfDate } from './booking-facts.mjs';

const trip = (extras = {}, days = []) => ({ start_date: '2026-05-25', end_date: '2026-05-29', extras, itinerary_days: days });

describe('dayOfDate', () => {
  it('maps a date to its day number, null outside or invalid', () => {
    expect(dayOfDate('2026-05-25', '2026-05-25')).toBe(1);
    expect(dayOfDate('2026-05-27T09:00', '2026-05-25')).toBe(3);
    expect(dayOfDate('nope', '2026-05-25')).toBeNull();
  });
});

describe('bookingFacts', () => {
  it('booked flights become arrival and departure facts with local times', () => {
    const f = bookingFacts(trip({ flights: {
      outbound: { booked: true, flightNumber: 'SQ227', bookingRef: 'ABC123', seats: '31A', arrive: '2026-05-25T18:05, MEL' },
      inbound: { booked: true, flightNumber: 'SQ228', depart: '2026-05-29T10:00, MEL' },
    } }));
    expect(f).toEqual([
      { kind: 'arrival', day: 1, time: '18:05', label: 'flight SQ227', place: 'MEL' },
      { kind: 'departure', day: 5, time: '10:00', label: 'flight SQ228', place: 'MEL' },
    ]);
    expect(JSON.stringify(f)).not.toMatch(/ABC123|31A/);
  });
  it('a suggested flight that is not booked is no fact', () => {
    expect(bookingFacts(trip({ flights: { outbound: { flightNumber: 'SQ1', arrive: '2026-05-25T09:00' } } }))).toEqual([]);
  });
  it('a booked stay covers check-in day to check-out day', () => {
    const f = bookingFacts(trip({ accommodation: [
      { name: 'Hotel A', address: '1 Collins St', booked: true, bookingRef: 'X', checkIn: '2026-05-25', checkOut: '2026-05-27', city: 'Melbourne' },
      { name: 'Suggested B', checkIn: '2026-05-27', checkOut: '2026-05-29' },
    ] }));
    expect(f).toEqual([{ kind: 'stay', day: 1, lastDay: 3, label: 'Hotel A', place: '1 Collins St, Melbourne' }]);
  });
  it('a booked stop becomes a timed fact on its day', () => {
    const f = bookingFacts(trip({}, [{ day_number: 3, activities: [
      { id: 'a1', venue_name: 'Attica', venue_address: '74 Glen Eira Rd', booking: { booked: true, time: '19:30', ref: 'R9', party: 2 } },
      { id: 'a2', venue_name: 'Cafe', booking: {} },
    ] }]));
    expect(f).toEqual([{ kind: 'booking', day: 3, time: '19:30', label: 'Attica', place: '74 Glen Eira Rd', activityId: 'a1' }]);
  });
});

describe('affectedDays', () => {
  const base = { accommodation: [{ name: 'Hotel A', address: 'A st', booked: true, checkIn: '2026-05-25', checkOut: '2026-05-27' }] };
  it('a confirmation number or link alone changes no day', () => {
    const after = { accommodation: [{ ...base.accommodation[0], bookingRef: 'NEW', url: 'https://x' }] };
    expect(affectedDays(trip(base), trip(after))).toEqual([]);
  });
  it('a different hotel changes every day of its stay', () => {
    const after = { accommodation: [{ ...base.accommodation[0], name: 'Hotel B', address: 'B st' }] };
    expect(affectedDays(trip(base), trip(after))).toEqual([1, 2, 3]);
  });
  it('a later landing changes day 1 only', () => {
    const before = { flights: { outbound: { booked: true, arrive: '2026-05-25T09:00' } } };
    const after = { flights: { outbound: { booked: true, arrive: '2026-05-25T18:00' } } };
    expect(affectedDays(trip(before), trip(after))).toEqual([1]);
  });
  it('unmarking a booking frees its days', () => {
    expect(affectedDays(trip(base), trip({ accommodation: [{ ...base.accommodation[0], booked: false }] }))).toEqual([1, 2, 3]);
  });
});

describe('factsPrompt', () => {
  it('lists the fixed points of the requested days in plain words, nothing personal', () => {
    const t = trip({ flights: { outbound: { booked: true, flightNumber: 'SQ227', arrive: '2026-05-25T18:05, MEL', bookingRef: 'ABC' } },
      accommodation: [{ name: 'Hotel A', address: '1 Collins St', booked: true, checkIn: '2026-05-25', checkOut: '2026-05-27', bookingRef: 'Z' }] });
    const p = factsPrompt(factsByDay(bookingFacts(t)), [1, 2]);
    expect(p).toContain('Day 1: flight SQ227 lands at 18:05 (MEL)');
    expect(p).toContain('Day 1: check in at Hotel A, 1 Collins St');
    expect(p).toContain('Day 2: the night is at Hotel A');
    expect(p).not.toMatch(/ABC|Z\b/);
    expect(p).not.toMatch(/[–—·•]/);
  });
});

import { parseLegTime, legTimes } from './booking-facts.mjs';
describe('parseLegTime (every way a leg time is stored)', () => {
  const trip = { start: '2027-01-13', end: '2027-01-26' };
  it('ISO, with and without a place', () => {
    expect(parseLegTime('2027-01-13T06:10, SIN', trip)).toEqual({ date: '2027-01-13', time: '06:10', place: 'SIN' });
    expect(parseLegTime('2027-01-13', trip)).toEqual({ date: '2027-01-13', time: '', place: '' });
  });
  it('imports: "Wed 13 Jan 06:10, SIN T1", the year from the trip', () => {
    expect(parseLegTime('Wed 13 Jan 06:10, SIN T1', trip)).toEqual({ date: '2027-01-13', time: '06:10', place: 'SIN T1' });
    expect(parseLegTime('Tue 26 Jan 04:00, SIN T1', trip)).toEqual({ date: '2027-01-26', time: '04:00', place: 'SIN T1' });
  });
  it('the chat: "1 Dec 2026, 09:45", and 12-hour times', () => {
    expect(parseLegTime('1 Dec 2026, 09:45', trip)).toEqual({ date: '2026-12-01', time: '09:45', place: '' });
    expect(parseLegTime('13 Jan 6:10 AM, SIN', trip)).toEqual({ date: '2027-01-13', time: '06:10', place: 'SIN' });
    expect(parseLegTime('Jan 25 6:15 PM', trip)).toEqual({ date: '2027-01-25', time: '18:15', place: '' });
  });
  it('a time with no date keeps the place and no date', () => {
    expect(parseLegTime('17:00, CTS International', trip)).toEqual({ date: '', time: '17:00', place: 'CTS International' });
  });
  it('free text it cannot read is no date and no time', () => {
    expect(parseLegTime('morning', trip)).toEqual({ date: '', time: '', place: '' });
    expect(parseLegTime('', trip)).toEqual({ date: '', time: '', place: '' });
  });
});

describe('legTimes (a leg with a time-only end)', () => {
  const trip = { start: '2027-01-13', end: '2027-01-26' };
  it('an arrival without a date takes the departure day, or the next day when it lands earlier in the clock', () => {
    expect(legTimes({ depart: 'Wed 13 Jan 06:10, SIN T1', arrive: '17:00, CTS International' }, trip).arrive).toEqual({ date: '2027-01-13', time: '17:00', place: 'CTS International' });
    expect(legTimes({ depart: 'Mon 25 Jan 23:30, CTS', arrive: '04:00, SIN' }, trip).arrive.date).toBe('2027-01-26');
  });
});

describe('booking facts from the owner\'s imported Hokkaido flights', () => {
  it('lands on day 1 at 17:00 and leaves on day 13 at 18:15', () => {
    const t = { start_date: '2027-01-13', end_date: '2027-01-26', extras: { flights: {
      outbound: { booked: true, flightNumber: 'TR892', depart: 'Wed 13 Jan 06:10, SIN T1', arrive: '17:00, CTS International' },
      inbound: { booked: true, flightNumber: 'TR893', depart: 'Mon 25 Jan 18:15, CTS International', arrive: 'Tue 26 Jan 04:00, SIN T1' },
    } } };
    expect(bookingFacts(t)).toEqual([
      { kind: 'arrival', day: 1, time: '17:00', label: 'flight TR892', place: 'CTS International' },
      { kind: 'departure', day: 13, time: '18:15', label: 'flight TR893', place: 'CTS International' },
    ]);
  });
});
