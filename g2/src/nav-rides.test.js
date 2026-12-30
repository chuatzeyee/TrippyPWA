// The rides of a theme park stop in the navigation: how the page is reached, what each gesture
// does on its frames, and what gives way when the plan, the list or a switch changes. Invented keys.
import { describe, it, expect } from 'vitest';
import { navStep, settle, topOf, startStack, launchStack, listsWays, isListView } from './nav.js';

const TAP = { type: 'tap' };
const DOUBLE = { type: 'double' };
const DOWN = { type: 'down' };
const UP = { type: 'up' };
const stop = [...startStack(), { view: 'detail', key: 'stop:x', page: 0 }];
const list = [...stop, { view: 'options', stop: 'stop:x', focus: 0, key: 'rides' }];
const rides = [...stop, { view: 'rides', stop: 'stop:x', focus: 1, key: 'b' }];
const RIDES = { picks: ['a', 'b', 'c'], focus: 1 };
const SETTLED = { ready: true, sameTrip: true, homeDate: '2027-02-09', start: '2027-02-08', end: '2027-02-13', rowKeys: ['stop:x'], pages: 1, homePage: 0, routeKeys: [], transitKeys: [], optionCounts: {}, startOpts: {}, wayOn: true, parkKeys: ['stop:x'], rideIds: { 'stop:x': ['a', 'b', 'c'] } };

describe('reaching the Rides page', () => {
  it('the tap on a stop at a park always opens its list, with planned ways or none; on any other stop it does what it did', () => {
    expect(listsWays({ park: true, options: 0 })).toBe(true);
    for (const ctx of [{ park: true, options: 0 }, { park: true, options: 0, routable: true }, { park: true, options: 0, transitable: true }, { park: true, options: 1, routeOpts: [0] }, { park: true, options: 3 }]) {
      const opened = navStep(stop, TAP, ctx);
      expect([topOf(opened.stack), opened.effect, opened.stack.length]).toEqual([{ view: 'options', stop: 'stop:x' }, null, stop.length + 1]);
    }
    expect(topOf(navStep(stop, TAP, { park: false, options: 0, routable: true }).stack).view).toBe('route');
    expect(topOf(navStep(stop, TAP, { options: 0, transitable: true }).stack).view).toBe('transit');
    expect(topOf(navStep(stop, TAP, { options: 1, here: false, routeOpts: [0], startOpts: [] }).stack).view).toBe('route');
    expect(navStep(stop, TAP, { options: 0, pages: 1 }).stack).toBe(stop);
  });

  it('the row Rides takes the place of the list and asks by no effect of the tap; the other rows open what they opened', () => {
    const opened = navStep(list, TAP, { picks: ['rides', 'here', 'walk'], focus: 0 });
    expect([opened.stack, opened.effect]).toEqual([[...stop, { view: 'rides', stop: 'stop:x' }], null]);
    expect(isListView('rides')).toBe(true);
    // The walk a park stop with no planned way had on its tap: a route frame over the list, which sends nothing by being opened.
    const walk = navStep(list, TAP, { picks: ['rides', 'here', 'walk'], focus: 2 });
    expect([topOf(walk.stack), walk.effect, walk.stack.length]).toEqual([{ view: 'route', key: 'stop:x', page: 0, list: true }, null, list.length + 1]);
    expect(navStep(walk.stack, DOUBLE, {}).stack).toEqual(list);
    const here = navStep(list, TAP, { picks: ['rides', 'here', 'walk'], focus: 1 });
    expect([topOf(here.stack).view, topOf(here.stack).list, here.effect]).toEqual(['transit', true, null]);
    expect(topOf(navStep(list, TAP, { picks: ['rides', 'here', 0, 1], focus: 3, routeOpts: [], startOpts: [] }).stack)).toEqual({ view: 'option', key: 'stop:x', opt: 1 });
  });

  it('a double tap on the first page still asks to exit: on Home, and on the Menu of a launch', () => {
    expect(navStep(startStack(), DOUBLE, {}).effect).toBe('exit');
    expect(navStep(launchStack(), DOUBLE, {}).effect).toBe('exit');
    expect(navStep(rides, DOUBLE, RIDES).effect).toBeNull();
  });
});

describe('the gestures on the Rides page', () => {
  it('a swipe moves the focus one ride on or back and stops at the ends', () => {
    expect(topOf(navStep(rides, DOWN, RIDES).stack)).toEqual({ view: 'rides', stop: 'stop:x', focus: 2, key: 'c' });
    expect(topOf(navStep(rides, UP, RIDES).stack)).toEqual({ view: 'rides', stop: 'stop:x', focus: 0, key: 'a' });
    const last = [...stop, { view: 'rides', stop: 'stop:x', focus: 2, key: 'c' }];
    expect(navStep(last, DOWN, { picks: RIDES.picks, focus: 2 }).stack).toBe(last);
  });

  it('a tap opens the ride in focus: its route with both switches on, which asks nothing; its facts with one off', () => {
    const routed = navStep(rides, TAP, { ...RIDES, rides: { routed: true, askable: true } });
    expect([topOf(routed.stack), routed.effect, routed.stack.length]).toEqual([{ view: 'route', key: 'stop:x', ride: 'b', page: 0 }, null, rides.length + 1]);
    const facts = navStep(rides, TAP, { ...RIDES, rides: { routed: false, askable: true } });
    expect([topOf(facts.stack), facts.effect]).toEqual([{ view: 'ride', stop: 'stop:x', ride: 'b' }, null]);
    // On the route of a ride the tap asks as on any route; on its facts no gesture but the double tap does anything.
    expect(navStep(routed.stack, TAP, { route: { state: 'ready', askable: true } }).effect).toBe('ask');
    for (const input of [TAP, DOWN, UP]) expect(navStep(facts.stack, input, {}).stack).toBe(facts.stack);
  });

  it('with no list the tap asks for the rides again, when the page says it may; a swipe does nothing', () => {
    expect(navStep(rides, TAP, { picks: [], focus: 0, rides: { askable: true } })).toEqual({ stack: rides, effect: 'rides' });
    expect(navStep(rides, TAP, { picks: [], focus: 0, rides: { askable: false } }).effect).toBeNull();
    expect(navStep(rides, TAP, { picks: [], focus: 0 }).effect).toBeNull();
  });

  it('a double tap goes from a ride back to the list where it was, and from the list to the stop', () => {
    const routed = navStep(rides, TAP, { ...RIDES, rides: { routed: true } }).stack;
    const back = navStep(routed, DOUBLE, {}).stack;
    expect(back).toEqual(rides);
    expect(navStep(back, DOUBLE, RIDES).stack).toEqual(stop);
    expect(navStep(navStep(rides, TAP, { ...RIDES, rides: { routed: false } }).stack, DOUBLE, {}).stack).toEqual(rides);
  });
});

describe('what gives way', () => {
  const route = [...rides, { view: 'route', key: 'stop:x', ride: 'b', page: 0 }];
  const facts = [...rides, { view: 'ride', stop: 'stop:x', ride: 'b' }];

  it('the list and the rides stand while the stop is a park stop of the day, with no planned way and any switch off', () => {
    expect(settle(list, SETTLED)).toBe(list);
    expect(settle(rides, { ...SETTLED, wayOn: false, rideIds: {} })).toBe(rides);
    expect(settle(route, SETTLED)).toBe(route);
    expect(settle(facts, { ...SETTLED, wayOn: false })).toBe(facts);
  });

  it('they close when the stop is gone or is no park stop any more', () => {
    for (const ctx of [{ ...SETTLED, rowKeys: [] }, { ...SETTLED, parkKeys: [] }]) {
      expect(settle(list, ctx).length).toBeLessThan(list.length);
      expect(topOf(settle(rides, ctx)).view).not.toBe('rides');
      expect(settle(route, ctx).some((frame) => frame.view === 'rides' || frame.ride !== undefined)).toBe(false);
    }
    expect(settle(rides, { ...SETTLED, parkKeys: [] })).toEqual(stop);
  });

  it('the route of a ride closes to the list when a switch goes off or the ride is no longer held; its facts when both are on', () => {
    expect(settle(route, { ...SETTLED, wayOn: false })).toEqual(rides);
    expect(settle(route, { ...SETTLED, rideIds: { 'stop:x': ['a', 'c'] } })).toEqual(rides);
    expect(settle(route, { ...SETTLED, rideIds: {} })).toEqual(rides);
    expect(settle(facts, SETTLED)).toEqual(rides);
    expect(settle(facts, { ...SETTLED, wayOn: false, rideIds: {} })).toEqual(rides);
  });

  it('the route of a ride does not need the stop itself to be a walk; the walk and the journey of the list stand by their own rules', () => {
    // routeKeys is empty: the park stop lies beyond a walk from the stop before, and the ride is routed to all the same.
    expect(settle(route, { ...SETTLED, routeKeys: [] })).toBe(route);
    const walk = [...list, { view: 'route', key: 'stop:x', page: 0, list: true }];
    expect(settle(walk, { ...SETTLED, routeKeys: ['stop:x'] })).toBe(walk);
    expect(settle(walk, SETTLED)).toEqual(list);
    const journey = [...list, { view: 'transit', key: 'stop:x', step: 0, over: true, page: 0, list: true }];
    expect(settle(journey, { ...SETTLED, transitKeys: ['stop:x'] })).toBe(journey);
    expect(settle(journey, SETTLED)).toEqual(list);
    // Any other stop: a list with no planned way has nothing to stand on, as before.
    expect(settle(list, { ...SETTLED, parkKeys: [] })).toEqual(stop);
  });
});
