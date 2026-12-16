// The tutorial: when it plays by itself (once for a release), and its Menu item.
import { describe, it, expect } from 'vitest';
import { TAP, DOUBLE_TAP } from './test-kit.js';
import { setupApp, linkedStore, screenOf, rowsOf, rowTap } from './test-feed.js';
import { tutorialDue, tutorialStep, TUTORIAL_KEY, SLIDE_COUNT } from './tutorial.js';

const launched = async (given = {}) => { const made = setupApp({ launch: true, stored: linkedStore(), plugin: '0.7.0', ...given }); await made.app.start(); await made.app.settled(); return made; };
const slideOf = (bridge) => bridge.words().count ?? '';

describe('the tutorial', () => {
  it('is due for a new major or minor release, not for a patch and not without a version', () => {
    expect([tutorialDue('', '0.7.0'), tutorialDue('0.6.0', '0.7.0'), tutorialDue('0.7.0', '1.0.0')]).toEqual([true, true, true]);
    expect([tutorialDue('0.7.0', '0.7.3'), tutorialDue('0.7.0', '0.7.0'), tutorialDue('1.0.0', '1.0.1'), tutorialDue('', ''), tutorialDue('0.6.0', undefined)]).toEqual([false, false, false, false, false]);
    expect([tutorialStep(0, { type: 'tap' }), tutorialStep(SLIDE_COUNT - 1, { type: 'tap' }), tutorialStep(2, { type: 'double' }), tutorialStep(0, { type: 'up' })]).toEqual([1, null, null, 0]);
  });

  it('plays before the Menu at the first launch of a release, is stored at its first slide, and never plays by itself again', async () => {
    const first = await launched();
    expect([screenOf(first.bridge), slideOf(first.bridge)]).toEqual(['tutorial', '1 of 4']);
    expect(first.bridge.items.get(TUTORIAL_KEY)).toBe('0.7.0');
    await first.press(TAP);
    expect(slideOf(first.bridge)).toBe('2 of 4');
    // Played by itself it is the first page: the double press asks to exit and the slide stays.
    await first.press(DOUBLE_TAP);
    expect(first.bridge.calls.at(-1)).toEqual(['exit', 1]);
    expect(slideOf(first.bridge)).toBe('2 of 4');
    for (let i = 0; i < 3; i += 1) await first.press(TAP);
    expect(screenOf(first.bridge)).toBe('menu');
    // Left halfway or not, the next launch of this release, and of a patch of it, opens on the Menu.
    for (const plugin of ['0.7.0', '0.7.1']) expect(screenOf((await launched({ plugin, stored: linkedStore({ [TUTORIAL_KEY]: '0.7.0' }) })).bridge)).toBe('menu');
    expect(screenOf((await launched({ plugin: '0.8.0', stored: linkedStore({ [TUTORIAL_KEY]: '0.7.0' }) })).bridge)).toBe('tutorial');
  });

  it('plays again from the last item of the Menu, and ends on that Menu', async () => {
    const made = await launched({ stored: linkedStore({ [TUTORIAL_KEY]: '0.7.0' }) });
    expect(rowsOf(made.bridge).at(-1)).toBe('Tutorial');
    await made.press(rowTap(3));
    expect(slideOf(made.bridge)).toBe('1 of 4');
    for (let i = 0; i < SLIDE_COUNT; i += 1) await made.press(TAP);
    expect(screenOf(made.bridge)).toBe('menu');
  });
});
