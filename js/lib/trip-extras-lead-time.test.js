// trip-extras.js: book-by dates worked out from the lead time in a checklist item's note.
import { describe, it, expect } from 'vitest';
import { leadTimeBy, bookByDate } from './trip-extras.js';

// The trip starts Wed 17 Jun 2026; day 4 is Sat 20 Jun.
const START = '2026-06-17';
const by = (note, day = 4, start = START) => leadTimeBy({ note, day }, start);

describe('leadTimeBy', () => {
  it('takes the lead time off the date of the item\'s day', () => {
    expect(by('Book 3 days ahead.')).toBe('2026-06-17');
    expect(by('Book 2 months in advance for the best prices.')).toBe('2026-04-20');
    expect(by('Book seats 1 month in advance for the best prices.')).toBe('2026-05-20');
    expect(by('Book 2 weeks in advance.', 1)).toBe('2026-06-03');
  });
  it('uses the longer end of a range, written with a hyphen, an en dash or "to"', () => {
    expect(by('Reserve 2-3 months in advance for tasting menu.')).toBe('2026-03-20');
    expect(by('Reserve 2–3 months in advance.')).toBe('2026-03-20');
    expect(by('Reserve 2 to 3 months in advance.')).toBe('2026-03-20');
    expect(by('Book online 1-2 weeks in advance to skip the line.')).toBe('2026-06-06');
    expect(by('Book online 1 - 2 weeks ahead.')).toBe('2026-06-06');
  });
  it('reads singular and plural units, words for numbers and "at least"', () => {
    expect(by('Book a week ahead.')).toBe('2026-06-13');
    expect(by('Book one week ahead.')).toBe('2026-06-13');
    expect(by('Book two weeks in advance.')).toBe('2026-06-06');
    expect(by('Book 1 day ahead.')).toBe('2026-06-19');
    expect(by('Book a month ahead.')).toBe('2026-05-20');
    expect(by('Reserve at least 2 months ahead.')).toBe('2026-04-20');
    expect(by('Book 48 hours in advance.')).toBe('2026-06-18');
    expect(by('BOOK 3 DAYS AHEAD')).toBe('2026-06-17');
  });
  it('takes the longest of several lead times in a note', () => {
    expect(by('Book 1 week ahead for weekdays. Reserve 2 months in advance for weekends.')).toBe('2026-04-20');
  });
  it('clamps months to the end of a shorter month', () => {
    expect(leadTimeBy({ note: 'Book 1 month ahead.', day: 1 }, '2026-03-31')).toBe('2026-02-28');
    expect(leadTimeBy({ note: 'Book 3 months ahead.', day: 1 }, '2026-01-15')).toBe('2025-10-15');
  });
  it('returns null when no booking is needed or the note names no lead time', () => {
    expect(by('Ferries run every 15-30 min. No need to book ahead, but arrive early to avoid crowds.')).toBeNull();
    expect(by('Open 10:00-18:00. No booking required, but arrive early for the best views.')).toBeNull();
    expect(by('No booking is needed. Tickets 2 weeks ahead are cheaper.')).toBeNull();
    expect(by('Book a 1.5-hour slot for sunset (18:00) to avoid disappointment.')).toBeNull();
    expect(by('Book the 14:55-15:30 slot for a 30-min ride.')).toBeNull();
    expect(by('Reserve a window seat for the best views.')).toBeNull();
    expect(by('Arrive an hour ahead of the show.')).toBeNull();
    expect(by('Tickets go on sale up to 3 months in advance.')).toBeNull();
    expect(by('Book 1.5 weeks ahead.')).toBeNull();
    expect(by('Book 0 days ahead.')).toBeNull();
    expect(by('Book 40 months in advance.')).toBeNull();
    expect(by('')).toBeNull();
    expect(leadTimeBy({ day: 4 }, START)).toBeNull();
  });
  it('skips only a clause that says booking is not needed, and ignores other things not needed', () => {
    expect(by('Book 1 month ahead. No need to print tickets.')).toBe('2026-05-20');
    expect(by('Book 2 weeks ahead. A deposit is not required.')).toBe('2026-06-06');
    expect(by('No need to book the ferry, but reserve the restaurant 3 weeks ahead.')).toBe('2026-05-30');
    expect(by('Booking is not required, but 2 weeks ahead is wise.')).toBeNull();
    expect(by("Don't need to book the tour. Reserve dinner 1 week ahead.")).toBe('2026-06-13');
  });
  it('needs the booking word in the same part as the lead time', () => {
    expect(by('Book tickets online and arrive an hour ahead.')).toBeNull();
    expect(by('Arrive early and book 2 weeks ahead.')).toBe('2026-06-06');
  });
  it('returns null for a nonsense day or trip start', () => {
    const note = 'Book 2 months in advance.';
    for (const day of [0, -1, 1.5, 'x', null, undefined, 400]) expect(leadTimeBy({ note, day }, START), String(day)).toBeNull();
    expect(leadTimeBy({ note, day: '3' }, START)).toBe('2026-04-19');
    for (const start of ['', null, '2026-02-30', '17 Jun 2026']) expect(leadTimeBy({ note, day: 1 }, start), String(start)).toBeNull();
    expect(leadTimeBy(null, START)).toBeNull();
  });
});

describe('bookByDate', () => {
  it('keeps a valid by date and derives one only without it', () => {
    expect(bookByDate({ by: '2026-05-01', note: 'Book 2 months ahead.', day: 4 }, START)).toBe('2026-05-01');
    expect(bookByDate({ by: '2026-13-01', note: 'Book 2 months ahead.', day: 4 }, START)).toBe('2026-04-20');
    expect(bookByDate({ by: '', note: 'Book 2 months ahead.', day: 4 }, START)).toBe('2026-04-20');
    expect(bookByDate({ note: 'Walk in.', day: 4 }, START)).toBeNull();
  });
});

describe('saysNoBookingNeeded', () => {
  it('reads a note that says no booking is needed', async () => {
    const { saysNoBookingNeeded } = await import('./trip-extras.js');
    expect(saysNoBookingNeeded('Ferries run every 15-30 min. No need to book ahead, but arrive early.')).toBe(true);
    expect(saysNoBookingNeeded('Open 10:00-18:00. No booking required, but arrive early for the best views.')).toBe(true);
    expect(saysNoBookingNeeded('Book online 1 week in advance.')).toBe(false);
    expect(saysNoBookingNeeded('')).toBe(false);
    expect(saysNoBookingNeeded(undefined)).toBe(false);
  });
});
