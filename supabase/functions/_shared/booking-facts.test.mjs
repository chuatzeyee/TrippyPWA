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
