// The tutorial: four slides that say what the gestures do and what the plugin shows. It plays by
// itself once for each release that brings something new, and again whenever the wearer picks
// Tutorial in the Menu.
// Once: the release last shown is kept on the phone (the storage of the Even app, and the WebView's
// own as a second copy), and it is written as soon as the first slide is up, so a wearer who leaves
// halfway is not shown it again. A release is the major and minor number: 0.7.1 after 0.7.0 does
// not play it again, 0.8.0 and 0.9.0 do. Nothing here is trip data, and nothing leaves the phone.
// The slides are no frame of the stack (nav.js): while one is up every gesture is its own. Press
// and swipe down go on, swipe up goes back, double press skips; after the last slide, or a skip,
// the page under it shows (the Menu of a launch, a fixed page, or the Menu it was picked from).
export const TUTORIAL_KEY = 'trippy.g2.tutorial';
export const SLIDE_COUNT = 4;

const releaseOf = (version) => /(\d+)\.(\d+)/.exec(typeof version === 'string' ? version : '')?.slice(1, 3).join('.') ?? '';

/** Whether the tutorial plays by itself: the release stored is not the release running. */
export const tutorialDue = (stored, version) => releaseOf(version) !== '' && releaseOf(stored) !== releaseOf(version);

/** The slide after an input, or null when the tutorial ends. */
export function tutorialStep(slide, input) {
  if (input.type === 'double') return null;
  if (input.type === 'tap' || input.type === 'down') return slide + 1 < SLIDE_COUNT ? slide + 1 : null;
  return input.type === 'up' ? Math.max(0, slide - 1) : slide;
}

const quietly = async (work, otherwise) => { try { return await work(); } catch { return otherwise; } };

/**
 * @param {object} given
 * @param {{ getItem: Function, setItem: Function }} given.bridge
 * @param {Storage|null} given.backup
 * @param {string} given.version  the version of the plugin; '' never plays by itself
 */
export function createTutorial({ bridge, backup, version }) {
  let slide = null;   // the slide that is up, null when none is
  let auto = false;   // it plays by itself at a launch: it is the first page, so the double tap asks to exit (the app does), not Skip
  return {
    /** The slide to draw, or null. */
    get slide() { return slide; },
    get auto() { return auto && slide !== null; },
    /** At a launch: starts the slides when this release has not shown them. */
    async launch() {
      const stored = (await quietly(() => bridge.getItem(TUTORIAL_KEY), '')) || (await quietly(() => backup?.getItem(TUTORIAL_KEY) ?? '', ''));
      if (tutorialDue(stored, version)) { slide = 0; auto = true; }
    },
    /** The first slide is on the glasses: this release is not shown again by itself. */
    async seen() {
      if (slide !== 0 || !releaseOf(version)) return;
      await quietly(() => bridge.setItem(TUTORIAL_KEY, version), false);
      await quietly(() => backup?.setItem(TUTORIAL_KEY, version), false);
    },
    /** Picked in the Menu. */
    replay() { slide = 0; auto = false; },
    step(input) { if (slide !== null) slide = tutorialStep(slide, input); },
  };
}
