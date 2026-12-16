// The calendar prompt: one card that offers to put the trips into the calendar app. It lives in
// <aside id="calendar-prompt">, outside #app (index.html), so no route draws it and no page render
// wipes it. main.js calls renderCalendarPrompt() at the start and when the user or the square layout
// changes; the module itself listens for the route and the connection.
//
// It shows on the trips page and on a trip page, to a signed-in account that is online, has no
// calendar link and no iCloud connection, and has not said "Not now" on this device. While that is
// not known (the read is running, or it failed) nothing is drawn: never a placeholder, never an error.
//
// The card does not set anything up by itself. Its button makes the link with the same call as
// Settings (startFeed). On an Apple device the card then becomes a real webcal anchor, so the tap
// that follows opens the Calendar app; elsewhere it goes to the Calendar section of Settings, where
// Copy link and Open Google Calendar are.
import { getUser } from '../lib/supabase.js';
import { isSquareMode } from '../lib/square-mode.js';
import { navigate } from '../router.js';
import { FEED_MADE_EVENT, feedUrls, hasIcloudFlag, readFeed, readIcloud, startFeed } from '../data/calendar-repository.js';
import { isAppleDevice } from '../settings/calendar.js';
import { askSettingsSection } from '../settings/open-at.js';
import { esc } from '../views/shared/html.js';
import { icon } from '../views/shared/icons.js';
import { showToast } from './toast.js';

export const PROMPT_HOST_ID = 'calendar-prompt';
/** Starts with trippy_, so deleting the account clears it (js/data/device-data.js). */
export const PROMPT_KEY = 'trippy_calendar_prompt';

const TRIP_PATH = /^\/trip\/[^/]+$/;
// Nothing that could end the attribute: the address is written into an href by hand.
const WEBCAL_RE = /^webcal:\/\/[^\s"'<>]+$/;
const NONE = Object.freeze({ data: null, error: null });

// Each button label is two parts: the first is all a phone has room for (calendar-prompt.css hides the second).
// Off Apple devices the tap makes the link and opens Settings, where a calendar app still has to be given
// the link: no promise of speed there, and the button says what Settings says.
const COPY = Object.freeze({
  offer: { title: 'Trips in your calendar', line: 'Takes seconds. No password. Updates by itself.', go: ['Add', ' to my calendar'] },
  offerOther: { title: 'Trips in your calendar', line: 'No password. Updates by itself.', go: ['Set up', ' my calendar'] },
  add: { title: 'Your calendar link is ready', line: 'Next, choose Subscribe.', go: ['Add', ' to Calendar'] },
});

// ---- When it shows ----

/** The pages of the prompt: the trips page and a trip page. Shared trips, Settings, the wizard and the site pages are not. */
export function promptPath(path) {
  return path === '/' || TRIP_PATH.test(String(path ?? ''));
}

/**
 * Whether the card is shown.
 * @param {object} [facts]
 * @param {string|null} [facts.userId]   the signed-in account, empty when signed out
 * @param {boolean} [facts.online]
 * @param {boolean} [facts.square]       square layout is on
 * @param {boolean} [facts.native]       inside the native wrapper
 * @param {string} [facts.path]          the open route, without its query
 * @param {boolean} [facts.dismissed]    "Not now" was chosen for this account on this device
 * @param {boolean} [facts.icloudFlag]   this device knows the account has an iCloud connection
 * @param {{ data: object|null, error: string|null }|null} [facts.feed]   readFeed()'s answer, null while unknown
 * @param {{ data: object|null, error: string|null }|null} [facts.icloud] readIcloud()'s answer, null while unknown
 * @returns {boolean}
 */
export function promptShows({ userId, online, square, native, path, dismissed, icloudFlag, feed, icloud } = {}) {
  if (!userId || online !== true || square || native || dismissed || icloudFlag) return false;
  if (!promptPath(path)) return false;
  const none = (answer) => Boolean(answer) && !answer.error && !answer.data;
  return none(feed) && none(icloud);
}

/**
 * What the host holds now.
 * @param {object} facts promptShows()'s facts, without the two answers
 * @param {{ stage: string, feed: object|null, icloud: object|null }} known what this session knows about the account
 * @returns {'none'|'read'|'offer'|'busy'|'add'} 'read': nothing is drawn and the two answers are wanted
 */
export function stageToDraw(facts, known) {
  // The checks that need no request come first: a signed-out visitor, a dismissed card or a page of
  // another kind never asks the server anything.
  if (!promptShows({ ...facts, feed: NONE, icloud: NONE })) return 'none';
  if (known?.stage === 'add') return 'add';
  if (!known?.feed || !known?.icloud) return 'read';
  if (!promptShows({ ...facts, feed: known.feed, icloud: known.icloud })) return 'none';
  return known.stage === 'busy' ? 'busy' : 'offer';
}

/**
 * What follows the try to make the link.
 * @param {object} [facts]
 * @param {boolean} [facts.failed]     startFeed() failed, or gave no usable link
 * @param {string} [facts.webcal]      the link's webcal address
 * @param {boolean} [facts.apple]      isAppleDevice()
 * @param {boolean} [facts.dismissed]  "Not now" was chosen while the link was made
 * @param {boolean} [facts.online]
 * @param {boolean} [facts.here]       a page of the prompt is still open
 * @returns {{ stage: 'offer'|'add'|'done', webcal?: string, toast?: boolean, goSettings?: boolean }}
 *   'done': the link exists and the card has nothing left to offer
 */
export function afterStart({ failed, webcal, apple, dismissed, online, here } = {}) {
  if (failed) return { stage: 'offer', toast: !dismissed };
  // The visitor declined meanwhile, or the connection went: the link is made, and nobody is sent anywhere.
  if (dismissed || online === false) return { stage: 'done' };
  if (apple && WEBCAL_RE.test(String(webcal ?? ''))) return { stage: 'add', webcal };
  return { stage: 'done', goSettings: here === true };
}

/**
 * What a change of page does to what is known.
 * @returns {'fresh'|'settle'|'keep'} fresh: ask the server again; settle: the offer to add has ended
 */
export function afterRoute(stage, from, to) {
  if (from === to) return 'keep';
  if (from === '/settings') return 'fresh'; // Settings may have set the calendar up or turned it off
  return stage === 'add' ? 'settle' : 'keep'; // the offer to add ends when the page is left
}

/**
 * What the news that the link was made does to what is known.
 * @returns {'fresh'|'keep'} fresh: another part of the page made it (the glasses link row of a trip), so the
 *   server is asked again and the offer goes; keep: the card made it itself and start() goes on
 */
export function afterFeedMade(stage) {
  return stage === 'offer' ? 'fresh' : 'keep';
}

/** True when a read failed, so the returning connection gets it another try. */
export function retriesWhenOnline(known) {
  return known?.feed?.error === 'failed' || known?.icloud?.error === 'failed';
}

// ---- "Not now", remembered on this device ----

function localStore() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

/** True when this account chose "Not now" on this device. */
export function isPromptDismissed(userId, storage = localStore()) {
  if (!userId) return false;
  try {
    const flag = JSON.parse(storage?.getItem(PROMPT_KEY) ?? 'null');
    return Boolean(flag) && typeof flag === 'object' && flag.user === userId;
  } catch {
    return false; // storage is closed, or the value is not ours
  }
}

/**
 * Remembers "Not now". Never throws: with storage closed the card comes back at the next start.
 * ponytail: one slot and no expiry. Dismissed means gone on this device for good, Settings is the
 * way back, and a second account on the same device takes the slot from the first.
 */
export function dismissPrompt(userId, storage = localStore()) {
  if (!userId) return;
  try { storage?.setItem(PROMPT_KEY, JSON.stringify({ user: userId })); } catch { /* storage is closed */ }
}

// ---- What the card holds ----

// Not the filled primary: each page under the card keeps its own single filled button.
const BUTTON = 'btn cal-prompt-go';

function primaryHtml(stage, webcal, [short, rest]) {
  // The full label is the name even where only its first part is drawn.
  const label = `aria-label="${esc(short + rest)}">${esc(short)}<span class="cal-prompt-rest">${esc(rest)}</span>`;
  // A real anchor, written by hand as in Settings: the tap itself must open the calendar app.
  if (stage === 'add') return `<a class="${BUTTON}" data-cal-prompt="add" href="${esc(webcal)}" ${label}</a>`;
  // Busy keeps the button focusable (aria-disabled, not disabled), so the focus is not dropped while the link is made.
  return stage === 'busy'
    ? `<button type="button" class="${BUTTON}" data-cal-prompt="start" aria-disabled="true">Setting up</button>`
    : `<button type="button" class="${BUTTON}" data-cal-prompt="start" ${label}</button>`;
}

/**
 * The card's markup.
 * @param {{ stage?: 'offer'|'busy'|'add', webcal?: string, apple?: boolean }} [state] webcal: the address
 *   for the 'add' stage; apple: isAppleDevice(), which picks the wording of the offer
 * @returns {string} '' when there is nothing safe to draw
 */
export function promptHtml({ stage, webcal, apple = false } = {}) {
  if (stage !== 'offer' && stage !== 'busy' && stage !== 'add') return '';
  if (stage === 'add' && !WEBCAL_RE.test(String(webcal ?? ''))) return '';
  const copy = stage === 'add' ? COPY.add : apple ? COPY.offer : COPY.offerOther;
  return `<div class="cal-prompt-card">
    <span class="cal-prompt-icon">${icon('calendar', 20)}</span>
    <div class="cal-prompt-text">
      <p class="cal-prompt-title">${esc(copy.title)}</p>
      <p class="cal-prompt-line">${esc(copy.line)}</p>
    </div>
    <div class="cal-prompt-actions">
      ${primaryHtml(stage, webcal, copy.go)}
      <button type="button" class="btn btn--ghost cal-prompt-dismiss" data-cal-prompt="dismiss" aria-label="Not now"><span class="cal-prompt-rest">Not now</span>${icon('close', 18)}</button>
    </div>
  </div>`;
}

// ---- The mount ----

const freshMemo = (user) => ({ user, feed: null, icloud: null, reading: false, stage: 'offer', webcal: '' });
// What is known about one account, for this session: the two reads are made once.
let memo = freshMemo('');
let bound = false;
let drawn = '';
let lastPath = '';

const openPath = () => (location.hash.slice(1) || '/').split('?')[0];
const isOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;
// ponytail: hidden in the native wrapper. A webcal link inside a webview is unproven; show it there once it is.
const isNative = () => globalThis.Capacitor?.isNativePlatform?.() === true;
const hostOf = () => document.getElementById(PROMPT_HOST_ID);

function draw(host, html) {
  if (html === drawn) return;
  if (!html) focusPage(host);
  const active = document.activeElement;
  const focused = active instanceof Element && host.contains(active) ? active.getAttribute('data-cal-prompt') : null;
  drawn = html;
  host.innerHTML = html;
  host.hidden = !html;
  if (focused) host.querySelector(`[data-cal-prompt="${focused}"]`)?.focus({ preventScroll: true });
}

// The card is going away under the focus: hand it to the page's heading, as the router does after a navigation.
function focusPage(host) {
  if (!host.contains(document.activeElement)) return;
  const target = document.querySelector('#app h1') ?? document.getElementById('app');
  if (!target) return;
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
}

function read(mine) {
  if (mine.reading) return;
  mine.reading = true;
  Promise.all([readFeed(), readIcloud()]).then(([feed, icloud]) => {
    mine.reading = false;
    if (memo !== mine) return; // another account, or the answer was dropped meanwhile
    mine.feed = feed;
    mine.icloud = icloud;
    renderCalendarPrompt();
  });
}

/** The link exists now: the card has nothing left to offer in this session. */
function settle(mine) {
  mine.feed = { data: {}, error: null };
  mine.stage = 'offer';
  mine.webcal = '';
}

async function start() {
  const mine = memo;
  if (mine.stage !== 'offer') return;
  mine.stage = 'busy';
  renderCalendarPrompt();
  const { data, error } = await startFeed();
  if (memo !== mine) return;
  const urls = error ? null : feedUrls(data?.token);
  const next = afterStart({
    failed: !urls, webcal: urls?.webcal, apple: isAppleDevice(navigator),
    dismissed: isPromptDismissed(mine.user), online: isOnline(), here: promptPath(openPath()),
  });
  if (next.stage === 'done') settle(mine);
  else { mine.stage = next.stage; mine.webcal = next.webcal ?? ''; }
  renderCalendarPrompt();
  if (next.toast) showToast('Could not set up your calendar. Try again.', 'error');
  if (next.stage === 'add') hostOf()?.querySelector('[data-cal-prompt="add"]')?.focus({ preventScroll: true });
  if (next.goSettings) { askSettingsSection('calendar'); navigate('/settings'); }
}

function onClick(event) {
  const control = event.target instanceof Element ? event.target.closest('[data-cal-prompt]') : null;
  const action = control?.getAttribute('data-cal-prompt');
  if (action === 'start') { start(); return; }
  if (action === 'dismiss') {
    dismissPrompt(memo.user);
    if (memo.stage === 'add') settle(memo);
    renderCalendarPrompt();
    return;
  }
  // The anchor: let the tap open the calendar app first, then take the card away.
  if (action === 'add') { const mine = memo; setTimeout(() => { settle(mine); renderCalendarPrompt(); }, 0); }
}

function onRoute() {
  const path = openPath();
  const change = afterRoute(memo.stage, lastPath, path);
  if (change === 'fresh') memo = freshMemo(memo.user);
  if (change === 'settle') settle(memo);
  lastPath = path;
  renderCalendarPrompt();
}

function onFeedMade() {
  if (afterFeedMade(memo.stage) !== 'fresh') return;
  memo = freshMemo(memo.user);
  renderCalendarPrompt();
}

function onOnline() {
  if (retriesWhenOnline(memo)) memo = freshMemo(memo.user);
  renderCalendarPrompt();
}

/** Draws the card, or takes it away, for the account and the page as they are now. Safe to call at any time. */
export function renderCalendarPrompt() {
  const host = typeof document === 'undefined' ? null : hostOf();
  if (!host) return;
  if (!bound) {
    bound = true;
    lastPath = openPath();
    host.addEventListener('click', onClick);
    window.addEventListener('hashchange', onRoute);
    window.addEventListener('online', onOnline);
    window.addEventListener(FEED_MADE_EVENT, onFeedMade);
    window.addEventListener('offline', renderCalendarPrompt);
  }
  const userId = getUser()?.id ?? '';
  if (userId !== memo.user) memo = freshMemo(userId);
  const facts = {
    userId, online: isOnline(), square: isSquareMode(), native: isNative(), path: openPath(),
    dismissed: isPromptDismissed(userId), icloudFlag: hasIcloudFlag(userId),
  };
  const stage = stageToDraw(facts, memo);
  if (stage === 'read') read(memo);
  draw(host, promptHtml({ stage, webcal: memo.webcal, apple: isAppleDevice(navigator) }));
}
