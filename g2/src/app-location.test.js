// Location in the running plugin: when the phone is asked where it is, and that the answer goes
// nowhere but into the words on the glasses. An invented trip and an invented position.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { KEYS } from './store.js';
import { DEFAULT_SETTINGS } from './settings.js';
import { LOCATE_TIMEOUT_MS } from './position.js';
import { placedTrip, LIVE_ID } from '../../js/lib/hud-test-kit.js';
import { TAP, DOUBLE_TAP, SWIPE_DOWN, listTap, TOKEN } from './test-kit.js';
import { readyApp, linkedStore, threeTrips, screenOf, chooseItem, rowTap, rowsOf, headOf, openStop, selectedOf } from './test-feed.js';
import { located, READING, SECRETS, LATE_MORNING } from './test-located.js';

const CLOSED = { sysEvent: { eventType: 7 } };
const never = () => new Promise(() => {});

afterEach(() => vi.restoreAllMocks());

describe('Location off', () => {
  it('is how the plugin starts, and how a record of 0.3.1 reads', async () => {
    const fresh = await located({ location: null });
    expect(fresh.app.status().settings.location).toBe(false);
    const old = await located({ location: null, stored: linkedStore({ [KEYS.settings]: { v: 1, rail: 'dots', tapGap: 400, dim: false } }) });
    expect(old.app.status().settings).toEqual({ v: 1, rail: 'dots', tapGap: 400, dim: false, location: false, directions: false, diagnostics: false });
    expect([...fresh.asks(), ...old.asks()]).toEqual([]);
  });

  it('the phone is never asked: not at launch, on a tick, on any screen or in the Display test', async () => {
    const made = await located({ location: false, at: LATE_MORNING });
    const { app, bridge, press, clock, flush, asks, openStop } = made;
    for (let i = 0; i < 6; i += 1) { clock.ms += 15000; await app.tick(); }
    await openStop('Ramen lunch');
    expect(screenOf(bridge)).toBe('detail');
    await press(SWIPE_DOWN);
    await press(DOUBLE_TAP);
    await chooseItem(made, 'All days');
    await press(DOUBLE_TAP);
    await chooseItem(made, 'Trips');
    await press(DOUBLE_TAP);
    await press(SWIPE_DOWN);
    await app.startProbe();
    for (let i = 0; i < 4; i += 1) await press(TAP);
    await press(listTap(0));
    await press(SWIPE_DOWN);
    await bridge.emit({ sysEvent: { eventType: 4 } });
    await app.refresh();
    await flush();
    expect(asks()).toEqual([]);
    expect(JSON.stringify(bridge.words())).not.toMatch(/About \d+ (m|km)\b|Here/);
  });

  it('every page is the page of a plugin whose host has no such call at all', async () => {
    const off = await located({ location: false, at: LATE_MORNING });
    const trips = [placedTrip({ id: LIVE_ID }), ...threeTrips().slice(1)];
    const bare = await readyApp({ trips, at: LATE_MORNING, stored: linkedStore({ [KEYS.a]: { v: 1, id: LIVE_ID, syncedAt: LATE_MORNING, refs: false, trip: trips[0] } }) });
    expect(typeof bare.bridge.locate).toBe('undefined');
    expect(off.bridge.page).toEqual(bare.bridge.page);
    await off.openStop('Ramen lunch');
    await openStop(bare, 'Ramen lunch');
    expect(off.bridge.page).toEqual(bare.bridge.page);
  });
});

describe('switching Location on', () => {
  it('asks the phone once, at that moment, with the time limit of one reading', async () => {
    const { app, flush, asks, bridge } = await located({ location: false });
    await app.setSetting('location', 'true');
    await flush();
    expect(asks()).toEqual([['locate', LOCATE_TIMEOUT_MS]]);
    expect(JSON.parse(bridge.items.get(KEYS.settings))).toEqual({ ...DEFAULT_SETTINGS, location: true });
    // Choosing On again is no change and asks nothing.
    await app.setSetting('location', 'true');
    await app.setSetting('rail', 'dots');
    await flush();
    expect(asks()).toHaveLength(1);
  });

  it('switching it off forgets the reading: the distance leaves the screen and nothing more is asked', async () => {
    const { app, bridge, flush, asks, openStop, clock } = await located();
    await openStop('Ramen lunch');
    expect(bridge.words().what).toBe('Ramen lunch\n \nAbout 600 m NE');
    await app.setSetting('location', 'false');
    await flush();
    expect(bridge.words().what).toBe('Ramen lunch\n \n ');
    const before = asks().length;
    clock.ms += 300000;
    await app.tick();
    await flush();
    expect(asks()).toHaveLength(before);
    // On again: the old reading is not shown while the new one is on its way.
    expect(JSON.parse(bridge.items.get(KEYS.settings)).location).toBe(false);
  });

  it('is kept over a relaunch, and unlink keeps it as it keeps the other settings', async () => {
    const { app, bridge } = await located({ location: false });
    await app.setSetting('location', 'true');
    const again = await located({ location: null, stored: linkedStore({ [KEYS.settings]: JSON.parse(bridge.items.get(KEYS.settings)) }) });
    expect(again.app.status().settings.location).toBe(true);
    await again.app.unlink();
    expect(again.app.status().settings.location).toBe(true);
  });
});

describe('when the phone is asked', () => {
  it('a stop with a place asks; a stop without one does not', async () => {
    const made = await located();
    expect(made.asks()).toEqual([]);          // 10:00: the train is next, and the plan has no place for it
    await made.openStop('Hakata to Kumamoto');
    expect(screenOf(made.bridge)).toBe('detail');
    expect(made.asks()).toEqual([]);
    await made.press(DOUBLE_TAP);
    await made.openStop('Ramen lunch');
    expect(made.asks()).toEqual([['locate', LOCATE_TIMEOUT_MS]]);
    expect(made.bridge.words().what).toBe('Ramen lunch\n \nAbout 600 m NE');
  });

  it('Home asks only when its next stop has a place', async () => {
    const early = await located();
    expect(headOf(early.bridge)).toBe('Home   Thu 11 Mar   Day 2 of 5');
    expect(early.asks()).toEqual([]);
    const later = await located({ at: LATE_MORNING });
    expect(later.asks()).toEqual([['locate', LOCATE_TIMEOUT_MS]]);
    expect(later.bridge.words().anames).toContain('Ramen lunch   Booked 12:30 for 2\nIn 1h 30m   About 600 m NE');
    // A day that is not today has no next stop.
    await later.press(SWIPE_DOWN);
    await later.flush();
    expect(later.asks()).toHaveLength(1);
  });

  it('the menu, the days and the trips never ask', async () => {
    const made = await located();
    const { bridge, press, hold, clock, app, flush, asks } = made;
    for (const [item, screen] of [['All days', 'days'], ['Trips', 'trips']]) {
      await hold();
      expect(screenOf(bridge)).toBe('menu');
      clock.ms += 120000;
      await app.tick();
      await press(rowTap(rowsOf(bridge).indexOf(item)));
      expect(screenOf(bridge)).toBe(screen);
      clock.ms += 120000;
      await app.tick();
      await press(DOUBLE_TAP);
      await flush();
    }
    expect(asks()).toEqual([]);
  });

  it('select mode over Home asks as Home does: the distance still stands on the next stop, selected or not', async () => {
    const { bridge, press, app, clock, flush, asks } = await located({ at: LATE_MORNING });
    expect(asks()).toHaveLength(1);
    await press(TAP);
    expect(screenOf(bridge)).toBe('select');
    expect(selectedOf(bridge)).toContain('About 600 m NE');
    await press(SWIPE_DOWN);
    expect(bridge.words().dnames).toContain('About 600 m NE');
    for (let i = 0; i < 5; i += 1) { clock.ms += 15000; await app.tick(); await flush(); }
    expect(asks()).toHaveLength(2);
    // Over a day that is not today there is no next stop, and nothing is asked.
    await press(DOUBLE_TAP);
    await press(SWIPE_DOWN);
    await press(TAP);
    for (let i = 0; i < 5; i += 1) { clock.ms += 15000; await app.tick(); await flush(); }
    expect(asks()).toHaveLength(2);
  });

  it('one reading when the screen comes up, and one more only once a minute has passed, noticed on the tick', async () => {
    const { app, clock, flush, asks } = await located({ at: LATE_MORNING });
    expect(asks()).toHaveLength(1);
    for (let i = 0; i < 3; i += 1) { clock.ms += 15000; await app.tick(); await flush(); }
    expect(asks()).toHaveLength(1);
    clock.ms += 15000;
    await app.tick();
    await flush();
    expect(asks()).toHaveLength(2);
    // Moving between screens inside the minute asks nothing more.
    clock.ms += 5000;
    await app.tick();
    expect(asks()).toHaveLength(2);
  });

  it('a second screen inside the minute uses the reading held, with no new call', async () => {
    const made = await located({ at: LATE_MORNING });
    await made.openStop('Suizenji Garden');
    expect(made.asks()).toHaveLength(1);
    expect(made.bridge.words().what).toMatch(/^( \n)?Suizenji Garden\n( \n)?About \d km (E|SE|NE)$/);
  });

  it('the closed page drops the reading and asks nothing until the plugin is opened again', async () => {
    const { app, bridge, clock, flush, asks, press } = await located({ at: LATE_MORNING });
    expect(asks()).toHaveLength(1);
    expect(bridge.words().anames).toContain('About 600 m NE');
    await bridge.emit(CLOSED);
    // Nothing asks while the page is closed: not the tick, and not a draw the phone page causes.
    clock.ms += 90000;
    await app.tick();
    await app.setSetting('tapGap', '400');
    await flush();
    expect(asks()).toHaveLength(1);
    expect(app.status().state).toBe('ready');
    // Opened again half a minute later, on the Menu, which asks nothing; Home is one press on. The
    // reading taken before is gone, so the first Home drawn has no distance, and the phone is asked anew.
    const drawn = [];
    for (const name of ['create', 'rebuild', 'upgrade']) {
      const real = bridge[name];
      bridge[name] = async (given) => { drawn.push(JSON.stringify(given)); return real.call(bridge, given); };
    }
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    const answer = bridge.locate;
    bridge.locate = async (timeoutMs) => { const reading = await answer.call(bridge, timeoutMs); await held; return reading; };
    await app.reopen();
    await flush();
    expect(screenOf(bridge)).toBe('menu');
    expect(asks()).toHaveLength(1);
    await press(TAP);
    await flush();
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.join('')).not.toMatch(/About 600 m/);
    expect(asks()).toHaveLength(2);
    release();
    await flush();
    expect(bridge.words().anames).toContain('About 600 m NE');
  });

  it('Location switched on from the phone page while the glasses page is closed keeps no reading', async () => {
    const { app, bridge, clock, flush, asks, press } = await located({ location: false, at: LATE_MORNING });
    await bridge.emit(CLOSED);
    // The one request of the switch is still made (the permission prompt), its answer forgotten.
    await app.setSetting('location', 'true');
    await flush();
    expect(asks()).toHaveLength(1);
    const drawn = [];
    for (const name of ['create', 'rebuild', 'upgrade']) {
      const real = bridge[name];
      bridge[name] = async (given) => { drawn.push(JSON.stringify(given)); return real.call(bridge, given); };
    }
    bridge.locate = async (timeoutMs) => { bridge.calls.push(['locate', timeoutMs]); return never(); };
    clock.ms += 10000;
    await app.reopen();
    await press(TAP);
    await flush();
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.join('')).not.toMatch(/About \d+ (m|km)|Here/);
    expect(asks()).toHaveLength(2);
  });

  it('unlink drops the reading: linking again a moment later starts with no distance', async () => {
    const { app, bridge, flush, asks } = await located({ at: LATE_MORNING });
    await app.unlink();
    await flush();
    expect(screenOf(bridge)).toBe('fixed');
    expect(JSON.stringify(bridge.words())).not.toMatch(/About|Here/);
    expect(asks()).toHaveLength(1);
    // The host is slow this time, so only a reading kept from before could put a distance up.
    bridge.locate = async (timeoutMs) => { bridge.calls.push(['locate', timeoutMs]); return never(); };
    await app.link(TOKEN);
    await flush();
    expect(bridge.words().anames).toContain('Ramen lunch   Booked 12:30 for 2\nIn 1h 30m');
    expect(bridge.words().anames).not.toContain('About 600 m');
    expect(asks()).toHaveLength(2);
  });
});

describe('refused, no fix, or a host that never answers', () => {
  const pagesOf = async (made) => {
    const home = structuredClone(made.bridge.page);
    await made.openStop('Ramen lunch');
    return [home, structuredClone(made.bridge.page)];
  };

  it('every screen is the screen with Location off', async () => {
    const off = await pagesOf(await located({ location: false, at: LATE_MORNING }));
    for (const reading of [null, undefined, {}, { latitude: 0, longitude: 0 }, { latitude: 'x', longitude: 130 }, () => { throw new Error('refused'); }]) {
      const made = await located({ at: LATE_MORNING, reading: reading === undefined ? () => undefined : reading });
      expect(made.asks().length).toBeGreaterThan(0);
      expect(await pagesOf(made)).toEqual(off);
    }
  });

  it('a host that never answers is given up after the guard, and the screens stay as they are', async () => {
    const waits = [];
    const made = await located({ at: LATE_MORNING, reading: never, guard: async (ms) => { waits.push(ms); } });
    expect(waits).toEqual([12000]);
    expect(made.bridge.words().anames).toContain('Ramen lunch   Booked 12:30 for 2\nIn 1h 30m');
    expect(JSON.stringify(made.bridge.words())).not.toMatch(/About \d+ (m|km)\b|Here/);
  });

  it('a reading that grew old leaves the screen: after three minutes without a new one the distance is gone', async () => {
    let answer = READING;
    const { app, bridge, clock, flush } = await located({ at: LATE_MORNING, reading: () => answer });
    expect(bridge.words().anames).toContain('About 600 m NE');
    answer = null;
    clock.ms += 170000;
    await app.tick();
    await flush();
    expect(bridge.words().anames).toContain('About 600 m NE');
    clock.ms += 15000;
    await app.tick();
    await flush();
    expect(bridge.words().anames).not.toContain('About 600 m');
  });
});

describe('the position stays on the phone', () => {
  it('is in no storage write, no request, no status, no log and no screen: only its words are', async () => {
    const logs = ['log', 'info', 'warn', 'error', 'debug', 'trace'].map((name) => vi.spyOn(console, name).mockImplementation(() => {}));
    const made = await located({ at: LATE_MORNING });
    const { app, bridge, backup, server, seen, press, clock, flush, openStop } = made;
    const screens = [];
    const draw = (name) => { const real = bridge[name]; bridge[name] = async (given) => { screens.push(JSON.stringify(given)); return real.call(bridge, given); }; };
    for (const name of ['create', 'rebuild', 'upgrade']) draw(name);
    // A session that touches everything: both screens with a distance, the lists, a setting, a
    // choice of trip, reads of the feed, the Display test with its Location page, and the tick.
    await openStop('Ramen lunch');
    expect(bridge.words().what).toContain('About 600 m NE');
    await press(DOUBLE_TAP);
    await app.setSetting('dim', 'false');
    await app.setSetting('location', 'false');
    await app.setSetting('location', 'true');
    await flush();
    await app.refresh();
    await app.chooseTrip(threeTrips()[1].id);
    await app.chooseTrip(null);
    await flush();
    await app.startProbe();
    for (let i = 0; i < 3; i += 1) await press(TAP);
    await flush();
    expect(bridge.words().values).toMatch(/^On\nYes\n\d+\.\d s\n23 m\n214°\n\d+ s$/);
    clock.ms += 20000;
    await app.tick();
    await app.endProbe();
    await flush();
    await bridge.emit({ sysEvent: { eventType: 4 } });
    await flush();

    const stored = JSON.stringify([bridge.writes, [...bridge.items], backup.writes]);
    const sent = JSON.stringify(server.requests);
    const reported = JSON.stringify([seen, app.status()]);
    const drawn = JSON.stringify(screens);
    expect(bridge.writes.length).toBeGreaterThan(5);
    expect(backup.writes.length).toBeGreaterThan(5);
    expect(server.requests.length).toBeGreaterThan(2);
    expect(seen.length).toBeGreaterThan(10);
    for (const secret of SECRETS) {
      expect([secret, 'stored', stored.includes(secret)]).toEqual([secret, 'stored', false]);
      expect([secret, 'sent', sent.includes(secret)]).toEqual([secret, 'sent', false]);
      expect([secret, 'reported', reported.includes(secret)]).toEqual([secret, 'reported', false]);
      expect([secret, 'drawn', drawn.includes(secret)]).toEqual([secret, 'drawn', false]);
    }
    // Every request is the plain read of the feed: an address with the code, the version and at
    // most a trip id, and no body.
    for (const { url, init } of server.requests) {
      expect(url).toMatch(/^https:\/\/project\.example\/functions\/v1\/trip-calendar\/[0-9a-f]{64}\.json\?v=2(&trip=[0-9a-f-]{36})?$/);
      expect(init.method).toBe('GET');
      expect(init.body).toBeUndefined();
      expect(init.headers).toBeUndefined();
    }
    for (const spy of logs) expect(spy).not.toHaveBeenCalled();
    // The only keys ever written are the ones the plugin had before Location.
    expect([...new Set(bridge.writes.map(([key]) => key))].every((key) => /^trippy\.(g2\.(link|settings|choice|list|trip\.[ab])|widget\.\w+|hud\.v1)$/.test(key))).toBe(true);
    expect(drawn).toContain('About 600 m NE');
  });

  it('the rows the phone page gets from the Display test say how the reading went, and not where', async () => {
    const { app, press, flush } = await located();
    await app.startProbe();
    for (let i = 0; i < 3; i += 1) await press(TAP);
    await flush();
    const rows = app.status().probe.rows;
    expect(rows.map((row) => row.label)).toEqual(['Display test', 'Image 1', 'Image 2', 'Image 3', 'Location', 'Fix', 'First fix', 'Accuracy', 'Heading', 'Age']);
    expect(rows.slice(4).map((row) => row.value)).toEqual(['On', 'Yes', expect.stringMatching(/^\d+\.\d s$/), '23 m', '214°', expect.stringMatching(/^\d+ s$/)]);
  });

  it('the Location page asks on entering it, at most every five seconds, and not on the pages beside it', async () => {
    const { app, press, clock, flush, asks } = await located({ reading: null });
    await app.startProbe();
    await press(TAP);
    await press(TAP);
    expect(asks()).toEqual([]);
    await press(TAP);
    await flush();
    expect(asks()).toHaveLength(1);
    expect(app.status().probe.rows.slice(-2)).toEqual([{ label: 'Location', value: 'On' }, { label: 'Fix', value: 'None' }]);
    clock.ms += 3000;
    await app.tick();
    expect(asks()).toHaveLength(1);
    clock.ms += 2000;
    await app.tick();
    await flush();
    expect(asks()).toHaveLength(2);
    await press(TAP);
    clock.ms += 60000;
    await app.tick();
    expect(asks()).toHaveLength(2);
  });
});
