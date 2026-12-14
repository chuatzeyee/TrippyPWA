// The glasses guide on the page: a modal popup over a dimmed Trippy that sells Trippy on Even G2
// glasses, then walks through setting it up, slide by slide. This file opens and closes it and moves
// between the slides (buttons, dots, arrow keys, a sideways swipe). The words, the pictures and every
// decision are in intro-model.js, the markup in intro-view.js, the movement in the stylesheet below.
//
// It is loaded only when it is about to open (js/glasses/intro-gate.js, or the Glasses row of
// Settings), and its stylesheet comes with it: nothing here is in the first download of the app.
import '../../css/components/glasses-intro.css';
import '../../css/components/glasses-intro-scenes.css';
import { bindModalA11y } from '../lib/modal-a11y.js';
import { prefersReducedMotion } from '../lib/motion.js';
import { navigate } from '../router.js';
import { askSettingsSection } from '../settings/open-at.js';
import { slidesFor, moveIndex, keyMove, swipeMove, controlsFor, announceText, imagesToLoad, pressCounts } from './intro-model.js';
import { introHtml, imageUrl } from './intro-view.js';

const CLOSE_MS = 220;
const LEAVE_MS = 200;
const DECODE_WAIT_MS = 1500;
const OPEN_CLASS = 'gi-open';
const FIELD = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

let open = null; // one guide at a time: { close }
let serial = 0;

const base = () => import.meta.env.BASE_URL || '/';
const theme = () => (document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
const openPath = () => (location.hash.slice(1) || '/').split('?')[0];

/** True while the guide is on the page. */
export const isGlassesIntroOpen = () => open !== null;

/** Closes the guide if it is open (a sign-out, a flip to square layout). */
export function closeGlassesIntro() {
  open?.close();
}

/**
 * Fetches and decodes the first picture, so the guide does not open on an empty lens and its first
 * movement is not held up. Never rejects: after a short wait the guide opens anyway.
 * @returns {Promise<void>}
 */
export function preloadGlassesIntro() {
  const first = slidesFor()[0].images[0];
  const image = new Image();
  image.src = imageUrl(first.file, { base: base(), theme: theme() });
  const decoded = typeof image.decode === 'function' ? image.decode().catch(() => {}) : Promise.resolve();
  return Promise.race([decoded, new Promise((resolve) => setTimeout(resolve, DECODE_WAIT_MS))]);
}

/** Everything behind the guide stops answering and stops scrolling. Returns the way back. */
function holdPage(ours) {
  const held = [...document.body.children].filter((el) => !ours.includes(el) && !el.inert && !/^(SCRIPT|STYLE|LINK)$/.test(el.tagName));
  for (const el of held) el.inert = true;
  document.documentElement.classList.add(OPEN_CLASS);
  return () => {
    for (const el of held) el.inert = false;
    document.documentElement.classList.remove(OPEN_CLASS);
  };
}

/** Where the focus goes back to: the control that opened the guide, else the heading of the page. */
function focusHome(asked) {
  if (asked instanceof HTMLElement && asked.isConnected) return asked;
  const active = document.activeElement;
  if (active && active !== document.body && active.isConnected) return active;
  const heading = document.querySelector('#app h1') ?? document.getElementById('app');
  if (heading && !heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
  return heading;
}

function loadImages(slideEls, index) {
  for (const n of imagesToLoad(index, slideEls.length)) {
    for (const image of slideEls[n].querySelectorAll('img[data-gi-src]')) {
      image.src = image.getAttribute('data-gi-src');
      image.removeAttribute('data-gi-src');
    }
  }
}

/** A finger on the slides: a little give while it moves, a slide change when it lifts far enough. */
function bindSwipe(track, go, signal) {
  let drag = null;
  const end = (event, cancelled) => {
    if (!drag || event.pointerId !== drag.id) return;
    const move = cancelled ? null : swipeMove({ dx: event.clientX - drag.x, dy: event.clientY - drag.y, ms: performance.now() - drag.at, touches: drag.touches });
    drag = null;
    track.style.removeProperty('--gi-drag');
    track.removeAttribute('data-dragging');
    if (move) go(move);
  };
  track.addEventListener('pointerdown', (event) => {
    if (drag) { drag.touches += 1; return; } // a second finger: not a swipe
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest('a, button')) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, at: performance.now(), touches: 1 };
    // A mouse let go outside the slides must still end the drag here. A finger is held by the browser already.
    try { track.setPointerCapture(event.pointerId); } catch { /* the pointer is gone already */ }
  }, { signal });
  track.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id || prefersReducedMotion()) return;
    const dx = event.clientX - drag.x;
    if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(event.clientY - drag.y)) return;
    track.setAttribute('data-dragging', '');
    track.style.setProperty('--gi-drag', `${Math.round(dx * 0.3)}px`);
  }, { signal });
  track.addEventListener('pointerup', (event) => end(event, false), { signal });
  track.addEventListener('pointercancel', (event) => end(event, true), { signal });
}

/**
 * Opens the guide. Focus moves to the first heading and stays inside; Escape, the close button,
 * "Not now", the backdrop and a change of route close it; focus returns to where it was.
 * The caller decides whether it may open (the gate, or a press in Settings); this only draws it.
 * @param {{ returnFocus?: HTMLElement|null }} [opts] returnFocus: the control that asked for it. Safari
 *   does not move the focus to a button that is clicked, so the caller names it.
 * @returns {boolean} true when it is on the page now, false when one was already open
 */
export function openGlassesIntro({ returnFocus: asked = null } = {}) {
  if (open || typeof document === 'undefined') return false;
  serial += 1;
  const slides = slidesFor();
  const holder = document.createElement('div');
  holder.innerHTML = introHtml(slides, { base: base(), theme: theme(), id: `gi-${serial}` });
  const backdrop = holder.querySelector('[data-gi-backdrop]');
  const wrap = holder.querySelector('.gi-wrap');
  const dialog = wrap.querySelector('[data-gi-dialog]');
  const track = dialog.querySelector('[data-gi-track]');
  const slideEls = [...dialog.querySelectorAll('[data-gi-slide]')];
  const dots = [...dialog.querySelectorAll('[data-gi-dot]')];
  const secondary = dialog.querySelector('[data-gi-secondary]');
  const primary = dialog.querySelector('[data-gi-next]');
  const live = dialog.querySelector('[data-gi-live]');

  const returnFocus = focusHome(asked);
  // Before anything else: the page behind must not take the focus while the guide is drawn.
  const releasePage = holdPage([backdrop, wrap]);
  document.body.append(backdrop, wrap);

  const controller = new AbortController();
  const { signal } = controller;
  let index = 0;
  let done = false;
  let leaving = 0;
  let shownAt = -Infinity; // when the slide last changed: the two buttons changed their meaning then
  let releaseFocus = () => {};

  const close = () => {
    if (done) return;
    done = true;
    open = null;
    clearTimeout(leaving);
    controller.abort();
    releasePage();
    releaseFocus();
    backdrop.classList.add('gi-backdrop--closing');
    dialog.classList.add('gi--closing');
    // A timer, not animationend: with motion reduced the event may never come.
    setTimeout(() => { backdrop.remove(); wrap.remove(); }, prefersReducedMotion() ? 0 : CLOSE_MS);
  };

  const show = (next) => {
    if (next === index) return;
    const from = slideEls[index];
    const to = slideEls[next];
    dialog.setAttribute('data-dir', next > index ? 'next' : 'back');
    // A slide that was still leaving is put away at once.
    clearTimeout(leaving);
    // The focus on a heading of the slide that leaves (the opening state, or a key pressed there) goes to the new heading.
    const moveFocus = from.contains(document.activeElement);
    for (const el of slideEls) if (el !== to) { el.setAttribute('data-state', el === from ? 'leaving' : 'idle'); el.inert = true; }
    leaving = setTimeout(() => from.setAttribute('data-state', 'idle'), prefersReducedMotion() ? 0 : LEAVE_MS);
    to.inert = false;
    to.setAttribute('data-state', 'current');
    if (moveFocus) to.querySelector('.gi-title')?.focus({ preventScroll: true });
    index = next;
    shownAt = performance.now();
    loadImages(slideEls, index);
    dots.forEach((dot, n) => { if (n === index) dot.setAttribute('aria-current', 'step'); else dot.removeAttribute('aria-current'); });
    const controls = controlsFor(index, slides.length);
    secondary.textContent = controls.secondary.label;
    secondary.setAttribute('data-gi-act', controls.secondary.act);
    primary.textContent = controls.primary.label;
    primary.setAttribute('data-gi-act', controls.primary.act);
    live.textContent = announceText(index, slides);
  };
  const go = (move) => show(moveIndex(index, slides.length, move));

  const setUp = () => {
    close();
    // Opened from Settings, the Calendar section is where the focus has just gone back to.
    if (openPath() === '/settings') return;
    askSettingsSection('calendar');
    navigate('/settings');
  };
  const act = (name) => {
    if (name === 'close') close();
    else if (name === 'setup') setUp();
    else go(name);
  };

  dialog.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('[data-gi-close]')) { close(); return; }
    const dot = target?.closest('[data-gi-dot]');
    if (dot) { go(Number(dot.getAttribute('data-gi-dot'))); return; }
    const button = target?.closest('[data-gi-act]');
    const name = button?.getAttribute('data-gi-act');
    // The second tap of a quick double tap on Next or Back lands on Done, Not now or the way to Settings.
    if (name && pressCounts(name, performance.now() - shownAt)) act(name);
  }, { signal });
  dialog.addEventListener('keydown', (event) => {
    const inField = event.target instanceof Element && event.target.matches(FIELD);
    const move = keyMove(event.key, { inField, modified: event.ctrlKey || event.metaKey || event.altKey });
    if (!move) return;
    event.preventDefault();
    go(move);
  }, { signal });
  bindSwipe(track, go, signal);
  backdrop.addEventListener('click', close, { signal });
  window.addEventListener('hashchange', close, { signal });

  releaseFocus = bindModalA11y(dialog, { onClose: close, returnFocus, initialFocus: slideEls[0].querySelector('.gi-title') });
  loadImages(slideEls, 0);
  open = { close };
  return true;
}
