// "The plan follows my bookings" (spec 003, US2, FR-011 to FR-017). After a
// booking is saved (event 'trippy:booking-saved'), offer to re-plan the days it
// changes; Preview asks replan-days for a proposal and shows, per day, what is
// added, moved, removed and kept, with clashes called out; Confirm replaces the
// days. Nothing changes until Confirm. "Not now" leaves a reminder on each day.
import '../../css/components/replan-preview.css';
import { esc } from '../views/shared/html.js';
import { bindModalA11y } from '../lib/modal-a11y.js';
import { diffDay } from '../lib/day-diff.js';
import { proposeReplan, confirmReplan } from '../data/replan-repository.js';
import { affectedDays, dayOfDate } from '../../supabase/functions/_shared/booking-facts.mjs';

export const MAX_REPLAN_DAYS = 4;
export const BOOKING_SAVED_EVENT = 'trippy:booking-saved';
const PENDING_PREFIX = 'trippy:replan-pending:';
const CLOSE_MS = 250;

// Offers on screen, per trip, so a re-render of the page can put the bar back.
const offers = new Map();

// ---- Pure helpers --------------------------------------------------------

/** "day 3", "days 1 and 2", "days 1, 2 and 4". */
export function dayListText(days) {
  const list = [...days];
  if (list.length <= 1) return `day ${list[0] ?? ''}`.trim();
  return `days ${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Days not yet past (device date), the earliest MAX_REPLAN_DAYS, and how many were left out. */
export function offerDays(days, startDate, today) {
  const todayNumber = startDate ? dayOfDate(today, startDate) : null;
  const open = [...new Set(days)].filter((d) => Number.isInteger(d) && d > 0 && (todayNumber === null || d >= todayNumber))
    .sort((a, b) => a - b);
  return { days: open.slice(0, MAX_REPLAN_DAYS), more: Math.max(0, open.length - MAX_REPLAN_DAYS) };
}

const button = (label, attrName, kind = 'ghost', value = '') =>
  `<button type="button" class="btn btn--${kind} rp-btn" ${attrName}${value ? `="${esc(value)}"` : ''}>${esc(label)}</button>`;

const moreText = (more) => (more > 0 ? ` ${more} more ${more === 1 ? 'day' : 'days'} can be updated after these.` : '');

export function offerHtml({ days, more }) {
  return `<div class="rp-offer" role="status">
    <p class="rp-offer-text">${esc(`Update ${dayListText(days)} for your booking?`)}${more > 0 ? `<span class="rp-offer-more">${esc(moreText(more))}</span>` : ''}</p>
    <div class="rp-actions">${button('Not now', 'data-replan-later')}${button('Preview', 'data-replan-preview', 'primary')}</div>
  </div>`;
}

export function loadingHtml(days) {
  return `<div class="rp-loading" role="status" aria-live="polite">
      <span class="rp-spinner" aria-hidden="true"></span>
      <p class="rp-loading-title">${esc(`Planning ${dayListText(days)}`)}</p>
      <p class="rp-note">This can take up to a minute. Nothing changes until you confirm.</p>
    </div>
    <div class="modal-footer">${button('Cancel', 'data-replan-cancel')}</div>`;
}

const stopName = (a) => a?.venue_name || a?.title || 'A stop';
const timeText = (t) => String(t || '').trim() || 'no time';
const row = (time, name, extra = '') => `<li class="rp-stop${extra ? ' rp-stop--clash' : ''}"><span class="rp-time">${esc(time)}</span><span class="rp-name">${esc(name)}</span>${extra}</li>`;

function groupHtml(label, items) {
  if (!items.length) return '';
  return `<div class="rp-group"><h4 class="rp-group-title">${esc(label)}</h4><ul class="rp-list">${items.join('')}</ul></div>`;
}

function dayHtml(currentDay, proposedDay) {
  const diff = diffDay(currentDay?.activities, proposedDay?.activities);
  const clashOf = new Map(diff.clashes.map((c) => [c.activity, c.reason]));
  const note = (a) => (clashOf.has(a) ? `<span class="rp-clash">${esc(clashOf.get(a))}</span>` : '');
  const changed = diff.added.length + diff.moved.length + diff.removed.length + diff.clashes.length > 0;
  const title = proposedDay?.title || currentDay?.title || '';
  const body = changed ? [
    groupHtml('Added', diff.added.map((a) => row(timeText(a.start_time), stopName(a), note(a)))),
    groupHtml('Moved', diff.moved.map((m) => row(`${timeText(m.from)} to ${timeText(m.to)}`, stopName(m.activity), note(m.activity)))),
    groupHtml('Removed', diff.removed.map((a) => row(timeText(a.start_time), stopName(a)))),
    groupHtml('Kept', diff.kept.map((a) => row(timeText(a.start_time), stopName(a), note(a)))),
  ].join('') : '<p class="rp-note">No changes to this day.</p>';
  return `<section class="rp-day">
      <h3 class="rp-day-title">${esc(`Day ${proposedDay?.day_number}`)}${title ? `<span class="rp-day-sub">${esc(title)}</span>` : ''}</h3>
      ${diff.clashes.length ? `<p class="rp-clash-summary">${esc(diff.clashes.length === 1 ? '1 stop clashes with a booking.' : `${diff.clashes.length} stops clash with a booking.`)}</p>` : ''}
      ${body}
    </section>`;
}

/** The preview of every proposed day against the trip on screen, with Confirm and Cancel. */
export function previewHtml(trip, proposalDays) {
  const current = new Map((trip?.itinerary_days || []).map((d) => [Number(d.day_number), d]));
  return `<div class="rp-days">${proposalDays.map((d) => dayHtml(current.get(Number(d.day_number)), d)).join('')}</div>
    <div class="modal-footer">${button('Cancel', 'data-replan-cancel')}${button('Confirm', 'data-replan-confirm', 'primary')}</div>`;
}

const ERRORS = {
  failed: { text: 'We could not update the plan right now. Your booking is saved. Your plan is unchanged.', retry: true },
  limit: { text: 'You have planned a lot today and reached the limit. Your booking is saved. Your plan is unchanged. Try again later.', retry: true },
  past: { text: 'One of these days has already passed, so it cannot be changed. Your booking is saved. Your plan is unchanged.', retry: false },
  forbidden: { text: 'Only the owner or an editor of this trip can update its plan. Your booking is saved. Your plan is unchanged.', retry: false },
};

export function errorHtml(code) {
  const e = ERRORS[code] || ERRORS.failed;
  return `<p class="rp-error" role="alert">${esc(e.text)}</p>
    <div class="modal-footer">${button('Close', 'data-replan-cancel')}${e.retry ? button('Try again', 'data-replan-retry', 'primary') : ''}</div>`;
}

export function reminderHtml(day) {
  return `<div class="rp-reminder" role="note">
    <span class="rp-reminder-text">Plan not updated for your booking</span>
    <span class="rp-actions">${button('Update', 'data-replan-update', 'ghost', String(day))}${button('Dismiss', 'data-replan-dismiss', 'ghost', String(day))}</span>
  </div>`;
}

const pendingKey = (tripId) => `${PENDING_PREFIX}${tripId}`;
const defaultStorage = () => { try { return globalThis.sessionStorage || null; } catch { return null; } };

/** Days whose re-plan was put off, for this browser tab. */
export function readPending(tripId, storage = defaultStorage()) {
  try {
    const list = JSON.parse(storage?.getItem(pendingKey(tripId)) || '[]');
    return Array.isArray(list) ? [...new Set(list.filter((d) => Number.isInteger(d) && d > 0))].sort((a, b) => a - b) : [];
  } catch {
    return [];
  }
}

export function writePending(tripId, days, storage = defaultStorage()) {
  try {
    const list = [...new Set(days)].sort((a, b) => a - b);
    if (list.length) storage?.setItem(pendingKey(tripId), JSON.stringify(list));
    else storage?.removeItem(pendingKey(tripId));
  } catch { /* storage full or blocked: the reminder is best effort */ }
}

/** Keys that mark the replace as our own write: each replaced day's inserts and its old stops. */
export function localKeysFor(trip, dayNumbers) {
  const wanted = new Set(dayNumbers);
  return (trip?.itinerary_days || []).filter((d) => wanted.has(Number(d.day_number)))
    .flatMap((d) => [`day:${d.id}`, ...(d.activities || []).map((a) => a.id).filter(Boolean)]);
}

// ---- DOM -------------------------------------------------------------------

const todayOf = (now) => isoDate(now());

/**
 * Put the reminder chips (and an open offer bar) back after the page renders
 * its days. Day cards are `.td-day-card[data-day-index]`, in itinerary order.
 */
export function renderReplanReminders(root, trip, { storage = defaultStorage(), now = () => new Date() } = {}) {
  if (!root || !trip?.id) return;
  root.querySelectorAll('.rp-reminder').forEach((el) => el.remove());
  const { days } = offerDays(readPending(trip.id, storage), trip.start_date, todayOf(now));
  const pending = new Set(days);
  for (const card of root.querySelectorAll('.td-day-card[data-day-index]')) {
    const day = Number(trip.itinerary_days?.[Number(card.dataset.dayIndex)]?.day_number);
    if (!pending.has(day)) continue;
    const header = card.querySelector('.td-day-card-header');
    if (header) header.insertAdjacentHTML('afterend', reminderHtml(day));
    else card.insertAdjacentHTML('afterbegin', reminderHtml(day));
  }
  const offer = offers.get(trip.id);
  if (offer && !root.querySelector('.rp-offer')) showOfferBar(root, offer);
}

function showOfferBar(root, offer) {
  root.querySelector('.rp-offer')?.remove();
  const host = root.querySelector('.td-wrap') || root;
  host.insertAdjacentHTML('afterbegin', offerHtml(offer));
}

function openSheet(days) {
  const holder = document.createElement('div');
  holder.innerHTML = `<div class="modal-backdrop" data-replan-backdrop></div>
    <div class="modal rp-sheet" role="dialog" aria-modal="true" aria-labelledby="rp-sheet-title">
      <div class="modal-header"><h2 class="modal-title" id="rp-sheet-title">${esc(`Update ${dayListText(days)}`)}</h2></div>
      <div class="modal-body rp-sheet-body"></div>
    </div>`;
  const backdrop = holder.querySelector('[data-replan-backdrop]');
  const panel = holder.querySelector('.rp-sheet');
  document.body.append(backdrop, panel);
  return { backdrop, panel, body: panel.querySelector('.rp-sheet-body') };
}

/**
 * Listen for saved bookings on the open trip and run the offer, preview and confirm.
 * @param {{ getTrip: () => object|null, canEdit: (() => boolean)|boolean, refresh: () => Promise<void>,
 *   restartPhotos: (trip: object) => void, root: HTMLElement, signal?: AbortSignal,
 *   storage?: Storage, now?: () => Date, propose?: Function, confirm?: Function }} opts
 * @returns {() => void} cleanup
 */
export function mountReplanOffers({ getTrip, canEdit, refresh, restartPhotos, root, signal, storage = defaultStorage(),
  now = () => new Date(), propose = proposeReplan, confirm = confirmReplan }) {
  let sheet = null;
  let closed = false;
  const editable = () => (typeof canEdit === 'function' ? canEdit() : Boolean(canEdit));
  const tripNow = () => getTrip?.() || null;

  const closeSheet = () => {
    if (!sheet) return;
    const { backdrop, panel, release } = sheet;
    sheet = null;
    release?.();
    backdrop.classList.add('modal-backdrop--closing');
    panel.classList.add('modal--closing');
    setTimeout(() => { backdrop.remove(); panel.remove(); }, CLOSE_MS);
  };

  const clearOffer = (tripId) => {
    offers.delete(tripId);
    root.querySelector('.rp-offer')?.remove();
  };

  async function runPreview(days) {
    const trip = tripNow();
    if (!trip?.id || !days.length || !editable()) return;
    closeSheet();
    const opened = openSheet(days);
    const current = { ...opened, run: 0 };
    sheet = current;
    const setBody = (html) => { if (sheet === current) current.body.innerHTML = html; };
    let proposal = null;

    const doPropose = async () => {
      const run = ++current.run;
      current.panel.setAttribute('aria-busy', 'true');
      setBody(loadingHtml(days));
      const { data, error } = await propose(trip.id, days);
      if (closed || sheet !== current || run !== current.run) return;
      current.panel.removeAttribute('aria-busy');
      proposal = data;
      setBody(error ? errorHtml(error) : previewHtml(tripNow() || trip, data));
      current.retry = doPropose;
      current.panel.querySelector('[data-replan-confirm], [data-replan-retry], [data-replan-cancel]')?.focus();
    };

    const doConfirm = async () => {
      const okBtn = current.panel.querySelector('[data-replan-confirm]');
      if (okBtn) { okBtn.disabled = true; okBtn.textContent = 'Saving'; }
      const latest = tripNow() || trip;
      const { error } = await confirm(trip.id, proposal, { localKeys: localKeysFor(latest, days) });
      if (closed || sheet !== current) return;
      if (error) {
        current.retry = doConfirm;
        setBody(errorHtml(error));
        current.panel.querySelector('[data-replan-retry], [data-replan-cancel]')?.focus();
        return;
      }
      writePending(trip.id, readPending(trip.id, storage).filter((d) => !days.includes(d)), storage);
      clearOffer(trip.id);
      closeSheet();
      // The refresh may re-render the page and remount this component (closing this
      // instance), so the photo worker restarts either way.
      await refresh?.();
      restartPhotos?.(tripNow() || trip);
      if (!closed) renderReplanReminders(root, tripNow() || trip, { storage, now });
    };

    current.panel.addEventListener('click', (e) => {
      if (e.target.closest('[data-replan-cancel]')) closeSheet();
      else if (e.target.closest('[data-replan-confirm]') && proposal) doConfirm();
      else if (e.target.closest('[data-replan-retry]')) current.retry?.();
    });
    current.backdrop.addEventListener('click', closeSheet);
    current.release = bindModalA11y(current.panel, { onClose: closeSheet });
    await doPropose();
  }

  const onSaved = (event) => {
    const trip = tripNow();
    const detail = event?.detail || {};
    if (!trip?.id || detail.tripId !== trip.id || !editable()) return;
    const changed = affectedDays(detail.before, detail.after);
    const earlier = offers.get(trip.id)?.days || [];
    const offer = offerDays([...earlier, ...changed], trip.start_date, todayOf(now));
    if (!offer.days.length || !changed.length) return;
    offers.set(trip.id, offer);
    showOfferBar(root, offer);
  };

  const onClick = (e) => {
    const trip = tripNow();
    if (!trip?.id) return;
    const offer = offers.get(trip.id);
    if (e.target.closest('[data-replan-preview]') && offer) runPreview(offer.days);
    else if (e.target.closest('[data-replan-later]') && offer) {
      writePending(trip.id, [...readPending(trip.id, storage), ...offer.days], storage);
      clearOffer(trip.id);
      renderReplanReminders(root, trip, { storage, now });
    } else if (e.target.closest('[data-replan-update]')) {
      runPreview(offerDays(readPending(trip.id, storage), trip.start_date, todayOf(now)).days);
    } else {
      const dismiss = e.target.closest('[data-replan-dismiss]');
      if (!dismiss) return;
      const day = Number(dismiss.getAttribute('data-replan-dismiss'));
      writePending(trip.id, readPending(trip.id, storage).filter((d) => d !== day), storage);
      renderReplanReminders(root, trip, { storage, now });
    }
  };

  window.addEventListener(BOOKING_SAVED_EVENT, onSaved);
  root.addEventListener('click', onClick);

  const cleanup = () => {
    if (closed) return;
    closed = true;
    window.removeEventListener(BOOKING_SAVED_EVENT, onSaved);
    root.removeEventListener('click', onClick);
    signal?.removeEventListener?.('abort', cleanup);
    closeSheet();
  };
  if (signal?.aborted) cleanup();
  else signal?.addEventListener?.('abort', cleanup, { once: true });
  return cleanup;
}
