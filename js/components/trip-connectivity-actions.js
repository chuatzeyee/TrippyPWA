// What a tap in the SIM and data section does (the markup is js/components/trip-connectivity.js).
// The trip page binds this once per render. What the section shows beyond the stored block (a check
// in flight or just failed, the cards open or closed, the country chosen) is kept here by trip id, so
// a page that is drawn again while a check runs shows the same thing, and the answer of that check
// reaches the page that is on screen then. Nothing here runs without a tap: the first check and every
// recheck are the owner's own.
import { cleanBlock } from '../../supabase/functions/_shared/connectivity.mjs';

const NEW_VIEW = Object.freeze({ check: null, open: false, country: '', asked: false });
/** tripId to what the section shows beyond its stored block. */
const views = new Map();
/** tripId to the page that draws it now. */
const pages = new Map();
/** The trips with a tap being worked on (the plan question, the save, the check). */
const busy = new Set();

const SAID = Object.freeze({ checking: 'Checking SIM and data options', done: 'Options checked', failed: 'Check failed' });
// Where focus goes after the section is drawn again, when it was inside: the first of these that is not off.
const AFTER_CHECK = '[data-sim-act="find"], [data-sim-act="toggle"], [data-sim-act="recheck"]';

// The repository, the dialog and the toast load on the first tap that needs them.
const DEFAULT_DEPS = Object.freeze({
  fetchConnectivity: async (...args) => (await import('../data/connectivity-repository.js')).fetchConnectivity(...args),
  fetchHomePlan: async () => (await import('../data/connectivity-repository.js')).fetchHomePlan(),
  saveHomePlan: async (plan) => (await import('../data/connectivity-repository.js')).saveHomePlan(plan),
  openHomePlanDialog: async (opts) => (await import('./home-plan-dialog.js')).openHomePlanDialog(opts),
  toast: async (...args) => (await import('./toast.js')).showToast(...args),
});

const viewOf = (tripId) => views.get(tripId) ?? NEW_VIEW;
const patchView = (tripId, change) => { views.set(tripId, Object.freeze({ ...viewOf(tripId), ...change })); };

/**
 * What the section of a trip shows beyond its stored block, for connectivityHtml().
 * @param {string} tripId
 * @returns {{ check: 'checking'|'error'|'limit'|null, open: boolean, country: string }}
 */
export function connectivityView(tripId) {
  const { check, open, country } = viewOf(tripId);
  return { check, open, country };
}

// Draws the section again in its slot. Focus that was inside stays inside: on `focus` when it names a
// control that is on, else on the section's title.
function redrawSlot(root, markup, focus) {
  const slot = root.querySelector('[data-sim-slot]');
  if (!slot) return;
  const held = typeof document !== 'undefined' && slot.contains(document.activeElement);
  slot.innerHTML = markup;
  if (!held) return;
  const next = (focus ? [...slot.querySelectorAll(focus)] : []).find((el) => !el.disabled) ?? slot.querySelector('#ui-sim-title');
  next?.focus?.();
}

// One check, from "Checking" to its answer. The page is looked up again after the wait: it may be a new one.
async function runCheck(tripId, force, deps) {
  patchView(tripId, { check: 'checking' });
  pages.get(tripId)?.redraw();
  pages.get(tripId)?.say(SAID.checking);
  let result;
  try {
    result = await deps.fetchConnectivity(tripId, { force });
  } catch {
    result = { connectivity: null, error: 'failed' };
  }
  const { connectivity = null, error = null } = result ?? { error: 'failed' };
  patchView(tripId, { check: error ? (error === 'limit' ? 'limit' : 'error') : null });
  const page = pages.get(tripId);
  if (connectivity) page?.stored(connectivity);
  page?.redraw(AFTER_CHECK);
  page?.say(error ? SAID.failed : SAID.done);
}

// Saves what the dialog answered. False when the save failed (the user is told) and the check must not run.
async function savePlan(answer, deps) {
  const { error } = await deps.saveHomePlan(answer);
  if (error) await deps.toast('Plan not saved', 'warn');
  return !error;
}

// Find options: the first check asks for the home plan when the profile has no carrier. Once per page
// visit is enough: after Skip, a "Try again" goes straight to the check.
async function findOptions(tripId, deps) {
  if (!viewOf(tripId).asked) {
    const plan = await deps.fetchHomePlan();
    if (plan && !plan.carrier) {
      const answer = await deps.openHomePlanDialog({ carrier: '', plan: plan.plan, first: true });
      if (answer === null) return;
      if (answer !== 'skip' && !(await savePlan(answer, deps))) return;
    }
    patchView(tripId, { asked: true });
  }
  await runCheck(tripId, false, deps);
}

// Change or Add plan: the dialog, prefilled from the profile (or from the block when the profile cannot
// be read), then a forced check, which the server allows because the home plan changed.
async function changePlan(trip, deps) {
  const stored = cleanBlock(trip.extras?.connectivity)?.home;
  const plan = (await deps.fetchHomePlan()) ?? { carrier: stored?.carrier ?? '', plan: stored?.plan ?? '' };
  const answer = await deps.openHomePlanDialog({ carrier: plan.carrier, plan: plan.plan, first: false });
  if (!answer || answer === 'skip' || !(await savePlan(answer, deps))) return;
  patchView(trip.id, { asked: true });
  await runCheck(trip.id, true, deps);
}

/**
 * One click handler for the section under `root`: its toggle and country buttons for anyone, and for
 * the owner "Find options", "Check again" and "Change" or "Add plan".
 * @param {Element} root the trip page; it holds the slot ([data-sim-slot]) and the status line ([data-sim-status])
 * @param {{ getTrip: () => object|null, isOwner: () => boolean, onStored?: (block: object) => void, signal?: AbortSignal,
 *   html: (trip: object, view: { check: string|null, open: boolean, country: string }) => string, deps?: object }} opts
 *   getTrip: the trip on screen, null once the page is gone. onStored: a check stored a block; the caller
 *   puts it in the trip getTrip returns, and the section is then drawn again. html: the section for a trip
 *   and its view (connectivityHtml with what the page knows). deps: the calls a tap makes, for tests.
 */
export function bindConnectivity(root, { getTrip, isOwner, onStored, signal, html, deps } = {}) {
  const calls = { ...DEFAULT_DEPS, ...deps };
  const tripId = getTrip?.()?.id;
  if (!tripId || typeof html !== 'function') return;
  const page = {
    redraw: (focus) => { const trip = getTrip(); if (trip) redrawSlot(root, html(trip, connectivityView(tripId)), focus); },
    say: (words) => { const line = root.querySelector('[data-sim-status]'); if (line) line.textContent = words; },
    stored: (block) => onStored?.(block),
  };
  pages.set(tripId, page);
  signal?.addEventListener('abort', () => { if (pages.get(tripId) === page) pages.delete(tripId); }, { once: true });

  const owned = { find: () => findOptions(tripId, calls), recheck: () => runCheck(tripId, true, calls), plan: () => changePlan(getTrip(), calls) };
  root.addEventListener('click', async (e) => {
    const button = e.target.closest?.('[data-sim-act], [data-sim-country]');
    if (!button || !root.contains(button) || button.disabled || !getTrip()) return;
    const { simAct: act, simCountry: country } = button.dataset;
    if (country) { patchView(tripId, { country }); page.redraw(`[data-sim-country="${country.replace(/[^a-z]/g, '')}"]`); return; }
    if (act === 'toggle') { patchView(tripId, { open: !viewOf(tripId).open }); page.redraw('[data-sim-act="toggle"]'); return; }
    if (!Object.hasOwn(owned, act) || !isOwner?.() || busy.has(tripId)) return;
    busy.add(tripId);
    try { await owned[act](); } finally { busy.delete(tripId); }
  }, { signal });
}
