// Select mode on the glasses, through the whole plugin: tap to select, swipe to move, tap to open;
// the Menu after the last row and on a long press. Invented trips, a fake bridge.
import { describe, it, expect } from 'vitest';
import { tokyo, LIVE_ID } from '../../js/lib/hud-test-kit.js';
import { TAP, DOUBLE_TAP, SWIPE_DOWN, SWIPE_UP, LONG_PRESS, LONG_RELEASE, listTap } from './test-kit.js';
import { screenOf, threeTrips, readyApp, longToday, callNames, headOf, footOf, rowsOf, selectedOf } from './test-feed.js';

const HOME = 'Home   Thu 11 Mar   Day 2 of 5';
const MOVE = ['upgrade:dtimes', 'upgrade:dnames', 'upgrade:stimes', 'upgrade:snames'];
const HINTS = ['\u25b2\u25bc Move', '\u25cf Open', '\u25cf\u25cf Back', '\u2501 Menu'];
const lineCount = (words) => words.split('\n').length;
// The budget of a page, read from what the bridge was given: at most 8 texts and 4 pictures, one
// box that takes the input, and no text with more lines than its box holds.
function budget(bridge) {
  const texts = bridge.page.textObject ?? [];
  return {
    texts: texts.length <= 8, pictures: (bridge.page.imageObject ?? []).length <= 4,
    capture: texts.filter((box) => box.isEventCapture === 1).length === 1,
    held: texts.every((box) => lineCount(box.content) * 27 <= box.height + 4),
  };
}
const SOUND = { texts: true, pictures: true, capture: true, held: true };

describe('select mode', () => {
  it('Home, tap, down twice, tap opens that stop; double tap lands on the plain Home', async () => {
    const { bridge, press } = await readyApp();
    await press(TAP);
    expect(screenOf(bridge)).toBe('select');
    expect(headOf(bridge)).toBe('Select   Thu 11 Mar   Day 2 of 5');
    expect(footOf(bridge)).toEqual(HINTS);
    // It starts on the next stop, both of its lines bright; the box of the plain page is gone.
    expect(selectedOf(bridge)).toBe('10:30   Hakata to Kumamoto   JR Kyushu   About 1h 35m   In 30 min   Open to book');
    expect(bridge.words().box).toBeUndefined();
    await press(SWIPE_DOWN);
    await press(SWIPE_DOWN);
    expect(selectedOf(bridge)).toBe('Suizenji Garden');
    await press(TAP);
    expect(screenOf(bridge)).toBe('detail');
    expect(bridge.words().what).toContain('Suizenji Garden');
    expect(footOf(bridge)).toContain('\u25cf\u25cf Home');
    await press(DOUBLE_TAP);
    expect(screenOf(bridge)).toBe('day');
    expect(headOf(bridge)).toBe(HOME);
    expect(bridge.words().box).toBe(' ');
    // The next tap starts on the next stop again.
    await press(TAP);
    expect(selectedOf(bridge)).toContain('Hakata to Kumamoto');
  });

  it('the selected row is the one bright text, every other row at the lowest level', async () => {
    const { bridge, press } = await readyApp();
    await press(TAP);
    const levels = Object.fromEntries(bridge.page.textObject.map((box) => [box.containerName, box.textColor]));
    expect(levels).toMatchObject({ dtimes: 1, dnames: 1, stimes: 4, snames: 4 });
    const rows = (name) => bridge.words()[name].split('\n');
    rows('snames').forEach((line, i) => expect([i, line === ' ' || rows('dnames')[i] === ' ']).toEqual([i, true]));
    expect(rows('dnames').filter((line) => line !== ' ')).toHaveLength(6);
  });

  it('a move is words changed in place: no rebuild and no picture sent', async () => {
    const { bridge, press } = await readyApp();
    await press(TAP);
    for (const swipe of [SWIPE_DOWN, SWIPE_DOWN, SWIPE_UP, SWIPE_UP, SWIPE_UP]) {
      const before = bridge.calls.length;
      await press(swipe);
      expect(callNames(bridge, before)).toEqual(MOVE);
    }
  });

  it('entering and leaving are one rebuild each, with the four pictures of the page', async () => {
    const { bridge, press } = await readyApp();
    const page = ['rebuild', 'image:logo', 'image:status', 'image:railA', 'image:railB'];
    let before = bridge.calls.length;
    await press(TAP);
    expect(callNames(bridge, before)).toEqual(page);
    before = bridge.calls.length;
    await press(DOUBLE_TAP);
    expect(callNames(bridge, before)).toEqual(page);
    expect(headOf(bridge)).toBe(HOME);
  });

  it('past the last row stands the Menu: on a full page the rows move up in place, and a tap opens the menu', async () => {
    const { bridge, press } = await readyApp();
    await press(TAP);
    for (let i = 0; i < 4; i += 1) await press(SWIPE_DOWN);
    // The page is full: the Menu row is not in view yet, and the footer says where it is.
    expect(footOf(bridge)).toEqual([...HINTS, 'Menu below']);
    expect(bridge.words().dtimes).not.toContain('Menu');
    const before = bridge.calls.length;
    await press(SWIPE_DOWN);
    expect(selectedOf(bridge)).toBe('Menu');
    expect(bridge.words().stimes.split('\n')[7]).toBe('Menu');
    expect(callNames(bridge, before)).toEqual([...MOVE, 'upgrade:foot', 'image:railA', 'image:railB']);
    // The end: one more swipe draws nothing.
    const drawn = bridge.calls.length;
    await press(SWIPE_DOWN);
    expect(bridge.calls).toHaveLength(drawn);
    await press(TAP);
    expect(screenOf(bridge)).toBe('menu');
    expect(rowsOf(bridge)).toEqual(['All days', 'Trips', 'Tutorial']);
    await press(DOUBLE_TAP);
    expect([screenOf(bridge), headOf(bridge)]).toEqual(['day', HOME]);
  });

  it('swipes in select mode never change the day and never read the feed, at either end', async () => {
    const { bridge, press, server, clock } = await readyApp();
    clock.ms += 5 * 60000;
    await press(TAP);
    const reads = server.urls.length;
    for (const swipe of [...Array(12).fill(SWIPE_DOWN), ...Array(14).fill(SWIPE_UP)]) {
      await press(swipe);
      expect(headOf(bridge)).toBe('Select   Thu 11 Mar   Day 2 of 5');
    }
    expect(footOf(bridge)).toEqual([...HINTS, 'First stop']);
    expect(server.urls).toHaveLength(reads);
    await press(DOUBLE_TAP);
    expect(headOf(bridge)).toBe(HOME);
  });

  it('on another day it starts on the first row, and the double tap is back on that day', async () => {
    const { bridge, press } = await readyApp();
    await press(SWIPE_DOWN);
    const day = headOf(bridge);
    expect(day).toBe('Tomorrow   Fri 12 Mar   Day 3 of 5');
    await press(TAP);
    expect(headOf(bridge)).toBe('Select   Fri 12 Mar   Day 3 of 5');
    expect(bridge.words().stimes.split('\n')[0] + bridge.words().snames.split('\n')[0]).not.toBe('  ');
    await press(DOUBLE_TAP);
    expect(headOf(bridge)).toBe(day);
    await press(TAP);
    await press(TAP);
    expect(screenOf(bridge)).toBe('detail');
    expect(footOf(bridge)).toContain('\u25cf\u25cf Back');
    await press(DOUBLE_TAP);
    expect(headOf(bridge)).toBe(day);
  });

  it('a day of no rows has nothing to select: the tap opens the menu, as the footer says', async () => {
    const trips = threeTrips().map((trip) => (trip.id !== LIVE_ID ? trip : { ...trip, extras: {}, itinerary_days: trip.itinerary_days.map((day) => ({ ...day, activities: [] })) }));
    const { bridge, press, app } = await readyApp({ trips });
    await app.refresh();
    expect(bridge.words().anames).toBe('Stops   None');
    expect(footOf(bridge)[1]).toBe('\u25cf Menu');
    await press(TAP);
    expect(screenOf(bridge)).toBe('menu');
  });
});

describe('a long day in select mode', () => {
  it('turns the page at its edge, walks every row of the day to the Menu and back, within the budget of a page', async () => {
    const { bridge, press } = await readyApp(longToday());
    expect(footOf(bridge)).toContain('Page 2 of 3');
    await press(TAP);
    expect(selectedOf(bridge)).toBe('10:00   Stop 3   Now');
    const seen = [selectedOf(bridge)];
    const pages = new Set();
    for (const swipe of [...Array(12).fill(SWIPE_DOWN), ...Array(20).fill(SWIPE_UP)]) {
      await press(swipe);
      seen.push(selectedOf(bridge));
      pages.add(footOf(bridge).find((part) => part.startsWith('Page')));
      expect([selectedOf(bridge), budget(bridge)]).toEqual([selectedOf(bridge), SOUND]);
      expect(headOf(bridge)).toBe('Select   Thu 11 Mar   Day 2 of 5');
      for (const name of ['dtimes', 'dnames', 'stimes', 'snames']) expect(lineCount(bridge.words()[name])).toBe(8);
    }
    expect([...pages].sort()).toEqual(['Page 1 of 3', 'Page 2 of 3', 'Page 3 of 3']);
    expect(seen).toContain('Menu');
    expect(seen.at(-1)).toBe('07:00   Stop 0');
    expect(footOf(bridge)).toEqual([...HINTS, 'First stop', 'Page 1 of 3']);
    // The sixteen rows of the day, each on a page, and the Menu.
    expect(new Set(seen).size).toBe(17);
    // Back on the page it was entered on, whatever page the selection walked to.
    await press(DOUBLE_TAP);
    expect(headOf(bridge)).toBe(HOME);
    expect(footOf(bridge)).toContain('Page 2 of 3');
  });

  it('on an earlier page of today it starts on the first row of that page', async () => {
    const { bridge, press } = await readyApp(longToday());
    await press(SWIPE_UP);
    expect(footOf(bridge)).toContain('Page 1 of 3');
    await press(TAP);
    expect(selectedOf(bridge)).toBe('07:00   Stop 0');
    expect(footOf(bridge)).toEqual([...HINTS, 'First stop', 'Page 1 of 3']);
    await press(DOUBLE_TAP);
    expect(headOf(bridge)).toBe('Today   Thu 11 Mar   Day 2 of 5');
  });
});

describe('the long press', () => {
  it('opens the menu from the plain page, once, and a click reported with the press or the lift opens nothing', async () => {
    const { bridge, clock, app } = await readyApp();
    const emit = async (event, after) => { clock.ms += after; await bridge.emit(event); await app.settled(); };
    await emit(LONG_PRESS, 5000);
    expect(screenOf(bridge)).toBe('menu');
    const drawn = bridge.calls.length;
    // A click 100 ms behind the press, a second report of the press, the lift, a click with the lift.
    await emit(TAP, 100);
    await emit(LONG_PRESS, 300);
    await emit(LONG_RELEASE, 400);
    await emit(TAP, 100);
    expect(bridge.calls).toHaveLength(drawn);
    expect(screenOf(bridge)).toBe('menu');
    expect(rowsOf(bridge)).toEqual(['All days', 'Trips', 'Tutorial']);
    // A tap the wearer makes after it opens the item in focus.
    await emit(TAP, 1000);
    expect(headOf(bridge)).toBe('Days 5   Kyushu in spring');
  });

  it('opens the menu from select mode too, in its place: double tap lands on the plain day page', async () => {
    const { bridge, press, hold } = await readyApp();
    await press(TAP);
    await press(SWIPE_DOWN);
    await hold();
    expect(screenOf(bridge)).toBe('menu');
    await press(DOUBLE_TAP);
    expect([screenOf(bridge), headOf(bridge)]).toEqual(['day', HOME]);
  });

  it('right after a tap it is the system\'s own gesture: the plugin leaves it alone', async () => {
    const { bridge, clock, app, press } = await readyApp();
    await press(TAP);
    clock.ms += 800;
    await bridge.emit(LONG_PRESS);
    await app.settled();
    expect(screenOf(bridge)).toBe('select');
  });

  it('does nothing on a menu, a list, a stop or a fixed page', async () => {
    const { bridge, press, hold } = await readyApp();
    await hold();
    for (const next of [null, TAP]) {
      if (next) await press(next);
      const drawn = bridge.calls.length;
      await hold();
      expect(bridge.calls).toHaveLength(drawn);
    }
    await press(DOUBLE_TAP);
    await press(TAP);
    await press(TAP);
    const drawn = bridge.calls.length;
    await hold();
    expect(bridge.calls).toHaveLength(drawn);
    expect(screenOf(bridge)).toBe('detail');
  });
});

describe('the long press in the Display test', () => {
  it('shows on the Taps page as it arrives, ungated: the press, a click with it, the release', async () => {
    const { app, bridge, clock, press } = await readyApp();
    await app.startProbe();
    for (let i = 0; i < 4; i += 1) await press(TAP);
    await press(listTap(0));
    for (const [event, after] of [[LONG_PRESS, 2000], [TAP, 30], [LONG_RELEASE, 700]]) { clock.ms += after; await bridge.emit(event); await app.settled(); }
    expect(bridge.words().labels.split('\n')).toEqual(['Long press', 'Tap', 'Release']);
    expect(bridge.words().values.split('\n')).toEqual(['First', '30 ms', '700 ms']);
  });
});

describe('select mode while the day moves on', () => {
  it('the minute tick changes words in place: the clock and the countdown, on whichever pair holds it', async () => {
    const { app, bridge, clock, press } = await readyApp();
    await press(TAP);
    let before = bridge.calls.length;
    clock.ms = tokyo('2027-03-11', '10:01');
    await app.tick();
    await app.settled();
    expect(callNames(bridge, before)).toEqual(['upgrade:clock', 'upgrade:snames']);
    expect(bridge.words().snames).toContain('In 29 min');
    await press(SWIPE_DOWN);
    before = bridge.calls.length;
    clock.ms = tokyo('2027-03-11', '10:03');
    await app.tick();
    await app.settled();
    expect(callNames(bridge, before)).toEqual(['upgrade:clock', 'upgrade:dnames']);
    expect(bridge.words().dnames).toContain('In 27 min');
  });

  it('the selection stays on its stop, by its key, when a stop passes and after a read of the feed', async () => {
    const { app, bridge, clock, press } = await readyApp();
    await press(TAP);
    await press(SWIPE_DOWN);
    await press(SWIPE_DOWN);
    expect(selectedOf(bridge)).toBe('Suizenji Garden');
    clock.ms = tokyo('2027-03-11', '12:31');
    await app.tick();
    await app.settled();
    expect(screenOf(bridge)).toBe('select');
    expect(selectedOf(bridge)).toBe('Suizenji Garden');
    await app.refresh();
    expect(selectedOf(bridge)).toBe('Suizenji Garden');
    await press(TAP);
    expect(bridge.words().what).toContain('Suizenji Garden');
  });

  it('a selected row that no page shows any more gives way to the next row shown, and swipe and tap follow the bright row', async () => {
    const { app, bridge, clock, press } = await readyApp();
    await press(TAP);
    await press(SWIPE_UP);
    expect(selectedOf(bridge)).toBe('Check out   Hakata Riverside Inn');
    // Two stops pass: the now window of Home has no room left for the check-out row.
    clock.ms = tokyo('2027-03-11', '12:31');
    await app.tick();
    await app.settled();
    expect(screenOf(bridge)).toBe('select');
    expect(JSON.stringify(bridge.words())).not.toContain('Check out');
    const bright = selectedOf(bridge);
    expect(bright).not.toBe('');
    // The selection moves from the bright row, one row a swipe, and back onto it.
    await press(SWIPE_DOWN);
    const below = selectedOf(bridge);
    expect(below).not.toBe(bright);
    await press(SWIPE_UP);
    expect(selectedOf(bridge)).toBe(bright);
    // And a tap opens the bright row, not the hidden one.
    await press(TAP);
    expect(screenOf(bridge)).toBe('detail');
    expect(bridge.words().what).not.toContain('Check out');
    expect(bright).toContain(bridge.words().what.split('\n')[0].trim());
  });

  it('a selected stop that leaves the plan gives way to the plain day page', async () => {
    const { app, bridge, server, press } = await readyApp();
    await press(TAP);
    await press(SWIPE_DOWN);
    expect(selectedOf(bridge)).toContain('Ramen lunch');
    server.trips = threeTrips().map((trip) => (trip.id !== LIVE_ID ? trip
      : { ...trip, itinerary_days: trip.itinerary_days.map((day) => ({ ...day, activities: day.activities.filter((stop) => stop.id !== 'b3') })) }));
    await app.refresh();
    expect([screenOf(bridge), headOf(bridge)]).toEqual(['day', HOME]);
  });

  it('a return to the foreground (the system menu closing) draws select mode whole, where it was', async () => {
    const { app, bridge, press } = await readyApp();
    await press(TAP);
    await press(SWIPE_DOWN);
    const before = bridge.calls.length;
    await bridge.emit({ sysEvent: { eventType: 4 } });
    await app.settled();
    expect(callNames(bridge, before)[0]).toBe('rebuild');
    expect(selectedOf(bridge)).toContain('Ramen lunch');
  });
});
