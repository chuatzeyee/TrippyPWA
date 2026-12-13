// A list the plugin draws itself: Trips, Days, Stops and the Menu. The native list of the firmware
// takes single strings in a proportional font and scrolls without telling the plugin, so it cannot
// hold columns. Here every column is a text of its own (true columns), in a fixed layout of eight
// lines, and the focus is a second text over the first column: blank lines but for the focused one,
// which reads the mark and the first cell, bright. The first column leaves that line blank, so
// nothing is drawn twice. A move of the focus changes words only, in place.
// A list may let the focus box span its second column too (`span` 2, the Stops list): a focused row
// with an empty first cell (a stop with no time) then reads the mark and its second cell, bright,
// at the place of the second column, so the mark never stands alone beside an empty cell.
// The first column takes the input. It always holds exactly eight lines in a box of eight, so it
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
 * @param {number} [given.span]     1 or 2: the columns the focus box covers (see the top of this file)
 * @returns {{ focus: number, page: number, pages: number, focusLines: string, columns: string[], focusWidth: number }}
 *   the page of eight that holds the focus: the text of the focus box and of each column, and the
 *   width of the focus box from the mark
 */
export function listLines(t, { columns, rows, focus, none = '', span = 1 }) {
  const at = clamp(whole(focus) ?? 0, rows.length);
  const page = Math.floor(at / LIST.rows);
  const shown = rows.slice(page * LIST.rows, (page + 1) * LIST.rows);
  const line = at % LIST.rows;
  const cell = (row, c) => (row ? t.words(row[c] ?? '', columns[c].w - SLACK) : '');
  const lines = (pick) => column(Array.from({ length: LIST.rows }, (unused, i) => pick(shown[i], i)));
  const wide = span > 1 && columns.length > 1;
  // The focused row gives its second cell to the focus box when its first cell is empty. The cell
  // is reached by spaces counted in pixels (the font is proportional), so it starts within half a
  // space of its column.
  const carried = wide && shown[line] && !cell(shown[line], 0) ? cell(shown[line], 1) : '';
  const lead = Math.max(1, Math.round((columns[1]?.x - LIST.markX - t.width(ICON.focus)) / t.width(' ')));
  const marked = (row) => (carried ? `${ICON.focus}${' '.repeat(lead)}${carried}` : `${ICON.focus} ${cell(row, 0)}`.trimEnd());
  const last = columns[wide ? 1 : 0];
  return {
    focus: at, page, pages: Math.max(1, Math.ceil(rows.length / LIST.rows)), focusWidth: last.x + last.w - LIST.markX,
    focusLines: lines((row, i) => (row && i === line ? marked(row) : '')),
    columns: columns.map((unused, c) => lines((row, i) => {
      if (c === 0 && !rows.length && i === 0) return none;
      if (i === line && (c === 0 || (c === 1 && carried))) return '';
      return cell(row, c);
    })),
  };
}
