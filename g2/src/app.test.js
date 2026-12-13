import { describe, it, expect } from 'vitest';
import { createApp } from './app.js';
import { STORE_KEY } from './store.js';
import { sampleFeed, tokyo, TOKYO } from '../../js/lib/hud-test-kit.js';
import { fakeBridge, fakeFeed, fakeMeasure, ORIGIN, TOKEN, OTHER_TOKEN, TAP, DOUBLE_TAP, SWIPE_DOWN, SWIPE_UP, listTap } from './test-kit.js';

const MORNING = tokyo('2027-03-11', '10:00');
const cached = (over = {}) => ({ [STORE_KEY]: JSON.stringify({ v: 1, link: TOKEN, syncedAt: MORNING - 3600000, feed: sampleFeed(), ...over }) });

function setup({ stored = {}, answer = sampleFeed(), at = MORNING, bridgeOptions = {} } = {}) {
  const clock = { ms: at };
  const bridge = fakeBridge({ stored, ...bridgeOptions });
  const server = fakeFeed(answer);
  const seen = [];
  const app = createApp({
    bridge, measure: fakeMeasure, fetchImpl: server.fetch, origin: ORIGIN, now: () => clock.ms, deviceZone: TOKYO,   // the phone is in Japan

    onChange: (status) => seen.push(status),
  });
  // A real second tap comes later than the gap that folds two reports of one tap together.
  const press = async (event) => { clock.ms += 1000; await bridge.emit(event); };
  return { app, bridge, server, clock, seen, press };
}
const screenOf = (bridge) => (bridge.page.listObject ? 'list' : bridge.page.textObject.some((box) => box.containerName === 'rail') ? 'now' : bridge.words().head === 'Trippy' ? 'fixed' : 'detail');

describe('launch', () => {
  it('draws the cached trip before the feed is read, then syncs once', async () => {
    const { app, bridge, server } = setup({ stored: cached(), answer: 'offline' });
    const drawn = [];
    const create = bridge.create;
    bridge.create = async (page) => { drawn.push(server.urls.length); return create(page); };
    await app.start();
    expect(drawn).toEqual([0]);
    expect(bridge.calls.filter(([name]) => name === 'create')).toHaveLength(1);
    expect(server.urls).toEqual([`${ORIGIN}/functions/v1/trip-calendar/${TOKEN}.json`]);
  });

  it('offline: the three screens open from the cache, marked Sync failed with the old Synced time', async () => {
    const { app, bridge, press } = setup({ stored: cached(), answer: 'offline' });
    await app.start();
    expect(bridge.words().head).toBe('Day 2 of 5   Thu 11 Mar   Kyushu in spring');
    expect(bridge.words().foot).toContain('Sync failed   Synced 09:00');
    await press(TAP);
    expect(screenOf(bridge)).toBe('list');
    expect(bridge.words().foot).toContain('Synced 09:00');
    await press(listTap(0));
    expect(screenOf(bridge)).toBe('detail');
    expect(bridge.words().foot).toContain('Synced 09:00');
    expect(app.status()).toMatchObject({ linked: true, state: 'ready', syncFailed: true });
  });

  it('a cache from an earlier day says which day it was synced', async () => {
    const { app, bridge } = setup({ stored: cached({ syncedAt: tokyo('2027-03-10', '22:10') }), answer: 'offline' });
    await app.start();
    expect(bridge.words().foot.endsWith('Synced Wed 10 Mar 22:10')).toBe(true);
  });

  it('online: the fresh trip replaces the cache and Synced is the time of this read', async () => {
    const { app, bridge } = setup({ stored: cached(), answer: sampleFeed({}, { title: 'Kyushu, changed' }) });
    await app.start();
    expect(bridge.words().head).toContain('Kyushu, changed');
    expect(bridge.words().foot).toContain('Synced 10:00');
    expect(bridge.words().foot).not.toContain('Sync failed');
    expect(JSON.parse(bridge.items.get(STORE_KEY))).toMatchObject({ v: 1, link: TOKEN, syncedAt: MORNING, feed: { trip: { title: 'Kyushu, changed' } } });
  });

  it('not linked: the fixed screen, and no request is made', async () => {
    const { app, bridge, server, press } = setup();
    await app.start();
    expect(bridge.words()).toMatchObject({ head: 'Trippy', labels: 'Glasses\nStep 1\nStep 2', foot: 'Tap Retry   Double tap Exit' });
    await press(TAP);
    expect(server.urls).toEqual([]);
    expect(app.status()).toMatchObject({ linked: false, state: 'not-linked' });
  });

  it('no trip: the fixed screen with Synced', async () => {
    const { app, bridge } = setup({ stored: cached(), answer: sampleFeed({ trip: null }) });
    await app.start();
    expect(bridge.words()).toMatchObject({ labels: 'Trip', values: 'None upcoming' });
    expect(bridge.words().foot).toBe('Tap Retry   Double tap Exit   Synced 10:00');
  });

  it('a plan that has ended reads as no trip', async () => {
    const { app, bridge } = setup({ stored: cached(), at: tokyo('2027-03-20', '10:00') });
    await app.start();
    expect(bridge.words().values).toBe('None upcoming');
  });

  it('sync failed with nothing cached: the fixed screen, and a tap tries again', async () => {
    const { app, bridge, server, press } = setup({ stored: cached({ feed: null, syncedAt: null }), answer: 'down' });
    await app.start();
    expect(bridge.words()).toMatchObject({ labels: 'Sync', values: 'Failed 10:00', foot: 'Tap Retry   Double tap Exit   Sync failed' });
    server.answer = sampleFeed();
    await press(TAP);
    expect(server.urls).toHaveLength(2);
    expect(screenOf(bridge)).toBe('now');
  });

  it('an older function answering with a calendar is a failed sync, and the cache stays', async () => {
    const { app, bridge } = setup({ stored: cached(), answer: 'calendar' });
    await app.start();
    expect(screenOf(bridge)).toBe('now');
    expect(bridge.words().foot).toContain('Sync failed');
    expect(JSON.parse(bridge.items.get(STORE_KEY)).feed.trip.title).toBe('Kyushu in spring');
  });

  it('a link turned off or reset overwrites the cached trip with Not linked', async () => {
    const { app, bridge } = setup({ stored: cached(), answer: { v: 1, linked: false } });
    await app.start();
    expect(bridge.words().values.split('\n')[0]).toBe('Not linked');
    const kept = JSON.parse(bridge.items.get(STORE_KEY));
    expect(kept.feed).toEqual({ v: 1, linked: false });
    expect(JSON.stringify(kept)).not.toContain('Kyushu');
    const again = setup({ stored: Object.fromEntries(bridge.items), answer: 'offline' });
    await again.app.start();
    expect(again.bridge.words().values.split('\n')[0]).toBe('Not linked');
  });

  it('a second create (a dev reload) falls back to a rebuild', async () => {
    const { app, bridge } = setup({ stored: cached(), bridgeOptions: { createResult: 1 } });
    await app.start();
    expect(bridge.calls.slice(0, 2)).toEqual([['create'], ['rebuild']]);
    expect(screenOf(bridge)).toBe('now');
  });

  it('a page the glasses refuse is replaced by one short line', async () => {
    const { app, bridge } = setup({ stored: cached(), answer: 'offline' });
    bridge.upgrade = async () => false;
    const rebuild = bridge.rebuild;
    let refused = 0;
    bridge.rebuild = async (page) => (page.textObject[0].containerName === 'failed' ? rebuild(page) : (refused += 1, false));
    await app.start();
    expect(refused).toBeGreaterThan(0);
    expect(bridge.words()).toEqual({ failed: 'Display   Failed' });
  });
});

describe('navigation', () => {
  async function ready() {
    const made = setup({ stored: cached() });
    await made.app.start();
    return made;
  }

  it('tap goes forward: Now, Today, Stop detail', async () => {
    const { bridge, press } = await ready();
    expect(screenOf(bridge)).toBe('now');
    await press(TAP);
    expect(screenOf(bridge)).toBe('list');
    await press(listTap(1));
    expect(screenOf(bridge)).toBe('detail');
    expect(bridge.words().head).toBe('Check out');
    expect(bridge.words().values).toContain('Hakata Riverside Inn');
  });

  it('double tap goes back one level, and on Now opens the system exit dialog', async () => {
    const { bridge, press } = await ready();
    await press(TAP);
    await press(listTap(2));
    await press(DOUBLE_TAP);
    expect(screenOf(bridge)).toBe('list');
    await press(DOUBLE_TAP);
    expect(screenOf(bridge)).toBe('now');
    expect(bridge.calls.some(([name]) => name === 'exit')).toBe(false);
    await press(DOUBLE_TAP);
    expect(bridge.calls.filter(([name]) => name === 'exit')).toEqual([['exit', 1]]);
    expect(screenOf(bridge)).toBe('now');
  });

  it('double tap on a fixed screen opens the exit dialog too', async () => {
    const { app, bridge, press } = setup();
    await app.start();
    await press(DOUBLE_TAP);
    expect(bridge.calls.filter(([name]) => name === 'exit')).toEqual([['exit', 1]]);
  });

  it('on a stop, tap turns the page, then opens the next stop, then returns to Today', async () => {
    const { bridge, press, app } = await ready();
    await press(TAP);
    const last = bridge.words().list.length - 1;
    await press(listTap(last - 1));
    const first = bridge.words().head;
    expect(bridge.words().foot).toContain('Tap Next');
    await press(TAP);
    expect(screenOf(bridge)).toBe('detail');
    expect(bridge.words().head).not.toBe(first);
    expect(bridge.words().foot).toContain('Tap Today');
    await press(TAP);
    expect(screenOf(bridge)).toBe('list');
    expect(app.status().state).toBe('ready');
  });

  it('one tap reported twice moves one step, and a stray tap on the list opens nothing', async () => {
    const { bridge, clock } = await ready();
    clock.ms += 1000;
    await bridge.emit(TAP);
    await bridge.emit({ textEvent: { containerID: 4, containerName: 'rail' } });
    expect(screenOf(bridge)).toBe('list');
    clock.ms += 1000;
    await bridge.emit(TAP);
    expect(screenOf(bridge)).toBe('list');
  });

  it('swipes turn the pages of Now, and a swipe up on the first page reads the feed again', async () => {
    const { bridge, server, press } = await ready();
    expect(bridge.words().foot).toContain('Page 1 of 2');
    await press(SWIPE_DOWN);
    expect(bridge.words().foot).toContain('Page 2 of 2');
    expect(bridge.words().rail.split('\n')[0]).toBe('Earlier');
    await press(SWIPE_DOWN);
    expect(bridge.words().foot).toContain('Page 2 of 2');
    await press(SWIPE_UP);
    expect(bridge.words().foot).toContain('Page 1 of 2');
    expect(server.urls).toHaveLength(1);
    await press(SWIPE_UP);
    expect(server.urls).toHaveLength(2);
  });

  it('the minute tick redraws from the cache without a request, and only what changed', async () => {
    const { app, bridge, server, clock } = await ready();
    const before = bridge.calls.length;
    clock.ms = tokyo('2027-03-11', '10:31');
    await app.tick();
    expect(bridge.words().clock).toBe('10:31');
    expect(bridge.calls.slice(before).every(([name]) => name === 'upgrade')).toBe(true);
    const drawn = bridge.calls.length;
    await app.tick();
    expect(bridge.calls).toHaveLength(drawn);
    expect(server.urls).toHaveLength(1);
  });

  it('a return to the foreground draws the page whole, and reads the feed only when the last read is old', async () => {
    const { bridge, server, clock } = await ready();
    clock.ms = tokyo('2027-03-11', '10:05');
    const before = bridge.calls.length;
    await bridge.emit({ sysEvent: { eventType: 4 } });
    expect(bridge.calls.slice(before)).toEqual([['rebuild']]);   // nothing changed, and still it is drawn again
    expect(server.urls).toHaveLength(1);
    clock.ms = tokyo('2027-03-11', '10:16');
    await bridge.emit({ sysEvent: { eventType: 4 } });
    expect(server.urls).toHaveLength(2);
    expect(bridge.words().foot).toContain('Synced 10:16');
  });

  it('a stop that leaves the plan while it is open gives way to the list', async () => {
    const { app, bridge, server, press } = await ready();
    await press(TAP);
    const at = bridge.words().list.findIndex((item) => item.includes('Ramen lunch'));
    await press(listTap(at));
    expect(bridge.words().head).toBe('12:30   Ramen lunch');
    const days = sampleFeed().trip.itinerary_days.map((day) => ({ ...day, activities: day.activities.filter((stop) => stop.id !== 'b3') }));
    server.answer = sampleFeed({}, { itinerary_days: days });
    await app.refresh();
    expect(screenOf(bridge)).toBe('list');
  });
});

describe('after the system closed the page', () => {
  const EXIT = { sysEvent: { eventType: 7 } };
  const opened = async () => {
    const made = setup({ stored: cached() });
    await made.app.start();
    return made;
  };

  it('nothing is drawn: not on the minute tick, not on an input, not on a return to the foreground', async () => {
    const { app, bridge, server, clock, press } = await opened();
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
    const { app, bridge, server } = await opened();
    await bridge.emit({ sysEvent: { eventType: 6 } });
    const before = bridge.calls.length;
    await app.refresh();
    expect(bridge.calls.slice(before).map(([name]) => name)).toContain('create');
    expect(bridge.calls.slice(before).map(([name]) => name)).not.toContain('rebuild');
    expect(server.urls).toHaveLength(2);
    expect(screenOf(bridge)).toBe('now');
  });

  it('the launch signal creates the page again, and does nothing while the page is open', async () => {
    const { app, bridge } = await opened();
    const before = bridge.calls.length;
    await app.reopen();
    expect(bridge.calls).toHaveLength(before);
    await bridge.emit(EXIT);
    await app.reopen();
    expect(bridge.calls.slice(before)).toEqual([['create']]);
    await app.tick();
    expect(screenOf(bridge)).toBe('now');
  });

  it('a read that ends after the exit is kept but not drawn', async () => {
    const { app, bridge, server } = await opened();
    const fetch = server.fetch;
    server.fetch = async (url) => { await bridge.emit(EXIT); return fetch(url); };
    const slow = createApp({ bridge, measure: fakeMeasure, fetchImpl: server.fetch, origin: ORIGIN, now: () => MORNING + 60000, deviceZone: TOKYO });
    await slow.start();
    const before = bridge.calls.length;
    await app.tick();
    expect(bridge.calls).toHaveLength(before);
    expect(JSON.parse(bridge.items.get(STORE_KEY)).syncedAt).toBe(MORNING + 60000);
  });

  it('a create refused as already there with no page behind it is tried again on the next draw', async () => {
    const { app, bridge } = setup({ stored: cached(), answer: 'offline', bridgeOptions: { createResult: 1 } });
    const rebuild = bridge.rebuild;
    bridge.rebuild = async () => { bridge.calls.push(['rebuild']); return false; };
    await app.start();
    expect(bridge.calls.some(([name]) => name === 'create')).toBe(true);
    const before = bridge.calls.length;
    bridge.rebuild = rebuild;
    await app.tick();
    expect(bridge.calls.slice(before)).toEqual([['create'], ['rebuild']]);
    expect(screenOf(bridge)).toBe('now');
  });
});

describe('the phone page actions', () => {
  it('link: saves the code, reads the feed, and shows the trip', async () => {
    const { app, bridge, server, seen } = setup();
    await app.start();
    expect(await app.link(`webcal://project.example/functions/v1/trip-calendar/${TOKEN}.ics`)).toEqual({ ok: true });
    expect(server.urls).toEqual([`${ORIGIN}/functions/v1/trip-calendar/${TOKEN}.json`]);
    expect(screenOf(bridge)).toBe('now');
    expect(app.status()).toMatchObject({ linked: true, state: 'ready', tripTitle: 'Kyushu in spring', dayLine: 'Day 2 of 5', synced: '10:00', stored: 'full' });
    expect(seen.some((status) => status.syncing)).toBe(true);
    expect(seen.at(-1).syncing).toBe(false);
  });

  it('link: a foreign or malformed link changes nothing and makes no request', async () => {
    const { app, bridge, server } = setup({ stored: cached(), answer: 'offline' });
    await app.start();
    expect(await app.link(`https://evil.example/functions/v1/trip-calendar/${OTHER_TOKEN}.ics`)).toEqual({ ok: false, reason: 'host' });
    expect(await app.link('hello')).toEqual({ ok: false, reason: 'unknown' });
    expect(server.urls).toHaveLength(1);
    expect(JSON.parse(bridge.items.get(STORE_KEY)).link).toBe(TOKEN);
  });

  it('link: while the first read is under way the glasses say Syncing, not Not linked', async () => {
    const { app, bridge, server } = setup();
    await app.start();
    let during = null;
    const fetch = server.fetch;
    const slow = createApp({ bridge, measure: fakeMeasure, fetchImpl: async (url) => { during = bridge.words(); return fetch(url); }, origin: ORIGIN, now: () => MORNING, deviceZone: TOKYO });
    await slow.link(TOKEN);
    expect(during).toMatchObject({ labels: 'Sync', values: 'Syncing' });
  });

  it('unlink: forgets the link and the trip and shows Not linked', async () => {
    const { app, bridge } = setup({ stored: cached() });
    await app.start();
    await app.unlink();
    expect(bridge.items.get(STORE_KEY)).toBe('');
    expect(bridge.words().values.split('\n')[0]).toBe('Not linked');
    expect(app.status()).toMatchObject({ linked: false, synced: '' });
  });

  it('a new link replaces the old one, and an answer for the old link is dropped', async () => {
    const { app, bridge, server } = setup({ stored: cached() });
    await app.start();
    await app.link(OTHER_TOKEN);
    expect(server.urls.at(-1)).toContain(OTHER_TOKEN);
    expect(JSON.parse(bridge.items.get(STORE_KEY)).link).toBe(OTHER_TOKEN);
  });

  it('pasting the link already held keeps the cached trip when the read fails', async () => {
    const { app, bridge } = setup({ stored: cached(), answer: 'offline' });
    await app.start();
    expect(await app.link(TOKEN)).toEqual({ ok: true });
    expect(bridge.words().head).toContain('Kyushu in spring');
    expect(JSON.parse(bridge.items.get(STORE_KEY)).feed.trip.title).toBe('Kyushu in spring');
  });

  it('nothing the plugin draws or stores outside its cache holds the link', async () => {
    const { app, bridge, seen } = setup({ stored: cached() });
    await app.start();
    expect(JSON.stringify([bridge.page, seen, app.status()])).not.toContain(TOKEN);
  });
});
