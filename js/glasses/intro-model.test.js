// The glasses guide: when it opens, what is remembered, the slides and how they are walked.
import { describe, it, expect } from 'vitest';
import {
  G2_STORE, INTRO_SEEN_KEY, INTRO_NEW_KEY, SEEN_CAP, introPath, introDecision, hasSeenIntro, markIntroSeen,
  markJustOnboarded, isJustOnboarded, clearJustOnboarded, slidesFor, moveIndex, keyMove, swipeMove, controlsFor,
  announceText, imagesToLoad, pressCounts,
} from './intro-model.js';

function memory(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
  };
}
const closed = { getItem() { throw new Error('closed'); }, setItem() { throw new Error('closed'); }, removeItem() { throw new Error('closed'); } };
const TRIP = { userId: 'u1', online: true, square: false, native: false, path: '/trip/abc', seen: false, fresh: false, busy: false, tripDrawn: true };

describe('the pages of the guide', () => {
  it('a trip page always, the trips page only for an account that has just been set up', () => {
    expect(introPath('/trip/abc')).toBe(true);
    expect(introPath('/')).toBe(false);
    expect(introPath('/', { fresh: true })).toBe(true);
  });
  it('never a shared trip, a part of a trip, Settings, the wizard, the admin page or a site page', () => {
    for (const path of ['/shared/tok', '/trip/abc/read', '/trip/abc/tune', '/trip/abc/compare', '/settings', '/wizard', '/profile', '/admin', '/about', '/privacy', '/atlas', '', null, undefined]) {
      expect(introPath(path, { fresh: true })).toBe(false);
    }
  });
});

describe('whether the guide opens by itself', () => {
  it('opens on the first trip page of a signed-in account', () => {
    expect(introDecision(TRIP)).toBe('show');
  });
  it('opens on the trips page right after the account was set up, and not there otherwise', () => {
    expect(introDecision({ ...TRIP, path: '/', tripDrawn: false, fresh: true })).toBe('show');
    expect(introDecision({ ...TRIP, path: '/', tripDrawn: false })).toBe('no');
  });
  it('never opens signed out, offline, in square layout, in the native wrapper or once seen', () => {
    expect(introDecision({ ...TRIP, userId: '' })).toBe('no');
    expect(introDecision({ ...TRIP, userId: null })).toBe('no');
    expect(introDecision({ ...TRIP, online: false })).toBe('no');
    expect(introDecision({ ...TRIP, online: undefined })).toBe('no');
    expect(introDecision({ ...TRIP, square: true })).toBe('no');
    expect(introDecision({ ...TRIP, native: true })).toBe('no');
    expect(introDecision({ ...TRIP, seen: true })).toBe('no');
    expect(introDecision()).toBe('no');
  });
  it('does not open over a trip page that did not draw a trip', () => {
    expect(introDecision({ ...TRIP, tripDrawn: false })).toBe('no');
  });
  it('waits while something else is open, and what never shows never waits', () => {
    expect(introDecision({ ...TRIP, busy: true })).toBe('wait');
    expect(introDecision({ ...TRIP, busy: true, seen: true })).toBe('no');
    expect(introDecision({ ...TRIP, busy: true, path: '/settings' })).toBe('no');
    expect(introDecision({ ...TRIP, busy: true, userId: '' })).toBe('no');
  });
});

describe('seen, remembered for each account on this device', () => {
  it('starts unseen, and is seen once marked', () => {
    const storage = memory();
    expect(hasSeenIntro('u1', storage)).toBe(false);
    markIntroSeen('u1', storage);
    expect(hasSeenIntro('u1', storage)).toBe(true);
    expect(hasSeenIntro('u2', storage)).toBe(false);
  });
  it('keeps a second account beside the first', () => {
    const storage = memory();
    markIntroSeen('u1', storage);
    markIntroSeen('u2', storage);
    markIntroSeen('u1', storage);
    expect(hasSeenIntro('u1', storage)).toBe(true);
    expect(hasSeenIntro('u2', storage)).toBe(true);
    expect(JSON.parse(storage.getItem(INTRO_SEEN_KEY))).toEqual({ users: ['u2', 'u1'] });
  });
  it('holds a few accounts at most, the oldest goes first', () => {
    const storage = memory();
    for (let i = 0; i <= SEEN_CAP; i += 1) markIntroSeen(`u${i}`, storage);
    expect(JSON.parse(storage.getItem(INTRO_SEEN_KEY)).users).toHaveLength(SEEN_CAP);
    expect(hasSeenIntro('u0', storage)).toBe(false);
    expect(hasSeenIntro(`u${SEEN_CAP}`, storage)).toBe(true);
  });
  it('never marks without an account', () => {
    const storage = memory();
    markIntroSeen('', storage);
    markIntroSeen(null, storage);
    expect(storage.getItem(INTRO_SEEN_KEY)).toBe(null);
    expect(hasSeenIntro('', storage)).toBe(false);
  });
  it('reads a value that is not ours as unseen, and never throws on closed storage', () => {
    for (const bad of ['', 'nope', '[]', '{"users":"u1"}', '{"users":[1,null]}', 'null']) {
      expect(hasSeenIntro('u1', memory({ [INTRO_SEEN_KEY]: bad }))).toBe(false);
    }
    expect(hasSeenIntro('u1', closed)).toBe(false);
    expect(() => markIntroSeen('u1', closed)).not.toThrow();
    expect(hasSeenIntro('u1', null)).toBe(false);
  });
  it('uses a key that deleting the account clears', () => {
    expect(INTRO_SEEN_KEY.startsWith('trippy_')).toBe(true);
    expect(INTRO_NEW_KEY.startsWith('trippy_')).toBe(true);
  });
});

describe('the mark of an account that has just been set up', () => {
  it('is for that account only, and goes when cleared', () => {
    const storage = memory();
    expect(isJustOnboarded('u1', storage)).toBe(false);
    markJustOnboarded('u1', storage);
    expect(isJustOnboarded('u1', storage)).toBe(true);
    expect(isJustOnboarded('u2', storage)).toBe(false);
    clearJustOnboarded(storage);
    expect(isJustOnboarded('u1', storage)).toBe(false);
  });
  it('never throws', () => {
    expect(() => markJustOnboarded('u1', closed)).not.toThrow();
    expect(isJustOnboarded('u1', closed)).toBe(false);
    expect(() => clearJustOnboarded(closed)).not.toThrow();
    markJustOnboarded('', memory());
  });
});

describe('the slides', () => {
  const slides = slidesFor();
  it('are six: the hook, the glasses, install, copy, link, the Dashboard card', () => {
    expect(slides.map((slide) => slide.id)).toEqual(['hook', 'see', 'install', 'copy', 'link', 'card']);
  });
  it('each hold a title, one short line and pictures with alt text and a size', () => {
    for (const slide of slides) {
      expect(slide.title.length).toBeGreaterThan(5);
      expect(slide.title.length).toBeLessThanOrEqual(32);
      expect(slide.line.length).toBeLessThanOrEqual(110);
      expect(slide.images.length).toBeGreaterThan(0);
      for (const image of slide.images) {
        expect(image.file).toMatch(/^[a-z-]+(\{theme\})?\.webp$/);
        expect(image.alt.length).toBeGreaterThan(10);
        expect(image.width).toBeGreaterThan(0);
        expect(image.height).toBeGreaterThan(0);
      }
    }
  });
  it('use no dash, middle dot, bullet, arrow, three dots or emoji', () => {
    const text = JSON.stringify(slides) + JSON.stringify(slidesFor({ state: 'public', url: 'https://hub.example/trippy' }));
    expect(text).not.toMatch(/[—–·•→…]|\.\.\.|\p{Extended_Pictographic}/u);
  });
  it('say the true things: read only, offline from a saved copy, the private link, Even app 2.5.0', () => {
    const text = slides.map((slide) => slide.line).join(' ');
    expect(text).toMatch(/Read only/);
    expect(text).toMatch(/offline from a saved copy/);
    expect(text).toMatch(/private link/);
    expect(text).toMatch(/Even app 2\.5\.0 or later/);
    expect(text).toMatch(/Set up my calendar/);
    expect(text).toMatch(/Copy link/);
    expect(text).toMatch(/Link glasses/);
  });
  it('today the store state is beta: the install slide says so and links nowhere', () => {
    expect(G2_STORE).toEqual({ state: 'beta', url: '' });
    const install = slides.find((slide) => slide.id === 'install');
    expect(install.line).toMatch(/beta/i);
    expect(install.line).toMatch(/invit/i);
    expect(install.action).toBe(null);
    expect(install.badge).toBe('Beta');
  });
  it('once public, the install slide names Even Hub and offers one link there', () => {
    const install = slidesFor({ state: 'public', url: 'https://hub.example/trippy' }).find((slide) => slide.id === 'install');
    expect(install.line).not.toMatch(/beta|invit/i);
    expect(install.line).toMatch(/Even Hub/);
    expect(install.action).toEqual({ label: 'Open Even Hub', href: 'https://hub.example/trippy' });
    expect(install.badge).toBe('Even Hub');
  });
  it('never links to an address that is not https, and an unknown state reads as beta', () => {
    for (const url of ['', 'javascript:alert(1)', 'http://hub.example', 'https://a b', null]) {
      expect(slidesFor({ state: 'public', url }).find((slide) => slide.id === 'install').action).toBe(null);
    }
    expect(slidesFor({ state: 'soon', url: 'https://hub.example' }).find((slide) => slide.id === 'install').line).toMatch(/beta/i);
  });
  it('name the way to each step as a short path, shown on the stage', () => {
    const path = (id) => slides.find((slide) => slide.id === id).path;
    expect(path('copy')).toEqual(['Settings', 'Calendar']);
    expect(path('link')).toEqual(['Even app', 'Trippy']);
    expect(path('card')).toEqual(['Dashboard', 'Widgets', 'Add widget']);
    expect(path('hook')).toBeUndefined();
  });
  it('keep the words under the picture short: two lines on a phone', () => {
    for (const slide of [...slides, ...slidesFor({ state: 'public', url: 'https://hub.example/trippy' })]) expect(slide.line.length).toBeLessThanOrEqual(90);
    expect(slides.find((slide) => slide.id === 'card').line).toBe('Needs Even app 2.5.0 or later.');
  });
  it('show one invented moment on every glasses picture: day 4 of 6, the 20:30 stop next', () => {
    expect(slides.find((slide) => slide.id === 'card').images[0].alt).toMatch(/day 4 of 6.*20:30.*2 days left/);
  });
  it('no other slide has an action of its own', () => {
    expect(slidesFor({ state: 'public', url: 'https://hub.example/trippy' }).filter((slide) => slide.action).map((slide) => slide.id)).toEqual(['install']);
  });
});

describe('walking the slides', () => {
  it('next and back stop at the ends', () => {
    expect(moveIndex(0, 6, 'next')).toBe(1);
    expect(moveIndex(5, 6, 'next')).toBe(5);
    expect(moveIndex(0, 6, 'back')).toBe(0);
    expect(moveIndex(3, 6, 'back')).toBe(2);
  });
  it('first, last and a dot go straight there, inside the range', () => {
    expect(moveIndex(3, 6, 'first')).toBe(0);
    expect(moveIndex(3, 6, 'last')).toBe(5);
    expect(moveIndex(3, 6, 4)).toBe(4);
    expect(moveIndex(3, 6, 99)).toBe(5);
    expect(moveIndex(3, 6, -2)).toBe(0);
  });
  it('anything else stays', () => {
    expect(moveIndex(3, 6, null)).toBe(3);
    expect(moveIndex(3, 6, 'sideways')).toBe(3);
    expect(moveIndex(3, 6, NaN)).toBe(3);
    expect(moveIndex(9, 0, 'next')).toBe(0);
  });
  it('arrow keys, Home and End move; a key typed into a field does not', () => {
    expect(keyMove('ArrowRight')).toBe('next');
    expect(keyMove('ArrowLeft')).toBe('back');
    expect(keyMove('Home')).toBe('first');
    expect(keyMove('End')).toBe('last');
    expect(keyMove('Enter')).toBe(null);
    expect(keyMove('ArrowRight', { inField: true })).toBe(null);
    expect(keyMove('ArrowRight', { modified: true })).toBe(null);
  });
  it('a sideways swipe moves, a short, slanted, slow or many-finger one does not', () => {
    expect(swipeMove({ dx: -80, dy: 5, ms: 200 })).toBe('next');
    expect(swipeMove({ dx: 80, dy: -5, ms: 200 })).toBe('back');
    expect(swipeMove({ dx: -30, dy: 0, ms: 200 })).toBe(null);
    expect(swipeMove({ dx: -80, dy: 70, ms: 200 })).toBe(null);
    expect(swipeMove({ dx: -80, dy: 0, ms: 2000 })).toBe(null);
    expect(swipeMove({ dx: -80, dy: 0, ms: 200, touches: 2 })).toBe(null);
    expect(swipeMove({ dx: -80, dy: 0, ms: 200, onControl: true })).toBe(null);
    expect(swipeMove()).toBe(null);
  });
});

describe('the two buttons under the slides', () => {
  it('first slide: Not now closes, the filled button goes on', () => {
    expect(controlsFor(0, 6)).toEqual({ secondary: { label: 'Not now', act: 'close' }, primary: { label: 'Show me how', act: 'next' } });
  });
  it('middle slides: Back and Next', () => {
    expect(controlsFor(2, 6)).toEqual({ secondary: { label: 'Back', act: 'back' }, primary: { label: 'Next', act: 'next' } });
  });
  it('last slide: Done, and the way to the calendar link', () => {
    expect(controlsFor(5, 6)).toEqual({ secondary: { label: 'Done', act: 'close' }, primary: { label: 'Set up my calendar link', act: 'setup' } });
  });
});

describe('a press on a button that has just changed its meaning', () => {
  it('does not close the guide or leave for Settings right after a slide change', () => {
    expect(pressCounts('close', 120)).toBe(false);
    expect(pressCounts('setup', 399)).toBe(false);
    expect(pressCounts('close', 400)).toBe(true);
    expect(pressCounts('setup', 2000)).toBe(true);
  });
  it('always moves between slides, and counts when no slide has changed yet', () => {
    expect(pressCounts('next', 0)).toBe(true);
    expect(pressCounts('back', 10)).toBe(true);
    expect(pressCounts('close', Infinity)).toBe(true);
    expect(pressCounts('close')).toBe(true);
  });
});

describe('what is said and loaded as the slide changes', () => {
  const slides = slidesFor();
  it('announces the slide and its title', () => {
    expect(announceText(1, slides)).toBe(`Slide 2 of 6: ${slides[1].title}`);
    expect(announceText(42, slides)).toBe('');
  });
  it('loads the pictures of the open slide and its neighbours only', () => {
    expect(imagesToLoad(0, 6)).toEqual([0, 1]);
    expect(imagesToLoad(3, 6)).toEqual([2, 3, 4]);
    expect(imagesToLoad(5, 6)).toEqual([4, 5]);
  });
});
