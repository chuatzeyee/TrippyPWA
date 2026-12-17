// The planned ways to a stop in the navigation: what the tap on a stop opens, and what gives way
// when the plan or a switch changes. Invented keys.
import { describe, it, expect } from 'vitest';
import { navStep, settle, topOf, startStack } from './nav.js';

const TAP = { type: 'tap' };
const DOUBLE = { type: 'double' };
const stop = [...startStack(), { view: 'detail', key: 'stop:x', page: 0 }];
const SETTLED = { ready: true, sameTrip: true, homeDate: '2027-02-09', start: '2027-02-08', end: '2027-02-13', rowKeys: ['stop:x'], pages: 1, homePage: 0, routeKeys: [] };

describe('the tap on a stop with planned ways', () => {
  it('opens the list of two or more, and a pick opens its route only when it may be routed to', () => {
    const list = navStep(stop, TAP, { options: 3, routeOpts: [1], routable: true }).stack;
    expect(topOf(list)).toEqual({ view: 'options', stop: 'stop:x' });
    const picked = (focus) => topOf(navStep(list, TAP, { picks: [0, 1, 2], focus, routeOpts: [1] }).stack);
    expect(picked(1)).toEqual({ view: 'route', key: 'stop:x', opt: 1, page: 0 });
    expect(picked(0)).toEqual({ view: 'option', key: 'stop:x', opt: 0 });
    // Each double press goes back one: the way, the list, the stop.
    const way = navStep(list, TAP, { picks: [0, 1, 2], focus: 0, routeOpts: [] }).stack;
    expect(navStep(way, TAP, {}).stack).toBe(way);
    expect(navStep(way, DOUBLE, {}).stack).toEqual(list);
    expect(navStep(list, DOUBLE, {}).stack).toEqual(stop);
  });

  it('opens the one way at once, and keeps the direct walk or Next on a stop with none', () => {
    expect(topOf(navStep(stop, TAP, { options: 1, routeOpts: [] }).stack)).toEqual({ view: 'option', key: 'stop:x', opt: 0 });
    expect(topOf(navStep(stop, TAP, { options: 0, routable: true }).stack)).toEqual({ view: 'route', key: 'stop:x', page: 0 });
    expect(navStep(stop, TAP, { options: 0, routable: false, pages: 1 }).stack).toBe(stop);
  });
});

describe('a way that names where it starts', () => {
  it('opens its Start page with a find; the tap there asks for a route by the way in focus, or opens Transit', () => {
    const opened = navStep(stop, TAP, { options: 1, routeOpts: [], startOpts: [0], findOpts: [0] });
    // Without a place of the plan to look round the page opens and nothing is sent: its own tap finds.
    expect(navStep(stop, TAP, { options: 1, routeOpts: [], startOpts: [0], findOpts: [] }).effect).toBeNull();
    expect([topOf(opened.stack), opened.effect]).toEqual([{ view: 'start', stop: 'stop:x', opt: 0 }, 'find']);
    const tapOn = (focus, picks = ['walk', 'transit', 'drive']) => navStep(opened.stack, TAP, { picks, focus });
    expect([topOf(tapOn(2).stack), tapOn(2).effect]).toEqual([{ view: 'route', key: 'stop:x', opt: 0, way: 'drive', page: 0 }, 'ask']);
    expect([topOf(tapOn(1).stack), tapOn(1).effect]).toEqual([{ view: 'transit', key: 'stop:x', opt: 0, step: 0, over: true, page: 0 }, null]);
    // The tap on the page itself is another effect: it alone may look round the wearer (start.js).
    expect(tapOn(0, ['find']).effect).toBe('seek');
    expect(tapOn(0, []).stack).toBe(opened.stack);
    // A switch that goes off closes the route to the start, and the Start page stays.
    const on = { ...SETTLED, optionCounts: { 'stop:x': 1 }, routeOpts: { 'stop:x': [] }, startOpts: { 'stop:x': [0] }, wayOn: true };
    const route = tapOn(2).stack;
    expect(settle(route, on)).toBe(route);
    expect(topOf(settle(route, { ...on, wayOn: false })).view).toBe('start');
    expect(topOf(settle(opened.stack, { ...on, startOpts: {} })).view).toBe('detail');
  });
});

describe('settle', () => {
  it('closes a route to a way when a switch goes off, and every frame of a way that is gone', () => {
    const route = [...stop, { view: 'options', stop: 'stop:x', focus: 1, key: 1 }, { view: 'route', key: 'stop:x', opt: 1, page: 0 }];
    const on = { ...SETTLED, optionCounts: { 'stop:x': 2 }, routeOpts: { 'stop:x': [1] } };
    expect(settle(route, on)).toBe(route);
    expect(topOf(settle(route, { ...on, routeOpts: { 'stop:x': [] } })).view).toBe('options');
    expect(topOf(settle(route, { ...on, optionCounts: {}, routeOpts: {} })).view).toBe('detail');
    expect(topOf(settle(route, { ...on, rowKeys: [] })).view).toBe('day');
  });
});
