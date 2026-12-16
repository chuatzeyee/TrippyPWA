// The launch: with a trip to draw the first page is the Menu, standing over Home, with Home listed
// first and in focus. Every other way to the root is Home itself.
import { describe, it, expect } from 'vitest';
import { LIVE_ID, SEOUL_ID } from '../../js/lib/hud-test-kit.js';
import { TAP, DOUBLE_TAP, SWIPE_DOWN } from './test-kit.js';
import { setupApp, linkedStore, screenOf, headOf, rowsOf, focusOf, chooseItem, rowTap, callNames } from './test-feed.js';
import { KEYS } from './store.js';

const ENTER = Object.freeze({ sysEvent: { eventType: 4 } });
const launched = async (given = {}) => { const made = setupApp({ launch: true, stored: linkedStore(), ...given }); await made.app.start(); await made.app.settled(); return made; };
const pictures = (bridge, from = 0) => bridge.calls.slice(from).filter(([name]) => name === 'image').map(([, picture]) => picture);

describe('the launch page', () => {
  it('is the Menu over Home: Home, All days and Trips, the focus on Home', async () => {
    const { bridge } = await launched();
    expect(screenOf(bridge)).toBe('menu');
    expect(rowsOf(bridge)).toEqual(['Home', 'All days', 'Trips', 'Tutorial']);
    expect(focusOf(bridge)).toBe(0);
  });

  it('one press opens the day page, Home', async () => {
    const { bridge, press } = await launched();
    await press(TAP);
    expect(screenOf(bridge)).toBe('day');
    expect(headOf(bridge)).toBe('Home   Thu 11 Mar   Day 2 of 5');
  });

  it('a double press asks to exit with the system dialogue, here and on Home', async () => {
    const { bridge, press } = await launched();
    expect(bridge.words().foot).toMatch(/Exit$/);
    await press(DOUBLE_TAP);
    expect(bridge.calls.at(-1)).toEqual(['exit', 1]);
    expect(screenOf(bridge)).toBe('menu');
    await press(TAP);
    expect(screenOf(bridge)).toBe('day');
    await press(DOUBLE_TAP);
    expect(bridge.calls.filter(([name]) => name === 'exit')).toEqual([['exit', 1], ['exit', 1]]);
  });

  it('its other items open as from any Menu', async () => {
    const days = await launched();
    await days.press(rowTap(1));
    expect(screenOf(days.bridge)).toBe('days');
    const trips = await launched();
    await trips.press(rowTap(2));
    expect(screenOf(trips.bridge)).toBe('trips');
  });

  it('is drawn from storage before the feed is read, and the read keeps it up', async () => {
    const made = setupApp({ launch: true, stored: linkedStore(), mode: 'offline' });
    const drawn = [];
    const create = made.bridge.create;
    made.bridge.create = async (page) => { drawn.push([made.server.urls.length, page.textObject.some((box) => box.containerName === 'cardValues')]); return create(page); };
    await made.app.start();
    await made.app.settled();
    expect(drawn).toEqual([[0, true]]);
    expect(screenOf(made.bridge)).toBe('menu');
    expect(focusOf(made.bridge)).toBe(0);
  });

  it('sends its own pictures once, and none of Home until Home is opened', async () => {
    const { bridge, press } = await launched();
    const sent = pictures(bridge);
    expect([...sent].sort()).toEqual([...new Set(sent)].sort());
    expect(sent).toContain('brand');
    // The plane of the header and the rail are Home's: the Menu has neither.
    expect(sent.filter((name) => name === 'logo' || name.startsWith('rail'))).toEqual([]);
    const from = bridge.calls.length;
    await press(TAP);
    expect(pictures(bridge, from)).toEqual(expect.arrayContaining(['logo', 'railA']));
  });

  it('a focus moved on it stays through the read and the minute', async () => {
    const { app, bridge, press, clock } = await launched();
    await press(SWIPE_DOWN);
    expect(focusOf(bridge)).toBe(1);
    clock.ms += 60000;
    await app.tick();
    await app.settled();
    expect(rowsOf(bridge)).toEqual(['Home', 'All days', 'Trips', 'Tutorial']);
    expect(focusOf(bridge)).toBe(1);
  });
});

describe('after the launch page', () => {
  it('the Menu opened from Home has two items, and from another day three', async () => {
    const made = await launched();
    await made.press(TAP);
    await made.hold();
    expect(rowsOf(made.bridge)).toEqual(['All days', 'Trips', 'Tutorial']);
    await made.press(DOUBLE_TAP);
    await made.press(SWIPE_DOWN);
    await made.hold();
    expect(rowsOf(made.bridge)).toEqual(['Home', 'All days', 'Trips', 'Tutorial']);
  });

  it('a trip chosen from Trips opens on Home, not on the Menu', async () => {
    const made = await launched();
    await made.press(rowTap(2));
    await made.press(rowTap(rowsOf(made.bridge).findIndex((row) => row.startsWith('Seoul'))));
    expect(screenOf(made.bridge)).toBe('day');
    expect(made.app.status().tripTitle).toBe('Seoul long weekend');
  });

  it('a trip chosen on the phone page opens on Home', async () => {
    const made = await launched();
    await made.app.chooseTrip(SEOUL_ID);
    await made.app.settled();
    expect(screenOf(made.bridge)).toBe('day');
    await made.app.chooseTrip(LIVE_ID);
    await made.app.settled();
    expect(screenOf(made.bridge)).toBe('day');
  });

  it('coming back to the front while the plugin runs stays where the wearer was', async () => {
    const made = await launched();
    await made.press(TAP);
    await made.press(SWIPE_DOWN);
    const head = headOf(made.bridge);
    made.clock.ms += 3600000;
    await made.bridge.emit(ENTER);
    await made.app.settled();
    expect(screenOf(made.bridge)).toBe('day');
    expect(headOf(made.bridge)).toBe(head);
  });

  it('the Home item of a later Menu goes to Home', async () => {
    const made = await launched();
    await made.press(TAP);
    await made.press(SWIPE_DOWN);
    await chooseItem(made, 'Home');
    expect(headOf(made.bridge)).toBe('Home   Thu 11 Mar   Day 2 of 5');
  });
});

describe('a launch with no trip to draw', () => {
  it('shows the fixed screen as before: not linked', async () => {
    const { bridge, app } = await launched({ stored: {} });
    expect(screenOf(bridge)).toBe('fixed');
    expect(app.status().linked).toBe(false);
  });

  it('shows the fixed screen as before: sync failed with nothing stored', async () => {
    const { bridge, app } = await launched({ stored: linkedStore({ [KEYS.list]: null, [KEYS.a]: null }), mode: 'down' });
    expect(screenOf(bridge)).toBe('fixed');
    expect(app.status().state).toBe('sync-failed');
  });

  it('linked with nothing stored: the Menu is the first page of the trip once it is read', async () => {
    const { bridge } = await launched({ stored: linkedStore({ [KEYS.list]: null, [KEYS.a]: null }) });
    expect(screenOf(bridge)).toBe('menu');
    expect(rowsOf(bridge)).toEqual(['Home', 'All days', 'Trips', 'Tutorial']);
    expect(callNames(bridge, 0)).toContain('image:brand');
  });
});
