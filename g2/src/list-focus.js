// A list the plugin draws itself: Trips, Days and the Menu. The native list of the firmware
// takes single strings in a proportional font and scrolls without telling the plugin, so it cannot
// hold columns. Here every column is a text of its own (true columns), in a fixed layout of eight
// lines (two or three for the Menu), and the focus is a second text over the first column: blank lines
// but for the focused one, which reads the mark and the first cell, bright. The first column
// leaves that line blank, so nothing is drawn twice. A move of the focus changes words only, in place.
// The first column takes the input. It always holds exactly its lines in a box of that many, so it
// never overflows and every swipe arrives, at the ends too. Pure.
// ponytail: only the first cell of the focused row is bright, and a long list turns by pages of
// eight; a whole bright row or a smooth scroll would need a rebuild for every swipe.
import { ICON } from './words.js';
import { LINE, SLACK, column } from './layout.js';

export const LIST = Object.freeze({ y: 30, rows: 8, h: 8 * LINE, markX: 4, first: 29 });

const whole = (value) => (Number.isInteger(value) ? value : null);
const clamp = (at, count) => Math.min(Math.max(at, 0), Math.max(count, 1) - 1);

/** The focus after a swipe: one row on or back; the ends stop quietly. */
export const moveFocus = (focus, by, count) => clamp((whole(focus) ?? 0) + by, count);

/** Where a list opens: the focus it was left with, else the row wanted, else the top. */
export const startFocus = (focus, wanted = 0) => whole(focus) ?? Math.max(0, whole(wanted) ?? 0);

/**
 * @param {object} t  the fitter of text-fit.js
 * @param {object} given
 * @param {Array<{ x: number, w: number }>} given.columns  the first one is the focused cell
 * @param {string[][]} given.rows   the cells of every row, already drawable (t.one)
 * @param {number} [given.focus]    the row in focus; clamped to the list
 * @param {string} [given.none]     what the first line says when the list has no row (it must fit the first column)
 * @param {number} [given.lines]    the lines of a page of the list (eight; the Menu has two or three)
 * @returns {{ focus: number, page: number, pages: number, focusLines: string, columns: string[], focusWidth: number }}
 *   the page that holds the focus: the text of the focus box and of each column, and the width of
 *   the focus box from the mark
 */
export function listLines(t, { columns, rows, focus, none = '', lines: count = LIST.rows }) {
  const at = clamp(whole(focus) ?? 0, rows.length);
  const page = Math.floor(at / count);
  const shown = rows.slice(page * count, (page + 1) * count);
  const line = at % count;
  const cell = (row, c) => (row ? t.words(row[c] ?? '', columns[c].w - SLACK) : '');
  const lines = (pick) => column(Array.from({ length: count }, (unused, i) => pick(shown[i], i)));
  return {
    focus: at, page, pages: Math.max(1, Math.ceil(rows.length / count)), focusWidth: columns[0].x + columns[0].w - LIST.markX,
    focusLines: lines((row, i) => (row && i === line ? `${ICON.focus} ${cell(row, 0)}`.trimEnd() : '')),
    columns: columns.map((unused, c) => lines((row, i) => {
      if (c === 0 && !rows.length && i === 0) return none;
      return c === 0 && i === line ? '' : cell(row, c);
    })),
  };
}
