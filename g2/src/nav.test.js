import { describe, it, expect } from 'vitest';
import { ROOT, startStack, topOf, shownDate, isListView, navStep, settle } from './nav.js';

const TAP = { type: 'tap', source: 'sys', index: 0 };
const DOUBLE = { type: 'double', source: 'sys', index: 0 };
const listTap = (index) => ({ type: 'tap', source: 'list', index });
const TODAY_MENU = ['next', 'nextDay', 'stops', 'days', 'trips'];
const OTHER_MENU = ['nextDay', 'stops', 'days', 'trips'];
const CTX = Object.freeze({ fixed: false, picks: [], pages: 1, homeDate: '2027-03-11', nextDate: '2027-03-12', nextKey: 'stop:b3', followKey: '', openable: [] });
const step = (stack, input, over = {}) => navStep(stack, input, { ...CTX, ...over });
const day = (date) => ({ view: 'day', date });
// Presses in a row; each entry is [input, ctx of the screen it lands on].
const walk = (stack, presses) => presses.reduce((at, [input, over]) => step(at, input, over).stack, stack);

describe('the day view', () => {
  it('starts on the root: the day view of the home date', () => {
    expect(startStack()).toEqual([ROOT]);
    expect(shownDate(startStack())).toBe(null);
  });

  it('tap opens the menu from any day view', () => {
    expect(step([ROOT], TAP)).toEqual({ stack: [ROOT, { view: 'menu' }], effect: null });
    expect(step([ROOT, day('2027-03-13')], TAP).stack).toEqual([ROOT, day('2027-03-13'), { view: 'menu' }]);
  });

  it('double tap on the root asks for the exit dialog and moves nothing', () => {
    expect(step([ROOT], DOUBLE)).toEqual({ stack: [ROOT], effect: 'exit' });
  });

  it('double tap on another day is back on today in one action', () => {
    expect(step([ROOT, day('2027-03-13')], DOUBLE)).toEqual({ stack: [ROOT], effect: null });
  });

  it('a swipe (or a tap misread as one) never moves: it only asks for a fresh read', () => {
    for (const type of ['up', 'down']) {
      expect(step([ROOT], { type, source: 'text', index: 0 })).toEqual({ stack: [ROOT], effect: 'refresh' });
      expect(step([ROOT, day('2027-03-13')], { type, source: 'text', index: 0 })).toEqual({ stack: [ROOT, day('2027-03-13')], effect: 'refresh' });
    }
  });
});

describe('the menu', () => {
  const menu = [ROOT, { view: 'menu' }];

  it('tap, tap reaches the next stop: the first item takes the place of the menu', () => {
    const stack = walk([ROOT], [[TAP], [listTap(0), { picks: TODAY_MENU }]]);
    expect(stack).toEqual([ROOT, { view: 'detail', key: 'stop:b3', page: 0 }]);
    expect(step(stack, DOUBLE).stack).toEqual([ROOT]);
  });

  it('tomorrow is tap, one focus move (the firmware sends nothing for it), tap', () => {
    expect(walk([ROOT], [[TAP], [listTap(1), { picks: TODAY_MENU }]])).toEqual([ROOT, day('2027-03-12')]);
  });

  it('on another day the menu opens on the next day, so walking forward is tap, tap', () => {
    const second = walk([ROOT, day('2027-03-12')], [[TAP], [listTap(0), { picks: OTHER_MENU, nextDate: '2027-03-13' }]]);
    expect(second).toEqual([ROOT, day('2027-03-13')]);
    const third = walk(second, [[TAP], [listTap(0), { picks: OTHER_MENU, nextDate: '2027-03-14' }]]);
    expect(third).toEqual([ROOT, day('2027-03-14')]);
  });

  it('the next day of yesterday is today: the root, not a second copy of it', () => {
    expect(step([ROOT, day('2027-03-10'), { view: 'menu' }], listTap(0), { picks: OTHER_MENU, nextDate: '2027-03-11' }).stack).toEqual([ROOT]);
  });

  it('Stops, All days and Trips take the place of the menu', () => {
    for (const [index, view] of [[2, 'stops'], [3, 'days'], [4, 'trips']]) {
      expect(step(menu, listTap(index), { picks: TODAY_MENU }).stack).toEqual([ROOT, { view }]);
    }
    expect(step([ROOT, day('2027-03-13'), { view: 'menu' }], listTap(1), { picks: OTHER_MENU }).stack).toEqual([ROOT, day('2027-03-13'), { view: 'stops' }]);
  });

  it('double tap closes the menu', () => {
    expect(step(menu, DOUBLE)).toEqual({ stack: [ROOT], effect: null });
    expect(step([ROOT, day('2027-03-13'), { view: 'menu' }], DOUBLE).stack).toEqual([ROOT, day('2027-03-13')]);
  });

  it('a tap that is not the list event, an item that is not there and an item that leads nowhere do nothing', () => {
    expect(step(menu, TAP, { picks: TODAY_MENU }).stack).toBe(menu);
    expect(step(menu, listTap(9), { picks: TODAY_MENU }).stack).toBe(menu);
    expect(step(menu, listTap(0), { picks: TODAY_MENU, nextKey: '' }).stack).toBe(menu);
    expect(step(menu, listTap(1), { picks: TODAY_MENU, nextDate: '' }).stack).toBe(menu);
    expect(step(menu, listTap(0), { picks: ['menu'] }).stack).toBe(menu);
    expect(step(menu, { type: 'down', source: 'list', index: 0 }, { picks: TODAY_MENU })).toEqual({ stack: menu, effect: null });
  });
});

describe('stops and stop detail', () => {
  const stops = [ROOT, { view: 'stops' }];
  const KEYS = ['stop:b3', 'stop:b4', 'stop:b5'];

  it('a list tap opens that stop, and double tap returns to the list, then to the day', () => {
    const open = step(stops, listTap(1), { picks: KEYS }).stack;
    expect(open).toEqual([ROOT, { view: 'stops' }, { view: 'detail', key: 'stop:b4', page: 0 }]);
    expect(step(open, DOUBLE).stack).toEqual(stops);
    expect(step(stops, DOUBLE).stack).toEqual([ROOT]);
  });

  it('on a stop, tap turns the page, then opens the next stop, and after the last one goes back', () => {
    const first = [ROOT, { view: 'stops' }, { view: 'detail', key: 'stop:b3', page: 0 }];
    const paged = step(first, TAP, { pages: 2, followKey: 'stop:b4' }).stack;
    expect(topOf(paged)).toEqual({ view: 'detail', key: 'stop:b3', page: 1 });
    const next = step(paged, TAP, { pages: 2, followKey: 'stop:b4' }).stack;
    expect(next).toEqual([ROOT, { view: 'stops' }, { view: 'detail', key: 'stop:b4', page: 0 }]);
    expect(step(next, TAP, { pages: 1, followKey: '' }).stack).toEqual(stops);
  });

  it('a swipe on a stop turns its pages and stops at both ends', () => {
    const first = [ROOT, { view: 'detail', key: 'stop:b3', page: 0 }];
    const down = step(first, { type: 'down', source: 'text', index: 0 }, { pages: 2 });
    expect(down).toEqual({ stack: [ROOT, { view: 'detail', key: 'stop:b3', page: 1 }], effect: null });
    expect(step(down.stack, { type: 'down', source: 'text', index: 0 }, { pages: 2 }).stack).toBe(down.stack);
    expect(step(first, { type: 'up', source: 'text', index: 0 }, { pages: 2 }).stack).toBe(first);
  });
});

describe('all days and trips', () => {
  const DATES = ['2027-03-11', '2027-03-12', '2027-03-13', '2027-03-10'];

  it('any day is a list tap away, and today (the first item) is the root', () => {
    const days = [ROOT, { view: 'days' }];
    expect(step(days, listTap(2), { picks: DATES }).stack).toEqual([ROOT, day('2027-03-13')]);
    expect(step(days, listTap(0), { picks: DATES }).stack).toEqual([ROOT]);
    expect(step([ROOT, day('2027-03-13'), { view: 'days' }], listTap(3), { picks: DATES }).stack).toEqual([ROOT, day('2027-03-10')]);
    expect(step(days, DOUBLE).stack).toEqual([ROOT]);
  });

  it('a trip that can be opened is chosen and the root shown; one that cannot stays on the list', () => {
    const trips = [ROOT, day('2027-03-13'), { view: 'trips' }];
    expect(step(trips, listTap(1), { picks: ['one', 'two'], openable: ['one', 'two'] })).toEqual({ stack: [ROOT], effect: { trip: 'two' } });
    expect(step(trips, listTap(1), { picks: ['one', 'two'], openable: ['one'] })).toEqual({ stack: trips, effect: null });
    expect(step(trips, DOUBLE).stack).toEqual([ROOT, day('2027-03-13')]);
  });

  it('knows the views that are a native list', () => {
    expect(['menu', 'stops', 'days', 'trips', 'day', 'detail'].map(isListView)).toEqual([true, true, true, true, false, false]);
  });
});

describe('a fixed screen', () => {
  it('tap reads the feed again, double tap asks for the exit dialog, a swipe does nothing', () => {
    expect(step([ROOT], TAP, { fixed: true })).toEqual({ stack: [ROOT], effect: 'sync' });
    expect(step([ROOT], DOUBLE, { fixed: true })).toEqual({ stack: [ROOT], effect: 'exit' });
    expect(step([ROOT], { type: 'up', source: 'text', index: 0 }, { fixed: true })).toEqual({ stack: [ROOT], effect: null });
  });
});

describe('settle', () => {
  const ctx = { ready: true, sameTrip: true, homeDate: '2027-03-11', start: '2027-03-10', end: '2027-03-14', rowKeys: ['stop:b3', 'stop:b4'] };

  it('keeps a stack that still makes sense', () => {
    const stack = [ROOT, day('2027-03-13'), { view: 'stops' }, { view: 'detail', key: 'stop:b4', page: 1 }];
    expect(settle(stack, ctx)).toBe(stack);
    expect(shownDate(stack)).toBe('2027-03-13');
  });

  it('a detail whose row is gone gives way to what is under it', () => {
    expect(settle([ROOT, { view: 'stops' }, { view: 'detail', key: 'stop:gone', page: 0 }], ctx)).toEqual([ROOT, { view: 'stops' }]);
    expect(settle([ROOT, { view: 'detail', key: 'stop:gone', page: 0 }], ctx)).toEqual([ROOT]);
  });

  it('goes back to the root when there is no trip to draw or the trip is another one', () => {
    const stack = [ROOT, day('2027-03-13'), { view: 'menu' }];
    expect(settle(stack, { ...ctx, ready: false })).toEqual([ROOT]);
    expect(settle(stack, { ...ctx, sameTrip: false })).toEqual([ROOT]);
  });

  it('a day that is outside the trip, or has become the home date at midnight, is the root', () => {
    expect(settle([ROOT, day('2027-03-15')], ctx)).toEqual([ROOT]);
    expect(settle([ROOT, day('2027-03-09'), { view: 'menu' }], ctx)).toEqual([ROOT]);
    expect(settle([ROOT, day('2027-03-12'), { view: 'stops' }], { ...ctx, homeDate: '2027-03-12' })).toEqual([ROOT]);
  });
});
