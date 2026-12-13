// The three values the Dashboard card reads from the Even app's storage: written on start, on
// link, on a trip choice, emptied on unlink, and read back every time.
import { describe, it, expect } from 'vitest';
import { CARD_KEYS, saveCard } from './card.js';
import { KEYS } from './store.js';
import { TOKYO, SEOUL_ID, TAIPEI_ID } from '../../js/lib/hud-test-kit.js';
import { fakeBridge, TOKEN, OTHER_TOKEN } from './test-kit.js';
import { setupApp, readyApp, linkedStore } from './test-feed.js';
import { phoneView } from './phone-view.js';

const cardOf = (bridge) => Object.fromEntries(Object.entries(CARD_KEYS).map(([name, key]) => [name, bridge.items.get(key) ?? '']));
const rowsOf = (app) => Object.fromEntries(phoneView(app.status()).rows.map((row) => [row.label, row.value]));
const CARD = 'Dashboard card';

describe('the keys', () => {
  it('are the three the widget manifest names, apart from every key of the plugin', () => {
    expect(CARD_KEYS).toEqual({ code: 'trippy.widget.t', trip: 'trippy.widget.trip', zone: 'trippy.widget.z' });
    expect(Object.values(KEYS).filter((key) => Object.values(CARD_KEYS).includes(key))).toEqual([]);
  });
});

describe('saveCard', () => {
  it('writes bare strings, not envelopes, and says they were read back', async () => {
    const bridge = fakeBridge();
    expect(await saveCard(bridge, { code: TOKEN, trip: SEOUL_ID, zone: TOKYO })).toBe(true);
    expect(cardOf(bridge)).toEqual({ code: TOKEN, trip: SEOUL_ID, zone: TOKYO });
  });

  it('a value left out, or not a string, is stored empty', async () => {
    const bridge = fakeBridge({ stored: { [CARD_KEYS.code]: TOKEN, [CARD_KEYS.trip]: SEOUL_ID } });
    expect(await saveCard(bridge, { trip: null, zone: TOKYO })).toBe(true);
    expect(cardOf(bridge)).toEqual({ code: '', trip: '', zone: TOKYO });
  });

  it('a value already there is not written again', async () => {
    const bridge = fakeBridge({ stored: { [CARD_KEYS.code]: TOKEN, [CARD_KEYS.zone]: TOKYO } });
    const writes = [];
    const watched = { getItem: bridge.getItem, setItem: async (key, value) => { writes.push(key); return bridge.setItem(key, value); } };
    expect(await saveCard(watched, { code: TOKEN, trip: SEOUL_ID, zone: TOKYO })).toBe(true);
    expect(writes).toEqual([CARD_KEYS.trip]);
  });

  it('a store that answers nothing for a missing key holds an empty value', async () => {
    const bridge = { getItem: async () => undefined, setItem: async () => false };
    expect(await saveCard(bridge, {})).toBe(true);
  });

  it('a write that is refused, lost or thrown is reported, and the other keys are still tried', async () => {
    const small = fakeBridge({ maxBytes: 40 });
    expect(await saveCard(small, { code: TOKEN, trip: SEOUL_ID, zone: TOKYO })).toBe(false);
    expect(cardOf(small)).toEqual({ code: '', trip: SEOUL_ID, zone: TOKYO });
    const forgetful = { getItem: async () => '', setItem: async () => true };
    expect(await saveCard(forgetful, { code: TOKEN })).toBe(false);
    const broken = { getItem: async () => { throw new Error('no store'); }, setItem: async () => { throw new Error('no store'); } };
    expect(await saveCard(broken, {})).toBe(false);
  });
});

describe('the plugin keeps the card in step', () => {
  it('a phone already linked is set up by opening the plugin once', async () => {
    const { app, bridge } = await readyApp();
    expect(cardOf(bridge)).toEqual({ code: TOKEN, trip: '', zone: TOKYO });
    expect(app.status().card).toBe(true);
    expect(rowsOf(app)[CARD]).toBe('Ready');
  });

  it('a stored pin is carried to the card on start', async () => {
    const { bridge } = await readyApp({ stored: linkedStore({ [KEYS.choice]: { v: 1, tripId: SEOUL_ID } }) });
    expect(cardOf(bridge).trip).toBe(SEOUL_ID);
  });

  it('not linked: nothing but the zone, and no row', async () => {
    const { app, bridge } = setupApp();
    await app.start();
    expect(cardOf(bridge)).toEqual({ code: '', trip: '', zone: TOKYO });
    expect(rowsOf(app)[CARD]).toBeUndefined();
  });

  it('linking writes the code; another link replaces it and drops the trip', async () => {
    const { app, bridge } = setupApp();
    await app.start();
    expect((await app.link(TOKEN)).ok).toBe(true);
    expect(cardOf(bridge)).toEqual({ code: TOKEN, trip: '', zone: TOKYO });
    expect(rowsOf(app)[CARD]).toBe('Ready');
    await app.chooseTrip(SEOUL_ID);
    expect(cardOf(bridge).trip).toBe(SEOUL_ID);
    await app.link(OTHER_TOKEN);
    expect(cardOf(bridge)).toEqual({ code: OTHER_TOKEN, trip: '', zone: TOKYO });
  });

  it('a trip chosen on the phone page moves the card, and Automatic moves it back', async () => {
    const { app, bridge } = await readyApp();
    expect((await app.chooseTrip(SEOUL_ID)).ok).toBe(true);
    expect(cardOf(bridge)).toEqual({ code: TOKEN, trip: SEOUL_ID, zone: TOKYO });
    await app.chooseTrip(null);
    expect(cardOf(bridge).trip).toBe('');
  });

  it('a trip that ended is shown for the session only and never reaches the card', async () => {
    const { app, bridge } = await readyApp();
    await app.chooseTrip(TAIPEI_ID);
    expect(app.status().choice).toBe('session');
    expect(cardOf(bridge).trip).toBe('');
  });

  it('a choice put back after a failed read is put back on the card too', async () => {
    const made = await readyApp();
    made.server.mode = 'offline';
    // The trip asked for is not stored, so the read fails and the choice is undone.
    expect(await made.app.chooseTrip(SEOUL_ID)).toEqual({ ok: false, reason: 'offline' });
    expect(cardOf(made.bridge).trip).toBe('');
  });

  it('Unlink empties the code and the trip, and the row goes', async () => {
    const { app, bridge } = await readyApp({ stored: linkedStore({ [KEYS.choice]: { v: 1, tripId: SEOUL_ID } }) });
    await app.unlink();
    expect(cardOf(bridge)).toEqual({ code: '', trip: '', zone: TOKYO });
    expect(app.status().card).toBe(true);
    expect(rowsOf(app)[CARD]).toBeUndefined();
    expect([...bridge.items.values()].some((value) => value.includes(TOKEN))).toBe(false);
  });

  it('a link the server turned off keeps its code and drops the trip; the card itself says Not linked', async () => {
    const { app, bridge } = await readyApp({ stored: linkedStore({ [KEYS.choice]: { v: 1, tripId: SEOUL_ID } }), mode: 'unlinked' });
    expect(cardOf(bridge)).toEqual({ code: TOKEN, trip: '', zone: TOKYO });
    expect(rowsOf(app)[CARD]).toBeUndefined();
  });

  it('a store that will not hold the code: the row says Not saved', async () => {
    const { app, bridge } = await readyApp({ bridgeOptions: { maxBytes: 40 }, stored: {}, backup: null });
    await app.link(TOKEN);
    expect(cardOf(bridge).code).toBe('');
    expect(app.status().card).toBe(false);
    expect(rowsOf(app)[CARD]).toBe('Not saved');
  });

  it('an Unlink the store refused is said: the code is still there', async () => {
    const { app, bridge } = await readyApp();
    bridge.setItem = async () => false;
    await app.unlink();
    expect(cardOf(bridge).code).toBe(TOKEN);
    expect(rowsOf(app)[CARD]).toBe('Not cleared');
  });
});
