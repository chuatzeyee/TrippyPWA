// The gate of the glasses guide: asks, at each moment the guide could open by itself, whether it
// does. main.js calls offerGlassesIntro() after a trip page or the trips page is drawn and when the
// account or the square layout changes; the gate also asks again on each change of route. The answer
// is introDecision() in intro-model.js. Only a yes downloads the guide (intro-dialog.js).
//
// Once per account on this device, at the first of: a trip page opened by a signed-in account, or the
// trips page right after a new account finished its profile. Never signed out, offline, in square
// layout or in the native wrapper, and never on top of another dialog, the generation popup, an
// editor or a field someone is typing in: then it waits and asks again when that closes.
//
// The calendar prompt card (js/components/calendar-prompt.js) can be offered to the same new
// account. The guide goes first, over it: the card stays in the page, dimmed and inert like the rest,
// and is there to use when the guide closes. Neither changes what the other remembers.
import { getUser } from '../lib/supabase.js';
import { isSquareMode } from '../lib/square-mode.js';
import { introDecision, hasSeenIntro, markIntroSeen, isJustOnboarded, clearJustOnboarded } from './intro-model.js';

// After the router has moved the focus to the page heading, and with the page's own first paint done.
const OPEN_DELAY_MS = 450;
const GUIDE = '[data-gi-dialog]';
// What the guide must not cover. The first eight are OPEN_UI of js/main.js (kept the same by hand, as
// js/components/trip-detail.js does); then a generation popup on its way out and the update banner.
const OPEN_UI = 'dialog[open], [aria-modal="true"], .modal-backdrop, .td-edit-mode, .td-activity-card--editing, .td-chat-drawer--open, .td-alt-panel, [data-map-full="on"], .gp-backdrop, .app-update';
const TEXT_FIELD = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="range"]), textarea, select, [contenteditable]:not([contenteditable="false"])';

let bound = false;
let opening = false;
let timer = 0;
let watcher = null;

const openPath = () => (location.hash.slice(1) || '/').split('?')[0];
// ponytail: not shown in the native wrapper. The Even app is another app on the same phone there; offer it once that pairing is tried.
const isNative = () => globalThis.Capacitor?.isNativePlatform?.() === true;

function facts(userId) {
  return {
    userId,
    online: typeof navigator === 'undefined' || navigator.onLine !== false,
    square: isSquareMode(),
    native: isNative(),
    path: openPath(),
    seen: hasSeenIntro(userId),
    fresh: isJustOnboarded(userId),
    tripDrawn: Boolean(document.querySelector('#app .td-wrap[data-trip-id]')),
    busy: Boolean(document.querySelector(OPEN_UI)) || Boolean(document.activeElement?.matches?.(TEXT_FIELD)),
  };
}

// While something else is open: popups are children of <body>, and the generation popup tells nobody
// when it closes, so the gate asks again when one of them comes or goes.
function watch() {
  if (watcher || typeof MutationObserver === 'undefined') return;
  watcher = new MutationObserver(schedule);
  watcher.observe(document.body, { childList: true });
}

function unwatch() {
  watcher?.disconnect();
  watcher = null;
}

function closeGuide() {
  if (document.querySelector(GUIDE)) import('./intro-dialog.js').then((m) => m.closeGlassesIntro()).catch(() => {});
}

async function ask() {
  const userId = getUser()?.id ?? '';
  // Signed out, or the layout went square under an open guide: it goes, and stays remembered as seen.
  if (!userId || isSquareMode()) { unwatch(); closeGuide(); return; }
  if (opening || document.querySelector(GUIDE)) return;
  const decision = introDecision(facts(userId));
  if (decision === 'wait') { watch(); return; }
  unwatch();
  if (decision !== 'show') return;
  opening = true;
  try {
    const dialog = await import('./intro-dialog.js');
    await dialog.preloadGlassesIntro();
    // The download took a moment: the page, the account or what is open may have changed meanwhile.
    if (getUser()?.id !== userId) return;
    const again = introDecision(facts(userId));
    if (again === 'wait') watch();
    if (again !== 'show') return;
    // Seen from the moment it is on the page, not before: a download that failed tries again later.
    if (dialog.openGlassesIntro()) { markIntroSeen(userId); clearJustOnboarded(); }
  } catch {
    // The guide could not be downloaded: the next page asks again.
  } finally {
    opening = false;
  }
}

function schedule() {
  clearTimeout(timer);
  timer = setTimeout(ask, OPEN_DELAY_MS);
}

/** Asks whether the guide opens now. Safe to call at any time, and as often as wanted. */
export function offerGlassesIntro() {
  if (typeof document === 'undefined') return;
  if (!bound) {
    bound = true;
    window.addEventListener('hashchange', schedule);
  }
  schedule();
}
