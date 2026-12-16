// The plugin from launch to unlink: storage, the feed in both versions, a closed page and the
// actions of the phone page. Navigation, trips and settings are in app-nav.test.js.
import { describe, it, expect } from 'vitest';
import { KEYS, OLD_KEY } from './store.js';
import { CARD_KEYS } from './card.js';
import { sampleFeed, sampleTrip, sampleTripList, tokyo, LIVE_ID, SEOUL_ID, TAIPEI_ID } from '../../js/lib/hud-test-kit.js';
import { ORIGIN, TOKEN, OTHER_TOKEN, TAP, DOUBLE_TAP, SWIPE_DOWN } from './test-kit.js';
import { setupApp, screenOf, threeTrips, headOf, footOf, MORNING, rowTap, rowsOf, syncMarkOf, heroOf, callNames, focusOf } from './test-feed.js';

const HOUR_AGO = MORNING - 3600000;
const texts = (values) => Object.fromEntries(Object.entries(values).map(([key, value]) => [key, JSON.stringify(value)]));
/** Linked and read an hour ago: the list and the live trip in slot a. */
const linked = (over = {}) => texts({
  [KEYS.link]: { v: 2, link: TOKEN, refused: false },
  [KEYS.list]: { v: 1, syncedAt: HOUR_AGO, refs: false, auto: LIVE_ID, trips: sampleTripList() },
  [KEYS.a]: { v: 1, id: LIVE_ID, syncedAt: HOUR_AGO, refs: false, trip: sampleTrip({ id: LIVE_ID }) },
  ...over,
});
/** What the first version left behind: one envelope under its one key. */
const firstVersion = (over = {}) => texts({ [OLD_KEY]: { v: 1, link: TOKEN, syncedAt: HOUR_AGO, feed: sampleFeed(), ...over } });
const FEED = `${ORIGIN}/functions/v1/trip-calendar/${TOKEN}.json?v=2`;
const started = async (given) => { const made = setupApp(given); await made.app.start(); await made.app.settled(); return made; };
const read = (bridge, key) => JSON.parse(bridge.items.get(key));

describe('launch', () => {
  it('cold start: draws the stored trip before the feed is read, then reads once', async () => {
    const made = setupApp({ stored: linked(), mode: 'offline' });
    const drawn = [];
    const create = made.bridge.create;
    made.bridge.create = async (page) => { drawn.push(made.server.urls.length); return create(page); };
    await made.app.start();
    expect(drawn).toEqual([0]);
    expect(made.bridge.calls.filter(([name]) => name === 'create')).toHaveLength(1);
    expect(made.server.urls).toEqual([FEED]);
  });

  it('offline: every screen opens from storage under the broken sync mark, with no sync word anywhere', async () => {
    const made = await started({ stored: linked(), mode: 'offline' });
    const { bridge, press, hold, app } = made;
    expect(headOf(bridge)).toBe('Home   Thu 11 Mar   Day 2 of 5');
    // The mark beside the clock says the last read failed; when the trip was read is on the phone page.
    const marked = () => { expect(syncMarkOf(made)).toBe('broken'); expect(JSON.stringify(bridge.words())).not.toMatch(/Sync|09:00/); };
    marked();
    expect(app.status().synced).toBe('09:00');
    const open = async (item) => { await hold(); expect(screenOf(bridge)).toBe('menu'); marked(); await press(rowTap(item)); marked(); };
    await press(TAP);
    expect(screenOf(bridge)).toBe('select');
    marked();
    await press(TAP);
    expect(screenOf(bridge)).toBe('detail');
    marked();
    await press(DOUBLE_TAP);
    expect(screenOf(bridge)).toBe('day');
    await open(0);
    expect(screenOf(bridge)).toBe('days');
    await press(rowTap(2));
    expect(headOf(bridge)).toBe('Tomorrow   Fri 12 Mar   Day 3 of 5');
    await open(2);
    expect(screenOf(bridge)).toBe('trips');
    expect(bridge.words().foot).toBe('\u25b2\u25bc Move \u2502 \u25cf Open \u2502 \u25cf\u25cf Back');
    expect(app.status()).toMatchObject({ linked: true, state: 'ready', syncFailed: true });
  });

  it('a trip read on an earlier day says which day it was synced, on the phone page alone', async () => {
    const stored = linked({ [KEYS.a]: { v: 1, id: LIVE_ID, syncedAt: tokyo('2027-03-10', '22:10'), refs: false, trip: sampleTrip({ id: LIVE_ID }) } });
    const { app, bridge, hold } = await started({ stored, mode: 'offline' });
    await hold();
    expect(app.status().synced).toBe('Wed 10 Mar 22:10');
    expect(bridge.words().cardValues).not.toContain('22:10');
  });

  it('online: the fresh trip and list replace the stored ones and Synced is the time of this read', async () => {
    const trips = threeTrips().map((trip) => (trip.id === LIVE_ID ? { ...trip, title: 'Kyushu, changed' } : trip));
    const { app, bridge } = await started({ stored: linked(), trips });
    expect(app.status().tripTitle).toBe('Kyushu, changed');
    expect(bridge.words().foot).not.toContain('Sync');
    expect(read(bridge, KEYS.a)).toMatchObject({ v: 1, id: LIVE_ID, syncedAt: MORNING, trip: { title: 'Kyushu, changed' } });
    expect(read(bridge, KEYS.list)).toMatchObject({ syncedAt: MORNING, auto: LIVE_ID });
    expect(read(bridge, KEYS.list).trips.map((entry) => entry.title)).toEqual(['Kyushu, changed', 'Seoul long weekend', 'Taipei food run']);
    expect(bridge.items.get(KEYS.b) ?? '').toBe('');
  });

  it('not linked: the fixed screen, and no request is made', async () => {
    const { app, bridge, server, press, painter } = await started();
    expect(bridge.words()).toMatchObject({ head: 'Home', facts: 'Trippy, Settings, Calendar, Copy link\nPhone, this app, Paste link\nDemo trip\n ', foot: '\u25cf Demo \u2502 \u25cf\u25cf Exit' });
    expect(heroOf({ bridge, painter })).toBe('Not linked');
    // Not linked: the large words first, the digits of the two steps, the logo, and no sync mark at all.
    expect([...bridge.pictures.keys()]).toEqual(['hero', 'marks', 'logo']);
    // A tap there takes the demo trip (app-demo.test.js); nothing else is an input.
    await press(SWIPE_DOWN);
    expect(server.urls).toEqual([]);
    expect(app.status()).toMatchObject({ linked: false, state: 'not-linked', trips: [] });
  });

  it('no trip: the fixed screen with the sync mark, and no word of when it was read', async () => {
    const { bridge, app, painter } = await started({ stored: linked(), trips: [] });
    expect(heroOf({ bridge, painter })).toBe('None upcoming');
    expect(screenOf(bridge)).toBe('fixed');
    expect(bridge.words().foot).toBe('\u25cf Sync \u2502 \u25cf\u25cf Exit');
    expect([...bridge.pictures.keys()]).toEqual(['hero', 'logo', 'status']);
    expect(app.status().state).toBe('no-trip');
  });

  it('a plan that has ended reads as no trip when automatic finds nothing else', async () => {
    const { app } = await started({ stored: linked(), trips: [sampleTrip({ id: LIVE_ID })], at: tokyo('2027-03-20', '10:00') });
    expect(app.status().state).toBe('no-trip');
  });

  it('sync failed with nothing stored: the fixed screen, and a tap tries again', async () => {
    const { app, bridge, server, press, painter, clock } = await started({ stored: linked({ [KEYS.list]: null, [KEYS.a]: null }), mode: 'down' });
    expect(bridge.words()).toMatchObject({ foot: '\u25cf Retry \u2502 \u25cf\u25cf Exit' });
    expect(heroOf({ bridge, painter })).toBe('Failed');
    expect(screenOf(bridge)).toBe('fixed');
    expect(app.status().state).toBe('sync-failed');
    // A minute on that page moves the clock, as text: no picture is sent again.
    const before = bridge.calls.length;
    clock.ms += 60000;
    await app.tick();
    await app.settled();
    expect(callNames(bridge, before)).toEqual(['upgrade:clock']);
    server.mode = 'ok';
    await press(TAP);
    expect(server.urls).toHaveLength(2);
    // The first page of a trip in this launch: the Menu, Home in focus.
    expect(screenOf(bridge)).toBe('menu');
    expect(rowsOf(bridge)).toEqual(['Home', 'All days', 'Trips', 'Tutorial']);
  });

  it('a link turned off or reset: Not linked, the trips forgotten, the code kept for the phone page', async () => {
    const { app, bridge, painter } = await started({ stored: linked({ [KEYS.choice]: { v: 1, tripId: SEOUL_ID } }), mode: 'unlinked' });
    expect(heroOf({ bridge, painter })).toBe('Not linked');
    expect(app.status()).toMatchObject({ linked: true, refused: true, state: 'not-linked', trips: [] });
    expect(read(bridge, KEYS.link)).toEqual({ v: 2, link: TOKEN, refused: true });
    for (const key of [KEYS.list, KEYS.a, KEYS.b, KEYS.choice]) expect(bridge.items.get(key) ?? '').toBe('');
    expect(JSON.stringify([...bridge.items.values()])).not.toContain('Kyushu');
    const again = await started({ stored: Object.fromEntries(bridge.items), mode: 'offline' });
    expect(again.app.status()).toMatchObject({ refused: true, state: 'not-linked' });
    // Turned on again in Settings: the same code works without pasting it again.
    again.server.mode = 'ok';
    await again.app.refresh();
    expect(again.app.status()).toMatchObject({ refused: false, state: 'ready' });
    expect(read(again.bridge, KEYS.link).refused).toBe(false);
  });

  it('a second create (a dev reload) falls back to a rebuild', async () => {
    const { bridge } = await started({ stored: linked(), bridgeOptions: { createResult: 1 } });
    expect(bridge.calls.slice(0, 2)).toEqual([['create'], ['rebuild']]);
    expect(screenOf(bridge)).toBe('day');
  });

  it('a page the glasses refuse is replaced by one short line', async () => {
    const made = setupApp({ stored: linked(), mode: 'offline' });
    made.bridge.upgrade = async () => false;
    const rebuild = made.bridge.rebuild;
    let refused = 0;
    made.bridge.rebuild = async (page) => (page.textObject[0].containerName === 'failed' ? rebuild(page) : (refused += 1, false));
    await made.app.start();
    // The launch drew the stored trip, and the failed read changed no word of it; the menu is a new page.
    await made.press(TAP);
    expect(refused).toBeGreaterThan(0);
    expect(made.bridge.words()).toEqual({ failed: 'Display   Failed' });
  });
});

describe('a link made with the first version', () => {
  it('keeps working without linking again: the stored trip is drawn first, then the feed is read', async () => {
    const made = setupApp({ stored: firstVersion(), mode: 'offline' });
    await made.app.start();
    expect(screenOf(made.bridge)).toBe('day');
    expect(headOf(made.bridge)).toBe('Home   Thu 11 Mar   Day 2 of 5');
    await made.app.settled();
    expect(syncMarkOf(made)).toBe('broken');
    expect(made.bridge.words().foot).not.toMatch(/Sync/);
    expect(made.server.urls).toEqual([FEED]);
    expect(made.bridge.items.get(OLD_KEY)).toBe('');
    expect(read(made.bridge, KEYS.link)).toEqual({ v: 2, link: TOKEN, refused: false });
    expect(made.app.status().trips.map((row) => row.title)).toEqual(['Kyushu in spring']);
  });

  it('then meets the new function: the list arrives and the trip is stored under its real id', async () => {
    const { app, bridge } = await started({ stored: firstVersion() });
    expect(app.status()).toMatchObject({ state: 'ready', tripTitle: 'Kyushu in spring', choice: 'auto' });
    expect(app.status().trips.map((row) => row.id)).toEqual([LIVE_ID, SEOUL_ID, TAIPEI_ID]);
    expect(read(bridge, KEYS.a).id).toBe(LIVE_ID);
    expect(bridge.items.get(KEYS.b) ?? '').toBe('');
  });
});

describe('the function before its deploy (it ignores the version asked and answers version 1)', () => {
  it('the whole plugin runs on it: the trip shows, and the Trips list holds the stored trip alone', async () => {
    const { app, bridge, server, press, hold } = await started({ stored: linked({ [KEYS.list]: null, [KEYS.a]: null }), version: 1 });
    expect(server.urls).toEqual([FEED]);
    expect(screenOf(bridge)).toBe('day');
    expect(read(bridge, KEYS.list)).toMatchObject({ auto: LIVE_ID, trips: [] });
    await hold();
    await press(rowTap(1));
    expect(headOf(bridge)).toBe('Trips 1   Kyushu in spring');
    expect(rowsOf(bridge)).toEqual(['Kyushu in spring  10 Mar  Day 2 of 5']);
    expect(app.status()).toMatchObject({ state: 'ready', syncFailed: false });
  });

  it('an older function answering with a calendar is a failed sync, and the stored trip stays', async () => {
    const again = setupApp({ stored: linked() });
    again.server.fetch = async () => ({ status: 200, headers: new Headers({ 'content-type': 'text/calendar; charset=utf-8' }), json: async () => { throw new SyntaxError('not json'); } });
    await again.app.start();
    expect(screenOf(again.bridge)).toBe('day');
    await again.app.settled();
    expect(syncMarkOf(again)).toBe('broken');
    expect(again.app.status().syncFailed).toBe(true);
    expect(read(again.bridge, KEYS.a).trip.title).toBe('Kyushu in spring');
  });
});

describe('after the system closed the page', () => {
  const EXIT = { sysEvent: { eventType: 7 } };

  it('nothing is drawn: not on the minute tick, not on an input, not on a return to the foreground', async () => {
    const { app, bridge, server, clock, press } = await started({ stored: linked() });
    await bridge.emit(EXIT);
    const before = bridge.calls.length;
    clock.ms += 20 * 60000;
    await app.tick();
    await press(TAP);
    await press(DOUBLE_TAP);
    await bridge.emit({ sysEvent: { eventType: 4 } });
    expect(bridge.calls).toHaveLength(before);
    expect(server.urls).toHaveLength(1);
  });

  it('Refresh on the phone page creates the page again', async () => {
    const { app, bridge, server } = await started({ stored: linked() });
    await bridge.emit({ sysEvent: { eventType: 6 } });
    const before = bridge.calls.length;
    await app.refresh();
    expect(bridge.calls.slice(before).map(([name]) => name)).toContain('create');
    expect(bridge.calls.slice(before).map(([name]) => name)).not.toContain('rebuild');
    expect(server.urls).toHaveLength(2);
    expect(screenOf(bridge)).toBe('day');
  });

  it('the launch signal creates the page again on the launch Menu, and does nothing while the page is open', async () => {
    const { app, bridge, press } = await started({ stored: linked() });
    await press(TAP);
    const before = bridge.calls.length;
    await app.reopen();
    expect(bridge.calls).toHaveLength(before);
    await bridge.emit(EXIT);
    await app.reopen();
    expect(bridge.calls.slice(before)[0]).toEqual(['create']);
    expect(screenOf(bridge)).toBe('menu');
    expect(rowsOf(bridge)).toEqual(['Home', 'All days', 'Trips', 'Tutorial']);
    expect(focusOf(bridge)).toBe(0);
  });

  it('a read that ends after the exit is stored but not drawn', async () => {
    const made = setupApp({ stored: linked() });
    const fetch = made.server.fetch;
    made.server.fetch = async (url) => { await made.bridge.emit(EXIT); return fetch(url); };
    made.clock.ms = MORNING + 60000;
    await made.app.start();
    const before = made.bridge.calls.length;
    await made.app.tick();
    expect(made.bridge.calls).toHaveLength(before);
    expect(read(made.bridge, KEYS.a).syncedAt).toBe(MORNING + 60000);
  });

  it('a create refused as already there with no page behind it is tried again on the next draw', async () => {
    const made = setupApp({ stored: linked(), mode: 'offline', bridgeOptions: { createResult: 1 } });
    const rebuild = made.bridge.rebuild;
    made.bridge.rebuild = async () => { made.bridge.calls.push(['rebuild']); return false; };
    await made.app.start();
    expect(made.bridge.calls.some(([name]) => name === 'create')).toBe(true);
    const before = made.bridge.calls.length;
    made.bridge.rebuild = rebuild;
    await made.app.tick();
    expect(made.bridge.calls.slice(before, before + 2)).toEqual([['create'], ['rebuild']]);
    expect(screenOf(made.bridge)).toBe('menu');
  });
});

describe('the phone page actions', () => {
  it('link: saves the code, reads the feed, and shows the trip', async () => {
    const { app, bridge, server, seen } = await started();
    expect(await app.link(`webcal://project.example/functions/v1/trip-calendar/${TOKEN}.ics`)).toEqual({ ok: true });
    expect(server.urls).toEqual([FEED]);
    // Launched with no link: the first page of the trip is the launch Menu.
    expect(screenOf(bridge)).toBe('menu');
    expect(read(bridge, KEYS.link)).toEqual({ v: 2, link: TOKEN, refused: false });
    expect(seen.at(-1)).toMatchObject({ linked: true, state: 'ready', tripTitle: 'Kyushu in spring', dayLine: 'Day 2 of 5', synced: '10:00', stored: 'full', choice: 'auto' });
    expect(seen.some((status) => status.syncing)).toBe(true);
  });

  it('link: a foreign or malformed link changes nothing and makes no request', async () => {
    const { app, bridge, server } = await started();
    expect(await app.link(`https://evil.example/functions/v1/trip-calendar/${TOKEN}.ics`)).toEqual({ ok: false, reason: 'host' });
    expect(await app.link('hello')).toEqual({ ok: false, reason: 'unknown' });
    expect(server.urls).toEqual([]);
    expect(bridge.items.has(KEYS.link)).toBe(false);
  });

  it('link: while the first read is under way the glasses say Syncing, not Not linked', async () => {
    const made = await started();
    const fetch = made.server.fetch;
    let during = null;
    made.server.fetch = async (url) => { during = { words: made.bridge.words(), status: made.app.status(), screen: screenOf(made.bridge) }; return fetch(url); };
    await made.app.link(TOKEN);
    expect(during.words).toMatchObject({ foot: '\u25cf Sync \u2502 \u25cf\u25cf Exit \u2502 Syncing' });
    // The large word is a picture (the model's row reads Sync, Syncing): the page is the fixed one, with no step left on it.
    expect(during.screen).toBe('fixed');
    expect(during.words.facts).toBe(' \n \n \n ');
    expect(during.status).toMatchObject({ linked: true, syncing: true, state: 'waiting' });
  });

  it('unlink: forgets the link, the list, the trips and the choice, keeps the settings, shows Not linked', async () => {
    const stored = linked({ [KEYS.choice]: { v: 1, tripId: SEOUL_ID }, [KEYS.settings]: { v: 1, rail: 'dots', tapGap: 400, dim: false } });
    const { app, bridge } = await started({ stored });
    expect(app.status().choice).toBe('pin');
    await app.unlink();
    expect(app.status()).toMatchObject({ linked: false, state: 'not-linked', trips: [], settings: { rail: 'dots', tapGap: 400, dim: false } });
    expect(bridge.words().foot).toBe('\u25cf Demo \u2502 \u25cf\u25cf Exit');
    for (const key of [KEYS.link, KEYS.list, KEYS.a, KEYS.b, KEYS.choice]) expect(bridge.items.get(key) ?? '').toBe('');
    expect(read(bridge, KEYS.settings)).toEqual({ v: 1, rail: 'dots', tapGap: 400, dim: false });
    expect(JSON.stringify([...bridge.items.values()])).not.toMatch(/Kyushu|Seoul/);
  });

  it('an answer that arrives after Unlink is dropped and never written back', async () => {
    const made = await started({ stored: linked() });
    const fetch = made.server.fetch;
    made.server.fetch = async (url) => { const answer = await fetch(url); await made.app.unlink(); return answer; };
    await made.app.refresh();
    expect(made.app.status()).toMatchObject({ linked: false, state: 'not-linked' });
    for (const key of [KEYS.link, KEYS.list, KEYS.a, KEYS.b]) expect(made.bridge.items.get(key) ?? '').toBe('');
  });

  it('a new link replaces the old one, and an answer for the old link is dropped', async () => {
    const { app, bridge, server } = await started({ stored: linked() });
    await app.link(OTHER_TOKEN);
    expect(server.urls.at(-1)).toBe(FEED.replace(TOKEN, OTHER_TOKEN));
    expect(read(bridge, KEYS.link).link).toBe(OTHER_TOKEN);
  });

  it('pasting the link already held keeps the stored trip when the read fails', async () => {
    const { app, bridge, server } = await started({ stored: linked() });
    server.mode = 'offline';
    expect(await app.link(TOKEN)).toEqual({ ok: true });
    expect(screenOf(bridge)).toBe('day');
    expect(read(bridge, KEYS.a).id).toBe(LIVE_ID);
  });

  it('nothing the plugin draws, reports or stores outside its link key and the bare copy for the Dashboard card holds the code of the link', async () => {
    const backup = { items: new Map(), getItem(key) { return this.items.get(key) ?? null; }, setItem(key, value) { this.items.set(key, value); }, removeItem(key) { this.items.delete(key); } };
    const { app, bridge, press, hold, seen } = await started({ stored: linked(), backup });
    await hold();
    await press(rowTap(1));
    await press(rowTap(1));
    const others = (items, kept = [KEYS.link]) => [...items].filter(([key]) => !kept.includes(key)).map(([, value]) => value).join('');
    expect(others(bridge.items, [KEYS.link, CARD_KEYS.code])).not.toContain(TOKEN);
    expect(bridge.items.get(CARD_KEYS.code)).toBe(TOKEN);
    expect(others(backup.items)).not.toContain(TOKEN);
    expect(backup.items.get(KEYS.choice)).toContain(SEOUL_ID);
    expect(JSON.stringify(seen)).not.toContain(TOKEN);
    expect(JSON.stringify(app.status())).not.toContain(TOKEN);
    expect(JSON.stringify(bridge.page)).not.toContain(TOKEN);
  });
});
