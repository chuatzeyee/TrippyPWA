// The demo trip: offered where no calendar is linked, on the glasses and on the phone page, and
// linked through the path a pasted link takes. A linked account never sees it.
import { describe, it, expect } from 'vitest';
import { KEYS } from './store.js';
import { DEMO_LINK, TOKEN_PATTERN, parseLink } from './link.js';
import { TUTORIAL_KEY } from './tutorial.js';
import { phoneView } from './phone-view.js';
import { ORIGIN, TOKEN, TAP, DOUBLE_TAP } from './test-kit.js';
import { setupApp, linkedStore, screenOf } from './test-feed.js';

const DEMO_FEED = `${ORIGIN}/functions/v1/trip-calendar/${DEMO_LINK}.json?v=2`;
const launched = async (given = {}) => { const made = setupApp({ launch: true, ...given }); await made.app.start(); await made.app.settled(); return made; };
const linkOf = (bridge) => JSON.parse(bridge.items.get(KEYS.link) || 'null');
const OFFER = /Demo/;

describe('the demo trip', () => {
  it('is one bare code the link reader takes', () => {
    expect(DEMO_LINK).toMatch(TOKEN_PATTERN);
    expect(parseLink(DEMO_LINK, ORIGIN)).toEqual({ ok: true, token: DEMO_LINK });
  });

  it('a launch with no link offers it: a fact row and a press hint, and nothing is asked', async () => {
    const { bridge, server, app } = await launched();
    expect(screenOf(bridge)).toBe('fixed');
    expect(bridge.words().facts.split('\n')).toEqual(['Trippy, Settings, Calendar, Copy link', 'Phone, this app, Paste link', 'Demo trip', ' ']);
    expect(bridge.words().foot).toBe('\u25cf Demo \u2502 \u25cf\u25cf Exit');
    expect(server.urls).toEqual([]);
    expect(app.status()).toMatchObject({ linked: false, demo: false });
  });

  it('one press saves the demo link, reads it and opens the Menu as for any link', async () => {
    const { bridge, server, app, press } = await launched();
    await press(TAP);
    expect(linkOf(bridge)).toEqual({ v: 2, link: DEMO_LINK, refused: false });
    expect(server.urls).toEqual([DEMO_FEED]);
    expect(screenOf(bridge)).toBe('menu');
    expect(app.status()).toMatchObject({ linked: true, refused: false, state: 'ready', demo: true });
    expect(JSON.stringify(bridge.words())).not.toMatch(OFFER);
  });

  it('with the tutorial due the slides come first, then the offer, then the Menu', async () => {
    const { bridge, press } = await launched({ plugin: '1.0.1' });
    expect(screenOf(bridge)).toBe('tutorial');
    // The slides are the first page of a fresh install: the double press asks to exit there too.
    expect(bridge.words().foot).toBe('\u25cf Next \u2502 \u25cf\u25cf Exit');
    await press(DOUBLE_TAP);
    expect(bridge.calls.at(-1)).toEqual(['exit', 1]);
    expect(screenOf(bridge)).toBe('tutorial');
    for (let i = 0; i < 4; i += 1) await press(TAP);
    expect(bridge.words().foot).toBe('\u25cf Demo \u2502 \u25cf\u25cf Exit');
    await press(TAP);
    expect(screenOf(bridge)).toBe('menu');
  });

  it('a double press still asks to exit, and links nothing', async () => {
    const { bridge, press } = await launched();
    await press(DOUBLE_TAP);
    expect(bridge.calls.at(-1)).toEqual(['exit', 1]);
    expect(linkOf(bridge)).toBe(null);
  });

  it('a linked account never sees the offer, with a trip, with none, or while a read fails', async () => {
    for (const given of [{ stored: linkedStore() }, { stored: linkedStore(), trips: [] }, { stored: linkedStore({ [KEYS.list]: null, [KEYS.a]: null }), mode: 'down' }]) {
      const { bridge, app, press } = await launched(given);
      expect(JSON.stringify(bridge.words())).not.toMatch(OFFER);
      expect(app.status().demo).toBe(false);
      expect(phoneView(app.status()).canDemo).toBe(false);
      if (screenOf(bridge) !== 'fixed') continue;
      await press(TAP);
      expect(linkOf(bridge).link).not.toBe(DEMO_LINK);
    }
  });

  it('a link the server no longer knows carries the offer too, and the press replaces it', async () => {
    const { bridge, server, press, app } = await launched({ stored: linkedStore(), mode: 'unlinked' });
    expect(bridge.words().foot).toBe('\u25cf Demo \u2502 \u25cf\u25cf Exit');
    expect(phoneView(app.status()).canDemo).toBe(true);
    server.mode = 'ok';
    await press(TAP);
    expect(linkOf(bridge)).toEqual({ v: 2, link: DEMO_LINK, refused: false });
    // The Menu of this launch was already shown from storage: a new link opens on Home, as from the phone page.
    expect(screenOf(bridge)).toBe('day');
  });

  it('a press while the phone page is saving a pasted link does not take the demo over it', async () => {
    const { bridge, app, clock } = await launched();
    const pasted = app.link(TOKEN);
    clock.ms += 1000;
    const tap = bridge.emit(TAP);   // the Not linked page is still the one drawn
    expect(await pasted).toEqual({ ok: true });
    await tap;
    await app.settled();
    expect(linkOf(bridge)).toEqual({ v: 2, link: TOKEN, refused: false });
    expect(app.status()).toMatchObject({ linked: true, demo: false });
    // Once that link is saved the offer works again after an unlink.
    await app.unlink();
    clock.ms += 1000;
    await bridge.emit(TAP);
    await app.settled();
    expect(linkOf(bridge).link).toBe(DEMO_LINK);
  });

  it('unlinking the demo returns to the offer', async () => {
    const { bridge, app, press } = await launched();
    await press(TAP);
    await app.unlink();
    expect(bridge.words().foot).toBe('\u25cf Demo \u2502 \u25cf\u25cf Exit');
    expect(phoneView(app.status()).canDemo).toBe(true);
  });

  it('the phone page: a button while not linked, the demo linked by the same call, then named and gone', async () => {
    const { bridge, app, server } = await launched();
    expect(phoneView(app.status()).canDemo).toBe(true);
    expect(await app.link(DEMO_LINK)).toEqual({ ok: true });
    expect(linkOf(bridge)).toEqual({ v: 2, link: DEMO_LINK, refused: false });
    expect(server.urls).toEqual([DEMO_FEED]);
    const view = phoneView(app.status());
    expect(view.canDemo).toBe(false);
    expect(view.rows[0]).toEqual({ label: 'Glasses', value: 'Linked, demo trip' });
    expect(view.canUnlink).toBe(true);
  });

  it('the release after 1.0.0 does not play the tutorial again', async () => {
    const { bridge } = await launched({ plugin: '1.0.1', stored: linkedStore({ [TUTORIAL_KEY]: '1.0.0' }) });
    expect(screenOf(bridge)).toBe('menu');
    const bare = await launched({ plugin: '1.0.1', stored: { [TUTORIAL_KEY]: '1.0.0' } });
    expect(screenOf(bare.bridge)).toBe('fixed');
  });
});
