// Which rows the select mode of a day page walks, where it starts and which rows stand on screen
// for a selection. Pure: a model in, keys and row indexes out.
// The selection walks the rows in the order the pages of the day show them (on today the rows that
// have passed, then the open ones), page by page, and after the last row stands one more: the Menu.
// ponytail: a row no page shows (one or two passed rows of today above a full Home, day-pages.js)
// cannot be selected; it is reached by a swipe on a Stop page.
import { placeOf, DAY_LINES } from './day-pages.js';
import { groupsOf } from './day-lines.js';

/** What the row after the last stop stands for. No row of a day has this key (they all hold a colon). */
export const MENU_KEY = 'menu';

const shownOrder = (model, rows) => { const { passed, open } = groupsOf(model, rows); return [...passed, ...open]; };
const linesUsed = (model, rows) => rows.reduce((sum, rowIndex) => sum + (rowIndex === model.nextIndex ? 2 : 1), 0);
const indexOfKey = (model, key) => model.rows.findIndex((row) => row.key === key);

/** The keys a selection walks: every row a page of the day shows, in the order shown, then the Menu. */
export function selectOrder(model) {
  const { pages } = placeOf(model, null);
  return [...pages.flatMap((rows) => shownOrder(model, rows)).map((rowIndex) => model.rows[rowIndex].key), MENU_KEY];
}

/**
 * Where a tap on a day page starts: the next stop when the page in view shows it, else the first
 * row of that page; the Menu on a day of no rows.
 * @param {number|null} [page]  the page in view, as placeOf takes it
 */
export function selectStart(model, page = null) {
  const place = placeOf(model, page);
  if (!place.rows.length) return MENU_KEY;
  if (model.day?.isToday && place.rows.includes(model.nextIndex)) return model.rows[model.nextIndex].key;
  return model.rows[shownOrder(model, place.rows)[0]].key;
}

/**
 * The key a selection stands on: the key asked for while a page shows its row; for a row of the
 * day that no page shows the next row a page does show; else the first of the order.
 */
export function selectKey(model, key) {
  const order = selectOrder(model);
  if (order.includes(key)) return key;
  const rowIndex = indexOfKey(model, key);
  const after = rowIndex < 0 ? undefined : order.find((other) => indexOfKey(model, other) > rowIndex);
  return after ?? order[0];
}

/**
 * The rows on screen for a selection: the page that holds it. For the Menu it is the last page;
 * when that page is full its first rows give way until one line is free.
 * @returns {{ at: number, count: number, rows: number[], page: number[], menu: boolean }}
 *   at and count: the page and how many the day has; rows: what is shown, in the order shown;
 *   page: the whole page; menu: the Menu row stands under the rows
 */
export function selectWindow(model, key) {
  const { pages } = placeOf(model, null);
  const last = pages.length - 1;
  const rowIndex = key === MENU_KEY ? -1 : indexOfKey(model, selectKey(model, key));
  const at = rowIndex < 0 ? last : Math.max(0, pages.findIndex((rows) => rows.includes(rowIndex)));
  const page = shownOrder(model, pages[at]);
  if (key !== MENU_KEY && rowIndex >= 0) return { at, count: pages.length, rows: page, page, menu: at === last && linesUsed(model, page) < DAY_LINES };
  let rows = page;
  while (rows.length && linesUsed(model, rows) >= DAY_LINES) rows = rows.slice(1);
  return { at: last, count: pages.length, rows, page, menu: true };
}
