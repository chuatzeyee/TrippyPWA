// The booking sheet (spec 003, contracts/booking-sheet-ui.md): one dialog with four variants (a stay,
// a flight leg, a ground leg, a table or ticket on a stop), opened from the Prep tab, the stay,
// flight and transport cards, a stop ("I booked this") and the booking checklist ("Book"). Built on
// modal.css and bindModalA11y like the confirm dialog. After a save the page hears
// 'trippy:booking-saved' (the re-plan offer listens) and redraws through `onSaved`.
import { bindModalA11y } from '../lib/modal-a11y.js';
import { esc } from '../views/shared/html.js';
import { logger } from '../lib/logger.js';
import { showToast } from './toast.js';
import { searchPlaces } from './activity-editor.js';
import { withLocalWrite } from '../data/collab-repository.js';
import { TICKS_EVENT, readTicks } from '../data/tick-store.js';
import { saveStay, saveLeg, saveStopBooking, addBookedStop, announceBookingSaved } from '../data/booking-repository.js';
import { sheetModel, bookingSheetHtml, readSheetValues, sheetDates, datesWarningText, prepRequest } from './booking-sheet-html.js';

const CLOSE_MS = 250;
const SEARCH_DELAY_MS = 300;
const ERRORS = {
  stale: 'This trip changed on another device. Close the form, then try again.',
  no_column: 'Bookings on stops are not switched on yet, so this was not saved.',
  no_day: 'That day is no longer in the plan.',
  no_name: 'Add a name first.',
};
const FAILED = 'Could not save. Check your connection and try again.';
let serial = 0;

/** Somewhere in the trip, to bias the place search. */
function tripLocation(trip) {
  for (const day of trip?.itinerary_days || []) {
    const hit = (day.activities || []).find((a) => Number(a.latitude) && Number(a.longitude));
    if (hit) return { lat: Number(hit.latitude), lng: Number(hit.longitude) };
  }
  return null;
}

/** A request from the data attributes of an entry button. */
function requestFrom(button, trip) {
  const d = button.dataset;
  if (d.book === 'prep') return prepRequest(trip, d.bookTarget);
  // A stay button that names no stay (the row above a day's first stop) asks for a new one.
  // It may carry a name to start the form with (Home, for a trip spent at home).
  if (d.book === 'stay' && d.bookIndex === undefined) return { ...prepRequest({ extras: {} }, 'stay'), name: d.bookName || '' };
  return {
    kind: d.book,
    index: d.bookIndex !== undefined ? Number(d.bookIndex) : undefined,
    way: d.bookWay, activityId: d.bookActivity, label: d.bookLabel,
    day: d.bookDay !== undefined ? Number(d.bookDay) : undefined, checkKey: d.bookCheck,
  };
}

function findActivity(trip, id) {
  for (const day of trip?.itinerary_days || []) {
    const activity = (day.activities || []).find((a) => a.id === id);
    if (activity) return { day, activity };
  }
  return null;
}

/** The write for one variant; resolves to { error, trip }. */
function save(trip, model, request, fields, place) {
  if (model.variant === 'stay') return saveStay(trip, { index: model.index, isNew: model.isNew, city: model.values.city, fields });
  if (model.variant === 'flight' || model.variant === 'ground') return saveLeg(trip, { kind: model.variant, way: model.way, fields });
  if (model.isNew) {
    const day = (trip.itinerary_days || []).find((d) => Number(d.day_number) === Number(fields.day));
    return withLocalWrite(day?.id ? [`day:${day.id}`] : [], () => addBookedStop(trip, { dayNumber: fields.day, category: fields.category, fields, place }));
  }
  const found = findActivity(trip, model.activityId);
  if (!found) return Promise.resolve({ error: 'no_day', trip: null });
  return withLocalWrite([found.activity.id], () => saveStopBooking(trip, found.activity, fields));
}

/** A checklist item booked from its "Book" button is ticked off too, as its checkbox would. */
function tickChecklist(tripId, key) {
  if (!key) return;
  try {
    localStorage.setItem(`checklist-${tripId}`, JSON.stringify({ ...readTicks(tripId).checklist, [key]: true }));
  } catch { /* private mode: the trip copy still gets it through the event */ }
  document.dispatchEvent(new CustomEvent(TICKS_EVENT, { detail: { tripId, store: 'checklist', key, checked: true } }));
}

function bindPlaceSearch(form, trip, onPick, signal) {
  let timer = 0;
  form.querySelectorAll('[data-place-search]').forEach((input) => {
    // The results list belongs to the whole field (the input sits inside its label).
    const list = input.closest('.bk-field')?.querySelector('[data-place-results]');
    if (!list) return; // never let a missing list stop the sheet from opening (and Save from working)
    const hide = () => { list.hidden = true; list.innerHTML = ''; };
    input.addEventListener('input', () => {
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length < 3) { hide(); return; }
      timer = setTimeout(async () => {
        const results = await searchPlaces(q, tripLocation(trip));
        if (!form.isConnected || input.value.trim() !== q) return;
        list._results = results;
        list.innerHTML = results.length
          ? results.map((r, i) => `<button type="button" class="bk-place" role="option" data-place-idx="${i}"><span class="bk-place-name">${esc(r.name)}</span><span class="bk-place-addr">${esc(r.address)}</span></button>`).join('')
          : '<p class="bk-place-none">No places found</p>';
        list.hidden = false;
      }, SEARCH_DELAY_MS);
    }, { signal });
    list.addEventListener('click', (e) => {
      const pick = e.target.closest('[data-place-idx]');
      const place = pick && list._results?.[Number(pick.dataset.placeIdx)];
      if (!place) return;
      input.value = place.address || place.name || '';
      onPick(place);
      hide();
      input.focus();
    }, { signal });
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !list.hidden) { e.stopPropagation(); hide(); } }, { signal });
  });
}

/**
 * Opens the sheet for one item.
 * @param {{ trip: object, request: object, onSaved?: (after: object) => void }} opts
 *   trip: the trip as on screen (the "before" of the saved event)
 * @returns {boolean} false when the item is not in the trip
 */
export function openBookingSheet({ trip, request, onSaved }) {
  const model = sheetModel(trip, request);
  if (!model) {
    showToast('That is no longer in the plan', 'warn');
    return false;
  }
  serial += 1;
  const holder = document.createElement('div');
  holder.innerHTML = bookingSheetHtml(model, { id: `bk-${serial}`, trip });
  const backdrop = holder.querySelector('[data-book-backdrop]');
  const form = holder.querySelector('[data-book-sheet]');
  document.body.append(backdrop, form);
  const controller = new AbortController();
  const { signal } = controller;
  const warning = form.querySelector('[data-book-warning]');
  const errorLine = form.querySelector('[data-book-error]');
  const saveBtn = form.querySelector('[data-book-save]');
  const raw = { depart: model.values.departRaw || '', arrive: model.values.arriveRaw || '' };
  let place = null;
  let closed = false;
  let release = () => {};

  const close = () => {
    if (closed) return;
    closed = true;
    controller.abort();
    release();
    backdrop.classList.add('modal-backdrop--closing');
    form.classList.add('modal--closing');
    const remove = () => { clearTimeout(timer); backdrop.remove(); form.remove(); };
    const timer = setTimeout(remove, CLOSE_MS);
    form.addEventListener('animationend', remove, { once: true });
  };
  const read = (name) => {
    const el = form.elements.namedItem(name);
    if (!el) return '';
    return el.type === 'checkbox' ? el.checked : el.value;
  };
  const values = () => readSheetValues(model.variant, read, raw);
  const showWarning = () => {
    const words = datesWarningText(trip, sheetDates(model.variant, values(), trip));
    warning.textContent = words;
    warning.hidden = !words;
  };
  const showError = (words) => {
    errorLine.textContent = words;
    errorLine.hidden = !words;
  };

  // Focus the title, not the first field: on a phone a focused field opens the keyboard (and AutoFill)
  // over the form before the traveller has chosen what to change.
  release = bindModalA11y(form, { onClose: close, initialFocus: form.querySelector('.modal-title') });
  window.addEventListener('hashchange', close, { signal });
  backdrop.addEventListener('click', close, { signal });
  form.querySelector('[data-book-cancel]').addEventListener('click', close, { signal });
  form.addEventListener('change', showWarning, { signal });
  form.querySelector('[data-book-else]')?.addEventListener('click', () => {
    close();
    openBookingSheet({ trip, request: { kind: 'stay', isNew: true, city: model.values.city }, onSaved });
  }, { signal });
  bindPlaceSearch(form, trip, (picked) => {
    place = picked;
    const name = form.elements.namedItem('name');
    if (name && !name.value.trim()) name.value = picked.name || '';
  }, signal);
  showWarning();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fields = values();
    if ((model.isNew || model.variant === 'stop') && !fields.name) {
      showError(ERRORS.no_name);
      form.elements.namedItem('name')?.focus();
      return;
    }
    showError('');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';
    let result;
    try {
      const typed = String(read('address') || '').trim();
      result = await save(trip, model, request, fields, place || (typed ? { address: typed } : null));
    } catch (err) {
      result = { error: err?.message || 'failed', trip: null };
    }
    if (closed) return;
    if (result.error || !result.trip) {
      logger.warn('data', 'Booking not saved', { tripId: trip.id, variant: model.variant, error: result.error });
      showError(ERRORS[result.error] || FAILED);
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save';
      return;
    }
    close();
    if (fields.booked) tickChecklist(trip.id, model.checkKey);
    showToast(fields.booked ? 'Booking saved' : 'Marked as not booked');
    announceBookingSaved(trip.id, trip, result.trip, window);
    onSaved?.(result.trip);
  }, { signal });
  return true;
}

/**
 * One click handler for every entry button ([data-book]) under `root`.
 * @param {Element} root
 * @param {{ getTrip: () => object|null, canEdit: () => boolean, onSaved?: (after: object) => void, signal?: AbortSignal }} opts
 */
export function bindBookingActions(root, { getTrip, canEdit, onSaved, signal } = {}) {
  root.addEventListener('click', (e) => {
    const button = e.target.closest?.('[data-book]');
    if (!button || !root.contains(button)) return;
    e.preventDefault();
    e.stopPropagation();
    const trip = getTrip?.();
    if (!trip || !canEdit?.()) return;
    const request = requestFrom(button, trip);
    if (request) openBookingSheet({ trip, request, onSaved });
  }, { signal, capture: true });
}
