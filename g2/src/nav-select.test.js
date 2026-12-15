// Select mode and the long press, as navigation: what each gesture does to the stack. The rows are invented.
import { describe, it, expect } from 'vitest';
import { ROOT, topOf, navStep } from './nav.js';

const TAP = { type: 'tap', source: 'sys', index: 0 };
const DOUBLE = { type: 'double', source: 'sys', index: 0 };
const DOWN = { type: 'down', source: 'text', index: 0 };
const UP = { type: 'up', source: 'text', index: 0 };
const HOLD = { type: 'hold', source: 'sys', index: 0 };
// The keys a selection walks on an invented day of three rows: the rows, then the Menu.
const ORDER = ['stop:b3', 'stop:b4', 'stop:b5', 'menu'];
const HOME = '2027-03-11';
const CTX = Object.freeze({
  fixed: false, picks: [], pages: 1, page: 0, date: HOME, homeDate: HOME, nextDate: '2027-03-12', prevDate: '2027-03-10',
  selectStart: 'stop:b3', followKey: '', prevKey: '', openable: [],
});
const step = (stack, input, over = {}) => navStep(stack, input, { ...CTX, ...over });
const day = (date, page = 0) => ({ view: 'day', date, page });
const stop = (key, page = 0) => ({ view: 'detail', key, page });
const select = (key) => ({ view: 'select', key });

describe('select mode', () => {
  const on = (key, under = [ROOT]) => [...under, select(key)];
  const sel = (stack, input, over = {}) => step(stack, input, { picks: ORDER, ...over });

  it('a swipe moves the selection one row, to the Menu after the last row, and stops quietly at both ends', () => {
    expect(sel(on('stop:b3'), DOWN)).toEqual({ stack: on('stop:b4'), effect: null });
    expect(sel(on('stop:b5'), DOWN).stack).toEqual(on('menu'));
    expect(sel(on('menu'), UP).stack).toEqual(on('stop:b5'));
    expect(sel(on('stop:b4'), UP).stack).toEqual(on('stop:b3'));
    const first = on('stop:b3');
    expect(sel(first, UP)).toEqual({ stack: first, effect: null });
    expect(sel(first, UP).stack).toBe(first);
    const last = on('menu');
    expect(sel(last, DOWN).stack).toBe(last);
  });

  it('a swipe in select mode never changes the day, never turns its page and never asks for a read', () => {
    for (const under of [[ROOT], [ROOT, day('2027-03-13', 1)]]) {
      let stack = on('stop:b3', under);
      for (const input of [DOWN, DOWN, DOWN, DOWN, DOWN, UP, UP, UP, UP, UP]) {
        const result = sel(stack, input, { pages: 3, page: 1, nextDate: '2027-03-14', prevDate: '2027-03-12' });
        expect(result.effect).toBe(null);
        expect(result.stack.slice(0, -1)).toEqual(under);
        expect(topOf(result.stack).view).toBe('select');
        stack = result.stack;
      }
    }
  });

  it('a selection on a key the day does not have stays where it is', () => {
    const lost = on('stop:gone');
    expect(sel(lost, DOWN).stack).toBe(lost);
  });

  it('tap, tap reaches the next stop: the stop takes the place of the selection, so double tap lands on the day page', () => {
    const open = sel(step([ROOT], TAP).stack, TAP).stack;
    expect(open).toEqual([ROOT, stop('stop:b3')]);
    expect(step(open, DOUBLE)).toEqual({ stack: [ROOT], effect: null });
    const other = sel(on('stop:b4', [ROOT, day('2027-03-13', 1)]), TAP).stack;
    expect(other).toEqual([ROOT, day('2027-03-13', 1), stop('stop:b4')]);
    expect(step(other, DOUBLE).stack).toEqual([ROOT, day('2027-03-13', 1)]);
  });

  it('a tap on the Menu row opens the menu in place of the selection', () => {
    const menu = sel(on('menu', [ROOT, day('2027-03-13', 1)]), TAP).stack;
    expect(menu).toEqual([ROOT, day('2027-03-13', 1), { view: 'menu' }]);
    expect(step(menu, DOUBLE).stack).toEqual([ROOT, day('2027-03-13', 1)]);
  });

  it('double tap leaves select mode for the day page as it was: its date and its page untouched', () => {
    const under = [ROOT, day('2027-03-13', 1)];
    expect(sel(on('stop:b5', under), DOUBLE)).toEqual({ stack: under, effect: null });
    expect(sel(on('menu'), DOUBLE)).toEqual({ stack: [ROOT], effect: null });
  });
});

describe('a long press', () => {
  const MENU = { view: 'menu' };

  it('opens the menu from a day page, and from select mode in its place', () => {
    expect(step([ROOT], HOLD)).toEqual({ stack: [ROOT, MENU], effect: null });
    expect(step([ROOT, day('2027-03-13', 1)], HOLD).stack).toEqual([ROOT, day('2027-03-13', 1), MENU]);
    expect(step([ROOT, select('stop:b4')], HOLD, { picks: ORDER }).stack).toEqual([ROOT, MENU]);
    expect(step([ROOT, day('2027-03-13'), select('menu')], HOLD, { picks: ORDER }).stack).toEqual([ROOT, day('2027-03-13'), MENU]);
  });

  it('does nothing anywhere else: a menu, a list, a stop, a route, a fixed screen', () => {
    for (const top of [MENU, { view: 'days' }, { view: 'trips' }, stop('stop:b3'), { view: 'route', key: 'stop:b3', page: 0 }]) {
      const stack = [ROOT, top];
      expect(step(stack, HOLD)).toEqual({ stack, effect: null });
      expect(step(stack, HOLD).stack).toBe(stack);
    }
    expect(step([ROOT], HOLD, { fixed: true })).toEqual({ stack: [ROOT], effect: null });
    expect(step([ROOT], { type: 'release', source: 'sys', index: 0 }).stack).toEqual([ROOT]);
  });
});
