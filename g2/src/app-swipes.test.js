// The plugin on the glasses: the swipes of the day view, the gate that folds a gesture reported
// twice, and the taps. The ways through the screens are in app-nav.test.js.
import { describe, it, expect } from 'vitest';
import { KEYS } from './store.js';
import { TAP, DOUBLE_TAP, SWIPE_DOWN, SWIPE_UP } from './test-kit.js';
import { setupApp, screenOf, readyApp, linkedStore, longToday, readItem, headOf, footOf, rowTap, focusOf, callNames } from './test-feed.js';

const HOME = 'Home   Thu 11 Mar   Day 2 of 5';
const exits = (bridge) => bridge.calls.filter(([name]) => name === 'exit');

describe('swipes on the day view', () => {
  it('walks the whole trip down and back up, one page a swipe, and stops quietly at both ends', async () => {
    const { bridge, press } = await readyApp();
    const down = [headOf(bridge)];
    for (let i = 0; i < 5; i += 1) { await press(SWIPE_DOWN); down.push(headOf(bridge)); }
    expect(down).toEqual([
      HOME, 'Tomorrow   Fri 12 Mar   Day 3 of 5', 'In 2 days   Sat 13 Mar   Day 4 of 5',
      'In 3 days   Sun 14 Mar   Day 5 of 5', 'In 3 days   Sun 14 Mar   Day 5 of 5', 'In 3 days   Sun 14 Mar   Day 5 of 5',
    ]);
    // The swipe word stays at an end (the other way still moves); the end is a fact beside it.
    expect(footOf(bridge).slice(0, 4)).toEqual(['\u25b2\u25bc Days', '\u25cf Menu', '\u25cf\u25cf Home', 'Last day']);
    const up = [];
    for (let i = 0; i < 6; i += 1) { await press(SWIPE_UP); up.push(headOf(bridge)); }
    expect(up).toEqual([
      'In 2 days   Sat 13 Mar   Day 4 of 5', 'Tomorrow   Fri 12 Mar   Day 3 of 5', HOME,
      'Yesterday   Wed 10 Mar   Day 1 of 5', 'Yesterday   Wed 10 Mar   Day 1 of 5', 'Yesterday   Wed 10 Mar   Day 1 of 5',
    ]);
    expect(footOf(bridge).slice(0, 4)).toEqual(['\u25b2\u25bc Days', '\u25cf Menu', '\u25cf\u25cf Home', 'First day']);
    expect(exits(bridge)).toEqual([]);
  });

  it('the pages of today are numbered in the order of the day, Home among them', async () => {
    const { bridge, press } = await readyApp(longToday());
    expect(headOf(bridge)).toBe(HOME);
    expect(footOf(bridge)).toContain('Page 2 of 3');
    await press(SWIPE_UP);
    expect(headOf(bridge)).toBe('Today   Thu 11 Mar   Day 2 of 5');
    expect(footOf(bridge)).toContain('Page 1 of 3');
    expect(bridge.words().pnames).toContain('Luggage');
    await press(SWIPE_DOWN);
    await press(SWIPE_DOWN);
    expect(headOf(bridge)).toBe('Today   Thu 11 Mar   Day 2 of 5');
    expect(footOf(bridge)).toContain('Page 3 of 3');
    expect(bridge.words().anames).toContain('Check in');
    await press(SWIPE_DOWN);
    expect(headOf(bridge)).toBe('Tomorrow   Fri 12 Mar   Day 3 of 5');
    // Up exactly undoes down: the last page of today, then Home.
    await press(SWIPE_UP);
    expect(footOf(bridge)).toContain('Page 3 of 3');
    await press(SWIPE_UP);
    expect(headOf(bridge)).toBe(HOME);
  });

  it('a today that just fits is one page: one swipe up from Home is yesterday, one down tomorrow', async () => {
    const { bridge, press } = await readyApp();
    expect(bridge.words().foot).not.toContain('Page');
    await press(SWIPE_UP);
    expect(headOf(bridge)).toBe('Yesterday   Wed 10 Mar   Day 1 of 5');
    await press(SWIPE_DOWN);
    expect(headOf(bridge)).toBe(HOME);
    await press(SWIPE_DOWN);
    expect(headOf(bridge)).toBe('Tomorrow   Fri 12 Mar   Day 3 of 5');
  });

  it('a swipe writes nothing: no storage call, and the link, the trips, the choice and the settings stay as they were', async () => {
    const stored = linkedStore({ [KEYS.settings]: { v: 1, rail: 'dots', tapGap: 400, dim: false } });
    const { bridge, press, server } = await readyApp({ stored });
    const before = JSON.stringify([...bridge.items.entries()].sort());
    const writes = [];
    const setItem = bridge.setItem.bind(bridge);
    bridge.setItem = (key, value) => { writes.push(key); return setItem(key, value); };
    for (let i = 0; i < 6; i += 1) await press(SWIPE_DOWN);
    for (let i = 0; i < 9; i += 1) await press(SWIPE_UP);
    await press(DOUBLE_TAP);
    expect(headOf(bridge)).toBe(`Trippy   ${HOME}`);
    expect(writes).toEqual([]);
    expect(JSON.stringify([...bridge.items.entries()].sort())).toBe(before);
    expect(readItem(bridge, KEYS.settings)).toEqual({ v: 1, rail: 'dots', tapGap: 400, dim: false });
    expect(server.urls).toHaveLength(1);
    expect(exits(bridge)).toEqual([]);
  });

  it('one swipe and a tap 100 ms behind it move one page and open no menu', async () => {
    const { bridge, clock, app } = await readyApp();
    clock.ms += 5000;
    await bridge.emit(SWIPE_DOWN);
    clock.ms += 100;
    await bridge.emit(TAP);
    await app.settled();
    expect(screenOf(bridge)).toBe('day');
    expect(headOf(bridge)).toBe('Tomorrow   Fri 12 Mar   Day 3 of 5');
    clock.ms += 300;
    await bridge.emit(TAP);
    expect(screenOf(bridge)).toBe('menu');
  });

  it('one swipe reported twice 200 ms apart moves one page; the next one counts after 300 ms', async () => {
    const { bridge, clock, app } = await readyApp();
    clock.ms += 5000;
    await bridge.emit(SWIPE_DOWN);
    clock.ms += 200;
    await bridge.emit(SWIPE_DOWN);
    clock.ms += 99;
    await bridge.emit(SWIPE_UP);
    await app.settled();
    expect(headOf(bridge)).toBe('Tomorrow   Fri 12 Mar   Day 3 of 5');
    clock.ms += 1;
    await bridge.emit(SWIPE_DOWN);
    await app.settled();
    expect(headOf(bridge)).toBe('In 2 days   Sat 13 Mar   Day 4 of 5');
  });

  it('four flicks 450 ms apart move four pages', async () => {
    const { bridge, clock, app } = await readyApp(longToday());
    clock.ms += 5000;
    for (let i = 0; i < 4; i += 1) { await bridge.emit(SWIPE_DOWN); clock.ms += 450; }
    await app.settled();
    expect(headOf(bridge)).toBe('In 3 days   Sun 14 Mar   Day 5 of 5');
  });

  it('a swipe that moved the page reads the feed after the page is drawn, at most once a minute', async () => {
    const { bridge, server, press, clock } = await readyApp(longToday());
    const drawnAtFetch = [];
    const fetch = server.fetch;
    server.fetch = async (url) => { drawnAtFetch.push(headOf(bridge)); return fetch(url); };
    await press(SWIPE_DOWN);
    await press(SWIPE_DOWN);
    expect(server.urls).toHaveLength(1);
    clock.ms += 60000;
    await press(SWIPE_DOWN);
    expect(server.urls).toHaveLength(2);
    expect(drawnAtFetch).toEqual(['In 2 days   Sat 13 Mar   Day 4 of 5']);
    expect(headOf(bridge)).toBe('In 2 days   Sat 13 Mar   Day 4 of 5');
    await press(SWIPE_DOWN);
    await press(SWIPE_UP);
    expect(server.urls).toHaveLength(2);
    // A swipe at the end of the trip moves nothing and reads nothing.
    await press(SWIPE_DOWN);
    clock.ms += 60000;
    await press(SWIPE_DOWN);
    expect(server.urls).toHaveLength(2);
  });

  it('on a list a swipe moves the focus through the gate: words change in place, nothing is rebuilt, nothing is read', async () => {
    const { app, bridge, server, clock, press } = await readyApp();
    await press(TAP);
    expect(focusOf(bridge)).toBe(0);
    clock.ms += 61000;
    const before = bridge.calls.length;
    await bridge.emit(SWIPE_DOWN);
    await app.settled();
    expect(screenOf(bridge)).toBe('menu');
    expect(focusOf(bridge)).toBe(1);
    // Words in place, the focus text before the first column; no rebuild and no picture, so the
    // logo and the status picture stay up (the minute that passed moved the clock and the card too).
    expect(callNames(bridge, before)).toEqual(['upgrade:clock', 'upgrade:focus', 'upgrade:col0', 'upgrade:cardValues']);
    clock.ms += 1000;
    const again = bridge.calls.length;
    await bridge.emit(SWIPE_DOWN);
    await app.settled();
    expect(callNames(bridge, again)).toEqual(['upgrade:focus', 'upgrade:col0']);
    await press(SWIPE_UP);
    expect(server.urls).toHaveLength(1);
    // The same swipe reported again 100 ms later is folded, and a tap 100 ms after that is its tail.
    clock.ms += 100;
    await bridge.emit(SWIPE_DOWN);
    expect(focusOf(bridge)).toBe(1);
    clock.ms += 100;
    await bridge.emit(TAP);
    expect(screenOf(bridge)).toBe('menu');
    // A tap after the tail window opens the row in focus, whether a text or a system event reports it.
    clock.ms += 400;
    await bridge.emit({ textEvent: { containerID: 4, containerName: 'col0' } });
    await app.settled();
    expect(screenOf(bridge)).toBe('stops');
  });

  it('on a list the ends stop quietly, and a swipe up walks back: no wrap, no call at an end', async () => {
    const { bridge, press } = await readyApp();
    await press(TAP);
    const seen = [];
    for (let i = 0; i < 5; i += 1) { await press(SWIPE_DOWN); seen.push(focusOf(bridge)); }
    expect(seen).toEqual([1, 2, 3, 3, 3]);
    const atEnd = bridge.calls.length;
    await press(SWIPE_DOWN);
    expect(bridge.calls).toHaveLength(atEnd);
    for (let i = 0; i < 5; i += 1) await press(SWIPE_UP);
    expect(focusOf(bridge)).toBe(0);
    expect(bridge.calls.filter(([name]) => name === 'rebuild')).toHaveLength(1);
  });

  it('a long list turns its page past the eighth row: five upgrades at most, and back on the last row of the page before', async () => {
    const { bridge, press } = await readyApp(longToday());
    await press(TAP);
    await press(rowTap(1));
    expect(headOf(bridge)).toBe('Stops 16   Thu 11 Mar   Day 2 of 5');
    expect(footOf(bridge)).toContain('Page 1 of 2');
    for (let i = 0; i < 7; i += 1) await press(SWIPE_DOWN);
    expect(focusOf(bridge)).toBe(7);
    const before = bridge.calls.length;
    await press(SWIPE_DOWN);
    expect(focusOf(bridge)).toBe(0);
    expect(footOf(bridge)).toContain('Page 2 of 2');
    const turn = callNames(bridge, before);
    expect(turn.every((call) => call.startsWith('upgrade:'))).toBe(true);
    expect(turn.slice(0, 2)).toEqual(['upgrade:focus', 'upgrade:col0']);
    expect(turn.at(-1)).toBe('upgrade:foot');
    expect(turn.length).toBeLessThanOrEqual(5);
    await press(SWIPE_UP);
    expect(focusOf(bridge)).toBe(7);
    expect(footOf(bridge)).toContain('Page 1 of 2');
  });

  it('on a fixed screen a swipe is no input: nothing is drawn', async () => {
    const bare = setupApp();
    await bare.app.start();
    await bare.app.settled();
    const calls = bare.bridge.calls.length;
    await bare.press(SWIPE_DOWN);
    expect(bare.bridge.calls).toHaveLength(calls);
  });
});

describe('taps', () => {
  it('a second tap inside the gap is dropped, and one after it counts', async () => {
    const { bridge, clock } = await readyApp();
    clock.ms += 1000;
    await bridge.emit(TAP);
    expect(screenOf(bridge)).toBe('menu');
    clock.ms += 200;
    await bridge.emit(TAP);
    expect(screenOf(bridge)).toBe('menu');
    clock.ms += 100;
    await bridge.emit(TAP);
    expect(screenOf(bridge)).toBe('detail');
  });

  it('with the tap gap set to 400 ms a tap reported twice 350 ms apart moves one step', async () => {
    const { app, bridge, clock } = await readyApp();
    await app.setSetting('tapGap', '400');
    expect(readItem(bridge, KEYS.settings).tapGap).toBe(400);
    clock.ms += 1000;
    await bridge.emit(TAP);
    clock.ms += 350;
    await bridge.emit(TAP);
    expect(screenOf(bridge)).toBe('menu');
    clock.ms += 400;
    await bridge.emit(TAP);
    expect(screenOf(bridge)).toBe('detail');
  });

  it('on a list a tap opens the row in focus once: the same tap reported by a text and a system event is one tap', async () => {
    const { app, bridge, clock, press } = await readyApp();
    await press(TAP);
    await press(SWIPE_DOWN);
    clock.ms += 1000;
    await bridge.emit({ textEvent: { containerID: 4, containerName: 'col0' } });
    await bridge.emit(TAP);
    await app.settled();
    // Stops, not the first stop of that list: the second report fell inside the tap gap.
    expect(screenOf(bridge)).toBe('stops');
  });

  it('a double tap is never held back by the gate', async () => {
    const { bridge, clock, app } = await readyApp();
    clock.ms += 5000;
    await bridge.emit(SWIPE_DOWN);
    clock.ms += 50;
    await bridge.emit(DOUBLE_TAP);
    await app.settled();
    expect(headOf(bridge)).toBe(HOME);
  });
});
