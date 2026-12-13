import { describe, it, expect } from 'vitest';
import { fitter } from './text-fit.js';
import { shapedMeasure } from './test-kit.js';
import { ICON } from './words.js';
import { LIST, listLines, moveFocus, startFocus } from './list-focus.js';

const t = fitter(shapedMeasure);
const COLUMNS = [{ x: 29, w: 301 }, { x: 336, w: 84 }, { x: 424, w: 148 }];
const rowsOf = (count) => Array.from({ length: count }, (unused, i) => [`Trip ${i + 1}`, `${i + 1} Mar`, `In ${i + 10} days`]);
const split = (words) => words.split('\n');

describe('the lines of a drawn list', () => {
  it('always holds eight lines in every column, so the box that takes the input never overflows', () => {
    for (const count of [0, 1, 5, 8, 9, 17]) {
      const made = listLines(t, { columns: COLUMNS, rows: rowsOf(count), focus: 0 });
      expect(split(made.focusLines)).toHaveLength(LIST.rows);
      for (const words of made.columns) expect(split(words)).toHaveLength(LIST.rows);
    }
  });

  it('marks the focused line in the focus text and leaves that line blank in the first column', () => {
    const made = listLines(t, { columns: COLUMNS, rows: rowsOf(5), focus: 2 });
    expect(split(made.focusLines)).toEqual([' ', ' ', `${ICON.focus} Trip 3`, ' ', ' ', ' ', ' ', ' ']);
    expect(split(made.columns[0])).toEqual(['Trip 1', 'Trip 2', ' ', 'Trip 4', 'Trip 5', ' ', ' ', ' ']);
    expect(split(made.columns[1]).slice(0, 5)).toEqual(['1 Mar', '2 Mar', '3 Mar', '4 Mar', '5 Mar']);
    expect(split(made.columns[2])[2]).toBe('In 12 days');
  });

  it('a focus box that spans two columns carries the second cell of a row whose first cell is empty, at its column', () => {
    const columns = [{ x: 29, w: 75 }, { x: 110, w: 380 }, { x: 496, w: 76 }];
    const rows = [['10:40', 'Train', 'Next'], ['', 'Check in, Lake Inn', ''], ['12:30', 'Lunch', '']];
    const timed = listLines(t, { columns, rows, focus: 0, span: 2 });
    expect(timed.focusWidth).toBe(110 + 380 - LIST.markX);
    expect(split(timed.focusLines)[0]).toBe(`${ICON.focus} 10:40`);
    expect(split(timed.columns[1])[0]).toBe('Train');
    const untimed = listLines(t, { columns, rows, focus: 1, span: 2 });
    const line = split(untimed.focusLines)[1];
    expect(line.startsWith(ICON.focus) && line.endsWith('Check in, Lake Inn')).toBe(true);
    // The carried cell starts within half a space of the second column, and is not drawn twice.
    const lead = line.slice(0, line.indexOf('Check'));
    expect(Math.abs(LIST.markX + shapedMeasure.width(lead) - 110)).toBeLessThanOrEqual(shapedMeasure.width(' ') / 2);
    expect(split(untimed.columns[1])).toEqual(['Train', ' ', 'Lunch', ' ', ' ', ' ', ' ', ' ']);
    expect(split(untimed.columns[0])).toEqual(['10:40', ' ', '12:30', ' ', ' ', ' ', ' ', ' ']);
    // Without the span the mark stands alone and the second column keeps the cell.
    const narrow = listLines(t, { columns, rows, focus: 1 });
    expect([split(narrow.focusLines)[1], split(narrow.columns[1])[1], narrow.focusWidth]).toEqual([ICON.focus, 'Check in, Lake Inn', 29 + 75 - LIST.markX]);
  });

  it('turns to the next page of eight past row 8, and back', () => {
    const rows = rowsOf(17);
    const first = listLines(t, { columns: COLUMNS, rows, focus: 7 });
    expect([first.page, first.pages]).toEqual([0, 3]);
    expect(split(first.focusLines)[7]).toBe(`${ICON.focus} Trip 8`);
    const second = listLines(t, { columns: COLUMNS, rows, focus: 8 });
    expect([second.page, second.pages]).toEqual([1, 3]);
    expect(split(second.focusLines)[0]).toBe(`${ICON.focus} Trip 9`);
    expect(split(second.columns[0]).slice(0, 3)).toEqual([' ', 'Trip 10', 'Trip 11']);
    const last = listLines(t, { columns: COLUMNS, rows, focus: 16 });
    expect(last.page).toBe(2);
    expect(split(last.columns[1])).toEqual(['17 Mar', ' ', ' ', ' ', ' ', ' ', ' ', ' ']);
  });

  it('clamps a focus outside the list', () => {
    expect(listLines(t, { columns: COLUMNS, rows: rowsOf(3), focus: 9 }).focus).toBe(2);
    expect(listLines(t, { columns: COLUMNS, rows: rowsOf(3), focus: -4 }).focus).toBe(0);
    expect(listLines(t, { columns: COLUMNS, rows: rowsOf(3), focus: undefined }).focus).toBe(0);
  });

  it('fits a cell to its column at a whole word, with nothing added', () => {
    const long = [['Grandparents golden anniversary tour of Switzerland and northern Italy', '20 May', 'In 158 days']];
    const made = listLines(t, { columns: COLUMNS, rows: long, focus: 0 });
    const cell = split(made.focusLines)[0].slice(2);
    expect(cell).toBe('Grandparents golden');
    expect(shapedMeasure.width(cell)).toBeLessThanOrEqual(301 - 8);
    const under = listLines(t, { columns: COLUMNS, rows: [['Other', '1 Jan', 'In 3 days'], ...long], focus: 0 });
    expect(split(under.columns[0])[1]).toBe('Grandparents golden');
  });

  it('keeps a Japanese title', () => {
    const made = listLines(t, { columns: COLUMNS, rows: [['北海道 雪まつり 2027', '4 Feb', 'In 53 days']], focus: 0 });
    expect(split(made.focusLines)[0]).toBe(`${ICON.focus} 北海道 雪まつり 2027`);
  });

  it('says what an empty list is in its first line, with no focus mark', () => {
    const made = listLines(t, { columns: COLUMNS, rows: [], focus: 0, none: 'None' });
    expect(split(made.columns[0])[0]).toBe('None');
    expect(made.focusLines).not.toContain(ICON.focus);
    expect([made.focus, made.page, made.pages]).toEqual([0, 0, 1]);
  });
});

describe('moving the focus', () => {
  it('moves by one and stops quietly at the ends', () => {
    expect(moveFocus(0, 1, 5)).toBe(1);
    expect(moveFocus(4, 1, 5)).toBe(4);
    expect(moveFocus(0, -1, 5)).toBe(0);
    expect(moveFocus(8, -1, 17)).toBe(7);
    expect(moveFocus(0, 1, 0)).toBe(0);
  });

  it('starts where it is told, else on the row wanted, else at the top', () => {
    expect(startFocus(3, 1)).toBe(3);
    expect(startFocus(undefined, 1)).toBe(1);
    expect(startFocus(null, -1)).toBe(0);
    expect(startFocus(undefined)).toBe(0);
  });
});
