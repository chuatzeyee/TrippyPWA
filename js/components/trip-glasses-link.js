// The controller of the "Glasses link" row of a trip page (markup and states: js/views/shared/glasses-link.js).
// It reads the account's calendar link after the page is drawn, writes the row into the host the
// view left, and answers its one button: copy the address, make the link, or read again.
// The link is a secret: it is kept in this module's memory for the session (never on the device),
// never logged, and never written into a route or an attribute other than the blocked row's field.
import { readFeed, startFeed, feedUrls, FEED_MADE_EVENT } from '../data/calendar-repository.js';
import { feedState } from '../settings/calendar.js';
import { getUser } from '../lib/supabase.js';
import { logger } from '../lib/logger.js';
import { glassesLinkHtml, glassesLinkState } from '../views/shared/glasses-link.js';

/** How long the button says "Copied". */
const COPIED_MS = 2000;
const BUTTON = '[data-focus-key="glasses-link"]';
const FIELD = '[data-focus-key="glasses-url"]';

const REAL = Object.freeze({
  readFeed, startFeed, feedUrls, feedState, getUser,
  isOnline: () => globalThis.navigator?.onLine !== false,
  setTimeout: (run, ms) => setTimeout(run, ms),
  win: globalThis.window,
  warn: (what, error) => logger.warn('calendar', what, { error }),
});

/** What this session has read, for one account: { user, load, row }. Replaced, never changed in place. */
let kept = null;

/**
 * @param {Element|null} host  the view's [data-glasses-link], or null when the view drew none
 * @param {{ signal?: AbortSignal, copyText?: (text: string, field?: Element) => Promise<boolean>, deps?: object }} [opts]
 *   signal    the page's: listeners go with it, and an answer that comes after it is dropped
 *   copyText  the page's copy helper: the clipboard first, then select and copy in the field handed in
 *   deps      the feed calls, the account, the connection and the clock, for tests
 */
export function mountGlassesLink(host, { signal, copyText, deps } = {}) {
  const d = { ...REAL, ...deps };
  const user = d.getUser()?.id;
  if (!user) kept = null; // nobody is signed in: the link of the account before is not held on
  if (!host || !user) return;
  if (kept?.user !== user) kept = { user, load: 'loading', row: null };

  let extra = ''; // what the last press led to: '', 'copied', 'blocked', 'making' or 'unmade'
  let turn = 0; // the newest call to the server: an older answer is dropped
  let presses = 0; // so the timer of one "Copied" does not end the next
  let owed = false; // the focus was on a button that a redraw disabled: the next redraw gives it back
  const gone = () => signal?.aborted === true || kept?.user !== user;
  const address = () => (kept.row ? d.feedUrls(kept.row.token)?.https ?? '' : '');

  function draw() {
    const state = glassesLinkState({ feed: d.feedState({ online: d.isOnline(), load: kept.load, row: kept.row }), extra });
    const active = globalThis.document?.activeElement ?? null;
    const held = (active && host.contains(active)) || (owed && (!active || active === globalThis.document?.body));
    host.innerHTML = glassesLinkHtml(state, address());
    host.hidden = !host.innerHTML;
    host.dataset.state = state;
    const target = held ? host.querySelector(host.innerHTML.includes('tv-glink-url') ? FIELD : BUTTON) : null;
    owed = Boolean(held && (!target || target.disabled));
    target?.focus();
    if (target?.select) target.select();
  }

  async function read() {
    // The link is being made: that answer is the newer one, and a read begun now would drop it and leave "Making" up.
    if (extra === 'making') return;
    const mine = ++turn;
    // A read that failed last time is a read that is running again: "Not loaded" is not shown before it answers.
    if (kept.load === 'error') kept = { ...kept, load: 'loading' };
    draw();
    const { data, error } = await d.readFeed();
    if (gone() || mine !== turn) return;
    if (error === 'not-signed-in') { kept = null; host.innerHTML = ''; host.hidden = true; return; }
    const before = kept;
    // A read that fails keeps the link already held: it still copies without a connection.
    kept = error === 'unavailable' ? { user, load: 'unavailable', row: null }
      : error ? { user, load: 'error', row: before.row }
        : { user, load: 'ready', row: data };
    if (kept.load !== before.load || kept.row?.token !== before.row?.token) draw();
  }

  async function make() {
    const mine = ++turn;
    extra = 'making';
    draw();
    const { data, error } = await d.startFeed();
    if (gone() || mine !== turn) return;
    if (!error && data) kept = { user, load: 'ready', row: data };
    extra = !error && data ? '' : 'unmade';
    draw();
  }

  async function copy() {
    const url = address();
    if (!url || typeof copyText !== 'function') return;
    const mine = ++presses;
    let ok = await copyText(url);
    if (!ok && !gone()) {
      // The clipboard is closed to the page: the select and copy way needs a field that is on the screen.
      extra = 'blocked';
      draw();
      const field = host.querySelector(FIELD);
      ok = await copyText(url, field);
      if (!ok && !gone() && mine === presses) { field?.focus(); field?.select(); }
    }
    if (!ok || gone() || mine !== presses) return;
    extra = 'copied';
    draw();
    d.setTimeout(() => {
      if (gone() || mine !== presses || extra !== 'copied') return;
      extra = '';
      draw();
    }, COPIED_MS);
  }

  /** Runs one of the three. Only a short word is logged when it throws: a message could carry the address. */
  const run = (act) => act().catch(() => {
    d.warn('The glasses link row failed', 'threw');
    if (gone()) return;
    extra = '';
    try { draw(); } catch { /* the row stays as it was: the failure is logged above */ }
  });
  const ACTS = { copy, make, retry: read };
  host.addEventListener('click', (event) => {
    const button = event.target?.closest?.('[data-glasses-act]');
    if (button && !button.disabled && Object.hasOwn(ACTS, button.dataset.glassesAct)) run(ACTS[button.dataset.glassesAct]);
  }, { signal });
  // The connection is back, or the calendar card above the page made the link: the row reads again.
  for (const news of ['online', FEED_MADE_EVENT]) d.win?.addEventListener(news, () => { if (!gone()) run(read); }, { signal });

  run(read);
}
