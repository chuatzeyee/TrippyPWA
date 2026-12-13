// The plugin on the glasses: every way through the screens, stored data, the minute tick and the
// foreground. Swipes, the gate and taps are in app-swipes.test.js; trips, settings and the Display
// test in app-trips.test.js.
import { describe, it, expect } from 'vitest';
import { KEYS } from './store.js';
import { tokyo, LIVE_ID } from '../../js/lib/hud-test-kit.js';
import { TAP, DOUBLE_TAP, SWIPE_DOWN, SWIPE_UP, listTap } from './test-kit.js';
import { setupApp, screenOf, threeTrips, readyApp, linkedStore, callNames, headOf, footOf } from './test-feed.js';

const FOREGROUND = { sysEvent: { eventType: 4 } };
const HOME = 'Home   Thu 11 Mar   Day 2 of 5';
const exits = (bridge) => bridge.calls.filter(([name]) => name === 'exit');

describe('Home and the menu', () => {
  it('Home: the header says so, the next stop is boxed with its countdown, three pictures', async () => {
    const { bridge } = await readyApp();
    expect(headOf(bridge)).toBe(HOME);
    expect(bridge.words()).toMatchObject({ clock: '10:00', box: ' ' });
    // The rest of the day just fits: no passed row stands above it, and the day is one page.
    expect(bridge.words().pnames).toBeUndefined();
    expect(bridge.words().anames).toContain('Hakata to Kumamoto   JR Kyushu   About 1h 35m\nIn 30 min');
    expect(footOf(bridge)).toEqual(['Swipe Days', 'Tap Menu', 'Double tap Exit', 'Kyushu in spring']);
    expect([...bridge.pictures.keys()]).toEqual(['pips', 'railA', 'railB']);
  });

  it('next stop: tap, tap; double tap is back on Home', async () => {
    const { bridge, press } = await readyApp();
    await press(TAP);
    expect(headOf(bridge)).toBe('Menu   Thu 11 Mar   Day 2 of 5');
    expect(bridge.words().list).toEqual(['Next stop', 'Stops', 'All days', 'Trips']);
    expect(bridge.words().foot).toBe('Swipe Move   Tap Open   Double tap Back');
    await press(listTap(0));
    expect(screenOf(bridge)).toBe('detail');
    expect(headOf(bridge)).toBe('Stop 5 of 9   Thu 11 Mar   Day 2 of 5');
    expect(bridge.words()).toMatchObject({ pill: 'In 30 min', body: expect.stringContaining('Hakata to Kumamoto') });
    await press(DOUBLE_TAP);
    expect(headOf(bridge)).toBe(HOME);
  });

  it('from any other page the menu opens on Home: tap, tap goes home, as the double tap does', async () => {
    const { bridge, press } = await readyApp();
    await press(SWIPE_DOWN);
    expect(headOf(bridge)).toBe('Tomorrow   Fri 12 Mar   Day 3 of 5');
    expect(footOf(bridge).slice(0, 3)).toEqual(['Swipe Days', 'Tap Menu', 'Double tap Home']);
    expect(bridge.words().box).toBeUndefined();
    expect(bridge.words().pnames).toBeUndefined();
    await press(TAP);
    expect(headOf(bridge)).toBe('Menu   Fri 12 Mar   Day 3 of 5');
    expect(bridge.words().list).toEqual(['Home', 'Stops', 'All days', 'Trips']);
    await press(listTap(0));
    expect(headOf(bridge)).toBe(HOME);
    await press(SWIPE_DOWN);
    await press(SWIPE_DOWN);
    await press(DOUBLE_TAP);
    expect(headOf(bridge)).toBe(HOME);
    expect(exits(bridge)).toEqual([]);
  });

  it('any day: Menu, All days, tap; the days stand in plain order and the home day opens on Home', async () => {
    const { bridge, press } = await readyApp();
    await press(TAP);
    await press(listTap(2));
    expect(headOf(bridge)).toBe('Days 5   Kyushu in spring');
    expect(bridge.words().list.slice(0, 2)).toEqual(['Day 1  Wed 10 Mar  Arrive in Fukuoka', 'Today  Thu 11 Mar  South to Kumamoto']);
    await press(listTap(0));
    expect(headOf(bridge)).toBe('Yesterday   Wed 10 Mar   Day 1 of 5');
    expect(footOf(bridge)).toEqual(['Swipe Days', 'Tap Menu', 'Double tap Home', 'First day', 'Kyushu']);
    await press(TAP);
    expect(bridge.words().list[0]).toBe('Home');
    await press(listTap(2));
    expect(screenOf(bridge)).toBe('days');
    await press(listTap(1));
    expect(headOf(bridge)).toBe(HOME);
    expect(footOf(bridge)).toContain('Double tap Exit');
  });

  it('exit: double tap on Home opens the system exit dialog at once, and on a fixed screen too', async () => {
    const { bridge, press } = await readyApp();
    await press(DOUBLE_TAP);
    expect(exits(bridge)).toEqual([['exit', 1]]);
    const bare = setupApp();
    await bare.app.start();
    expect(bare.bridge.words().head).toBe('Home');
    await bare.press(DOUBLE_TAP);
    expect(bare.bridge.calls.at(-1)).toEqual(['exit', 1]);
  });

  it('the exit hint stands exactly where the header says Home', async () => {
    const { bridge, press } = await readyApp();
    const seen = [];
    const note = () => seen.push([headOf(bridge).startsWith('Home'), footOf(bridge).includes('Double tap Exit')]);
    for (let i = 0; i < 6; i += 1) { await press(SWIPE_UP); note(); }
    for (let i = 0; i < 12; i += 1) { await press(SWIPE_DOWN); note(); }
    expect(seen.every(([home, exit]) => home === exit)).toBe(true);
    expect(seen.filter(([home]) => home)).toHaveLength(1);
  });
});

describe('stops and stop detail', () => {
  it('a stop opened from Stops takes the place of the list: swipe steps through the day, double tap lands on the day page', async () => {
    const { bridge, press } = await readyApp();
    await press(TAP);
    await press(listTap(1));
    expect(headOf(bridge)).toBe('Stops 9   Thu 11 Mar   Day 2 of 5');
    expect(bridge.words().foot).toBe('Swipe Move   Tap Open   Double tap Back   Ahead 7   Earlier 2');
    const at = bridge.words().list.findIndex((item) => item.includes('Ramen lunch'));
    await press(listTap(at));
    expect(bridge.words().body).toContain('Ramen lunch');
    expect(headOf(bridge)).toBe('Stop 6 of 9   Thu 11 Mar   Day 2 of 5');
    let taps = 0;
    while (bridge.words().body.includes('Ramen lunch') && taps < 6) { await press(TAP); taps += 1; }
    expect(bridge.words().body).toContain('Suizenji Garden');
    while (bridge.words().body.includes('Suizenji Garden') && taps < 12) { await press(SWIPE_UP); taps += 1; }
    expect(bridge.words().body).toContain('Ramen lunch');
    expect(bridge.words().foot).toMatch(/Page \d of \d$/);
    await press(DOUBLE_TAP);
    expect(headOf(bridge)).toBe(HOME);
  });

  it('the ends of the day stop quietly: the last stop says so, and a tap or a swipe there draws nothing', async () => {
    const { bridge, press } = await readyApp();
    await press(TAP);
    await press(listTap(0));
    for (let i = 0; i < 20 && !bridge.words().foot.includes('Last stop'); i += 1) await press(SWIPE_DOWN);
    expect(bridge.words().foot).toMatch(/^Swipe Stops {3}Double tap Back {3}Last stop/);
    expect(headOf(bridge)).toBe('Stop 9 of 9   Thu 11 Mar   Day 2 of 5');
    const drawn = bridge.calls.length;
    await press(SWIPE_DOWN);
    await press(TAP);
    expect(bridge.calls).toHaveLength(drawn);
    for (let i = 0; i < 30 && !bridge.words().foot.includes('First stop'); i += 1) await press(SWIPE_UP);
    expect(headOf(bridge)).toBe('Stop 1 of 9   Thu 11 Mar   Day 2 of 5');
    const first = bridge.calls.length;
    await press(SWIPE_UP);
    expect(bridge.calls).toHaveLength(first);
    expect(headOf(bridge)).toContain('Thu 11 Mar');
  });

  it('home is never more than two double taps away, and the exit dialog three', async () => {
    const { bridge, press } = await readyApp();
    await press(SWIPE_DOWN);
    await press(TAP);
    await press(listTap(1));
    await press(listTap(0));
    expect(screenOf(bridge)).toBe('detail');
    await press(DOUBLE_TAP);
    expect(headOf(bridge)).toBe('Tomorrow   Fri 12 Mar   Day 3 of 5');
    await press(DOUBLE_TAP);
    expect(headOf(bridge)).toBe(HOME);
    expect(exits(bridge)).toEqual([]);
    await press(DOUBLE_TAP);
    expect(exits(bridge)).toEqual([['exit', 1]]);
  });
});

describe('stored data', () => {
  it('what this build stored (link, trips, choice, settings) draws Home at once, with no relink', async () => {
    const stored = linkedStore({
      [KEYS.settings]: { v: 1, rail: 'dots', tapGap: 400, dim: false },
      [KEYS.choice]: { v: 1, tripId: null },
    });
    const made = setupApp({ stored, mode: 'offline' });
    await made.app.start();
    await made.app.settled();
    expect(headOf(made.bridge)).toBe(HOME);
    expect(made.app.status()).toMatchObject({ linked: true, state: 'ready', settings: { rail: 'dots', tapGap: 400, dim: false } });
    expect(made.bridge.page.imageObject ?? []).toEqual([]);
    expect(footOf(made.bridge)).toContain('Sync failed');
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
    expect(headOf(bridge)).toBe(HOME);
  });

  it('a return to the foreground draws the page whole, and reads the feed only when the last read is old', async () => {
    const { app, bridge, server, clock, press } = await readyApp();
    clock.ms = tokyo('2027-03-11', '10:05');
    const before = bridge.calls.length;
    await bridge.emit(FOREGROUND);
    await app.settled();
    expect(callNames(bridge, before)[0]).toBe('rebuild');
    expect(server.urls).toHaveLength(1);
    clock.ms = tokyo('2027-03-11', '10:16');
    await bridge.emit(FOREGROUND);
    expect(server.urls).toHaveLength(2);
    // When it was read stands on the menu card, not in the footer of the day.
    expect(bridge.words().foot).not.toContain('Synced');
    await press(TAP);
    expect(bridge.words().cardLabels.split('\n')).toContain('Synced');
    expect(bridge.words().cardValues.split('\n')).toContain('10:16');
  });

  it('a stop that leaves the plan while it is open gives way to the day page under it', async () => {
    const { app, bridge, server, press } = await readyApp();
    await press(TAP);
    await press(listTap(1));
    await press(listTap(bridge.words().list.findIndex((item) => item.includes('Ramen lunch'))));
    expect(bridge.words().body).toContain('Ramen lunch');
    server.trips = threeTrips().map((trip) => (trip.id !== LIVE_ID ? trip
      : { ...trip, itinerary_days: trip.itinerary_days.map((day) => ({ ...day, activities: day.activities.filter((stop) => stop.id !== 'b3') })) }));
    await app.refresh();
    expect(screenOf(bridge)).toBe('day');
    expect(headOf(bridge)).toBe(HOME);
  });

  it('at midnight a day swiped to as tomorrow is today: Home, with the exit hint', async () => {
    const { app, bridge, press, clock } = await readyApp();
    await press(SWIPE_DOWN);
    expect(footOf(bridge)).toContain('Double tap Home');
    clock.ms = tokyo('2027-03-12', '00:01');
    await app.tick();
    expect(headOf(bridge)).toBe('Home   Fri 12 Mar   Day 3 of 5');
    expect(footOf(bridge)).toContain('Double tap Exit');
  });
});
