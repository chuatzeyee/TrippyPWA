import { describe, it, expect } from 'vitest';
import { ROOT, startStack, launchStack, topOf, shownDate, shownPage, isListView, navStep, settle } from './nav.js';

const TAP = { type: 'tap', source: 'sys', index: 0 };
const DOUBLE = { type: 'double', source: 'sys', index: 0 };
const DOWN = { type: 'down', source: 'text', index: 0 };
const UP = { type: 'up', source: 'text', index: 0 };
const HOLD = { type: 'hold', source: 'sys', index: 0 };
// A tap with the focus of the list on a row: the row is what the plugin says is in focus (ctx.focus).
const rowTap = (index) => ({ ...TAP, row: index });
const HOME_MENU = ['days', 'trips'];
const OTHER_MENU = ['home', 'days', 'trips'];
// The keys a selection walks on an invented day of three rows: the rows, then the Menu.
const ORDER = ['stop:b3', 'stop:b4', 'stop:b5', 'menu'];
const select = (key) => ({ view: 'select', key });
const HOME = '2027-03-11';
const CTX = Object.freeze({
  fixed: false, picks: [], pages: 1, page: 0, date: HOME, homeDate: HOME, nextDate: '2027-03-12', prevDate: '2027-03-10',
  selectStart: 'stop:b3', followKey: '', prevKey: '', openable: [],
});
const step = (stack, input, over = {}) => navStep(stack, input, { ...CTX, ...over, ...(input.row === undefined ? {} : { focus: input.row }) });
const day = (date, page = 0) => ({ view: 'day', date, page });
const stop = (key, page = 0) => ({ view: 'detail', key, page });

// A trip of three invented days: a first day of two pages, the home day of three (Home is its
// second page) and a last day of one page. `at` is what the plugin knows of the day on screen;
// `land` is the settle the plugin runs after every step, with the day the stack then shows.
const WORLD = Object.freeze({
  '2027-03-10': { pages: 2, prevDate: '', nextDate: HOME },
  [HOME]: { pages: 3, prevDate: '2027-03-10', nextDate: '2027-03-12' },
  '2027-03-12': { pages: 1, prevDate: HOME, nextDate: '' },
});
const HOME_PAGE = 1;
const SETTLE = Object.freeze({ ready: true, sameTrip: true, homeDate: HOME, start: '2027-03-10', end: '2027-03-12', rowKeys: [] });
function land(stack) {
  const date = shownDate(stack) ?? HOME;
  return settle(stack, { ...SETTLE, pages: WORLD[date].pages, homePage: date === HOME ? HOME_PAGE : -1 });
}
function at(stack) {
  const date = shownDate(stack) ?? HOME;
  return { ...CTX, date, pages: WORLD[date].pages, page: shownPage(stack) ?? HOME_PAGE, prevDate: WORLD[date].prevDate, nextDate: WORLD[date].nextDate };
}
const swipe = (stack, input) => { const result = navStep(stack, input, at(stack)); return { stack: land(result.stack), effect: result.effect }; };
// Every position of the world, in the order of time.
const TIMELINE = [[ROOT, day('2027-03-10', 0)], [ROOT, day('2027-03-10', 1)], [ROOT, day(HOME, 0)], [ROOT], [ROOT, day(HOME, 2)], [ROOT, day('2027-03-12', 0)]];

describe('the day view', () => {
  it('starts on the root: Home, the opening page of the home day', () => {
    expect(startStack()).toEqual([ROOT]);
    expect(ROOT).toEqual({ view: 'day', date: null, page: null });
    expect(shownDate(startStack())).toBe(null);
    expect(shownPage(startStack())).toBe(null);
    expect(shownPage([ROOT, day('2027-03-13', 2), { view: 'menu' }])).toBe(2);
  });

  it('a launch is the Menu over Home, marked so it lists Home; its Home item leaves Home, and a double tap asks to exit (it is the first page)', () => {
    expect(launchStack()).toEqual([ROOT, { view: 'menu', launch: true }]);
    expect(shownDate(launchStack())).toBe(null);
    expect(navStep(launchStack(), { type: 'double' }, {})).toEqual({ stack: launchStack(), effect: 'exit' });
    const ctx = { picks: ['home', 'days', 'trips'], focus: 0 };
    expect(navStep(launchStack(), { type: 'tap' }, ctx)).toEqual({ stack: [ROOT], effect: null });
    expect(navStep(launchStack(), { type: 'tap' }, { ...ctx, focus: 1 }).stack).toEqual([ROOT, { view: 'days' }]);
    // A move of the focus keeps the mark, so the three items stay.
    expect(topOf(navStep(launchStack(), { type: 'down' }, ctx).stack)).toEqual({ view: 'menu', launch: true, focus: 1, key: 'days' });
  });

  it('tap enters select mode from any day page, on the row the screen says', () => {
    expect(step([ROOT], TAP)).toEqual({ stack: [ROOT, select('stop:b3')], effect: null });
    expect(step([ROOT, day('2027-03-13')], TAP, { selectStart: 'stop:d1' }).stack).toEqual([ROOT, day('2027-03-13'), select('stop:d1')]);
  });

  it('on a day of no rows there is nothing to select: the tap opens the menu', () => {
    expect(step([ROOT], TAP, { selectStart: 'menu' })).toEqual({ stack: [ROOT, { view: 'menu' }], effect: null });
    expect(step([ROOT, day('2027-03-13')], TAP, { selectStart: '' }).stack).toEqual([ROOT, day('2027-03-13'), { view: 'menu' }]);
  });

  it('double tap on Home asks for the exit dialog and moves nothing', () => {
    expect(step([ROOT], DOUBLE)).toEqual({ stack: [ROOT], effect: 'exit' });
  });

  it('double tap on any other day page is Home in one action', () => {
    expect(step([ROOT, day('2027-03-13', 1)], DOUBLE)).toEqual({ stack: [ROOT], effect: null });
    expect(step([ROOT, day(HOME, 0)], DOUBLE)).toEqual({ stack: [ROOT], effect: null });
  });
});

describe('swipes on the day view', () => {
  it('down with a later page turns the page', () => {
    expect(step([ROOT], DOWN, { pages: 3, page: 1 })).toEqual({ stack: [ROOT, day(HOME, 2)], effect: 'refresh' });
    expect(step([ROOT, day('2027-03-13', 0)], DOWN, { date: '2027-03-13', pages: 2 }).stack).toEqual([ROOT, day('2027-03-13', 1)]);
  });

  it('down on the last page opens the next day at its first page', () => {
    expect(step([ROOT], DOWN)).toEqual({ stack: [ROOT, day('2027-03-12', 0)], effect: 'refresh' });
    expect(step([ROOT, day('2027-03-12', 1)], DOWN, { date: '2027-03-12', pages: 2, page: 1, nextDate: '2027-03-13' }).stack).toEqual([ROOT, day('2027-03-13', 0)]);
  });

  it('down on the last page of the last day stays put: the same stack and nothing to do', () => {
    const last = [ROOT, day('2027-03-14', 1)];
    const result = step(last, DOWN, { date: '2027-03-14', pages: 2, page: 1, nextDate: '' });
    expect(result.stack).toBe(last);
    expect(result.effect).toBe(null);
  });

  it('up on a later page turns back; up on the first page opens the previous day at its last page', () => {
    expect(step([ROOT, day('2027-03-13', 1)], UP, { date: '2027-03-13', pages: 2, page: 1 }).stack).toEqual([ROOT, day('2027-03-13', 0)]);
    expect(step([ROOT], UP)).toEqual({ stack: [ROOT, day('2027-03-10', -1)], effect: 'refresh' });
  });

  it('up on the first page of the first day stays put', () => {
    const first = [ROOT, day('2027-03-10', 0)];
    const result = step(first, UP, { date: '2027-03-10', prevDate: '' });
    expect(result.stack).toBe(first);
    expect(result.effect).toBe(null);
  });

  it('a swipe never exits, never reads the feed at once and never shows another trip', () => {
    for (const from of TIMELINE) {
      for (const input of [UP, DOWN]) expect([null, 'refresh']).toContain(swipe(from, input).effect);
    }
  });

  it('down then up from every position returns to it, and up then down too', () => {
    for (const [i, from] of TIMELINE.entries()) {
      if (i < TIMELINE.length - 1) expect([i, swipe(swipe(from, DOWN).stack, UP).stack]).toEqual([i, from]);
      if (i > 0) expect([i, swipe(swipe(from, UP).stack, DOWN).stack]).toEqual([i, from]);
    }
  });

  it('walks the whole timeline one page a swipe, with Home as one place in it, and stops at both ends', () => {
    let stack = TIMELINE[0];
    const seen = [stack];
    for (let i = 0; i < 7; i += 1) { stack = swipe(stack, DOWN).stack; seen.push(stack); }
    expect(seen).toEqual([...TIMELINE, TIMELINE.at(-1), TIMELINE.at(-1)]);
    for (let i = 0; i < 7; i += 1) stack = swipe(stack, UP).stack;
    expect(stack).toEqual(TIMELINE[0]);
  });

  it('on a list a swipe moves the focus one row and stops quietly at both ends', () => {
    const PICKS = ['one', 'two', 'three', 'four'];
    for (const view of ['menu', 'days', 'trips']) {
      const under = [ROOT, day('2027-03-12')];
      const stack = [...under, { view, focus: 1 }];
      expect(step(stack, DOWN, { picks: PICKS, focus: 1 })).toEqual({ stack: [...under, { view, focus: 2, key: PICKS[2] }], effect: null });
      expect(step(stack, UP, { picks: PICKS, focus: 1 })).toEqual({ stack: [...under, { view, focus: 0, key: PICKS[0] }], effect: null });
      const top = [...under, { view, focus: 0 }];
      expect(step(top, UP, { picks: PICKS, focus: 0 }).stack).toBe(top);
      const end = [...under, { view, focus: 3 }];
      expect(step(end, DOWN, { picks: PICKS, focus: 3 }).stack).toBe(end);
    }
  });

  it('walks a list of seventeen rows down and back, a row a swipe, with no wrap', () => {
    const picks = Array.from({ length: 17 }, (unused, i) => `trip-${i}`);
    let stack = [ROOT, { view: 'trips' }];
    const seen = [];
    for (let i = 0; i < 19; i += 1) { stack = step(stack, DOWN, { picks, focus: topOf(stack).focus ?? 0 }).stack; seen.push(topOf(stack).focus); }
    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 16, 16, 16]);
    for (let i = 0; i < 20; i += 1) stack = step(stack, UP, { picks, focus: topOf(stack).focus }).stack;
    expect(topOf(stack).focus).toBe(0);
    expect(step(stack, { ...TAP }, { picks, focus: 0, openable: picks })).toEqual({ stack: [ROOT], effect: { trip: 'trip-0' } });
  });

  it('a list with no row has nothing to move to and nothing to open', () => {
    const stack = [ROOT, { view: 'trips', focus: 0 }];
    expect(step(stack, DOWN, { picks: [], focus: 0 }).stack).toBe(stack);
    expect(step(stack, TAP, { picks: [], focus: 0 }).stack).toBe(stack);
  });
});

describe('the menu', () => {
  const menu = [ROOT, { view: 'menu' }];

  it('on any page that is not Home, the first item goes Home', () => {
    expect(step([ROOT, day('2027-03-13'), { view: 'menu' }], rowTap(0), { picks: OTHER_MENU })).toEqual({ stack: [ROOT], effect: null });
    expect(step([ROOT, day(HOME, 0), { view: 'menu' }], rowTap(0), { picks: OTHER_MENU }).stack).toEqual([ROOT]);
  });

  it('All days and Trips take the place of the menu', () => {
    for (const [index, view] of [[0, 'days'], [1, 'trips']]) {
      expect(step(menu, rowTap(index), { picks: HOME_MENU }).stack).toEqual([ROOT, { view }]);
    }
    expect(step([ROOT, day('2027-03-13'), { view: 'menu' }], rowTap(1), { picks: OTHER_MENU }).stack).toEqual([ROOT, day('2027-03-13'), { view: 'days' }]);
  });

  it('double tap closes the menu to the day page under it', () => {
    expect(step(menu, DOUBLE)).toEqual({ stack: [ROOT], effect: null });
    expect(step([ROOT, day('2027-03-13', 1), { view: 'menu' }], DOUBLE).stack).toEqual([ROOT, day('2027-03-13', 1)]);
  });

  it('a tap opens the row in focus whatever reports it: a system event, a text event, never an index of its own', () => {
    for (const source of ['sys', 'text', 'list']) {
      expect(step(menu, { type: 'tap', source, index: 3 }, { picks: HOME_MENU, focus: 1 }).stack).toEqual([ROOT, { view: 'trips' }]);
    }
    // Without a focus named, the first row.
    expect(step(menu, TAP, { picks: HOME_MENU }).stack).toEqual([ROOT, { view: 'days' }]);
  });

  it('a row that is not there and an item that leads nowhere do nothing', () => {
    expect(step(menu, rowTap(9), { picks: HOME_MENU }).stack).toBe(menu);
    expect(step(menu, rowTap(0), { picks: ['menu'] }).stack).toBe(menu);
    // The items of the builds before this one are gone: the next day, the next stop, the Stops list.
    for (const gone of ['nextDay', 'next', 'stops']) expect(step(menu, rowTap(0), { picks: [gone] }).stack).toBe(menu);
  });
});

describe('stop detail', () => {
  it('double tap pops every overlay to the day page under it', () => {
    for (const top of [{ view: 'menu' }, select('stop:b3'), { view: 'days' }, { view: 'trips' }, stop('stop:b3', 1)]) {
      expect(step([ROOT, top], DOUBLE)).toEqual({ stack: [ROOT], effect: null });
      expect(step([ROOT, day('2027-03-13'), top], DOUBLE).stack).toEqual([ROOT, day('2027-03-13')]);
    }
  });

  it('from a stop on another day: that day, then Home, then the exit dialog', () => {
    const first = step([ROOT, day('2027-03-13', 1), stop('stop:b3')], DOUBLE);
    expect(first).toEqual({ stack: [ROOT, day('2027-03-13', 1)], effect: null });
    const second = step(first.stack, DOUBLE);
    expect(second).toEqual({ stack: [ROOT], effect: null });
    expect(step(second.stack, DOUBLE)).toEqual({ stack: [ROOT], effect: 'exit' });
  });

  it('on a stop, down turns the page, then moves to the stop after it, then stays at the last stop', () => {
    const first = [ROOT, stop('stop:b3')];
    const paged = step(first, DOWN, { pages: 2, followKey: 'stop:b4' });
    expect(paged).toEqual({ stack: [ROOT, stop('stop:b3', 1)], effect: null });
    const next = step(paged.stack, DOWN, { pages: 2, page: 1, followKey: 'stop:b4' }).stack;
    expect(next).toEqual([ROOT, stop('stop:b4', 0)]);
    expect(step(next, DOWN, { pages: 1, followKey: '' }).stack).toBe(next);
  });

  it('up turns back, then moves to the stop before it at its last page, then stays at the first stop', () => {
    const second = [ROOT, stop('stop:b4', 1)];
    const back = step(second, UP, { pages: 2, prevKey: 'stop:b3' }).stack;
    expect(back).toEqual([ROOT, stop('stop:b4', 0)]);
    const before = step(back, UP, { pages: 2, prevKey: 'stop:b3' }).stack;
    expect(before).toEqual([ROOT, stop('stop:b3', -1)]);
    const first = [ROOT, stop('stop:b3', 0)];
    expect(step(first, UP, { pages: 2, prevKey: '' }).stack).toBe(first);
  });

  it('tap is the same as down, and at the last stop it leaves the stack as it is', () => {
    const first = [ROOT, day('2027-03-13'), stop('stop:b3')];
    for (const over of [{ pages: 2, followKey: 'stop:b4' }, { pages: 1, followKey: 'stop:b4' }, { pages: 1, followKey: '' }]) {
      expect(step(first, TAP, over)).toEqual(step(first, DOWN, over));
    }
    const last = [ROOT, stop('stop:b5')];
    expect(step(last, TAP, { pages: 1, followKey: '' })).toEqual({ stack: last, effect: null });
    expect(step(last, TAP, { pages: 1, followKey: '' }).stack).toBe(last);
  });

  it('a stop never leaves its day: no swipe on it changes the day frame', () => {
    const open = [ROOT, day('2027-03-13', 1), stop('stop:b3')];
    for (const input of [UP, DOWN, TAP]) expect(step(open, input, { pages: 1, nextDate: '2027-03-14', prevDate: '2027-03-12' }).stack).toBe(open);
  });
});

describe('all days and trips', () => {
  const DATES = ['2027-03-10', '2027-03-11', '2027-03-12', '2027-03-13'];

  it('a day opens at its first page, and the home day at Home', () => {
    const days = [ROOT, { view: 'days' }];
    expect(step(days, rowTap(2), { picks: DATES }).stack).toEqual([ROOT, day('2027-03-12', 0)]);
    expect(step(days, rowTap(1), { picks: DATES }).stack).toEqual([ROOT]);
    expect(step([ROOT, day('2027-03-13', 1), { view: 'days' }], rowTap(0), { picks: DATES }).stack).toEqual([ROOT, day('2027-03-10', 0)]);
    expect(step(days, DOUBLE).stack).toEqual([ROOT]);
  });

  it('a trip that can be opened is chosen and its Home shown; one that cannot stays on the list', () => {
    const trips = [ROOT, day('2027-03-13'), { view: 'trips' }];
    expect(step(trips, rowTap(1), { picks: ['one', 'two'], openable: ['one', 'two'] })).toEqual({ stack: [ROOT], effect: { trip: 'two' } });
    expect(step(trips, rowTap(1), { picks: ['one', 'two'], openable: ['one'] })).toEqual({ stack: trips, effect: null });
    expect(step(trips, DOUBLE).stack).toEqual([ROOT, day('2027-03-13')]);
  });

  it('knows the views that are a list', () => {
    expect(['menu', 'days', 'trips', 'day', 'select', 'detail', 'stops'].map(isListView)).toEqual([true, true, true, false, false, false, false]);
  });

  it('the stack is never deeper than Home, one other day page and one overlay', () => {
    let stack = [ROOT, day('2027-03-13', 1)];
    const presses = [
      [TAP], [DOWN, { picks: ORDER }], [HOLD], [rowTap(1), { picks: OTHER_MENU }], [DOUBLE], [TAP], [DOWN, { picks: ORDER }], [DOWN, { picks: ORDER }], [DOWN, { picks: ORDER }],
      [TAP], [DOUBLE], [TAP], [TAP], [DOWN, { followKey: 'stop:b4' }], [TAP], [UP, { prevKey: 'stop:b3' }],
    ];
    const seen = [];
    for (const [input, over] of presses) {
      stack = step(stack, input, over).stack;
      seen.push(topOf(stack).view);
      expect(stack.length).toBeLessThanOrEqual(3);
    }
    expect(seen).toEqual(['select', 'select', 'menu', 'days', 'day', 'select', 'select', 'select', 'select', 'menu', 'day', 'select', 'detail', 'detail', 'detail', 'detail']);
  });
});

describe('a fixed screen', () => {
  it('tap reads the feed again, double tap asks for the exit dialog, a swipe does nothing', () => {
    expect(step([ROOT], TAP, { fixed: true })).toEqual({ stack: [ROOT], effect: 'sync' });
    expect(step([ROOT], DOUBLE, { fixed: true })).toEqual({ stack: [ROOT], effect: 'exit' });
    expect(step([ROOT], UP, { fixed: true })).toEqual({ stack: [ROOT], effect: null });
    expect(step([ROOT], DOWN, { fixed: true })).toEqual({ stack: [ROOT], effect: null });
  });
});

describe('settle', () => {
  const ctx = { ready: true, sameTrip: true, homeDate: HOME, start: '2027-03-10', end: '2027-03-14', rowKeys: ['stop:b3', 'stop:b4'], pages: 2, homePage: -1 };

  it('keeps a stack that still makes sense', () => {
    const stack = [ROOT, day('2027-03-13', 1), stop('stop:b4', 1)];
    expect(settle(stack, ctx)).toBe(stack);
    expect(shownDate(stack)).toBe('2027-03-13');
    expect(settle([ROOT], { ...ctx, homePage: 1 })).toEqual([ROOT]);
  });

  it('a frame on the home date at the home page is Home itself: the root', () => {
    const today = { ...ctx, pages: 3, homePage: 1 };
    expect(settle([ROOT, day(HOME, 1)], today)).toEqual([ROOT]);
    expect(settle([ROOT, day(HOME, 1), { view: 'menu' }], today)).toEqual([ROOT, { view: 'menu' }]);
  });

  it('keeps a frame on the home date at another page', () => {
    const today = { ...ctx, pages: 3, homePage: 1 };
    for (const page of [0, 2]) {
      const stack = [ROOT, day(HOME, page)];
      expect(settle(stack, today)).toBe(stack);
    }
  });

  it('writes the real page back: the last page for a page below zero or past the end', () => {
    expect(settle([ROOT, day('2027-03-13', -1)], ctx)).toEqual([ROOT, day('2027-03-13', 1)]);
    expect(settle([ROOT, day('2027-03-13', 9)], ctx)).toEqual([ROOT, day('2027-03-13', 1)]);
    expect(settle([ROOT, day('2027-03-13', -1), { view: 'days' }], { ...ctx, pages: 1 })).toEqual([ROOT, day('2027-03-13', 0), { view: 'days' }]);
    // Up from the page after Home lands on Home; up from tomorrow on the last page of today.
    expect(settle([ROOT, day(HOME, -1)], { ...ctx, pages: 3, homePage: 2 })).toEqual([ROOT]);
    expect(settle([ROOT, day(HOME, -1)], { ...ctx, pages: 3, homePage: 1 })).toEqual([ROOT, day(HOME, 2)]);
  });

  it('a detail whose row is gone gives way to what is under it', () => {
    expect(settle([ROOT, day('2027-03-13', 0), stop('stop:gone')], ctx)).toEqual([ROOT, day('2027-03-13', 0)]);
    expect(settle([ROOT, stop('stop:gone')], ctx)).toEqual([ROOT]);
  });

  it('a selection whose row is gone gives way too; one on a row of the day, or on the Menu row, stays', () => {
    expect(settle([ROOT, day('2027-03-13', 0), select('stop:gone')], ctx)).toEqual([ROOT, day('2027-03-13', 0)]);
    expect(settle([ROOT, select('stop:gone')], ctx)).toEqual([ROOT]);
    for (const key of ['stop:b4', 'menu']) {
      const stack = [ROOT, day('2027-03-13', 1), select(key)];
      expect(settle(stack, ctx)).toBe(stack);
    }
  });

  it('goes back to the root when there is no trip to draw or the trip is another one', () => {
    const stack = [ROOT, day('2027-03-13'), { view: 'menu' }];
    expect(settle(stack, { ...ctx, ready: false })).toEqual([ROOT]);
    expect(settle(stack, { ...ctx, sameTrip: false })).toEqual([ROOT]);
  });

  it('a day outside the trip is the root, and so is a day that became Home at midnight', () => {
    expect(settle([ROOT, day('2027-03-15')], ctx)).toEqual([ROOT]);
    expect(settle([ROOT, day('2027-03-09'), { view: 'menu' }], ctx)).toEqual([ROOT]);
    expect(settle([ROOT, day('2027-03-12', 0)], { ...ctx, homeDate: '2027-03-12', pages: 1, homePage: 0 })).toEqual([ROOT]);
    expect(settle([ROOT, day('2027-03-12', 0), select('stop:b3')], { ...ctx, homeDate: '2027-03-12', pages: 1, homePage: 0 })).toEqual([ROOT, select('stop:b3')]);
  });
});
