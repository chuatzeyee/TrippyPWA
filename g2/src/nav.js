// Where the plugin is on the glasses, as a stack of frames, and what an input does there. Pure.
// The root is always the day view of the home date (today on a live trip): { view: 'day', date: null }.
//   day      tap opens the menu. Double tap: on the root the system exit dialog, on another date
//            back to the root. A swipe reads the feed again (so a swipe misread never moves anything).
//   menu     a native list. The item tapped takes the menu's place, so one double tap always lands
//            on a day view. Double tap closes it.
//   stops    list tap opens that stop. days: list tap opens that day. trips: list tap shows that trip.
//   detail   tap turns the page, then opens the next stop of the list, then goes back.
// A fixed screen (not linked, no trip, sync failed, not stored) is not a frame: the plugin shows it
// whenever there is no trip to draw, and says so through `ctx.fixed`.
export const ROOT = Object.freeze({ view: 'day', date: null });
const LIST_VIEWS = new Set(['menu', 'stops', 'days', 'trips']);

export const startStack = () => [ROOT];
export const topOf = (stack) => stack.at(-1);
/** Whether only the list's own tap counts on a view (the firmware moves the focus by itself). */
export const isListView = (view) => LIST_VIEWS.has(view);
/** The date of the day view under the top frame; null is the home date. */
export const shownDate = (stack) => stack.findLast((frame) => frame.view === 'day')?.date ?? null;

const detail = (key) => ({ view: 'detail', key, page: 0 });
const dayStack = (date, homeDate) => (!date || date === homeDate ? [ROOT] : [ROOT, { view: 'day', date }]);
const moved = (stack, effect = null) => ({ stack, effect });
const pop = (stack) => (stack.length > 1 ? stack.slice(0, -1) : stack);
const replaceTop = (stack, frame) => [...stack.slice(0, -1), frame];

function menuPick(stack, id, ctx) {
  if (id === 'next') return ctx.nextKey ? replaceTop(stack, detail(ctx.nextKey)) : stack;
  if (id === 'nextDay') return ctx.nextDate ? dayStack(ctx.nextDate, ctx.homeDate) : stack;
  return LIST_VIEWS.has(id) && id !== 'menu' ? replaceTop(stack, { view: id }) : stack;
}

function tap(stack, input, ctx) {
  const top = topOf(stack);
  const pick = ctx.picks?.[input.index];
  if (top.view === 'day') return moved([...stack, { view: 'menu' }]);
  if (top.view === 'detail') {
    if (top.page < ctx.pages - 1) return moved(replaceTop(stack, { ...top, page: top.page + 1 }));
    return moved(ctx.followKey ? replaceTop(stack, detail(ctx.followKey)) : pop(stack));
  }
  // On a list only the list's own event names the item; any other tap there is not one.
  if (input.source !== 'list' || pick === undefined) return moved(stack);
  if (top.view === 'menu') return moved(menuPick(stack, pick, ctx));
  if (top.view === 'stops') return moved([...stack, detail(pick)]);
  if (top.view === 'days') return moved(dayStack(pick, ctx.homeDate));
  if (top.view === 'trips') return ctx.openable?.includes(pick) ? moved([ROOT], { trip: pick }) : moved(stack);
  return moved(stack);
}

function turn(stack, by, ctx) {
  const top = topOf(stack);
  if (top.view === 'day') return moved(stack, 'refresh');
  if (top.view !== 'detail') return moved(stack);
  const page = top.page + by;
  return moved(page >= 0 && page < ctx.pages ? replaceTop(stack, { ...top, page }) : stack);
}

/**
 * @param {object[]} stack  frames, the root first
 * @param {{ type: 'tap'|'double'|'up'|'down', source: string, index: number }} input  as events.js reads it
 * @param {object} ctx  what is on screen:
 *   fixed (a fixed screen is up), picks (what each list item stands for), pages (of the detail),
 *   homeDate and nextDate (model.day), nextKey (the key of the next row), followKey (the stop after
 *   the one in detail), openable (the ids of the trips that can be shown)
 * @returns {{ stack: object[], effect: null|'exit'|'sync'|'refresh'|{ trip: string } }}
 *   'sync' reads the feed now, 'refresh' at most once a minute; the stack given is never changed
 */
export function navStep(stack, input, ctx) {
  if (ctx.fixed) return moved(stack, input.type === 'tap' ? 'sync' : input.type === 'double' ? 'exit' : null);
  if (input.type === 'tap') return tap(stack, input, ctx);
  if (input.type === 'double') return stack.length > 1 ? moved(pop(stack)) : moved(stack, 'exit');
  if (input.type === 'up' || input.type === 'down') return turn(stack, input.type === 'down' ? 1 : -1, ctx);
  return moved(stack);
}

/**
 * The stack after the model changed: back to the root when there is no trip to draw, when the
 * trip is another one, or when the date of a day view is no other day of the trip any more (the
 * home date moves at midnight); a detail whose row is gone gives way to what is under it.
 * @param {object[]} stack
 * @param {{ ready: boolean, sameTrip: boolean, homeDate: string, start: string, end: string, rowKeys: string[] }} ctx
 */
export function settle(stack, ctx) {
  if (!ctx.ready || !ctx.sameTrip) return startStack();
  const date = shownDate(stack);
  if (date !== null && (date === ctx.homeDate || date < ctx.start || date > ctx.end)) return startStack();
  let kept = stack;
  while (topOf(kept).view === 'detail' && !ctx.rowKeys.includes(topOf(kept).key)) kept = pop(kept);
  return kept;
}
