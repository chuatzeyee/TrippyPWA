// The journey by public transport in the navigation: the three ways in, what each gesture does on
// its frame, and what gives way when the plan or a switch changes. Invented keys.
import { describe, it, expect } from 'vitest';
import { navStep, settle, topOf, startStack } from './nav.js';

const TAP = { type: 'tap' };
const DOUBLE = { type: 'double' };
const DOWN = { type: 'down' };
const UP = { type: 'up' };
const FRAME = { view: 'transit', key: 'stop:x', step: 0, over: true, page: 0 };
const stop = [...startStack(), { view: 'detail', key: 'stop:x', page: 0 }];
const list = [...stop, { view: 'options', stop: 'stop:x', focus: 0, key: 'here' }];
const SETTLED = { ready: true, sameTrip: true, homeDate: '2027-02-09', start: '2027-02-08', end: '2027-02-13', rowKeys: ['stop:x'], pages: 1, homePage: 0, routeKeys: [], transitKeys: ['stop:x'], optionCounts: { 'stop:x': 2 }, startOpts: { 'stop:x': [0] }, wayOn: true };
const up = (more = {}) => ({ transit: { state: 'up', steps: 3, pages: 2, askable: true, ...more } });

describe('the ways in', () => {
  it('the row From here pushes the journey over the list and sends nothing', () => {
    const opened = navStep(list, TAP, { picks: ['here', 0, 1], focus: 0, routeOpts: [], startOpts: [0] });
    expect([topOf(opened.stack), opened.effect, opened.stack.length]).toEqual([{ ...FRAME, list: true }, null, list.length + 1]);
    expect(navStep(opened.stack, DOUBLE, {}).stack).toEqual(list);
    // The planned ways open as they did.
    expect(topOf(navStep(list, TAP, { picks: ['here', 0, 1], focus: 1, startOpts: [0], findOpts: [0] }).stack)).toEqual({ view: 'start', stop: 'stop:x', opt: 0 });
  });

  it('a stop beyond a walk with no planned way opens it in place of the stop; a route comes first; else the tap goes on', () => {
    const opened = navStep(stop, TAP, { options: 0, routable: false, transitable: true });
    expect([opened.stack, opened.effect]).toEqual([[...startStack(), FRAME], null]);
    expect(topOf(navStep(stop, TAP, { options: 0, routable: true, transitable: true }).stack).view).toBe('route');
    expect(topOf(navStep(stop, TAP, { options: 2, transitable: true }).stack).view).toBe('options');
    // One planned way: the list, when it has From here to offer and the way opens no Start page.
    expect(topOf(navStep(stop, TAP, { options: 1, here: true, routeOpts: [0], startOpts: [] }).stack)).toEqual({ view: 'options', stop: 'stop:x' });
    expect(topOf(navStep(stop, TAP, { options: 1, here: true, routeOpts: [], startOpts: [] }).stack).view).toBe('options');
    expect(topOf(navStep(stop, TAP, { options: 1, here: false, routeOpts: [0], startOpts: [] }).stack).view).toBe('route');
    expect(topOf(navStep(stop, TAP, { options: 1, here: true, routeOpts: [], startOpts: [0], findOpts: [0] }).stack).view).toBe('options');
    expect(navStep(stop, TAP, { options: 0, routable: false, transitable: false, pages: 1 }).stack).toBe(stop);
  });
});

describe('the gestures on the journey', () => {
  const frame = [...startStack(), FRAME];

  it('before an answer the tap asks, unless the page is quiet or a request was just made; a swipe does nothing', () => {
    const ask = (transit) => navStep(frame, TAP, { transit });
    expect([ask({ state: 'ready', askable: true }).effect, ask({ state: 'none', askable: true }).effect, ask({ state: 'offline', askable: true }).effect]).toEqual(['transit', 'transit', 'transit']);
    expect([ask({ state: 'ready', askable: false }).effect, ask({ state: 'asking' }).effect, ask({ state: 'here' }).effect, ask({ state: 'far' }).effect, navStep(frame, TAP, {}).effect]).toEqual([null, null, null, null, null]);
    expect(ask({ state: 'ready', askable: true }).stack).toBe(frame);
    expect([navStep(frame, DOWN, { transit: { state: 'ready' } }).stack, navStep(frame, UP, {}).stack]).toEqual([frame, frame]);
  });

  it('with a journey up the tap goes from the Journey page to the step and back, asking nothing', () => {
    const step = navStep(frame, TAP, up());
    expect([topOf(step.stack), step.effect]).toEqual([{ ...FRAME, over: false }, null]);
    expect(topOf(navStep(step.stack, TAP, up()).stack)).toEqual(FRAME);
  });

  it('a swipe turns the pages of the Journey rows, or walks the steps; the ends stop quietly', () => {
    const second = navStep(frame, DOWN, up()).stack;
    expect(topOf(second).page).toBe(1);
    expect([navStep(second, DOWN, up()).stack, navStep(frame, UP, up()).stack, navStep(frame, DOWN, up({ pages: 1 })).stack]).toEqual([second, frame, frame]);
    const steps = [...startStack(), { ...FRAME, over: false, step: 1 }];
    expect([topOf(navStep(steps, DOWN, up()).stack).step, topOf(navStep(steps, UP, up()).stack).step]).toEqual([2, 0]);
    const last = navStep(steps, DOWN, up()).stack;
    expect(navStep(last, DOWN, up()).stack).toBe(last);
    // The step in hand is kept under the Journey page.
    expect(topOf(navStep(last, TAP, up()).stack)).toMatchObject({ over: true, step: 2 });
  });

  it('a double tap goes back one, and a long press does nothing', () => {
    expect(navStep(frame, DOUBLE, up()).stack).toEqual(startStack());
    expect(navStep(frame, { type: 'hold' }, up()).stack).toBe(frame);
  });
});

describe('settle', () => {
  const picked = [...list, { ...FRAME, list: true }];
  const started = [...stop, { view: 'start', stop: 'stop:x', opt: 0 }, { ...FRAME, opt: 0 }];

  it('keeps a journey that still stands on its stop', () => {
    expect(settle(picked, SETTLED)).toBe(picked);
    expect(settle(started, SETTLED)).toBe(started);
    expect(settle([...startStack(), FRAME], { ...SETTLED, optionCounts: {}, startOpts: {} })).toEqual([...startStack(), FRAME]);
  });

  it('closes it when a switch went off, the stop lost its place or is gone', () => {
    expect(settle(picked, { ...SETTLED, transitKeys: [] })).toEqual(list);
    expect(settle([...startStack(), FRAME], { ...SETTLED, transitKeys: [] })).toEqual(startStack());
    expect(settle(picked, { ...SETTLED, rowKeys: [] })).toEqual(startStack());
    expect(settle(started, { ...SETTLED, transitKeys: [], wayOn: false })).toEqual([...stop, { view: 'start', stop: 'stop:x', opt: 0 }]);
  });

  it('closes it with the list or the start it was opened from', () => {
    // A list of one way stands while From here does; with no way left there is no list.
    expect(settle(picked, { ...SETTLED, optionCounts: { 'stop:x': 1 } })).toBe(picked);
    expect(settle(list, { ...SETTLED, optionCounts: { 'stop:x': 1 }, transitKeys: [] })).toEqual(stop);
    expect(settle(picked, { ...SETTLED, optionCounts: { 'stop:x': 1 }, transitKeys: [] })).toEqual(stop);
    expect(settle(picked, { ...SETTLED, optionCounts: {} })).toEqual(stop);
    expect(settle(started, { ...SETTLED, startOpts: { 'stop:x': [] } })).toEqual(stop);
  });
});

describe('settle of a start that was not found', () => {
  // The second way of the stop, opened from the list of its ways.
  const START = { view: 'start', stop: 'stop:x', opt: 1 };
  const onStart = [...list, START];
  const LOST = { ...SETTLED, startOpts: { 'stop:x': [0, 1] }, lostStarts: ['stop:x|1'] };

  it('puts the journey to the stop in its place, with the way it was opened from, over what was under it', () => {
    const settled = settle(onStart, LOST);
    expect(settled).toEqual([...list, { ...FRAME, opt: 1 }]);
    // Back leads to the list, and the tap on the page is the one that asks.
    expect(navStep(settled, DOUBLE, {}).stack).toEqual(list);
    expect(navStep(settled, TAP, { transit: { state: 'ready', askable: true } })).toEqual({ stack: settled, effect: 'transit' });
  });

  it('leaves the journey as it stands when settled again', () => {
    const settled = settle(onStart, LOST);
    expect(settle(settled, LOST)).toBe(settled);
    // The pages turned on it are kept too.
    const turned = [...list, { ...FRAME, opt: 1, over: false, step: 2 }];
    expect(settle(turned, LOST)).toBe(turned);
  });

  it('leaves a start that is not the top of the stack: a route or a journey opened from it stands', () => {
    const walked = [...onStart, { view: 'route', key: 'stop:x', opt: 1, way: 'walk', page: 0 }];
    const ridden = [...onStart, { ...FRAME, opt: 1 }];
    expect(settle(walked, LOST)).toBe(walked);
    expect(settle(ridden, LOST)).toBe(ridden);
  });

  it('leaves the start when no journey may be asked for to its stop: a switch off, or a stop with no place', () => {
    expect(settle(onStart, { ...LOST, transitKeys: [] })).toBe(onStart);
    expect(settle(onStart, { ...LOST, transitKeys: ['stop:y'] })).toBe(onStart);
    expect(settle(onStart, { ...LOST, transitKeys: undefined })).toBe(onStart);
  });

  it('leaves the start of another way, of another stop, and any start when none is lost', () => {
    expect(settle(onStart, { ...LOST, lostStarts: ['stop:x|0'] })).toBe(onStart);
    expect(settle(onStart, { ...LOST, lostStarts: ['stop:y|1'] })).toBe(onStart);
    expect(settle(onStart, { ...LOST, lostStarts: [] })).toBe(onStart);
    expect(settle(onStart, { ...LOST, lostStarts: undefined })).toBe(onStart);
    const first = [...list, { view: 'start', stop: 'stop:x', opt: 0 }];
    expect(settle(first, LOST)).toBe(first);
  });
});
