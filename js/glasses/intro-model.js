// The glasses guide, the part with no page in it: whether Trippy is in the Even Hub store, when the
// guide opens by itself, what this device remembers about it, the slides and how they are walked.
// js/glasses/intro-gate.js decides with it, js/glasses/intro-dialog.js draws from it.

/**
 * Where the glasses plugin can be had today. The one place to change when it is listed.
 *   state 'beta':   invited testers only, not in the public store. The install slide says so and links nowhere.
 *   state 'public': listed in Even Hub. The install slide names the store, and links to `url` when it is https.
 * @type {Readonly<{ state: 'beta'|'public', url: string }>}
 */
export const G2_STORE = Object.freeze({ state: 'beta', url: '' });

/** Both start with trippy_, so deleting the account clears them (js/data/device-data.js). */
export const INTRO_SEEN_KEY = 'trippy_glasses_intro';
export const INTRO_NEW_KEY = 'trippy_glasses_intro_new';
export const SEEN_CAP = 5;

const TRIP_PATH = /^\/trip\/[^/]+$/;

// ---- When it opens by itself ----

/**
 * The pages the guide may open over: a trip page, and the trips page for an account that has just
 * been set up. Shared trips, the parts of a trip, Settings, the wizard, the admin page and the site pages are not.
 * @param {string} path the open route, without its query
 * @param {{ fresh?: boolean }} [opts] fresh: this account finished its profile in this tab
 * @returns {boolean}
 */
export function introPath(path, { fresh = false } = {}) {
  const here = String(path ?? '');
  return TRIP_PATH.test(here) || (here === '/' && fresh === true);
}

/**
 * Whether the guide opens now.
 * @param {object} [facts]
 * @param {string|null} [facts.userId]   the signed-in account, empty when signed out
 * @param {boolean} [facts.online]
 * @param {boolean} [facts.square]       square layout is on
 * @param {boolean} [facts.native]       inside the native wrapper
 * @param {string} [facts.path]          the open route, without its query
 * @param {boolean} [facts.seen]         this account has had the guide on this device
 * @param {boolean} [facts.fresh]        this account finished its profile in this tab
 * @param {boolean} [facts.tripDrawn]    the trip page holds a trip (not its skeleton, not an error)
 * @param {boolean} [facts.busy]         a dialog, the generation popup, an editor or a text field is in use
 * @returns {'show'|'wait'|'no'} wait: it would show, but something else is open, so ask again later
 */
export function introDecision({ userId, online, square, native, path, seen, fresh, tripDrawn, busy } = {}) {
  if (!userId || online !== true || square || native || seen) return 'no';
  if (!introPath(path, { fresh })) return 'no';
  if (path !== '/' && !tripDrawn) return 'no';
  return busy ? 'wait' : 'show';
}

// ---- Seen, remembered on this device ----

function store(name) {
  try { return globalThis[name] ?? null; } catch { return null; }
}

function seenUsers(storage) {
  try {
    const users = JSON.parse(storage?.getItem(INTRO_SEEN_KEY) ?? 'null')?.users;
    return Array.isArray(users) ? users.filter((id) => typeof id === 'string' && id) : [];
  } catch {
    return []; // storage is closed, or the value is not ours
  }
}

/** True when this account has had the guide on this device. */
export function hasSeenIntro(userId, storage = store('localStorage')) {
  return Boolean(userId) && seenUsers(storage).includes(userId);
}

/**
 * Remembers that this account has had the guide. Never throws: with storage closed the guide comes
 * back at the next start.
 * ponytail: device only, and the last few accounts only. A second phone shows the guide once more;
 * move it into the synced prefs when someone asks.
 */
export function markIntroSeen(userId, storage = store('localStorage')) {
  if (!userId || typeof userId !== 'string') return;
  try {
    const users = [...seenUsers(storage).filter((id) => id !== userId), userId].slice(-SEEN_CAP);
    storage?.setItem(INTRO_SEEN_KEY, JSON.stringify({ users }));
  } catch { /* storage is closed */ }
}

// ---- The account was set up in this tab (js/profile/profile-wizard.js writes it) ----

/** Notes that this account has just finished its profile. It lasts as long as the tab. */
export function markJustOnboarded(userId, storage = store('sessionStorage')) {
  try { if (userId) storage?.setItem(INTRO_NEW_KEY, String(userId)); } catch { /* storage is closed: the first trip page opens the guide */ }
}

export function isJustOnboarded(userId, storage = store('sessionStorage')) {
  try { return Boolean(userId) && storage?.getItem(INTRO_NEW_KEY) === userId; } catch { return false; }
}

export function clearJustOnboarded(storage = store('sessionStorage')) {
  try { storage?.removeItem(INTRO_NEW_KEY); } catch { /* storage is closed */ }
}

// ---- The slides ----

const LENS = { width: 576, height: 288 };
const glasses = (name, alt) => ({ file: `glasses-${name}.webp`, alt, ...LENS });
// ponytail: a picture drawn again gets a new name, because the service worker serves pictures
// from its cache first: under the old name a browser would show the old page once more. The 0.5.1
// files (glasses-home, glasses-menu, glasses-stops) and the 0.6.0 ones (glasses-today,
// glasses-select, glasses-menu-logo: drawn again for 0.7.0, whose Home footer says the long press
// where Exit stood and whose Menu has a Tutorial item) stay one release for a tab still on the old
// bundle; delete them after it.
const HOME = glasses('day', 'Glasses screen: today as a timeline, the next stop boxed with the time left');
const safeLink = (url) => (typeof url === 'string' && /^https:\/\/[^\s"'<>]+$/.test(url) ? url : '');

function installSlide(shop) {
  const open = shop?.state === 'public';
  const href = open ? safeLink(shop.url) : '';
  return {
    id: 'install', kicker: 'Step 1 of 3', title: 'Get Trippy on your glasses',
    line: open
      ? 'Install Trippy from Even Hub in the Even Realities app.'
      : 'In beta, by invitation. Once invited, install it from Even Hub in the Even Realities app.',
    badge: open ? 'Even Hub' : 'Beta',
    action: href ? { label: 'Open Even Hub', href } : null,
    images: [glasses('menu-four', 'Glasses screen: the Trippy menu the glasses open on, the logo and Day 4 of 6 beside the trip, the date and the next stop, with Home, All days, Trips and Tutorial to pick from')],
  };
}

/**
 * The slides, in order. A picture file with {theme} has a dark and a light version. `path` is the way
 * to a step, drawn as pills on the stage, so the line under the title stays one short sentence.
 * Every glasses picture shows the same invented moment: Sun 13 Dec, day 4 of 6, the 20:30 stop next.
 * @param {{ state?: string, url?: string }} [shop] the store state, G2_STORE unless a test says otherwise
 * @returns {Array<{ id: string, kicker: string, title: string, line: string, badge?: string,
 *   path?: string[], action: { label: string, href: string }|null, images: Array<{ file: string, alt: string, width: number, height: number }> }>}
 */
export function slidesFor(shop = G2_STORE) {
  return [
    {
      id: 'hook', kicker: 'Even G2 smart glasses', title: 'Your trip, in your glasses',
      line: 'Today, stop by stop, right where you are looking.',
      action: null, images: [HOME],
    },
    {
      id: 'see', kicker: 'On the glasses', title: 'Know what is next',
      line: 'Times, stops and days at a glance. Read only, and it works offline from a saved copy.',
      action: null,
      images: [
        glasses('pick', 'Glasses screen: the day as a timeline in select mode, the next stop bright and the other stops dim'),
        glasses('stop', 'Glasses screen: one stop with its time in large digits, a countdown and its address'),
      ],
    },
    installSlide(shop),
    {
      id: 'copy', kicker: 'Step 2 of 3', title: 'Copy your calendar link',
      line: 'In Trippy, open Settings, Calendar. Press Set up my calendar, then Copy link.',
      path: ['Settings', 'Calendar'],
      action: null,
      images: [{ file: 'settings-link{theme}.webp', alt: 'Trippy Settings: My calendar link, with the Copy link button beside the address', width: 728, height: 236 }],
    },
    {
      id: 'link', kicker: 'Step 3 of 3', title: 'Paste it and link',
      line: 'In the Even app, open Trippy. Paste your private link and press Link glasses.',
      path: ['Even app', 'Trippy'],
      action: null,
      images: [
        { file: 'even-link.webp', alt: 'Trippy in the Even app: a field named Trippy calendar link above the Link glasses button', width: 700, height: 444 },
        HOME,
      ],
    },
    {
      id: 'card', kicker: 'One more', title: 'Add the Dashboard card',
      line: 'Needs Even app 2.5.0 or later.',
      path: ['Dashboard', 'Widgets', 'Add widget'],
      action: null,
      images: [{ file: 'glasses-widget.webp', alt: 'Dashboard card: the trip, day 4 of 6, the next stop at 20:30 and 2 days left', width: 352, height: 288 }],
    },
  ];
}

// ---- Walking them ----

/**
 * The slide a move ends on.
 * @param {number} index the open slide
 * @param {number} count how many slides there are
 * @param {'next'|'back'|'first'|'last'|number|null} move a number is a dot: that slide
 * @returns {number}
 */
export function moveIndex(index, count, move) {
  const last = Math.max(0, count - 1);
  const clamp = (n) => Math.min(last, Math.max(0, n));
  if (move === 'next') return clamp(index + 1);
  if (move === 'back') return clamp(index - 1);
  if (move === 'first') return 0;
  if (move === 'last') return last;
  if (typeof move === 'number' && Number.isFinite(move)) return clamp(Math.trunc(move));
  return clamp(index);
}

const KEYS = Object.freeze({ ArrowRight: 'next', ArrowLeft: 'back', Home: 'first', End: 'last' });

/** The move of a key, null for a key that is not ours: one typed into a field, or pressed with Ctrl, Alt or Cmd. */
export function keyMove(key, { inField = false, modified = false } = {}) {
  if (inField || modified) return null;
  return Object.hasOwn(KEYS, key) ? KEYS[key] : null;
}

const SWIPE_MIN_PX = 48;
const SWIPE_MAX_MS = 800;

/**
 * The move of a finger that has lifted. Sideways, far enough, quick enough, one finger, not begun on a button.
 * @param {{ dx?: number, dy?: number, ms?: number, touches?: number, onControl?: boolean }} [drag]
 * @returns {'next'|'back'|null}
 */
export function swipeMove({ dx = 0, dy = 0, ms = 0, touches = 1, onControl = false } = {}) {
  if (onControl || touches > 1 || ms > SWIPE_MAX_MS) return null;
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return null;
  return dx < 0 ? 'next' : 'back';
}

/**
 * The two buttons under the slides. They stay in place and change their words, so the focus is never dropped.
 * @returns {{ secondary: { label: string, act: 'close'|'back' }, primary: { label: string, act: 'next'|'setup' } }}
 */
export function controlsFor(index, count) {
  if (index >= count - 1) return { secondary: { label: 'Done', act: 'close' }, primary: { label: 'Set up my calendar link', act: 'setup' } };
  if (index <= 0) return { secondary: { label: 'Not now', act: 'close' }, primary: { label: 'Show me how', act: 'next' } };
  return { secondary: { label: 'Back', act: 'back' }, primary: { label: 'Next', act: 'next' } };
}

const SETTLE_MS = 400;

/**
 * Whether a press on one of the two buttons counts. They keep their places and change their words, so
 * a second tap meant for Next or Back must not close the guide or leave for Settings: for a moment
 * after a slide change only the moves between slides count.
 * @param {string} act the act of the button now (controlsFor)
 * @param {number} [sinceMs] how long ago the slide changed; Infinity when it has not
 * @returns {boolean}
 */
export function pressCounts(act, sinceMs = Infinity) {
  return (act !== 'close' && act !== 'setup') || sinceMs >= SETTLE_MS;
}

/** The one line read out when the slide changes. */
export function announceText(index, slides) {
  const slide = slides?.[index];
  return slide ? `Slide ${index + 1} of ${slides.length}: ${slide.title}` : '';
}

/** The slides whose pictures are wanted now: the open one and the one on each side. */
export function imagesToLoad(index, count) {
  return [index - 1, index, index + 1].filter((n) => n >= 0 && n < count);
}
