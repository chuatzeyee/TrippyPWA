// Directions in the running plugin, under the fake bridge: when a position is sent (one tap on Ask,
// and nothing else), when the stream of readings runs (the Route page, and nothing else), and that
// neither the route nor a reading reaches storage, the status or the phone page. Invented places.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { TAP, DOUBLE_TAP, SWIPE_DOWN, SWIPE_UP, TOKEN } from './test-kit.js';
import { screenOf, chooseItem, footOf, headOf } from './test-feed.js';
import { located, READING, SECRETS, LATE_MORNING } from './test-located.js';
import { phoneView } from './phone-view.js';
import { WORDS } from './words.js';
import { ENTER, STOP, START, reading, routed, named, onRoute, stateOf, openRoute, askRoute } from './test-routed.js';

afterEach(() => vi.restoreAllMocks());

describe('Directions off', () => {
  it('the tap on a Stop is Next, the footer says so, and no request and no stream ever happen on a tour of the plugin', async () => {
    const made = await located({ stream: true, at: LATE_MORNING });
    const { app, bridge, server, press, clock, flush, openStop } = made;
    await openStop('Ramen lunch');
    expect(footOf(bridge)).toContain(WORDS.tapNext);
    expect(footOf(bridge)).not.toContain(WORDS.tapRoute);
    // The tap goes on as it always did: the second page of this stop, then the next stop.
    await press(TAP);
    expect(footOf(bridge).at(-1)).toBe('Page 2 of 2');
    await press(TAP);
    expect(screenOf(bridge)).toBe('detail');
    expect(bridge.words().what).toContain('Suizenji Garden');
    for (const event of [TAP, TAP, SWIPE_UP, SWIPE_DOWN, DOUBLE_TAP, TAP, DOUBLE_TAP, SWIPE_DOWN, SWIPE_UP]) await press(event);
    await chooseItem(made, 'All days');
    await press(DOUBLE_TAP);
    await chooseItem(made, 'Trips');
    await press(DOUBLE_TAP);
    for (let i = 0; i < 8; i += 1) { clock.ms += 15000; await app.tick(); }
    await bridge.emit(ENTER);
    await flush();
    expect(server.posts).toEqual([]);
    expect(server.requests.every(({ init }) => init.method === 'GET')).toBe(true);
    expect([...named(bridge, 'watch'), ...named(bridge, 'unwatch')].filter(([name]) => name === 'watch')).toEqual([]);
  });

  it('Directions stored on with Location off is not in force: the tap is Next and nothing is asked or sent', async () => {
    const made = await located({ location: false, directions: true, stream: true, at: LATE_MORNING });
    await made.openStop('Ramen lunch');
    expect(footOf(made.bridge)).toContain(WORDS.tapNext);
    await made.press(TAP);
    expect(onRoute(made.bridge)).toBe(false);
    expect([made.server.posts, made.asks(), named(made.bridge, 'watch')]).toEqual([[], [], []]);
  });
});

describe('Directions on', () => {
  it('a stop with a place says Route in its footer; one without keeps Next and its tap goes on', async () => {
    const made = await routed();
    await made.openStop('Ramen lunch');
    expect(footOf(made.bridge)).toContain(WORDS.tapRoute);
    expect(footOf(made.bridge)).not.toContain(WORDS.tapNext);
    await made.press(DOUBLE_TAP);
    await made.openStop('JR Limited Express');
    expect(footOf(made.bridge)).toContain(WORDS.tapNext);
    await made.press(TAP);
    expect(onRoute(made.bridge)).toBe(false);
    expect(made.server.posts).toEqual([]);
  });

  it('the swipe on a Stop still walks the stops', async () => {
    const made = await routed();
    await made.openStop('Ramen lunch');
    await made.press(SWIPE_DOWN);
    await made.press(SWIPE_DOWN);
    expect(made.bridge.words().what).toContain('Suizenji Garden');
    expect(onRoute(made.bridge)).toBe(false);
  });

  it('the tap opens Ready, which says what would be sent and sends nothing, however long it stays up', async () => {
    const made = await routed();
    await openRoute(made);
    expect(headOf(made.bridge)).toBe('Route   Thu 11 Mar   Day 2 of 5');
    expect(stateOf(made)).toBe('Ready');
    expect(made.bridge.words().values).toBe('Position and stop\nTrippy, then Geoapify\nOpenStreetMap\n ');
    expect(made.bridge.words().what).toBe(' \nRamen lunch\nAbout 600 m NE');
    expect(footOf(made.bridge)).toEqual([WORDS.tapAsk, WORDS.toHome]);
    for (let i = 0; i < 12; i += 1) { made.clock.ms += 15000; await made.app.tick(); }
    made.bridge.stream.listener(reading(START.lat, START.lng));
    await made.flush();
    expect(made.server.posts).toEqual([]);
  });

  it('the second tap sends one request: the code and the two places in the body, none of them in the address', async () => {
    const made = await routed();
    await askRoute(made);
    expect(made.server.posts).toHaveLength(1);
    const [{ url, body }] = made.server.posts;
    expect(url).toBe('https://project.example/functions/v1/trip-route');
    expect(JSON.parse(body)).toEqual({ v: 1, t: TOKEN, from: { lat: 32.79912, lng: 130.70346 }, to: { lat: 32.8031, lng: 130.7079 } });
    expect(headOf(made.bridge)).toBe('Route   Ramen lunch');
    expect(made.bridge.words().turn).toBe('Right\n440 m');
    expect(made.bridge.words().labels).toBe('Head\nOnto\nTo go');
    expect(made.bridge.words().values).toBe('N\nMomiji Row\n860 m   12 min');
    expect([...made.bridge.pictures.keys()].sort()).toEqual(['arrow', 'logo', 'map', 'status']);
    expect(footOf(made.bridge)).toEqual([WORDS.swipeSteps, WORDS.tapNext, WORDS.toHome, 'Page 1 of 2']);
  });

  it('walking updates the words from the readings alone: no further request, however far', async () => {
    const made = await routed();
    await askRoute(made);
    made.clock.ms += 5000;
    made.bridge.stream.listener(reading(32.8011, START.lng));
    await made.flush();
    expect(made.bridge.words().turn).toBe('Right\n220 m');
    made.clock.ms += 5000;
    made.bridge.stream.listener(reading(STOP.lat, 130.7050));
    await made.flush();
    expect(made.bridge.words().turn).toMatch(/^Arrive\n2\d0 m$/);
    expect(made.server.posts).toHaveLength(1);
  });

  it('tap and swipe turn to the Steps page and back; a tap on the last page does nothing and sends nothing', async () => {
    const made = await routed();
    await askRoute(made);
    await made.press(TAP);
    expect(headOf(made.bridge)).toBe('Steps 3   Ramen lunch');
    expect(made.bridge.words().word).toBe('Start\nRight\nArrive\n \n \n \n \n ');
    expect(made.bridge.words().name.split('\n').slice(0, 2)).toEqual(['Tsubaki Lane', 'Momiji Row']);
    expect(footOf(made.bridge)).toEqual([WORDS.swipeSteps, WORDS.toHome, 'Page 2 of 2']);
    await made.press(TAP);
    await made.press(SWIPE_DOWN);
    expect(headOf(made.bridge)).toBe('Steps 3   Ramen lunch');
    await made.press(SWIPE_UP);
    expect(headOf(made.bridge)).toBe('Route   Ramen lunch');
    expect(made.server.posts).toHaveLength(1);
  });

  it('a double tap lands on the day page; the route is kept and shows again with no request', async () => {
    const made = await routed();
    await askRoute(made);
    await made.press(DOUBLE_TAP);
    expect(screenOf(made.bridge)).toBe('day');
    await openRoute(made);
    expect(made.bridge.words().turn).toBe('Right\n440 m');
    expect(made.server.posts).toHaveLength(1);
  });

  it.each([
    [{ v: 1, linked: true, ok: false, reason: 'none' }, 'No route'], [{ v: 1, linked: true, ok: false, reason: 'busy' }, 'Busy'],
    [{ v: 1, linked: true, ok: false, reason: 'setup' }, 'Not set up'], [{ v: 1, linked: true, ok: false, reason: 'service' }, 'Failed'],
    [{ v: 1, linked: true, ok: false, reason: 'far' }, 'Too far'], ['offline', 'Offline'], ['down', 'Failed'], [{ v: 1, linked: true, ok: true, route: {} }, 'Failed'],
  ])('the answer %j reads %s, and nothing is tried again by itself', async (answer, words) => {
    const made = await routed();
    await askRoute(made, answer);
    expect(stateOf(made)).toBe(words);
    // In the 15 seconds after a request no tap is offered, and one made all the same asks nothing.
    expect(footOf(made.bridge)).toEqual([WORDS.toHome]);
    await made.press(TAP);
    await made.flush();
    expect(made.server.posts).toHaveLength(1);
    for (let i = 0; i < 8; i += 1) { made.clock.ms += 15000; await made.app.tick(); }
    expect(made.server.posts).toHaveLength(1);
    expect(footOf(made.bridge)).toEqual(words === 'Too far' ? [WORDS.toHome] : [WORDS.tapRetry, WORDS.toHome]);
    // Retry is one more request, and only after the tap.
    if (words !== 'Too far') {
      await made.press(TAP);
      await made.flush();
      expect(made.server.posts).toHaveLength(2);
    }
  });

  it('no position: nothing is sent', async () => {
    const made = await routed({ reading: null });
    await askRoute(made);
    expect(stateOf(made)).toBe('No position');
    expect(made.server.posts).toEqual([]);
  });

  it('here and too far are decided on the phone, with nothing sent', async () => {
    const here = await routed({ reading: reading(STOP.lat + 0.0001, STOP.lng) });
    await askRoute(here);
    expect([stateOf(here), here.server.posts.length]).toEqual(['Here', 0]);
    // A stop the reading puts past a sane walk is not offered a Route page at all: the tap is Next.
    const far = await routed({ reading: reading(STOP.lat - 1, STOP.lng) });
    await far.openStop('Ramen lunch');
    expect(far.bridge.words().what).toContain('About 110 km N');
    expect(footOf(far.bridge)).not.toContain(WORDS.tapRoute);
    await far.press(TAP);
    await far.flush();
    expect([onRoute(far.bridge), far.server.posts.length]).toEqual([false, 0]);
  });

  it('a reading that puts the stop too far after its Route page is up reads Too far, with the limit and nothing sent', async () => {
    let at = null;
    const made = await routed({ reading: () => at });
    await openRoute(made);
    at = reading(STOP.lat - 1, STOP.lng);
    await made.press(TAP);
    await made.flush();
    expect([stateOf(made), made.server.posts.length]).toEqual(['Too far', 0]);
    expect(made.bridge.words().values).toBe('3 km\n \n \n ');
  });

  it('off route says so after three readings and asks nothing; the tap there is one new request', async () => {
    // The phone answers a single reading with the place the wearer has wandered to.
    const at = { now: READING };
    const made = await routed({ reading: () => at.now });
    await askRoute(made);
    for (const lng of [130.7025, 130.7023, 130.7021]) { at.now = reading(32.8005, lng); made.clock.ms += 5000; made.bridge.stream.listener(at.now); await made.flush(); }
    expect(made.bridge.words().turn).toBe('Off route\n ');
    expect(made.bridge.words().labels).toBe('Stop\n \n ');
    expect(footOf(made.bridge)).toEqual([WORDS.swipeSteps, WORDS.tapAsk, WORDS.toHome, 'Page 1 of 2']);
    for (let i = 0; i < 8; i += 1) { made.clock.ms += 15000; await made.app.tick(); }
    expect(made.server.posts).toHaveLength(1);
    await made.press(TAP);
    await made.flush();
    expect(made.server.posts).toHaveLength(2);
    expect(JSON.parse(made.server.posts[1].body).from).toEqual({ lat: 32.8005, lng: 130.7021 });
  });

  it('arriving says Arrived, drops the route and stops the stream', async () => {
    const made = await routed();
    await askRoute(made);
    made.clock.ms += 5000;
    made.bridge.stream.listener(reading(STOP.lat, STOP.lng - 0.0001));
    await made.flush();
    expect(stateOf(made)).toBe('Arrived');
    expect(made.bridge.stream.listener).toBeNull();
    expect(footOf(made.bridge)).toEqual([WORDS.toHome]);
    await made.press(TAP);
    expect(made.server.posts).toHaveLength(1);
  });

  it('a link the function no longer knows reads the feed, which shows Not linked', async () => {
    const made = await routed();
    made.server.mode = 'unlinked';
    await askRoute(made, { v: 1, linked: false });
    await made.flush();
    expect(screenOf(made.bridge)).toBe('fixed');
    expect(made.server.posts).toHaveLength(1);
  });

  it('after 45 seconds without a reading the distance gives way to No position and As of', async () => {
    const made = await routed({ reading: () => (made.quiet ? null : READING) });
    await askRoute(made);
    made.quiet = true;
    made.clock.ms += 50000;
    await made.app.tick();
    await made.flush();
    expect(made.bridge.words().turn).toBe('Right\nNo position');
    expect(made.bridge.words().labels.split('\n')).toContain('As of');
  });
});

describe('nothing of it is kept or shown beyond the glasses', () => {
  it('no reading and no part of the route is in a storage write, the status, the phone page, a log or an address', async () => {
    const logs = ['log', 'info', 'warn', 'error', 'debug', 'trace'].map((name) => vi.spyOn(console, name).mockImplementation(() => {}));
    const made = await routed();
    await askRoute(made);
    made.clock.ms += 5000;
    made.bridge.stream.listener({ ...READING, latitude: 32.8001234 });
    await made.flush();
    await made.press(TAP);
    await made.app.setSetting('dim', 'false');
    await made.app.refresh();
    made.clock.ms += 15000;
    await made.app.tick();
    await made.flush();
    const stored = JSON.stringify([made.bridge.writes, [...made.bridge.items], made.backup.writes]);
    const reported = JSON.stringify([made.seen, made.app.status(), made.seen.map(phoneView)]);
    const addresses = JSON.stringify(made.server.urls);
    for (const secret of [...SECRETS, '32.8001', '32.79912', '130.70346', 'Momiji Row', 'Tsubaki']) {
      expect([secret, 'stored', stored.includes(secret)]).toEqual([secret, 'stored', false]);
      expect([secret, 'reported', reported.includes(secret)]).toEqual([secret, 'reported', false]);
      expect([secret, 'address', addresses.includes(secret)]).toEqual([secret, 'address', false]);
    }
    // The one request that carries a place is the POST the tap asked for; every other is the plain read of the feed.
    expect(made.server.requests.filter(({ init }) => init.method !== 'GET')).toHaveLength(1);
    for (const { init } of made.server.requests.filter((request) => request.init.method === 'GET')) expect(init.body).toBeUndefined();
    expect(Object.keys(made.app.status()).sort()).toEqual(['card', 'choice', 'dayLine', 'demo', 'linked', 'probe', 'refused', 'settings', 'state', 'stored', 'syncFailed', 'syncing', 'synced', 'tripTitle', 'trips', 'trouble'].sort());
    expect([...new Set(made.bridge.writes.map(([key]) => key))].every((key) => /^trippy\.(g2\.(link|settings|choice|list|trip\.[ab])|widget\.\w+|hud\.v1)$/.test(key))).toBe(true);
    for (const spy of logs) expect(spy).not.toHaveBeenCalled();
  });
});
