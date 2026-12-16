// The stream of readings and the map picture in the running plugin: the stream runs while the Route
// page is up and at no other time, and the map is sent seldom. Invented places.
import { describe, it, expect } from 'vitest';
import { TAP, DOUBLE_TAP, SWIPE_DOWN, SWIPE_UP } from './test-kit.js';
import { chooseItem, screenOf } from './test-feed.js';
import { CLOSED, ENTER, STREAM, START, WALK, reading, routed, named, onRoute, stateOf, openRoute, askRoute } from './test-routed.js';

describe('the stream of readings', () => {
  it('starts on entering the Route page, with the agreed options, and stops on the double tap', async () => {
    const made = await routed();
    await made.openStop('Ramen lunch');
    expect(named(made.bridge, 'watch')).toEqual([]);
    await made.press(TAP);
    expect(named(made.bridge, 'watch')).toEqual([['watch', STREAM]]);
    await made.press(DOUBLE_TAP);
    expect(named(made.bridge, 'unwatch')).toHaveLength(1);
    expect(made.bridge.stream.listener).toBeNull();
  });

  it.each([
    ['the page closing', (made) => made.bridge.emit(CLOSED)], ['Unlink', (made) => made.app.unlink()],
    ['Location off', (made) => made.app.setSetting('location', 'false')], ['Directions off', (made) => made.app.setSetting('directions', 'false')],
  ])('stops on %s, which also drops the route', async (name, act) => {
    const made = await routed();
    await askRoute(made);
    expect(made.bridge.stream.listener).not.toBeNull();
    await act(made);
    await made.flush();
    expect(made.bridge.stream.listener).toBeNull();
    expect(onRoute(made.bridge) && name !== 'the page closing').toBe(false);
    // Whatever comes next, the old route is gone: opening the page again is Ready, with no request.
    if (name === 'Location off') await made.app.setSetting('location', 'true');
    if (name === 'Directions off') await made.app.setSetting('directions', 'true');
    if (name === 'the page closing') await made.app.reopen();
    if (name !== 'Unlink') {
      await made.flush();
      // Opened again, the plugin stands on the launch Menu: a press on Home opens it.
      if (onRoute(made.bridge)) await made.press(DOUBLE_TAP);
      if (screenOf(made.bridge) === 'menu') await made.press(TAP);
      await openRoute(made);
      expect(stateOf(made)).toBe('Ready');
    }
    expect(made.server.posts).toHaveLength(1);
  });

  it('coming back to the front arms it again', async () => {
    const made = await routed();
    await openRoute(made);
    await made.bridge.emit(ENTER);
    await made.flush();
    expect(named(made.bridge, 'unwatch')).toHaveLength(1);
    expect(named(made.bridge, 'watch')).toHaveLength(2);
    expect(made.bridge.stream.listener).not.toBeNull();
    expect(made.server.posts).toEqual([]);
  });

  it('a stream that falls silent: one single reading after 20 s, started anew after 60 s, both on the tick', async () => {
    let answers = true;
    const made = await routed({ reading: () => (answers ? reading(START.lat, START.lng) : null) });
    await openRoute(made);
    const before = made.asks().length;
    answers = false;
    made.clock.ms += 15000;
    await made.app.tick();
    expect(named(made.bridge, 'watch')).toHaveLength(1);
    made.clock.ms += 15000;
    await made.app.tick();
    await made.flush();
    expect(made.asks().length).toBeGreaterThan(before);
    made.clock.ms += 45000;
    await made.app.tick();
    expect([named(made.bridge, 'unwatch').length, named(made.bridge, 'watch').length]).toEqual([1, 2]);
  });

  it('standing still on a route: the stream gives nothing, yet it is never started anew and the page never reads No position', async () => {
    const made = await routed();
    await askRoute(made);
    for (let i = 0; i < 20; i += 1) {
      made.clock.ms += 15000;
      await made.app.tick();
      await made.flush();
      expect(made.bridge.words().turn).toBe('Right\n440 m');
    }
    expect([named(made.bridge, 'unwatch').length, named(made.bridge, 'watch').length]).toEqual([0, 1]);
    expect(made.server.posts).toHaveLength(1);
  });

  it.each([
    [{ v: 1, linked: true, ok: false, reason: 'none' }, false], [{ v: 1, linked: true, ok: false, reason: 'busy' }, false],
    [{ v: 1, linked: true, ok: false, reason: 'setup' }, false], [{ v: 1, linked: true, ok: false, reason: 'far' }, false],
    [{ v: 1, linked: true, ok: false, reason: 'service' }, true], ['offline', true],
  ])('after the answer %j the stream runs: %s (only where a reading feeds the next request)', async (answer, runs) => {
    const made = await routed();
    await askRoute(made, answer);
    expect(made.bridge.stream.listener !== null).toBe(runs);
  });

  it('a host without a stream leaves the Route page working on single readings', async () => {
    const made = await routed({ stream: false });
    await askRoute(made);
    expect(made.bridge.words().turn).toBe('Right\n440 m');
  });

  it('never runs on any other screen', async () => {
    const made = await routed();
    for (const event of [TAP, DOUBLE_TAP, SWIPE_DOWN, SWIPE_UP]) await made.press(event);
    await made.openStop('Ramen lunch');
    await made.press(SWIPE_DOWN);
    await made.press(DOUBLE_TAP);
    await chooseItem(made, 'All days');
    for (let i = 0; i < 5; i += 1) { made.clock.ms += 15000; await made.app.tick(); }
    expect(named(made.bridge, 'watch')).toEqual([]);
  });
});

describe('the map picture', () => {
  it('is not sent again for a few metres, nor within ten seconds; a walk later it is', async () => {
    const made = await routed();
    await askRoute(made);
    const maps = () => named(made.bridge, 'image').filter(([, name]) => name === 'map').length;
    expect(maps()).toBe(1);
    made.clock.ms += 20000;
    made.bridge.stream.listener(reading(START.lat + 0.00002, START.lng));
    await made.flush();
    expect(maps()).toBe(1);
    made.clock.ms += 5000;
    made.bridge.stream.listener(reading(32.8011, START.lng));
    await made.flush();
    expect(maps()).toBe(2);
    made.clock.ms += 5000;
    made.bridge.stream.listener(reading(32.8025, START.lng));
    await made.flush();
    expect(maps()).toBe(2);
    expect(made.bridge.words().turn).toBe('Right\n70 m');
  });

  it('two slow maps switch the map alone off: the arrow, the rail and the other pictures stay', async () => {
    const made = await routed();
    made.server.route = WALK;
    await openRoute(made);
    // The map alone is slow, as the largest picture would be.
    const send = made.bridge.image;
    made.bridge.image = function slowMap(data) { this.imageDelayMs = data.containerName === 'map' ? 1500 : 0; return send.call(this, data); };
    await made.press(TAP);
    await made.flush();
    expect(made.bridge.page.imageObject.map((entry) => entry.containerName)).toEqual(['logo', 'status', 'arrow', 'map']);
    made.clock.ms += 20000;
    made.bridge.stream.listener(reading(32.8011, START.lng));
    await made.flush();
    expect(made.bridge.page.imageObject.map((entry) => entry.containerName)).toEqual(['logo', 'status', 'arrow']);
    expect(made.app.status().trouble).toBe('');
    expect(made.bridge.words().turn).toBe('Right\n220 m');
  });
});
