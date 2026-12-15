// The pages of one day on the day view. Pure: a model in, the row indexes of each page out.
// A page holds at most eight lines, so the container that takes the input never overflows and
// every swipe arrives (a text that overflows scrolls itself and reports only at its ends).
//   A day that is not today: pages of eight rows from the top; the first page is its opening page.
//   Today: the home page is the now window (the last passed rows, the next row on two lines, the
//   rows after it; no passed row when the rest of the day just fits without one); the passed rows it has no room for are paged before it, eight a page from the
//   top of the day, and the open rows it has no room for after it.
// ponytail: one or two passed rows left over are no page of their own (Home would open as "Page 2
// of 2" above a page of one row, a swipe further from yesterday). They stay in the stops a
// swipe walks through on the Stop page.
export const DAY_LINES = 8;
const EARLIER_MIN = 3;

const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (unused, i) => list.slice(i * size, (i + 1) * size));

// The now window: the earliest passed rows give way first (one stays), then the last open rows,
// never the next row. The last passed row goes too when the rest of the day then fits whole, so
// Home is not "Page 1 of 2" above a page of one row.
function nowWindow(passed, open, nextIndex) {
  const cost = (rowIndex) => (rowIndex === nextIndex ? 2 : 1);
  const used = (a, b) => [...a, ...b].reduce((sum, rowIndex) => sum + cost(rowIndex), 0);
  let kept = passed;
  while (used(kept, open) > DAY_LINES && kept.length > 1) kept = kept.slice(1);
  if (used(kept, open) > DAY_LINES && used([], open) <= DAY_LINES) kept = [];
  let rest = open;
  while (used(kept, rest) > DAY_LINES) {
    const at = rest.findLastIndex((rowIndex) => rowIndex !== nextIndex);
    if (at < 0) break;
    rest = rest.filter((unused, i) => i !== at);
  }
  return { kept, rest };
}

/**
 * @param {{ rows: Array<{ passed: boolean }>, nextIndex: number, day: { isToday: boolean } }} model  a HudModel in state 'ready'
 * @returns {{ pages: number[][], home: number }} the row indexes of each page in the order of the
 *   day (a day without rows is one empty page), and the index of the opening page of the day.
 *   Every row is on one page, but for one or two passed rows of today above a full home page
 */
export function dayPages(model) {
  const all = model.rows.map((unused, rowIndex) => rowIndex);
  if (!model.day?.isToday) return { pages: all.length ? chunks(all, DAY_LINES) : [[]], home: 0 };
  const passed = all.filter((rowIndex) => model.rows[rowIndex].passed);
  const open = all.filter((rowIndex) => !model.rows[rowIndex].passed);
  const { kept, rest } = nowWindow(passed, open, model.nextIndex);
  const hidden = passed.slice(0, passed.length - kept.length);
  const earlier = hidden.length >= EARLIER_MIN ? chunks(hidden, DAY_LINES) : [];
  const later = chunks(open.slice(rest.length), DAY_LINES);
  const home = [...kept, ...rest].sort((a, b) => a - b);
  return { pages: [...earlier, home, ...later], home: earlier.length };
}

/**
 * Where a page asked for stands in the day of a model.
 * @param {object} model  a HudModel in state 'ready'
 * @param {number|null} [page]  null is the opening page: the home page on the home day, the first
 *   page on any other; below zero is the last page; past the end is the last page too
 * @returns {{ pages: number[][], count: number, at: number, home: boolean, rows: number[] }}
 *   home: the page is Home, the opening page of the home day
 */
export function placeOf(model, page) {
  const { pages, home } = dayPages(model);
  const opening = model.day?.isHome ? home : 0;
  const asked = Number.isInteger(page) ? page : opening;
  const at = asked < 0 ? pages.length - 1 : Math.min(asked, pages.length - 1);
  return { pages, count: pages.length, at, home: Boolean(model.day?.isHome) && at === home, rows: pages[at] };
}
