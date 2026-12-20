// The plugin on the glasses: the trips, the three settings with the fallback to dots, and the
// Display test. The ways through the screens are in app-nav.test.js.
import { describe, it, expect } from 'vitest';
import { KEYS } from './store.js';
import { tokyo, LIVE_ID, SEOUL_ID, TAIPEI_ID } from '../../js/lib/hud-test-kit.js';
import { TAP, DOUBLE_TAP, SWIPE_DOWN, listTap } from './test-kit.js';
import { setupApp, screenOf, threeTrips, readyApp, linkedStore, chooseItem, readItem, callNames, headOf, MORNING, rowTap, rowsOf, focusOf, syncMarkOf } from './test-feed.js';
import { sampleTrip } from '../../js/lib/hud-test-kit.js';
import { glassesAnswer2 } from '../../supabase/functions/_shared/trip-glasses.mjs';
import { glassesQuery } from '../../supabase/functions/trip-calendar/glasses.mjs';

describe('trips', () => {

  it('the list: the shown trip first, then live, upcoming and ended', async () => {
    const made = await readyApp();
    const { bridge } = made;
    await chooseItem(made, 'Trips');
    expect(headOf(bridge)).toBe('Trips 3   Kyushu in spring');
    // No word of when it was read: the sync mark beside the clock says the read worked.
    expect(bridge.words().foot).toBe('\u25b2\u25bc Move \u2502 \u25cf Open \u2502 \u25cf\u25cf Back');
    expect(syncMarkOf(made)).toBe('ok');
    expect(rowsOf(bridge)).toEqual(['Kyushu in spring  10 Mar  Day 2 of 5', 'Seoul long weekend  20 Mar  In 9 days', 'Taipei food run  27 Feb  Ended 3 Mar']);
    // Three true columns: the name, the first day and where the trip stands, each a text of its own.
    expect(bridge.words().col1.split('\n').slice(0, 3)).toEqual(['10 Mar', '20 Mar', '27 Feb']);
    expect(bridge.words().col2.split('\n').slice(0, 3)).toEqual(['Day 2 of 5', 'In 9 days', 'Ended 3 Mar']);
    expect(bridge.page.listObject).toBeUndefined();
    expect(focusOf(bridge)).toBe(0);
  });

  it('online: choosing another trip fetches it by id, shows its first day and pins it', async () => {
    const made = await readyApp();
    const { app, bridge, server, press } = made;
    await chooseItem(made, 'Trips');
    await press(rowTap(1));
    expect(server.urls.at(-1).endsWith(`.json?v=2&trip=${SEOUL_ID}`)).toBe(true);
    expect(headOf(bridge)).toBe('Home   Sat 20 Mar   Day 1 of 5');
    expect(bridge.words().foot).toContain('\u2501 Menu');
    expect(readItem(bridge, KEYS.choice)).toEqual({ v: 1, tripId: SEOUL_ID });
    expect(readItem(bridge, KEYS.b).id).toBe(SEOUL_ID);
    expect(app.status()).toMatchObject({ tripTitle: 'Seoul long weekend', choice: 'pin' });
    // The pin holds over a relaunch, and both trips are stored.
    const again = setupApp({ stored: Object.fromEntries(bridge.items), mode: 'offline' });
    await again.app.start();
    expect(again.app.status()).toMatchObject({ tripTitle: 'Seoul long weekend', choice: 'pin', syncFailed: true });
  });

  it('choosing the trip automatic would show clears the pin', async () => {
    const made = await readyApp({ stored: linkedStore({ [KEYS.choice]: { v: 1, tripId: SEOUL_ID } }) });
    const { app, bridge, press } = made;
    expect(app.status()).toMatchObject({ tripTitle: 'Seoul long weekend', choice: 'pin' });
    await chooseItem(made, 'Trips');
    expect(rowsOf(bridge)[0]).toContain('Seoul long weekend');
    await press(rowTap(1));
    expect(app.status()).toMatchObject({ tripTitle: 'Kyushu in spring', choice: 'auto' });
    expect(readItem(bridge, KEYS.choice)).toEqual({ v: 1, tripId: null });
  });

  it('an ended trip opens on its last day for this session only, and is never pinned', async () => {
    const made = await readyApp();
    const { app, bridge, press } = made;
    await chooseItem(made, 'Trips');
    await press(rowTap(2));
    expect(headOf(bridge)).toBe('Home   Wed 3 Mar   Day 5 of 5');
    expect(app.status()).toMatchObject({ tripTitle: 'Taipei food run', choice: 'session' });
    expect(bridge.items.get(KEYS.choice) ?? '').not.toContain(TAIPEI_ID);
    const again = setupApp({ stored: Object.fromEntries(bridge.items) });
    await again.app.start();
    expect(again.app.status()).toMatchObject({ tripTitle: 'Kyushu in spring', choice: 'auto' });
  });

  it('offline: a stored trip opens, one that is not stored reads Not stored and cannot be opened', async () => {
    const stored = linkedStore({ [KEYS.b]: { v: 1, id: SEOUL_ID, syncedAt: MORNING - 60000, refs: false, trip: threeTrips()[1] } });
    const made = await readyApp({ stored, mode: 'offline' });
    const { app, bridge, press } = made;
    await chooseItem(made, 'Trips');
    expect(rowsOf(bridge)).toEqual(['Kyushu in spring  10 Mar  Day 2 of 5', 'Seoul long weekend  20 Mar  In 9 days', 'Taipei food run  27 Feb  Not stored']);
    await press(rowTap(2));
    expect(screenOf(bridge)).toBe('trips');
    expect(app.status().tripTitle).toBe('Kyushu in spring');
    await press(rowTap(1));
    expect(headOf(bridge)).toBe('Home   Sat 20 Mar   Day 1 of 5');
    // A stored copy shown offline: the broken mark, and no word of it.
    expect(bridge.words().foot).not.toMatch(/Sync/);
    expect(syncMarkOf(made)).toBe('broken');
    expect(app.status()).toMatchObject({ tripTitle: 'Seoul long weekend', choice: 'pin' });
  });

  it('the network goes while a trip that is not stored is fetched: the choice is put back and the list says Not stored', async () => {
    const made = await readyApp();
    const { app, bridge, server, press } = made;
    await chooseItem(made, 'Trips');
    server.mode = 'offline';
    await press(rowTap(1));
    expect(screenOf(bridge)).toBe('trips');
    expect(rowsOf(bridge)[1]).toBe('Seoul long weekend  20 Mar  Not stored');
    // The focus stays on the trip that was asked for.
    expect(focusOf(bridge)).toBe(1);
    expect(app.status()).toMatchObject({ tripTitle: 'Kyushu in spring', choice: 'auto', syncFailed: true });
    expect(bridge.items.get(KEYS.choice) ?? '').not.toContain(SEOUL_ID);
    await press(DOUBLE_TAP);
    expect(headOf(bridge)).toBe('Home   Thu 11 Mar   Day 2 of 5');
  });

  it('a pin ends with its trip: at midnight in the trip\'s zone the glasses are back on automatic', async () => {
    // Seoul is pinned and under way on its last day, the 24th.
    const made = await readyApp({ stored: linkedStore({ [KEYS.choice]: { v: 1, tripId: SEOUL_ID } }), at: tokyo('2027-03-24', '23:58'), mode: 'offline' });
    made.server.mode = 'ok';
    await made.app.refresh();
    expect(made.app.status()).toMatchObject({ tripTitle: 'Seoul long weekend', choice: 'pin', dayLine: 'Day 5 of 5' });
    made.server.mode = 'offline';
    made.clock.ms = tokyo('2027-03-25', '00:00');
    await made.app.tick();
    expect(made.app.status()).toMatchObject({ choice: 'auto', state: 'no-trip' });
    expect(readItem(made.bridge, KEYS.choice)).toEqual({ v: 1, tripId: null });
  });

  it('a pinned trip the server no longer offers gives way to the automatic one', async () => {
    const { app, bridge, server } = await readyApp({ stored: linkedStore({ [KEYS.choice]: { v: 1, tripId: SEOUL_ID } }), trips: [threeTrips()[0]] });
    expect(server.urls[0].endsWith(`&trip=${SEOUL_ID}`)).toBe(true);
    expect(app.status()).toMatchObject({ tripTitle: 'Kyushu in spring', choice: 'auto' });
    expect(readItem(bridge, KEYS.choice)).toEqual({ v: 1, tripId: null });
  });

  it('the phone picker: a trip, then Automatic; offline a trip that is not stored is refused and nothing changes', async () => {
    const { app, bridge, server } = await readyApp();
    expect(await app.chooseTrip(SEOUL_ID)).toEqual({ ok: true });
    expect(headOf(bridge)).toBe('Home   Sat 20 Mar   Day 1 of 5');
    // The picker keeps its order by date; the chosen trip is marked, not moved to the top.
    expect(app.status().trips.map((row) => [row.title, row.shown])).toEqual([['Kyushu in spring', false], ['Seoul long weekend', true], ['Taipei food run', false]]);
    expect(await app.chooseTrip(null)).toEqual({ ok: true });
    expect(app.status()).toMatchObject({ tripTitle: 'Kyushu in spring', choice: 'auto' });
    server.mode = 'offline';
    expect(await app.chooseTrip(TAIPEI_ID)).toEqual({ ok: false, reason: 'offline' });
    expect(app.status()).toMatchObject({ tripTitle: 'Kyushu in spring', choice: 'auto' });
    expect(screenOf(bridge)).toBe('day');
    const bare = setupApp();
    await bare.app.start();
    expect(await bare.app.chooseTrip(SEOUL_ID)).toEqual({ ok: false, reason: 'unlinked' });
  });
});

describe('the stored trips', () => {
  it('looking at two other trips does not push the live trip out of storage', async () => {
    const made = await readyApp();
    await chooseItem(made, 'Trips');
    await made.press(rowTap(1));
    await chooseItem(made, 'Trips');
    await made.press(rowTap(rowsOf(made.bridge).findIndex((item) => item.startsWith('Taipei'))));
    expect(made.app.status()).toMatchObject({ tripTitle: 'Taipei food run', choice: 'session' });
    const again = setupApp({ stored: Object.fromEntries(made.bridge.items), mode: 'offline' });
    await again.app.start();
    // The ended trip was a choice for that session: a relaunch is back on automatic, and it is stored.
    expect(again.app.status()).toMatchObject({ state: 'ready', tripTitle: 'Kyushu in spring', choice: 'auto' });
  });

  it('booking references switched off: a stored trip still holding them is forgotten until read again', async () => {
    const stored = linkedStore({
      [KEYS.list]: { v: 1, syncedAt: MORNING, refs: true, auto: LIVE_ID, trips: threeTrips().map(({ id, title, start_date, end_date, timezone }) => ({ id, title, start_date, end_date, timezone })) },
      [KEYS.a]: { v: 1, id: LIVE_ID, syncedAt: MORNING, refs: true, trip: threeTrips()[0] },
      [KEYS.b]: { v: 1, id: SEOUL_ID, syncedAt: MORNING - 60000, refs: true, trip: threeTrips()[1] },
    });
    const { bridge } = await readyApp({ stored });
    expect(readItem(bridge, KEYS.a)).toMatchObject({ id: LIVE_ID, refs: false });
    expect(bridge.items.get(KEYS.b) ?? '').toBe('');
  });
});

describe('the automatic trip, against the real feed', () => {
  // The function itself answers here. A trip that names no zone is placed by UTC on the server and
  // by the phone's date in the plugin, so between the two midnights they name different trips.
  const realServer = (made, rows) => {
    made.server.fetch = async (url) => {
      made.server.urls.push(url);
      const { body } = glassesAnswer2(rows, { nowMs: made.clock.ms, refs: false, tripId: glassesQuery(url).tripId });
      return { status: 200, headers: new Headers({ 'content-type': 'application/json; charset=utf-8' }), json: async () => JSON.parse(body) };
    };
  };

  it('the plugin asks for its own automatic trip when the server names another', async () => {
    const rows = [sampleTrip({ id: LIVE_ID, timezone: undefined, wizard_state: {} }), threeTrips()[1]];
    // 00:30 on the 15th in Tokyo: the first trip ended yesterday there, and is live until 09:00 by UTC.
    const made = setupApp({ at: tokyo('2027-03-15', '00:30'), stored: { [KEYS.link]: JSON.stringify({ v: 2, link: 'ab'.repeat(32), refused: false }) } });
    realServer(made, rows);
    await made.app.start();
    await made.app.settled();
    expect(made.app.status()).toMatchObject({ state: 'ready', tripTitle: 'Seoul long weekend', choice: 'auto' });
    expect(made.server.urls.map((url) => url.split('.json')[1])).toEqual(['?v=2', `?v=2&trip=${SEOUL_ID}`]);
    // The next reads ask for it straight away, and nothing is pinned.
    await made.app.refresh();
    expect(made.server.urls.at(-1).endsWith(`&trip=${SEOUL_ID}`)).toBe(true);
    expect(made.bridge.items.get(KEYS.choice) ?? '').not.toContain(SEOUL_ID);
  });
});

describe('the three settings', () => {
  // At 11:00 the 10:30 train has passed and stands dim above the rows still open.
  const LATE_MORNING = tokyo('2027-03-11', '11:00');
  const PASSED_MARKED = '■ Hakata to Kumamoto   JR Kyushu   About 1h 35m';

  it('Rail dots: no picture on any screen, a mark at the start of each row, kept over a relaunch', async () => {
    const { app, bridge, press } = await readyApp({ at: LATE_MORNING });
    const before = bridge.calls.length;
    await app.setSetting('rail', 'dots');
    await app.settled();
    expect(bridge.page.imageObject).toBeUndefined();
    expect(callNames(bridge, before)).toEqual(['rebuild']);
    expect(bridge.words().pnames).toBe(PASSED_MARKED);
    expect(bridge.words().anames).toContain('◆ Ramen lunch');
    await press(TAP);
    await press(TAP);
    expect(bridge.page.imageObject).toBeUndefined();
    expect(bridge.words().when).toBe('12:30\nIn 1h 30m');
    expect(readItem(bridge, KEYS.settings)).toEqual({ v: 1, rail: 'dots', tapGap: 250, dim: true, location: false, directions: false, diagnostics: false });
    const again = setupApp({ stored: Object.fromEntries(bridge.items), mode: 'offline' });
    await again.app.start();
    await again.app.settled();
    expect(again.bridge.page.imageObject).toBeUndefined();
    expect(again.bridge.calls.some(([name]) => name === 'image')).toBe(false);
  });

  it('Dim passed rows off: the passed rows are as bright as the others', async () => {
    const { app, bridge } = await readyApp({ at: LATE_MORNING });
    const colour = () => bridge.page.textObject.find((box) => box.containerName === 'pnames').textColor;
    expect(colour()).toBe(1);
    await app.setSetting('dim', 'false');
    expect(colour()).toBe(4);
    expect(app.status().settings).toEqual({ v: 1, rail: 'drawn', tapGap: 250, dim: false, location: false, directions: false, diagnostics: false });
  });

  it('an unknown setting or value changes nothing', async () => {
    const { app, bridge } = await readyApp();
    await app.setSetting('rail', 'neon');
    await app.setSetting('colour', 'red');
    expect(app.status().settings).toEqual({ v: 1, rail: 'drawn', tapGap: 250, dim: true, location: false, directions: false, diagnostics: false });
    expect(bridge.items.has(KEYS.settings)).toBe(false);
  });

  it('one failed picture turns the session to dots; the stored setting stays, and choosing Drawn again tries pictures again', async () => {
    const made = setupApp({ stored: linkedStore(), mode: 'offline', at: LATE_MORNING });
    made.bridge.imageResult = false;
    await made.app.start();
    await made.app.settled();
    expect(made.bridge.page.imageObject).toBeUndefined();
    expect(made.bridge.words().pnames).toBe(PASSED_MARKED);
    // The launch draws its Menu twice (from storage, then with Syncing), so the first picture, the brand, may be tried twice.
    expect(made.bridge.calls.filter(([name]) => name === 'image').length).toBeLessThanOrEqual(2);
    expect(made.bridge.calls.filter(([name]) => name === 'image').every(([, picture]) => picture === 'brand')).toBe(true);
    // Text stands in for every picture: the word Trippy for the logo, a glyph for the sync mark.
    expect(made.bridge.words().head.startsWith('Trippy  ')).toBe(true);
    expect(made.bridge.words().clock).toBe('\u2573 11:00');
    expect(made.app.status()).toMatchObject({ trouble: 'failed', settings: { rail: 'drawn' } });
    expect(made.bridge.items.has(KEYS.settings)).toBe(false);
    made.bridge.imageResult = true;
    await made.app.setSetting('rail', 'drawn');
    await made.app.settled();
    expect(made.app.status().trouble).toBe('');
    expect([...made.bridge.pictures.keys()]).toEqual(['logo', 'status', 'railA', 'railB']);
  });

  it('two pictures slower than a second turn the session to dots, and the text was up before either', async () => {
    const made = setupApp({ stored: linkedStore(), mode: 'offline' });
    made.bridge.imageDelayMs = 1200;
    await made.app.start();
    await made.app.settled();
    expect(made.app.status().trouble).toBe('slow');
    expect(made.bridge.page.imageObject).toBeUndefined();
    const calls = made.bridge.calls.map(([name]) => name);
    expect(calls.indexOf('create')).toBeLessThan(calls.indexOf('image'));
    expect(calls.filter((name) => name === 'image').length).toBeLessThanOrEqual(4);
  });
});

describe('the Display test', () => {
  it('is entered from the phone page, walks its six pages on the glasses and ends on a swipe down', async () => {
    const { app, bridge, press } = await readyApp();
    await app.startProbe();
    await app.settled();
    expect(headOf(bridge)).toBe('Test 1 of 6   Brightness   \u25cf Next');
    expect(app.status().probe).toEqual({ running: true, rows: [{ label: 'Display test', value: '1 of 6' }] });
    await press(TAP);
    expect(headOf(bridge)).toBe('Test 2 of 6   Glyphs');
    await press(TAP);
    expect(headOf(bridge)).toBe('Test 3 of 6   Rail');
    expect([...bridge.pictures.keys()]).toEqual(['logo', 'railA', 'railB']);
    expect(bridge.words().foot).toMatch(/^\u25cf Next \u2502 Images {3}\d+ ms {3}\d+ ms {3}\d+ ms$/);
    expect(app.status().probe.rows.map((row) => row.label)).toEqual(['Display test', 'Image 1', 'Image 2', 'Image 3']);
    await press(TAP);
    // Location is off: the page says so in one row, and the phone was asked nothing.
    expect(headOf(bridge)).toBe('Test 4 of 6   Location');
    expect([bridge.words().labels, bridge.words().values]).toEqual(['Location', 'Off']);
    await press(TAP);
    expect(bridge.words().list).toEqual(['Next page', 'Row 1', 'Row 2', 'Row 3', 'Row 4', 'Row 5', 'Row 6']);
    await press(listTap(3));
    expect(bridge.words().foot).toContain('Tapped   Row 3');
    await press(listTap(0));
    expect(headOf(bridge)).toBe('Test 6 of 6   Taps');
    await press(TAP);
    await press(DOUBLE_TAP);
    expect(bridge.words().values).toBe('First\n1000 ms');
    expect(bridge.calls.some(([name]) => name === 'exit')).toBe(false);
    await press(SWIPE_DOWN);
    // What it found stays on the phone page after it ended.
    expect(app.status().probe.running).toBe(false);
    expect(app.status().probe.rows.map((row) => `${row.label} ${row.value}`)).toEqual(expect.arrayContaining(['List Row 3', 'Tap First', 'Double tap 1000 ms', 'Swipe down 1000 ms']));
    expect(headOf(bridge)).toBe('Home   Thu 11 Mar   Day 2 of 5');
  });

  it('sees every tap with no gap applied, runs without a link, and End test on the phone page leaves it', async () => {
    const { app, bridge, clock } = setupApp();
    await app.start();
    await app.startProbe();
    clock.ms += 1000;
    await bridge.emit(TAP);
    clock.ms += 100;
    await bridge.emit(TAP);
    expect(headOf(bridge)).toBe('Test 3 of 6   Rail');
    await app.endProbe();
    expect(screenOf(bridge)).toBe('fixed');
    expect(app.status().probe.running).toBe(false);
  });

  it('a failed picture in the test is a result to read, not a reason to fall back', async () => {
    const { app, bridge, press } = await readyApp();
    await app.startProbe();
    await press(TAP);
    bridge.imageResult = false;
    await press(TAP);
    expect(app.status().probe.rows.find((row) => row.label === 'Image 1').value).toBe('Failed');
    expect(app.status().trouble).toBe('');
  });
});
