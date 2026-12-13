import { describe, it, expect } from 'vitest';
import { DAY_LINES, dayPages, placeOf } from './day-pages.js';
import { winterAt, midMorning, longDay, otherDay, beforeTrip } from './test-models.js';

const linesOf = (model, page) => page.reduce((sum, rowIndex) => sum + (rowIndex === model.nextIndex ? 2 : 1), 0);
const range = (from, to) => Array.from({ length: to - from + 1 }, (unused, i) => from + i);

describe('a day that is not today', () => {
  it('is cut into pages of eight rows from the top', () => {
    const model = otherDay();
    expect(model.rows).toHaveLength(13);
    expect(dayPages(model)).toEqual({ pages: [range(0, 7), range(8, 12)], home: 0 });
  });

  it('eight rows are one page, and a day without rows is one empty page', () => {
    const eight = { ...otherDay(), rows: otherDay().rows.slice(0, 8) };
    expect(dayPages(eight)).toEqual({ pages: [range(0, 7)], home: 0 });
    const none = winterAt('2027-02-09', '10:05', { trip: { itinerary_days: [], extras: {} } });
    expect(dayPages(none)).toEqual({ pages: [[]], home: 0 });
  });

  it('before the trip the home page is the first page of day 1', () => {
    expect(dayPages(beforeTrip())).toEqual({ pages: [[0, 1, 2]], home: 0 });
  });
});

describe('today', () => {
  it('a long day at 13:40: the home page is the now window, with the earlier rows before it and the later ones after', () => {
    const model = longDay();
    expect(model.rows.map((row) => row.passed)).toEqual([true, true, true, true, true, false, false, false, false, false, false, false, false]);
    expect(model.nextIndex).toBe(5);
    // The window as built: the last passed row, the next row on two lines, the five rows after it.
    expect(dayPages(model)).toEqual({ pages: [range(0, 3), range(4, 10), [11, 12]], home: 1 });
  });

  it('no row is on two pages, whatever the hour; none is missing but one or two passed rows above a full home page', () => {
    for (const date of ['2027-02-08', '2027-02-09', '2027-02-10', '2027-02-11', '2027-02-12', '2027-02-13']) {
      for (let hour = 0; hour < 24; hour += 1) {
        for (const minute of ['05', '35']) {
          const model = winterAt(date, `${String(hour).padStart(2, '0')}:${minute}`);
          const { pages, home } = dayPages(model);
          const shown = pages.flat().sort((a, b) => a - b);
          const missing = range(0, model.rows.length - 1).filter((rowIndex) => !shown.includes(rowIndex));
          expect([date, hour, new Set(shown).size]).toEqual([date, hour, shown.length]);
          expect([date, hour, missing.length <= 2 && missing.every((rowIndex) => model.rows[rowIndex].passed)]).toEqual([date, hour, true]);
          // Rows are left out only before Home, and never when they would fill a page of three.
          if (missing.length) expect([date, hour, home, linesOf(model, pages[home]) >= DAY_LINES - 1]).toEqual([date, hour, 0, true]);
          expect(home).toBeGreaterThanOrEqual(0);
          expect(home).toBeLessThan(pages.length);
        }
      }
    }
  });

  it('the next row costs two lines: no page is over eight lines, and the next row is on the home page', () => {
    for (let hour = 0; hour < 24; hour += 1) {
      const model = winterAt('2027-02-11', `${String(hour).padStart(2, '0')}:20`);
      const { pages, home } = dayPages(model);
      for (const page of pages) expect([hour, linesOf(model, page) <= DAY_LINES]).toEqual([hour, true]);
      if (model.nextIndex >= 0) expect(pages[home]).toContain(model.nextIndex);
    }
  });

  it('with everything passed the home page is the last eight rows, the earlier rows paged from the top', () => {
    const model = winterAt('2027-02-11', '23:50', { trip: { extras: {} } });
    expect(model.rows.every((row) => row.passed)).toBe(true);
    expect(model.rows).toHaveLength(11);
    expect(dayPages(model)).toEqual({ pages: [[0, 1, 2], range(3, 10)], home: 1 });
  });

  it('before the first row the home page is page 1', () => {
    const model = winterAt('2027-02-11', '06:00', { trip: { extras: {} } });
    expect(model.nextIndex).toBe(0);
    expect(dayPages(model)).toEqual({ pages: [range(0, 6), range(7, 10)], home: 0 });
  });

  it('a short today is one page, home 0', () => {
    expect(dayPages(winterAt('2027-02-10', '11:00'))).toEqual({ pages: [[0, 1, 2]], home: 0 });
  });

  it('a passed row out of the order of the day stays with the passed group of the home page', () => {
    // Day 2 at 10:05: the check out (row 0) is still open, the luggage and the temple have passed.
    const { pages, home } = dayPages(midMorning());
    expect(pages[home]).toEqual([0, 2, 3, 4, 5, 6, 7]);
    // The one passed row with no room is no page of its own: Home is the whole day, and a swipe
    // up goes straight to yesterday.
    expect(pages).toEqual([[0, 2, 3, 4, 5, 6, 7]]);
    expect(home).toBe(0);
  });

  it('one or two passed rows above the home page are no page; three are', () => {
    const passedFirst = (count) => {
      const model = longDay();
      const rows = model.rows.slice(5 - count).map((row) => ({ ...row }));
      return dayPages({ ...model, rows, nextIndex: count });
    };
    // The window keeps one passed row; the others are the rows above it.
    expect(passedFirst(2)).toMatchObject({ home: 0 });
    expect(passedFirst(3).pages[0]).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(passedFirst(3)).toMatchObject({ home: 0 });
    expect(passedFirst(4).pages.slice(0, 2)).toEqual([[0, 1, 2], [3, 4, 5, 6, 7, 8, 9]]);
    expect(passedFirst(4)).toMatchObject({ home: 1 });
  });
});

describe('placeOf', () => {
  it('no page asked for is the home page on the home day, the first page on any other', () => {
    expect(placeOf(longDay(), null)).toMatchObject({ at: 1, count: 3, home: true, rows: range(4, 10) });
    expect(placeOf(longDay(), undefined)).toMatchObject({ at: 1, home: true });
    expect(placeOf(otherDay(), null)).toMatchObject({ at: 0, count: 2, home: false, rows: range(0, 7) });
  });

  it('a page below zero is the last one, and a page past the end is the last one too', () => {
    expect(placeOf(otherDay(), -1)).toMatchObject({ at: 1, rows: range(8, 12) });
    expect(placeOf(otherDay(), 7)).toMatchObject({ at: 1 });
    expect(placeOf(longDay(), -1)).toMatchObject({ at: 2, home: false, rows: [11, 12] });
    expect(placeOf(longDay(), 0)).toMatchObject({ at: 0, home: false, rows: range(0, 3) });
    expect(placeOf(longDay(), 'x')).toMatchObject({ at: 1, home: true });
  });

  it('only the home page of the home day is Home', () => {
    expect(placeOf(longDay(), 1).home).toBe(true);
    expect(placeOf(otherDay(), 0).home).toBe(false);
    expect(placeOf(beforeTrip(), 0).home).toBe(true);
    expect(placeOf(winterAt('2027-02-20', '09:00', { showEnded: true }), null).home).toBe(true);
  });
});
