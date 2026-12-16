// The display face in the running plugin, under the fake bridge: the large words are drawn in the
// old face until the bundled one has loaded, drawn again in it when it has, and the plugin starts
// and runs the same when the font never loads at all.
import { describe, it, expect } from 'vitest';
import { TAP } from './test-kit.js';
import { setupApp, readyApp, screenOf, callNames, rowTap, heroOf } from './test-feed.js';
import { loadDisplayFace } from './face.js';
import { BRAND } from './art-menu.js';

const heroFont = (made) => made.painter.opsOf(made.bridge.pictures.get('hero'))?.find((op) => op.op === 'text')?.font ?? null;
// The large words alone: the brand picture of the launch Menu holds a line of text too.
const heroPaints = (made) => made.painter.painted.filter((picture) => picture.w !== BRAND.w && picture.ops.some((op) => op.op === 'text' && ['display', 'narrow'].includes(op.font)));
async function onStop(given) {
  const made = await readyApp(given);
  await made.press(TAP);
  await made.press(rowTap(0));
  expect(screenOf(made.bridge)).toBe('detail');
  return made;
}

describe('the display face', () => {
  it('is not assumed: until it has loaded the time of a stop is drawn in the bold narrow face', async () => {
    const made = await onStop();
    expect(heroOf(made)).toMatch(/^\d\d:\d\d$/);
    expect(heroFont(made)).toBe('narrow');
  });

  it('once loaded, what is on screen is drawn again in it: the hero alone is sent, and nothing is made anew', async () => {
    const made = await onStop();
    const time = heroOf(made);
    const from = made.bridge.calls.length;
    await made.app.setFace(true);
    await made.app.settled();
    expect(callNames(made.bridge, from)).toEqual(['image:hero']);
    expect(heroFont(made)).toBe('display');
    expect(heroOf(made)).toBe(time);
    // The picture in the old face and the one in the new are two pictures: both were painted.
    expect(heroPaints(made).map((picture) => picture.ops.find((op) => op.op === 'text').font)).toEqual(['narrow', 'display']);
  });

  it('told twice, or told what it already knows, it draws nothing', async () => {
    const made = await onStop();
    expect(made.app.setFace(false)).toBe(null);
    await made.app.setFace(true);
    await made.app.settled();
    const from = made.bridge.calls.length;
    expect(made.app.setFace(true)).toBe(null);
    await made.app.settled();
    expect(callNames(made.bridge, from)).toEqual([]);
  });

  it('known before the first draw, the first picture is already in it', async () => {
    const made = setupApp({});
    expect(made.app.setFace(true)).toBe(null);
    await made.app.start();
    await made.app.settled();
    expect(heroOf(made)).toBe('Not linked');
    expect(heroFont(made)).toBe('display');
    expect(heroPaints(made)).toHaveLength(1);
  });

  it('a fixed page is drawn again in it too', async () => {
    const made = setupApp({});
    await made.app.start();
    await made.app.settled();
    expect(heroFont(made)).toBe('narrow');
    const from = made.bridge.calls.length;
    await made.app.setFace(true);
    await made.app.settled();
    expect(callNames(made.bridge, from)).toEqual(['image:hero']);
    expect(heroFont(made)).toBe('display');
  });

  it('in dots mode there is no picture, loaded or not: nothing is sent', async () => {
    const made = await onStop();
    await made.app.setSetting('rail', 'dots');
    await made.app.settled();
    const from = made.bridge.calls.length;
    await made.app.setFace(true);
    await made.app.settled();
    expect(callNames(made.bridge, from).filter((call) => call.startsWith('image'))).toEqual([]);
    expect(made.bridge.words().when).toMatch(/^\d\d:\d\d\n/);
  });
});

describe('a font file that is missing', () => {
  // What main.js does at launch: ask the loader, tell the plugin, start.
  async function launch(bytes) {
    const made = setupApp({});
    const face = await loadDisplayFace({ bytes, FontFace: class { load() { return Promise.resolve(this); } }, fonts: { add() {}, check: () => true }, wait: () => new Promise(() => {}) });
    made.app.setFace(face);
    await made.app.start();
    await made.app.settled();
    return { ...made, face };
  }

  it('does not stop the plugin: it starts, draws every picture in the face it had, and takes input', async () => {
    for (const bytes of [undefined, '', 'data:font/woff2;base64,']) {
      const made = await launch(bytes);
      expect(made.face).toBe(false);
      expect(screenOf(made.bridge)).toBe('fixed');
      expect([...made.bridge.pictures.keys()]).toEqual(['hero', 'marks', 'logo']);
      expect(heroFont(made)).toBe('narrow');
      expect(made.bridge.words().foot).toBeTruthy();
      // The tap on Not linked takes the demo trip: the Menu of a first trip.
      await made.press(TAP);
      expect(screenOf(made.bridge)).toBe('menu');
    }
  });

  it('and with the file there the same launch draws in the display face', async () => {
    const made = await launch(`data:font/woff2;base64,${btoa('wOF2 invented')}`);
    expect(made.face).toBe(true);
    expect(heroFont(made)).toBe('display');
  });
});
