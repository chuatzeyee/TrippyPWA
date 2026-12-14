// Where the plugin is on the glasses, as a stack of frames, and what an input does there. Pure.
// Four rules the wearer learns, the same on every screen they can apply to:
//   1. Swipe moves through time. Day view: the rest of this day, then the next or previous day.
//      Stop detail: the rest of this stop, then the next or previous stop of the day. Lists (the
//      plugin draws them, see list-focus.js): the focus moves one row, and past the eighth row the
//      next page of eight comes up.
//   2. Tap opens. Day view: the menu. List: the row in focus, which takes the place of the list.
//      Stop detail: forward, the same as swipe down (the way on for taps alone).
//   3. Double tap always lands on a day page: from a menu, list or stop it closes to the day page
//      under it; from any day page that is not Home it goes Home; on Home it asks to exit.
//   4. Ends stop quietly: no wrap, no jump. No gesture writes anything.
// The root is Home, the opening page of the home day (today on a live trip): a day frame with no
// date and no page. Any other day page is { view: 'day', date, page }; a page of -1 asks for the
// last page of that day, and settle writes the real index back. A frame on the home date at the
// home page is the root itself, so Home is one place in the timeline.
// The stack is never deeper than Home, one other day page and one overlay (menu, list or stop).
// A list frame holds its focus and what that row stands for: { view: 'trips', focus: 3, key }. A
// frame without them opens where the screen says (the top; Days on the day on screen), and the
// plugin writes the real row back. When the rows reorder by themselves (a stop passes, a read
// brings another order) the plugin keeps the focus on the same thing, by its key.
// ponytail: a stop opened from Stops takes the place of the list, so a double tap still lands on
// a day page (rule 3), and the footer of the stop names it: Home over Home, Back over another day.
// Keep the list under the stop if the owner wants back to the same row.
// The walking route of a stop is one more overlay: { view: 'route', key, page }. It is reached by the
// tap on a Stop page, and only when the wearer has switched Directions and Location on and the stop
// has a place (ctx.routable); in every other case that tap is Next, as it always was. The route
// frame takes the place of the stop, so a double tap still lands on a day page (rule 3). A tap
// there asks for the route ('ask': the one gesture that sends a position, see route.js) or, with a
// route up, turns to the next page; a swipe turns its pages. Nothing on it asks by itself.
// A fixed screen (not linked, no trip, sync failed, not stored) is not a frame: the plugin shows it
// whenever there is no trip to draw, and says so through `ctx.fixed`.
import { moveFocus } from './list-focus.js';

export const ROOT = Object.freeze({ view: 'day', date: null, page: null });
const LIST_VIEWS = new Set(['menu', 'stops', 'days', 'trips']);

export const startStack = () => [ROOT];
export const topOf = (stack) => stack.at(-1);
/** Whether a view is a list the plugin draws (menu, stops, days, trips). */
export const isListView = (view) => LIST_VIEWS.has(view);
const dayFrame = (stack) => stack.findLast((frame) => frame.view === 'day');
/** The date of the day view under the top frame; null is the home date. */
export const shownDate = (stack) => dayFrame(stack)?.date ?? null;
/** The page of that day view; null is its opening page. */
export const shownPage = (stack) => dayFrame(stack)?.page ?? null;

const detail = (key, page = 0) => ({ view: 'detail', key, page });
const dayStack = (date, page) => [ROOT, { view: 'day', date, page }];
const moved = (stack, effect = null) => ({ stack, effect });
const pop = (stack) => (stack.length > 1 ? stack.slice(0, -1) : stack);
const replaceTop = (stack, frame) => [...stack.slice(0, -1), frame];

function menuPick(stack, id, ctx) {
  if (id === 'home') return startStack();
  if (id === 'next') return ctx.nextKey ? replaceTop(stack, detail(ctx.nextKey)) : stack;
  return LIST_VIEWS.has(id) && id !== 'menu' ? replaceTop(stack, { view: id }) : stack;
}

// A swipe on a day page: the pages of this day first, then the day beside it. A move also asks
// for a quiet read of the feed ('refresh'); an end returns the stack it was given.
function turnDay(stack, by, ctx) {
  const page = ctx.page + by;
  if (page >= 0 && page < ctx.pages) return moved(dayStack(ctx.date, page), 'refresh');
  if (by > 0) return ctx.nextDate ? moved(dayStack(ctx.nextDate, 0), 'refresh') : moved(stack);
  return ctx.prevDate ? moved(dayStack(ctx.prevDate, -1), 'refresh') : moved(stack);
}

// A swipe on a stop: its pages first, then the stop beside it in the order of the day. Never
// another day.
function turnStop(stack, by, ctx) {
  const top = topOf(stack);
  const page = top.page + by;
  if (page >= 0 && page < ctx.pages) return moved(replaceTop(stack, { ...top, page }));
  if (by > 0) return moved(ctx.followKey ? replaceTop(stack, detail(ctx.followKey)) : stack);
  return moved(ctx.prevKey ? replaceTop(stack, detail(ctx.prevKey, -1)) : stack);
}

// What a tap asks for on the route frame, by its state: nothing while it is asking and where there
// is nothing to ask (here, too far, arrived); with a route up the next page; else the route, unless
// a request was made in the last seconds (ctx.route.askable false: the footer offers no tap then).
const NO_ASK = new Set(['asking', 'here', 'far', 'arrived']);
function tapRoute(stack, ctx) {
  const state = ctx.route?.state;
  if (state === 'up') return turnRoute(stack, 1, ctx);
  return moved(stack, state && !NO_ASK.has(state) && ctx.route?.askable !== false ? 'ask' : null);
}

// A swipe on the route frame: its pages, with a route up or off it. Ends stop quietly.
function turnRoute(stack, by, ctx) {
  const top = topOf(stack);
  const at = ctx.route?.page ?? 0;
  // From the first page the way on leads to the Steps page that holds the step being walked.
  const page = at === 0 && by > 0 ? ctx.route?.open ?? 1 : at + by;
  const paged = ctx.route?.state === 'up' || ctx.route?.state === 'off';
  return moved(paged && page >= 0 && page < (ctx.route?.pages ?? 1) ? replaceTop(stack, { ...top, page }) : stack);
}

// A swipe on a list: the focus one row on or back. An end returns the stack it was given.
function turnList(stack, by, ctx) {
  const top = topOf(stack);
  const focus = moveFocus(ctx.focus, by, ctx.picks?.length ?? 0);
  return moved(focus === top.focus ? stack : replaceTop(stack, { ...top, focus, key: ctx.picks?.[focus] }));
}

function turn(stack, by, ctx) {
  const { view } = topOf(stack);
  if (view === 'day') return turnDay(stack, by, ctx);
  if (view === 'detail') return turnStop(stack, by, ctx);
  if (view === 'route') return turnRoute(stack, by, ctx);
  return LIST_VIEWS.has(view) ? turnList(stack, by, ctx) : moved(stack);
}

function tap(stack, ctx) {
  const top = topOf(stack);
  if (top.view === 'day') return moved([...stack, { view: 'menu' }]);
  if (top.view === 'detail') return ctx.routable ? moved(replaceTop(stack, { view: 'route', key: top.key, page: 0 })) : turnStop(stack, 1, ctx);
  if (top.view === 'route') return tapRoute(stack, ctx);
  // On a list the tap opens the row in focus, whatever container or system event reports it (the
  // firmware has no list here, so the event names no item).
  const pick = ctx.picks?.[ctx.focus ?? 0];
  if (pick === undefined) return moved(stack);
  if (top.view === 'menu') return moved(menuPick(stack, pick, ctx));
  if (top.view === 'stops') return moved(replaceTop(stack, detail(pick)));
  if (top.view === 'days') return moved(pick === ctx.homeDate ? startStack() : dayStack(pick, 0));
  if (top.view === 'trips') return ctx.openable?.includes(pick) ? moved(startStack(), { trip: pick }) : moved(stack);
  return moved(stack);
}

/**
 * @param {object[]} stack  frames, the root first
 * @param {{ type: 'tap'|'double'|'up'|'down', source: string, index: number }} input  as events.js reads it
 * @param {object} ctx  what is on screen:
 *   fixed (a fixed screen is up), picks (what each row of a list stands for), focus (the row of
 *   the list in focus), pages and page (of the
 *   day view or the detail on screen), date (of the day on screen), homeDate, nextDate and prevDate
 *   (model.day), nextKey (the key of the next row), followKey and prevKey (the stops after and
 *   before the one in detail), openable (the ids of the trips that can be shown), routable (the
 *   stop in detail may be routed to: Directions and Location on and the stop has a place), route
 *   ({ state, pages, page, open } of the route frame on screen; open: the Steps page that holds
 *   the step being walked)
 * @returns {{ stack: object[], effect: null|'exit'|'sync'|'refresh'|'ask'|{ trip: string } }}
 *   'sync' reads the feed now, 'refresh' at most once a minute and after the page is drawn; the
 *   stack given is never changed, and an input that does nothing returns that same stack
 */
export function navStep(stack, input, ctx) {
  if (ctx.fixed) return moved(stack, input.type === 'tap' ? 'sync' : input.type === 'double' ? 'exit' : null);
  if (input.type === 'tap') return tap(stack, ctx);
  if (input.type === 'double') return stack.length > 1 ? moved(pop(stack)) : moved(stack, 'exit');
  if (input.type === 'up' || input.type === 'down') return turn(stack, input.type === 'down' ? 1 : -1, ctx);
  return moved(stack);
}

// The day frame with its real page: the last page for one below zero or past the end. A frame on
// the home date at the home page is left out (the root under it is that page).
function placed(stack, ctx) {
  const at = stack.findLastIndex((frame) => frame.view === 'day');
  const frame = stack[at];
  if (frame === ROOT || at < 0) return stack;
  const last = Math.max(1, ctx.pages ?? 1) - 1;
  const page = Number.isInteger(frame.page) && frame.page >= 0 ? Math.min(frame.page, last) : frame.page === -1 ? last : 0;
  if (frame.date === ctx.homeDate && page === ctx.homePage) return stack.filter((unused, i) => i !== at);
  return page === frame.page ? stack : stack.map((entry, i) => (i === at ? { ...frame, page } : entry));
}

/**
 * The stack after the model changed: back to the root when there is no trip to draw, when the
 * trip is another one, or when the date of a day view is no day of the trip; the page of a day
 * view is made real (see the top of this file); a detail whose row is gone gives way to what is
 * under it, and so does a route frame whose stop is gone or may no longer be routed to (a switch
 * went off, the stop lost its place). A stack with nothing to change is returned as it was given.
 * @param {object[]} stack
 * @param {{ ready: boolean, sameTrip: boolean, homeDate: string, start: string, end: string, rowKeys: string[], pages: number, homePage: number, routeKeys?: string[] }} ctx
 *   pages: the pages of the day the stack shows; homePage: the index of Home among them, -1 when
 *   that day is not the home day; routeKeys: the rows that may be routed to (none with Directions off)
 */
export function settle(stack, ctx) {
  if (!ctx.ready || !ctx.sameTrip) return startStack();
  const date = shownDate(stack);
  if (date !== null && (date < ctx.start || date > ctx.end)) return startStack();
  let kept = placed(stack, ctx);
  while (topOf(kept).view === 'detail' && !ctx.rowKeys.includes(topOf(kept).key)) kept = pop(kept);
  if (topOf(kept).view === 'route' && !(ctx.rowKeys.includes(topOf(kept).key) && ctx.routeKeys?.includes(topOf(kept).key))) kept = pop(kept);
  return kept;
}
