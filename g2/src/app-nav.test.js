// The plugin on the glasses: every way through the screens with its tap count, taps and swipes,
// the minute tick and the foreground. Trips, settings and the Display test are in app-trips.test.js.
import { describe, it, expect } from 'vitest';
import { KEYS } from './store.js';
import { tokyo, LIVE_ID } from '../../js/lib/hud-test-kit.js';
import { TAP, DOUBLE_TAP, SWIPE_DOWN, SWIPE_UP, listTap } from './test-kit.js';
import { setupApp, screenOf, threeTrips, readyApp, readItem, callNames } from './test-feed.js';

const FOREGROUND = { sysEvent: { eventType: 4 } };

describe('the plan\'s tap counts', () => {
  it('Now: the header, the boxed next stop with its countdown, three pictures', async () => {
    const { bridge } = await readyApp();
    expect(bridge.words()).toMatchObject({ head: 'Today   Thu 11 Mar   Day 2 of 5', clock: '10:00', pnames: 'Kushida Shrine', box: ' ' });
    expect(bridge.words().anames).toContain('Hakata to Kumamoto   JR Kyushu   About 1h 35m\nIn 30 min');
    expect(bridge.words().foot).toContain('Tap Menu');
    expect(bridge.words().foot).toContain('Double tap Exit');
    expect([...bridge.pictures.keys()]).toEqual(['pips', 'railA', 'railB']);
  });

  it('next stop: tap, tap', async () => {
    const { bridge, press } = await readyApp();
    await press(TAP);
    expect(bridge.words().list).toEqual(['Next stop', 'Tomorrow', 'Stops', 'All days', 'Trips']);
    await press(listTap(0));
    expect(screenOf(bridge)).toBe('detail');
    expect(bridge.words()).toMatchObject({ pill: 'In 30 min', body: expect.stringContaining('Hakata to Kumamoto') });
    await press(DOUBLE_TAP);
    expect(screenOf(bridge)).toBe('day');
  });

  it('tomorrow: tap, one focus move, tap; then walking forward is tap, tap; double tap is back on today', async () => {
    const { bridge, press } = await readyApp();
    await press(TAP);
    await press(listTap(1));
    expect(bridge.words().head).toBe('Tomorrow   Fri 12 Mar   Day 3 of 5');
    expect(bridge.words().foot).toContain('Double tap Today');
    expect(bridge.words().box).toBeUndefined();
    expect(bridge.words().pnames).toBeUndefined();
    await press(TAP);
    expect(bridge.words().list).toEqual(['Next day', 'Stops', 'All days', 'Trips']);
    await press(listTap(0));
    expect(bridge.words().head).toBe('In 2 days   Sat 13 Mar   Day 4 of 5');
    await press(TAP);
    await press(listTap(0));
    expect(bridge.words().head).toBe('In 3 days   Sun 14 Mar   Day 5 of 5');
    await press(TAP);
    expect(bridge.words().list).toEqual(['Stops', 'All days', 'Trips']);   // the last day: nothing after it
    await press(DOUBLE_TAP);
    await press(DOUBLE_TAP);
    expect(bridge.words().head).toBe('Today   Thu 11 Mar   Day 2 of 5');
    expect(bridge.calls.some(([name]) => name === 'exit')).toBe(false);
  });

  it('any day: Menu, All days, tap; today is the first row, so a plain tap is always today', async () => {
    const { bridge, press } = await readyApp();
    await press(TAP);
    await press(listTap(3));
    expect(bridge.words().list[0]).toBe('Today  Thu 11 Mar  South to Kumamoto');
    await press(listTap(4));
    expect(bridge.words().head).toBe('Yesterday   Wed 10 Mar   Day 1 of 5');
    await press(TAP);
    expect(bridge.words().list[0]).toBe('Today');
    await press(DOUBLE_TAP);
    await press(TAP);
    await press(listTap(2));
    expect(screenOf(bridge)).toBe('days');
    await press(listTap(0));
    expect(bridge.words().head).toBe('Today   Thu 11 Mar   Day 2 of 5');
    expect(bridge.words().foot).toContain('Double tap Exit');
  });

  it('exit: double tap on today\'s Now opens the system exit dialog at once, and on a fixed screen too', async () => {
    const { bridge, press } = await readyApp();
    await press(DOUBLE_TAP);
    expect(bridge.calls.filter(([name]) => name === 'exit')).toEqual([['exit', 1]]);
    const bare = setupApp();
    await bare.app.start();
    await bare.press(DOUBLE_TAP);
    expect(bare.bridge.calls.at(-1)).toEqual(['exit', 1]);
  });

  it('stops: the list, a stop, its pages, the stop after it, and back out', async () => {
    const { bridge, press } = await readyApp();
    await press(TAP);
    await press(listTap(2));
    expect(bridge.words().head).toBe('Today   Thu 11 Mar   Stops 9');
    const at = bridge.words().list.findIndex((item) => item.includes('Ramen lunch'));
    await press(listTap(at));
    expect(bridge.words().body).toContain('Ramen lunch');
    let taps = 0;
    while (bridge.words().body.includes('Ramen lunch') && taps < 6) { await press(TAP); taps += 1; }
    expect(bridge.words().body).toContain('Suizenji Garden');
    await press(DOUBLE_TAP);
    expect(screenOf(bridge)).toBe('stops');
    await press(DOUBLE_TAP);
    expect(screenOf(bridge)).toBe('day');
  });
});

describe('taps and swipes', () => {
  it('a second tap inside the gap is dropped, and one after it counts', async () => {
    const { bridge, clock } = await readyApp();
    clock.ms += 1000;
    await bridge.emit(TAP);
    expect(screenOf(bridge)).toBe('menu');
    clock.ms += 200;
    await bridge.emit(listTap(2));
    expect(screenOf(bridge)).toBe('menu');
    clock.ms += 100;
    await bridge.emit(listTap(2));
    expect(screenOf(bridge)).toBe('stops');
  });

  it('with the tap gap set to 400 ms a tap reported twice 350 ms apart moves one step', async () => {
    const { app, bridge, clock } = await readyApp();
    await app.setSetting('tapGap', '400');
    expect(readItem(bridge, KEYS.settings).tapGap).toBe(400);
    clock.ms += 1000;
    await bridge.emit(TAP);
    clock.ms += 350;
    await bridge.emit(listTap(0));
    expect(screenOf(bridge)).toBe('menu');
    clock.ms += 400;
    await bridge.emit(listTap(0));
    expect(screenOf(bridge)).toBe('detail');
  });

  it('on a list a tap that is not the list\'s own is ignored and does not use up the gap', async () => {
    const { bridge, clock, press } = await readyApp();
    await press(TAP);
    clock.ms += 1000;
    await bridge.emit({ textEvent: { containerID: 9, containerName: 'foot' } });
    await bridge.emit(TAP);
    expect(screenOf(bridge)).toBe('menu');
    await bridge.emit(listTap(2));
    expect(screenOf(bridge)).toBe('stops');
  });

  it('a tap misread as a swipe moves nothing: on a day view it reads the feed, at most once a minute', async () => {
    const { bridge, server, press, clock } = await readyApp();
    const page = JSON.stringify(bridge.page);
    await press(SWIPE_DOWN);
    await press(SWIPE_UP);
    expect(server.urls).toHaveLength(1);
    clock.ms += 60000;
    await press(SWIPE_DOWN);
    expect(server.urls).toHaveLength(2);
    expect(screenOf(bridge)).toBe('day');
    const still = (text) => text.replace(/10:0\d/g, '').replace(/In \d+ min/, '');
    expect(still(JSON.stringify(bridge.page))).toBe(still(page));
    await press(TAP);
    await press(SWIPE_DOWN);
    expect(screenOf(bridge)).toBe('menu');
    expect(server.urls).toHaveLength(2);
  });
});

describe('the minute tick and the foreground', () => {
  it('the tick changes the clock and the countdown in place: upgrades only, no rebuild, no picture, no request', async () => {
    const { app, bridge, server, clock } = await readyApp();
    const before = bridge.calls.length;
    clock.ms = tokyo('2027-03-11', '10:01');
    await app.tick();
    await app.settled();
    expect(bridge.words().clock).toBe('10:01');
    expect(bridge.words().anames).toContain('In 29 min');
    expect(callNames(bridge, before)).toEqual(['upgrade:clock', 'upgrade:anames']);
    const drawn = bridge.calls.length;
    await app.tick();
    expect(bridge.calls).toHaveLength(drawn);
    expect(server.urls).toHaveLength(1);
  });

  it('when a stop passes the page is rebuilt once, text first, then the pictures', async () => {
    const { app, bridge, clock } = await readyApp();
    const before = bridge.calls.length;
    clock.ms = tokyo('2027-03-11', '12:31');
    await app.tick();
    await app.settled();
    expect(callNames(bridge, before)).toEqual(['rebuild', 'image:pips', 'image:railA', 'image:railB']);
    expect(bridge.words().pnames).toContain('Ramen lunch');
    expect(bridge.words().anames).toContain('Dinner at the hotel\nIn 6h 29m');
  });

  it('a return to the foreground draws the page whole, and reads the feed only when the last read is old', async () => {
    const { app, bridge, server, clock } = await readyApp();
    clock.ms = tokyo('2027-03-11', '10:05');
    const before = bridge.calls.length;
    await bridge.emit(FOREGROUND);
    await app.settled();
    expect(callNames(bridge, before)[0]).toBe('rebuild');
    expect(server.urls).toHaveLength(1);
    clock.ms = tokyo('2027-03-11', '10:16');
    await bridge.emit(FOREGROUND);
    expect(server.urls).toHaveLength(2);
    expect(bridge.words().foot).toContain('Synced 10:16');
  });

  it('a stop that leaves the plan while it is open gives way to the list under it', async () => {
    const { app, bridge, server, press } = await readyApp();
    await press(TAP);
    await press(listTap(2));
    await press(listTap(bridge.words().list.findIndex((item) => item.includes('Ramen lunch'))));
    expect(bridge.words().body).toContain('Ramen lunch');
    server.trips = threeTrips().map((trip) => (trip.id !== LIVE_ID ? trip
      : { ...trip, itinerary_days: trip.itinerary_days.map((day) => ({ ...day, activities: day.activities.filter((stop) => stop.id !== 'b3') })) }));
    await app.refresh();
    expect(screenOf(bridge)).toBe('stops');
  });

  it('at midnight a day opened as tomorrow is today: the root, with the exit hint', async () => {
    const { app, bridge, press, clock } = await readyApp();
    await press(TAP);
    await press(listTap(1));
    expect(bridge.words().foot).toContain('Double tap Today');
    clock.ms = tokyo('2027-03-12', '00:01');
    await app.tick();
    expect(bridge.words().head).toBe('Today   Fri 12 Mar   Day 3 of 5');
    expect(bridge.words().foot).toContain('Double tap Exit');
  });
});

