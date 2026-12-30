// Where the plugin is on the glasses, as a stack of frames, and what an input does there. Pure.
// Four rules the wearer learns, the same on every screen they can apply to:
//   1. Swipe moves through time. Day view: the rest of this day, then the next or previous day.
//      Stop detail: the rest of this stop, then the next or previous stop of the day. Lists (the
//      plugin draws them, see list-focus.js): the focus moves one row, and past the eighth row the
//      next page of eight comes up. Select mode: the selection, one row a swipe; never the day.
//   2. Tap opens. Day view: select mode, on the next stop or the first row of the page; a second
//      tap opens the selected stop. After the last row of the day stands the Menu, and a long
//      press on a day page, selecting or not, opens it at once. List: the row in focus, which
//      takes the place of the list. Stop detail: forward, the same as swipe down; on a stop with
//      planned ways there, its Options (below).
//   3. Double tap goes back: from select mode, a menu, list or stop it closes to the day page under
//      it; from the ways to a stop one step, to the list and then to the stop; from any day page
//      that is not Home it goes Home; on Home, and on the Menu a launch opens on, it asks to exit.
//   4. Ends stop quietly: no wrap, no jump. No gesture writes anything.
// The root is Home, the opening page of the home day (today on a live trip): a day frame with no
// date and no page. Any other day page is { view: 'day', date, page }; a page of -1 asks for the
// last page of that day, and settle writes the real index back. A frame on the home date at the
// home page is the root itself, so Home is one place in the timeline.
// The stack is never deeper than Home, one other day page and one overlay (select, menu, list,
// stop or route), and over a stop its Options and one of them.
// The planned ways to a stop (hud-options.js) are trip data and need no switch. A stop with two or
// more opens { view: 'options', stop, focus } over itself, a list like any other (its key is the
// number of the way in focus), and so does a stop with one way whose own pages would not lead to
// the journey by public transport (ctx.here, below: the list is then From here and that way); the
// tap there, or the tap on any other stop with one way only, opens that
// way: { view: 'route', key, opt, page } when it may be routed to (ctx.routeOpts: Directions and
// Location on, and the way is a walk to a stop with a place that is not itself a journey), else
// { view: 'option', key, opt }, its facts, where no gesture but the double tap does anything.
// These frames are pushed, so each double tap goes back one. A stop with no way keeps the tap it
// had (the next paragraph).
// A public way that names where it is boarded (ctx.startOpts; never a ride, which has no start)
// opens { view: 'start', stop, opt } instead, with the effect 'find' (start.js) when the plan says where to look (ctx.findOpts; else the tap on that page finds): a short list of
// the ways to reach that start, a list like any other (its key is the way in focus). Its picks are those ways; the tap on walk or drive pushes
// { view: 'route', key, opt, way } with the effect 'ask', on transit the journey to the stop itself (below),
// and on a start that was not found it finds again with the effect 'seek'
// (the find by the tap on the page, the only one that may look round the wearer).
// The journey by public transport to a stop is { view: 'transit', key, step, over, page }: with a
// journey up, `over` says the Journey page stands over the step (it does when the answer lands),
// the tap goes from one to the other, and the swipe turns the pages of the Journey rows or walks
// the steps; before that the tap asks (the effect 'transit', the one gesture that sends a position
// for it, see transit.js). It is reached three ways, each only with Directions and Location on:
// the first row of the Options of a stop that has a place (the pick 'here'; the frame carries
// `list` and is pushed, so a double tap goes back to the list; a stop with one planned way has
// that list too, also when the way opens a Start page: a start not found offers no Transit), Transit on a
// Start page (pushed, with `opt`), and the tap on a stop with a place and no planned way that lies beyond a sane walk
// (ctx.transitable; the frame takes the place of the stop, as its route would).
// A stop at a theme park (ctx.park) always has the list, its first row Rides (the pick 'rides'), also
// with no planned way: then the walk its tap led to before stands in the list (the pick 'walk', a
// route frame pushed with `list`). Rides opens { view: 'rides', stop, focus, key } in place of the
// list, so a double tap there lands on the stop: a list of the rides of the park, its key the ride
// in focus. The tap on a ride pushes its route, { view: 'route', key, ride, page } (ctx.rides.routed:
// both switches on), which asks on its own tap as any route does; with a switch off it pushes
// { view: 'ride', stop, ride }, its facts. A double tap there goes back to the rides. On a Rides
// page with no list the tap asks for the rides again (the effect 'rides': it sends no position).
// Select mode is { view: 'select', key }: the key of the selected row, or MENU_KEY for the Menu
// row (select-rows.js says which rows there are, in ctx.picks). A day of no rows has nothing to
// select: the tap opens the Menu there.
// ponytail: a stop or the Menu opened from select mode takes the place of the select frame, so a
// double tap lands on the plain day page (rule 3) and the footer of the stop names it: Home over
// Home, Back over another day. To look at several stops the wearer swipes on the Stop page. Keep
// the select frame under the stop if the owner wants back to the same row.
// A list frame holds its focus and what that row stands for: { view: 'trips', focus: 3, key }. A
// frame without them opens where the screen says (the top; Days on the day on screen), and the
// plugin writes the real row back. When the rows reorder by themselves (a read brings another
// order) the plugin keeps the focus on the same thing, by its key.
// The walking route of a stop is one more overlay: { view: 'route', key, page }. It is reached by the
// tap on a Stop page, and only when the wearer has switched Directions and Location on and the stop
// has a place (ctx.routable); in every other case that tap is Next, as it always was. The route
// frame takes the place of the stop, so a double tap still lands on a day page (rule 3). A tap
// there asks for the route ('ask': the one gesture that sends a position, see route.js) or, with a
// route up, turns to the next page; a swipe turns its pages. Nothing on it asks by itself.
// A launch opens on the Menu over Home (launchStack): that Menu frame carries `launch`, so it lists
// Home first with the focus on it, and one tap opens the day page. Every other way to the root
// (a trip chosen, a link, the Home item, a reset) is Home itself, as startStack gives it.
// A fixed screen (not linked, no trip, sync failed, not stored) is not a frame: the plugin shows it
// whenever there is no trip to draw, and says so through `ctx.fixed`.
import { moveFocus } from './list-focus.js';
import { MENU_KEY } from './select-rows.js';

export const ROOT = Object.freeze({ view: 'day', date: null, page: null });
const LIST_VIEWS = new Set(['menu', 'days', 'trips', 'options', 'start', 'rides']);
const MENU = Object.freeze({ view: 'menu' });

export const startStack = () => [ROOT];
/** The stack of a launch: the Menu standing over Home, its Home item listed and in focus. */
export const launchStack = () => [ROOT, { view: 'menu', launch: true }];
export const topOf = (stack) => stack.at(-1);
/** Whether a view is a list the plugin draws (menu, days, trips, the ways to a stop). */
export const isListView = (view) => LIST_VIEWS.has(view);
const dayFrame = (stack) => stack.findLast((frame) => frame.view === 'day');
/** The date of the day view under the top frame; null is the home date. */
export const shownDate = (stack) => dayFrame(stack)?.date ?? null;
/** The page of that day view; null is its opening page. */
export const shownPage = (stack) => dayFrame(stack)?.page ?? null;

const detail = (key, page = 0) => ({ view: 'detail', key, page });
const journey = (key, more = {}) => ({ view: 'transit', key, step: 0, over: true, page: 0, ...more });
const dayStack = (date, page) => [ROOT, { view: 'day', date, page }];
const moved = (stack, effect = null) => ({ stack, effect });
const pop = (stack) => (stack.length > 1 ? stack.slice(0, -1) : stack);
const replaceTop = (stack, frame) => [...stack.slice(0, -1), frame];

function menuPick(stack, id) {
  if (id === 'home') return startStack();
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

// One way to a stop, opened: where it starts when it names that, its route page when it may be
// routed to, else its facts.
function openWay(stack, key, opt, ctx) {
  // The find goes with the opening tap only where it sends no position (ctx.findOpts).
  if (ctx.startOpts?.includes(opt)) return moved([...stack, { view: 'start', stop: key, opt }], ctx.findOpts?.includes(opt) ? 'find' : null);
  return moved([...stack, ctx.routeOpts?.includes(opt) ? { view: 'route', key, opt, page: 0 } : { view: 'option', key, opt }]);
}

// A tap on the Start page: the way in focus (a route by walk or drive is asked for at once, transit
// opens the journey to the stop, which asks on its own tap), or the find again where the page offers that.
function tapStart(stack, ctx) {
  const top = topOf(stack);
  const pick = ctx.picks?.[ctx.focus ?? 0];
  // 'seek': the find by the tap on the page itself, which may look round the wearer (start.js).
  if (pick === 'find') return moved(stack, 'seek');
  if (pick === 'transit') return moved([...stack, journey(top.stop, { opt: top.opt })]);
  return pick === 'walk' || pick === 'drive' ? moved([...stack, { view: 'route', key: top.stop, opt: top.opt, way: pick, page: 0 }], 'ask') : moved(stack);
}

/**
 * Whether the tap on a stop opens the list of its ways: with two or more always; with one when the
 * list has From here to offer (ctx.here). Else the one way opens at once, and no page would lead to Transit.
 * A stop at a theme park always has the list: its first row is Rides.
 * @param {{ options?: number, here?: boolean, startOpts?: number[], park?: boolean }} ctx
 */
export const listsWays = (ctx) => ctx.park === true || ctx.options > 1 || (ctx.options === 1 && ctx.here === true);

// A tap on a stop: its ways when the plan has any (the list, or the one way at once: listsWays);
// else the direct walk when that may be asked for, the journey by public transport when the stop
// lies beyond a walk, else forward.
function tapStop(stack, ctx) {
  const top = topOf(stack);
  if (listsWays(ctx)) return moved([...stack, { view: 'options', stop: top.key }]);
  if (ctx.options === 1) return openWay(stack, top.key, 0, ctx);
  if (ctx.routable) return moved(replaceTop(stack, { view: 'route', key: top.key, page: 0 }));
  return ctx.transitable ? moved(replaceTop(stack, journey(top.key))) : turnStop(stack, 1, ctx);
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

// A tap on the transit frame: with a journey up, from the Journey page to the step and back; else
// the journey is asked for, by the rule of tapRoute.
function tapTransit(stack, ctx) {
  const top = topOf(stack);
  const state = ctx.transit?.state;
  if (state === 'up') return moved(replaceTop(stack, { ...top, over: top.over === false }));
  return moved(stack, state && !NO_ASK.has(state) && ctx.transit?.askable !== false ? 'transit' : null);
}

// A tap on the rows of a stop's list that are no way of the plan: the rides of its park, which take
// the place of the list; the journey from here; the straight walk of a park stop with no planned way.
function tapLead(stack, pick) {
  const { stop } = topOf(stack);
  if (pick === 'rides') return moved(replaceTop(stack, { view: 'rides', stop }));
  return moved([...stack, pick === 'here' ? journey(stop, { list: true }) : { view: 'route', key: stop, page: 0, list: true }]);
}

// A tap on the Rides page: the ride in focus, as its route when both switches are on (which sends
// nothing until its own tap), else as its facts. With no list the rides are asked for again.
function tapRides(stack, ctx) {
  const top = topOf(stack);
  const ride = ctx.picks?.[ctx.focus ?? 0];
  if (ride === undefined) return moved(stack, ctx.rides?.askable === true ? 'rides' : null);
  return moved([...stack, ctx.rides?.routed === true ? { view: 'route', key: top.stop, ride, page: 0 } : { view: 'ride', stop: top.stop, ride }]);
}

// A swipe on the transit frame, with a journey up: the pages of the Journey rows, or the steps one
// by one. Ends stop quietly.
function turnTransit(stack, by, ctx) {
  const top = topOf(stack);
  if (ctx.transit?.state !== 'up') return moved(stack);
  const [name, count] = top.over === false ? ['step', ctx.transit.steps ?? 1] : ['page', ctx.transit.pages ?? 1];
  const at = (top[name] ?? 0) + by;
  return moved(at >= 0 && at < count ? replaceTop(stack, { ...top, [name]: at }) : stack);
}

// A swipe on a list: the focus one row on or back. An end returns the stack it was given.
function turnList(stack, by, ctx) {
  const top = topOf(stack);
  const focus = moveFocus(ctx.focus, by, ctx.picks?.length ?? 0);
  return moved(focus === top.focus ? stack : replaceTop(stack, { ...top, focus, key: ctx.picks?.[focus] }));
}

// A swipe in select mode: the selection one row on or back among the rows the day shows, the Menu
// after the last. Never another day and never a read of the feed; an end returns the stack given.
function turnSelect(stack, by, ctx) {
  const top = topOf(stack);
  const picks = ctx.picks ?? [];
  const at = picks.indexOf(top.key);
  const key = picks[Math.min(Math.max(at + by, 0), picks.length - 1)];
  return moved(at < 0 || key === undefined || key === top.key ? stack : replaceTop(stack, { ...top, key }));
}

function turn(stack, by, ctx) {
  const { view } = topOf(stack);
  if (view === 'day') return turnDay(stack, by, ctx);
  if (view === 'select') return turnSelect(stack, by, ctx);
  if (view === 'detail') return turnStop(stack, by, ctx);
  if (view === 'route') return turnRoute(stack, by, ctx);
  if (view === 'transit') return turnTransit(stack, by, ctx);
  return LIST_VIEWS.has(view) ? turnList(stack, by, ctx) : moved(stack);
}

function tap(stack, ctx) {
  const top = topOf(stack);
  // A day page: select mode on the row the screen says, or the Menu on a day with nothing to select.
  if (top.view === 'day') return moved([...stack, ctx.selectStart && ctx.selectStart !== MENU_KEY ? { view: 'select', key: ctx.selectStart } : MENU]);
  if (top.view === 'select') return moved(replaceTop(stack, top.key === MENU_KEY ? MENU : detail(top.key)));
  if (top.view === 'detail') return tapStop(stack, ctx);
  if (top.view === 'route') return tapRoute(stack, ctx);
  if (top.view === 'transit') return tapTransit(stack, ctx);
  if (top.view === 'start') return tapStart(stack, ctx);
  if (top.view === 'rides') return tapRides(stack, ctx);
  // On a list the tap opens the row in focus, whatever container or system event reports it (the
  // firmware has no list here, so the event names no item).
  const pick = ctx.picks?.[ctx.focus ?? 0];
  if (pick === undefined) return moved(stack);
  if (top.view === 'menu') return pick === 'tutorial' ? moved(stack, 'tutorial') : moved(menuPick(stack, pick));
  if (top.view === 'options') return typeof pick === 'string' ? tapLead(stack, pick) : openWay(stack, top.stop, pick, ctx);
  if (top.view === 'days') return moved(pick === ctx.homeDate ? startStack() : dayStack(pick, 0));
  if (top.view === 'trips') return ctx.openable?.includes(pick) ? moved(startStack(), { trip: pick }) : moved(stack);
  return moved(stack);
}

// A long press: the Menu, from a day page and from select mode (whose place it takes). The press
// counts once, when it is reported, not when it is let go (gate.js folds what comes with it).
function hold(stack) {
  const { view } = topOf(stack);
  if (view === 'day') return moved([...stack, MENU]);
  return moved(view === 'select' ? replaceTop(stack, MENU) : stack);
}

/**
 * @param {object[]} stack  frames, the root first
 * @param {{ type: 'tap'|'double'|'up'|'down'|'hold', source: string, index: number }} input  as events.js reads it
 * @param {object} ctx  what is on screen:
 *   fixed (a fixed screen is up), picks (what each row of a list stands for; in select mode the
 *   keys the selection walks), focus (the row of the list in focus), selectStart (the key a tap on
 *   the day page selects; MENU_KEY on a day of no rows), pages and page (of the
 *   day view or the detail on screen), date (of the day on screen), homeDate, nextDate and prevDate
 *   (model.day), followKey and prevKey (the stops after and
 *   before the one in detail), openable (the ids of the trips that can be shown), routable (the
 *   stop in detail may be routed to: Directions and Location on and the stop has a place), options
 *   (how many planned ways the stop in detail has), here (its list of ways has the row From here)
 *   and routeOpts (which of them may be routed to), route
 *   ({ state, pages, page, open } of the route frame on screen; open: the Steps page that holds
 *   the step being walked), transitable (the tap on the stop in detail opens its journey by public
 *   transport) and transit ({ state, steps, pages, askable } of the transit frame on screen)
 *   park (the stop in detail is at a theme park: its list has the row Rides) and rides ({ askable,
 *   routed } of the Rides page on screen: a tap asks again; a ride opens its route)
 * @returns {{ stack: object[], effect: null|'exit'|'sync'|'refresh'|'ask'|'transit'|'find'|'seek'|'rides'|'tutorial'|{ trip: string } }}
 *   'sync' reads the feed now, 'refresh' at most once a minute and after the page is drawn; the
 *   stack given is never changed, and an input that does nothing returns that same stack
 */
export function navStep(stack, input, ctx) {
  if (ctx.fixed) return moved(stack, input.type === 'tap' ? 'sync' : input.type === 'double' ? 'exit' : null);
  if (input.type === 'tap') return tap(stack, ctx);
  // The Menu of a launch is the first page the wearer sees: a double tap there asks to exit, as on Home (Even Hub review, 1.0.1).
  if (input.type === 'double') return stack.length > 1 && topOf(stack).launch !== true ? moved(pop(stack)) : moved(stack, 'exit');
  if (input.type === 'up' || input.type === 'down') return turn(stack, input.type === 'down' ? 1 : -1, ctx);
  return input.type === 'hold' ? hold(stack) : moved(stack);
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

// The frames of the ways to a stop, and whether one has lost what it stood on.
const isWay = (frame) => frame.view === 'options' || frame.view === 'option' || frame.view === 'start' || (frame.view === 'route' && frame.opt !== undefined);
function wayGone(frame, ctx) {
  const key = frame.stop ?? frame.key;
  const count = ctx.rowKeys.includes(key) ? ctx.optionCounts?.[key] ?? 0 : 0;
  // The list of one way stands on its row From here (transitGone says when that is gone); the list of a park stop on its row Rides.
  if (frame.view === 'options') return count < 2 && !(count === 1 && ctx.transitKeys?.includes(key)) && !(ctx.rowKeys.includes(key) && ctx.parkKeys?.includes(key));
  if (frame.opt >= count) return true;
  // What stands on a start goes with it; a route to one also when a switch went off (ctx.wayOn).
  const onStart = frame.view === 'start' || frame.way !== undefined;
  if (onStart) return !ctx.startOpts?.[key]?.includes(frame.opt) || (frame.view === 'route' && ctx.wayOn !== true);
  return frame.view === 'route' && !ctx.routeOpts?.[key]?.includes(frame.opt);
}

// Whether a transit frame has lost what it stood on: the stop, its place or a switch (ctx.transitKeys),
// the list it was picked from, or the start it was opened from.
function transitGone(frame, ctx) {
  if (!ctx.rowKeys.includes(frame.key) || !ctx.transitKeys?.includes(frame.key)) return true;
  if (frame.list === true) return (ctx.optionCounts?.[frame.key] ?? 0) < 1 && !ctx.parkKeys?.includes(frame.key);
  return frame.opt !== undefined && !ctx.startOpts?.[frame.key]?.includes(frame.opt);
}

// The frames that stand on the rides of a park stop (the list, a ride as facts, the route to a ride),
// and whether one has lost what it stood on: the stop, a ride that is no longer held, or the
// switches (a route needs both on; the facts of a ride stand only while one is off).
const isRide = (frame) => frame.view === 'rides' || frame.view === 'ride' || frame.ride !== undefined;
function rideGone(frame, ctx) {
  const key = frame.stop ?? frame.key;
  if (!ctx.rowKeys.includes(key) || !ctx.parkKeys?.includes(key)) return true;
  return frame.view !== 'rides' && (!ctx.rideIds?.[key]?.includes(frame.ride) || (frame.view === 'route') !== (ctx.wayOn === true));
}

/**
 * The stack after the model changed: back to the root when there is no trip to draw, when the
 * trip is another one, or when the date of a day view is no day of the trip; the page of a day
 * view is made real (see the top of this file); a detail or a selection whose row is gone gives
 * way to what is under it (a selection on the Menu row stays), and so does a route frame whose stop is gone or may no longer be routed to (a switch
 * went off, the stop lost its place); the ways to a stop give way when the stop or the way is
 * gone, and a route to one when it may no longer be routed to. A stack with nothing to change is
 * returned as it was given.
 * @param {object[]} stack
 * @param {{ ready: boolean, sameTrip: boolean, homeDate: string, start: string, end: string, rowKeys: string[], pages: number, homePage: number, routeKeys?: string[] }} ctx
 *   pages: the pages of the day the stack shows; homePage: the index of Home among them, -1 when
 *   that day is not the home day; routeKeys: the rows that may be routed to (none with Directions off);
 *   optionCounts and routeOpts, by row key: how many ways a stop has and which may be routed to;
 *   startOpts, by row key: the ways that name where they start; wayOn: Location and Directions are on;
 *   transitKeys: the rows a journey by public transport may be asked for (none with a switch off);
 *   lostStarts: "key|opt" of the ways whose start was looked for and not found, of stops with a place;
 *   parkKeys: the rows at a theme park; rideIds, by row key: the rides held for one
 */
export function settle(stack, ctx) {
  if (!ctx.ready || !ctx.sameTrip) return startStack();
  const date = shownDate(stack);
  if (date !== null && (date < ctx.start || date > ctx.end)) return startStack();
  let kept = placed(stack, ctx);
  while ((isWay(topOf(kept)) && wayGone(topOf(kept), ctx)) || (topOf(kept).view === 'transit' && transitGone(topOf(kept), ctx)) || (isRide(topOf(kept)) && rideGone(topOf(kept), ctx))) kept = pop(kept);
  // A start no one finds, of a stop with a place: the journey to the stop stands in place of a page that says Not found.
  if (topOf(kept).view === 'start' && ctx.transitKeys?.includes(topOf(kept).stop) && ctx.lostStarts?.includes(`${topOf(kept).stop}|${topOf(kept).opt}`)) kept = replaceTop(kept, journey(topOf(kept).stop, { opt: topOf(kept).opt }));
  while (topOf(kept).view === 'detail' && !ctx.rowKeys.includes(topOf(kept).key)) kept = pop(kept);
  if (topOf(kept).view === 'select' && topOf(kept).key !== MENU_KEY && !ctx.rowKeys.includes(topOf(kept).key)) kept = pop(kept);
  if (topOf(kept).view === 'route' && topOf(kept).opt === undefined && topOf(kept).ride === undefined && !(ctx.rowKeys.includes(topOf(kept).key) && ctx.routeKeys?.includes(topOf(kept).key))) kept = pop(kept);
  return kept;
}
