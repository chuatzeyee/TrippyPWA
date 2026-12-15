// Which rows a selection walks, where it starts and what stands on screen for it. Invented trips.
import { describe, it, expect } from 'vitest';
import { MENU_KEY, selectOrder, selectStart, selectKey, selectWindow } from './select-rows.js';
import { dayPages } from './day-pages.js';
import { winterAt, midMorning, longDay, otherDay, beforeTrip } from './test-models.js';

const noRows = () => winterAt('2027-02-09', '10:05', { trip: { itinerary_days: [], extras: {} } });
const keysOf = (model, rows) => rows.map((rowIndex) => model.rows[rowIndex].key);

describe('the order a selection walks', () => {
  it('on today is the order the page shows: the rows that have passed, then the open ones, then the Menu', () => {
    // 10:05 on day 2: the check out has no time and is still open, the 09:00 visit has passed.
    const model = midMorning();
    expect(model.rows.map((row) => row.key).slice(0, 4)).toEqual(['checkout:0', 'send:0', 'stop:b1', 'train:b2']);
    expect(selectOrder(model)).toEqual(['stop:b1', 'checkout:0', 'train:b2', 'stop:b3', 'stop:b4', 'stop:b5', 'checkin:1', MENU_KEY]);
  });

  it('leaves out a row that no page shows', () => {
    const model = midMorning();
    expect(dayPages(model).pages.flat()).not.toContain(1);
    expect(selectOrder(model)).not.toContain('send:0');
  });

  it('goes page by page on a long day, and in plain order on a day that is not today', () => {
    const long = longDay();
    expect(selectOrder(long)).toEqual([...dayPages(long).pages.flatMap((rows) => keysOf(long, rows)), MENU_KEY]);
    expect(selectOrder(long)).toHaveLength(14);
    const other = otherDay();
    expect(selectOrder(other)).toEqual([...other.rows.map((row) => row.key), MENU_KEY]);
  });

  it('is the Menu alone on a day of no rows', () => {
    expect(selectOrder(noRows())).toEqual([MENU_KEY]);
  });
});

describe('where a selection starts', () => {
  it('on the next stop when the page of today in view shows it', () => {
    expect(selectStart(midMorning(), null)).toBe('train:b2');
    expect(selectStart(longDay(), null)).toBe('stop:d5');
    expect(selectStart(longDay(), 1)).toBe('stop:d5');
  });

  it('on the first row of the page on an earlier or later page of today', () => {
    expect(selectStart(longDay(), 0)).toBe('checkout:1');
    expect(selectStart(longDay(), 2)).toBe('stop:d11');
  });

  it('on the first row shown when today has no next stop, and on any other day', () => {
    expect(selectStart(winterAt('2027-02-09', '23:30'), null)).toBe('checkout:0');
    expect(selectStart(otherDay(), null)).toBe('checkout:1');
    expect(selectStart(otherDay(), 1)).toBe('stop:d8');
    expect(selectStart(beforeTrip())).toBe('stop:a1');
  });

  it('on the Menu on a day of no rows: there is nothing to select', () => {
    expect(selectStart(noRows(), null)).toBe(MENU_KEY);
  });
});

describe('the key a selection stands on', () => {
  it('is the key asked for while a page shows it, the Menu too', () => {
    expect(selectKey(midMorning(), 'stop:b4')).toBe('stop:b4');
    expect(selectKey(midMorning(), MENU_KEY)).toBe(MENU_KEY);
  });

  it('for a row no page shows is the next row a page does show; for no row at all the first', () => {
    expect(selectKey(midMorning(), 'send:0')).toBe('stop:b1');
    expect(selectKey(midMorning(), 'stop:gone')).toBe('stop:b1');
    expect(selectKey(midMorning(), undefined)).toBe('stop:b1');
    expect(selectKey(noRows(), 'stop:gone')).toBe(MENU_KEY);
  });
});

describe('the rows on screen for a selection', () => {
  it('are the page that holds it', () => {
    const long = longDay();
    expect(selectWindow(long, 'stop:d2')).toMatchObject({ at: 0, count: 3, rows: [0, 1, 2, 3], menu: false });
    expect(selectWindow(long, 'stop:d5')).toMatchObject({ at: 1, count: 3, rows: [4, 5, 6, 7, 8, 9, 10], menu: false });
    expect(selectWindow(long, 'checkin:2')).toMatchObject({ at: 2, count: 3, rows: [11, 12] });
    expect(selectWindow(otherDay(), 'stop:d9')).toMatchObject({ at: 1, count: 2, rows: [8, 9, 10, 11, 12] });
  });

  it('show the Menu under the rows of a last page that has a line free, whatever is selected there', () => {
    expect(selectWindow(longDay(), 'stop:d11').menu).toBe(true);
    expect(selectWindow(longDay(), MENU_KEY)).toMatchObject({ at: 2, rows: [11, 12], menu: true });
    expect(selectWindow(beforeTrip(), 'stop:a1').menu).toBe(true);
    // Not on an earlier page, however short.
    expect(selectWindow(longDay(), 'stop:d2').menu).toBe(false);
  });

  it('a full last page sheds its first rows for the Menu, the next stop counting as two lines', () => {
    // Home at 10:05 is eight lines: one passed row, six open ones, the next of them on two lines.
    const model = midMorning();
    expect(selectWindow(model, 'checkin:1')).toMatchObject({ rows: [2, 0, 3, 4, 5, 6, 7], menu: false });
    expect(selectWindow(model, MENU_KEY)).toMatchObject({ at: 0, rows: [0, 3, 4, 5, 6, 7], page: [2, 0, 3, 4, 5, 6, 7], menu: true });
    // Eight rows of another day: one gives way.
    const other = winterAt('2027-02-09', '23:30', { date: '2027-02-09' });
    expect(selectWindow(other, MENU_KEY).rows).toHaveLength(other.rows.length - 1);
    // 19:00 on the long day, Home is its last page and full: its first passed row gives way.
    const evening = winterAt('2027-02-11', '19:00');
    const win = selectWindow(evening, MENU_KEY);
    expect([win.at, win.page.length - win.rows.length, win.rows[0], win.menu]).toEqual([1, 1, win.page[1], true]);
    // A page whose first row is the next stop: both of its lines go with it.
    const two = { ...other, day: { ...other.day, isToday: true }, rows: other.rows.map((row) => ({ ...row, passed: false })), nextIndex: 0 };
    expect(selectWindow({ ...two, rows: two.rows.slice(0, 7) }, MENU_KEY).rows).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('a key no page shows lands on the page of the next row that one does show', () => {
    expect(selectWindow(midMorning(), 'send:0')).toMatchObject({ at: 0, menu: false });
    expect(selectWindow(noRows(), MENU_KEY)).toEqual({ at: 0, count: 1, rows: [], page: [], menu: true });
  });
});
