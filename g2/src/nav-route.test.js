// The route frame in the navigation: how it is reached, what a tap, a swipe and a double tap do on
// it in each state, and when settle takes it away. The old cases of nav.test.js hold unchanged
// whenever `routable` is not set.
import { describe, it, expect } from 'vitest';
import { ROOT, navStep, settle, topOf, isListView } from './nav.js';

const TAP = { type: 'tap', source: 'sys', index: 0 };
const DOUBLE = { type: 'double', source: 'sys', index: 0 };
const DOWN = { type: 'down', source: 'text', index: 0 };
const UP = { type: 'up', source: 'text', index: 0 };
const CTX = Object.freeze({ fixed: false, picks: [], pages: 1, page: 0, date: '2027-03-11', homeDate: '2027-03-11', nextDate: '', prevDate: '', nextKey: 'stop:b3', followKey: 'stop:b4', prevKey: 'stop:b1', openable: [] });
const stop = (key, page = 0) => ({ view: 'detail', key, page });
const route = (key, page = 0) => ({ view: 'route', key, page });
const on = (state, pages = 1, page = 0) => ({ ...CTX, routable: true, route: { state, pages, page } });
const STATES = ['ready', 'asking', 'up', 'off', 'arrived', 'no-position', 'here', 'far', 'offline', 'none', 'busy', 'setup', 'failed'];

describe('reaching the route frame', () => {
  it('a tap on a stop is Next while the stop may not be routed to, exactly as before', () => {
    for (const ctx of [CTX, { ...CTX, routable: false }, { ...CTX, routable: undefined }]) {
      expect(navStep([ROOT, stop('stop:b3')], TAP, ctx)).toEqual({ stack: [ROOT, stop('stop:b4')], effect: null });
    }
  });

  it('a tap on a stop that may be routed to opens its route in place of the stop, and asks nothing', () => {
    const result = navStep([ROOT, { view: 'day', date: '2027-03-12', page: 0 }, stop('stop:b3', 1)], TAP, { ...CTX, routable: true });
    expect(result).toEqual({ stack: [ROOT, { view: 'day', date: '2027-03-12', page: 0 }, route('stop:b3')], effect: null });
  });

  it('the swipes on a stop still walk the stops when it may be routed to', () => {
    expect(navStep([ROOT, stop('stop:b3')], DOWN, { ...CTX, routable: true }).stack).toEqual([ROOT, stop('stop:b4')]);
    expect(navStep([ROOT, stop('stop:b3')], UP, { ...CTX, routable: true }).stack).toEqual([ROOT, stop('stop:b1', -1)]);
  });

  it('the route frame is no list', () => {
    expect(isListView('route')).toBe(false);
  });
});

describe('on the route frame', () => {
  const stack = [ROOT, route('stop:b3')];

  it('a tap asks for the route in ready, off route and after every failure that may be tried again', () => {
    const asks = STATES.filter((state) => navStep(stack, TAP, on(state)).effect === 'ask');
    expect(asks).toEqual(['ready', 'off', 'no-position', 'offline', 'none', 'busy', 'setup', 'failed']);
    for (const state of asks) expect(navStep(stack, TAP, on(state)).stack).toBe(stack);
  });

  it('a tap asks nothing in the seconds after a request (askable false), in any state', () => {
    for (const state of STATES.filter((entry) => entry !== 'up')) {
      const ctx = on(state);
      const result = navStep(stack, TAP, { ...ctx, route: { ...ctx.route, askable: false } });
      expect([state, result.effect ?? null, result.stack === stack]).toEqual([state, null, true]);
    }
  });

  it('a tap does nothing while asking, here, too far and arrived', () => {
    for (const state of ['asking', 'here', 'far', 'arrived']) expect(navStep(stack, TAP, on(state))).toEqual({ stack, effect: null });
  });

  it('with a route up a tap turns to the next page and stops quietly on the last', () => {
    expect(navStep(stack, TAP, on('up', 3, 0))).toEqual({ stack: [ROOT, route('stop:b3', 1)], effect: null });
    expect(navStep([ROOT, route('stop:b3', 2)], TAP, on('up', 3, 2)).stack).toEqual([ROOT, route('stop:b3', 2)]);
  });

  it('from the first page the way on opens the Steps page that holds the step being walked', () => {
    const far = { ...on('up', 4, 0), route: { state: 'up', pages: 4, page: 0, open: 3 } };
    expect(navStep(stack, DOWN, far).stack).toEqual([ROOT, route('stop:b3', 3)]);
    expect(navStep(stack, TAP, far).stack).toEqual([ROOT, route('stop:b3', 3)]);
    expect(navStep([ROOT, route('stop:b3', 3)], UP, { ...far, route: { ...far.route, page: 3 } }).stack).toEqual([ROOT, route('stop:b3', 2)]);
    expect(navStep([ROOT, route('stop:b3', 1)], DOWN, { ...far, route: { ...far.route, page: 1 } }).stack).toEqual([ROOT, route('stop:b3', 2)]);
  });

  it('a swipe turns the pages with a route up or off it, and never leaves the frame', () => {
    for (const state of ['up', 'off']) {
      expect(navStep(stack, DOWN, on(state, 3, 0)).stack).toEqual([ROOT, route('stop:b3', 1)]);
      expect(navStep([ROOT, route('stop:b3', 1)], UP, on(state, 3, 1)).stack).toEqual([ROOT, route('stop:b3', 0)]);
      expect(navStep(stack, UP, on(state, 3, 0)).stack).toBe(stack);
      expect(navStep([ROOT, route('stop:b3', 2)], DOWN, on(state, 3, 2)).stack).toEqual([ROOT, route('stop:b3', 2)]);
    }
  });

  it('a swipe does nothing in any other state, and no swipe ever asks', () => {
    for (const state of STATES) {
      for (const input of [DOWN, UP]) {
        const result = navStep(stack, input, on(state, state === 'up' || state === 'off' ? 3 : 1, 0));
        expect(result.effect).toBeNull();
        if (state !== 'up' && state !== 'off') expect(result.stack).toBe(stack);
      }
    }
  });

  it('a double tap lands on the day page under it, in every state', () => {
    const deep = [ROOT, { view: 'day', date: '2027-03-12', page: 0 }, route('stop:b3', 2)];
    for (const state of STATES) {
      expect(navStep(stack, DOUBLE, on(state))).toEqual({ stack: [ROOT], effect: null });
      expect(topOf(navStep(deep, DOUBLE, on(state)).stack)).toEqual({ view: 'day', date: '2027-03-12', page: 0 });
    }
  });

  it('changes no stack it is given', () => {
    const frozen = Object.freeze([ROOT, Object.freeze(route('stop:b3'))]);
    expect(() => { navStep(frozen, TAP, on('up', 3, 0)); navStep(frozen, DOWN, on('off', 3, 0)); navStep(frozen, DOUBLE, on('ready')); }).not.toThrow();
  });
});

describe('settle and the route frame', () => {
  const ctx = { ready: true, sameTrip: true, homeDate: '2027-03-11', start: '2027-03-10', end: '2027-03-14', rowKeys: ['stop:b1', 'stop:b3'], pages: 1, homePage: 0 };

  it('stays while its stop is a row that may be routed to', () => {
    const stack = [ROOT, route('stop:b3', 1)];
    expect(settle(stack, { ...ctx, routeKeys: ['stop:b3'] })).toBe(stack);
  });

  it('gives way when the row is gone, lost its place, or Directions went off', () => {
    expect(settle([ROOT, route('stop:gone')], { ...ctx, routeKeys: ['stop:gone'] })).toEqual([ROOT]);
    expect(settle([ROOT, route('stop:b3')], { ...ctx, routeKeys: ['stop:b1'] })).toEqual([ROOT]);
    expect(settle([ROOT, route('stop:b3')], { ...ctx, routeKeys: [] })).toEqual([ROOT]);
    expect(settle([ROOT, route('stop:b3')], ctx)).toEqual([ROOT]);
    expect(settle([ROOT, { view: 'day', date: '2027-03-12', page: 0 }, route('stop:b3')], ctx)).toEqual([ROOT, { view: 'day', date: '2027-03-12', page: 0 }]);
  });

  it('goes with the trip, like every other frame', () => {
    expect(settle([ROOT, route('stop:b3')], { ...ctx, routeKeys: ['stop:b3'], sameTrip: false })).toEqual([ROOT]);
  });
});
