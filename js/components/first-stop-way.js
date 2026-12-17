// The row above the first stop of a day that has no planned way: where the day starts from, and
// the one thing to press. For the owner or an editor only. Words only, no sentence:
//   From  Stay not set  [Set stay]      no stay holds that night: opens Where to stay (or the stay form)
//   From  Quay Hotel    [Plan the way]  the stay is known and nothing is planned yet
//   From  Quay Hotel    [Planning]      a run is in flight
// Saving or changing a stay starts the run by itself (watchStaySaves): the planner then writes the
// way from the stay to the first stop of each day, over whatever those stops held.
import { fillFirstStops, firstStopsProgress } from '../services/transport-fill.js';
import { stayForDay, isBookedStay } from '../lib/trip-extras.js';
import { isFlightStop, isJourneyStop } from '../lib/transport-kind.js';
import { bookingActionHtml } from './booking-sheet-html.js';

const BOOKING_SAVED_EVENT = 'trippy:booking-saved';
const WORDS = Object.freeze({ label: 'Getting There', from: 'From', unset: 'Stay not set', set: 'Set stay', plan: 'Plan the way', working: 'Planning', starts: 'Days start from', none: 'Not set', home: 'Home' });
const esc = (value) => String(value).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const list = (value) => (Array.isArray(value) ? value : []);
const hasWay = (stop) => (Array.isArray(stop?.transport_options) && stop.transport_options.length > 0) || Boolean(text(stop?.getting_there));
// A trip with no journey to arrive by starts its first day from the stay too (the planner's rule).
const startsAtStay = (extras) => !extras?.flights && !extras?.transport;

/**
 * The first stop of each day that needs the row, by activity id.
 * @param {object} trip  with itinerary_days (activities in the order shown) and extras
 * @param {boolean} canEdit  owner or editor: nobody else is asked
 * @returns {Map<string, { stay: string, busy: boolean, section: boolean }>}  stay: the name of the
 *   stay the day starts from, '' when none is known; section: the plan has a Where to stay card
 */
export function firstWayStates(trip, canEdit) {
  const rows = new Map();
  if (!canEdit || !trip?.id) return rows;
  const stays = list(trip.extras?.accommodation);
  const busy = firstStopsProgress(trip.id);
  const days = list(trip.itinerary_days);
  for (const day of days) {
    const [first] = list(day?.activities);
    if (!first?.id || !day.date || isFlightStop(first) || hasWay(first)) continue;
    // The first day: it starts from the stay only on a trip with no journey to arrive by, and
    // never when its first stop is itself the journey. Otherwise it starts where the traveller
    // arrives, which no stay can answer: no row.
    const opening = day === days[0];
    const fromStay = opening && startsAtStay(trip.extras) && !isJourneyStop(first);
    if (opening && !fromStay) continue;
    const stay = stayForDay(stays, day.date, fromStay);
    rows.set(first.id, { stay: text(stay?.name), busy, section: stays.length > 0 });
  }
  return rows;
}

/**
 * The question asked once a trip is planned and no stay says where its days start: one row above
 * the day list, for the owner or an editor. Words only:
 *   Days start from  Not set  [Set stay] [Home]
 * Home is offered on a trip in the traveller's own city, where no stay is booked. Either answer is
 * saved as a stay with the trip's dates, and saving it plans the first stop of each day from there
 * (bindFirstWay), over whatever those stops held. '' once any day has a stay to start from.
 * @param {object} trip  with itinerary_days and extras
 * @param {boolean} canEdit
 * @param {{ atHome?: boolean }} [given]  the trip is in the traveller's own city
 */
export function startAskHtml(trip, canEdit, { atHome = false } = {}) {
  const days = list(trip?.itinerary_days).filter((day) => day?.date && list(day.activities).length);
  if (!canEdit || !trip?.id || !days.length) return '';
  const stays = list(trip.extras?.accommodation);
  if (days.some((day, at) => stayForDay(stays, day.date, at === 0))) return '';
  const button = (words, name) => bookingActionHtml({ kind: 'stay', words, look: 'ui-btn td-first-way-btn' }).replace('data-book="stay"', `data-book="stay"${name ? ` data-book-name="${esc(name)}"` : ''}`);
  return `<div class="td-transport-fill td-start-ask" data-start-ask>
    <span class="td-transport-fill-label">${WORDS.starts}</span>
    <span class="td-first-way-stay td-first-way-stay--unset">${WORDS.none}</span>
    <span class="td-start-ask-buttons">${stays.length ? `<button type="button" class="ui-btn td-first-way-btn" data-section-jump="accommodation" aria-controls="td-section-accommodation" aria-expanded="false">${WORDS.set}</button>` : button(WORDS.set, '')}${atHome ? button(WORDS.home, WORDS.home) : ''}</span>
  </div>`;
}

/** The row for one first stop: a `.td-getting-there` block, the sibling the day list expects before a stop. */
export function firstWayHtml({ stay, busy, section }, icon = '') {
  const button = busy ? `<button type="button" class="ui-btn td-first-way-btn" disabled aria-busy="true">${WORDS.working}</button>`
    : stay ? `<button type="button" class="ui-btn td-first-way-btn" data-first-way-plan>${WORDS.plan}</button>`
      : section ? `<button type="button" class="ui-btn td-first-way-btn" data-section-jump="accommodation" aria-controls="td-section-accommodation" aria-expanded="false">${WORDS.set}</button>`
        : bookingActionHtml({ kind: 'stay', words: WORDS.set, look: 'ui-btn td-first-way-btn' });
  return `
    <div class="td-getting-there td-first-way" data-first-way>
      <div class="td-getting-there-gutter"></div>
      <div class="td-getting-there-line"></div>
      <div class="td-getting-there-card">
        <div class="td-getting-there-header">
          <span class="td-getting-there-icon">${icon}</span>
          <span class="td-getting-there-label">${WORDS.label}</span>
        </div>
        <div class="td-first-way-row">
          <span class="td-first-way-from">${WORDS.from}</span>
          <span class="td-first-way-stay${stay ? '' : ' td-first-way-stay--unset'}">${esc(stay || WORDS.unset)}</span>
          ${button}
        </div>
      </div>
    </div>`;
}

// What the planner reads of the stays: a change in any of it moves where a day starts.
const staysKey = (extras) => JSON.stringify(list(extras?.accommodation).filter((stay) => stay && text(stay.name) && text(stay.checkIn) && text(stay.checkOut))
  .map((stay) => [text(stay.name), text(stay.address), text(stay.area), text(stay.city), text(stay.checkIn).slice(0, 10), text(stay.checkOut).slice(0, 10), isBookedStay(stay)]));

/** Whether a save changed the stays a day can start from, and left at least one. */
export function staysMoved(before, after) {
  const now = staysKey(after);
  return now !== '[]' && now !== staysKey(before);
}

// Trips whose stays moved while a run was in flight: that run read the old stays, so one more follows it.
const again = new Set();

const show = (root, busy) => root?.querySelectorAll('[data-first-way-plan]').forEach((button) => {
  button.textContent = busy ? WORDS.working : WORDS.plan;
  button.disabled = busy;
  if (busy) button.setAttribute('aria-busy', 'true'); else button.removeAttribute('aria-busy');
});

async function plan(tripId, root, onDone, fill, { moved = false } = {}) {
  if (moved && firstStopsProgress(tripId)) again.add(tripId);
  show(root, true);
  const once = async () => { try { return await fill(tripId); } catch { return { state: 'failed', filled: 0, left: 0 }; } };
  let result = await once();
  // One caller runs the follow-up; any other that joined the first run joins this one too.
  while (again.delete(tripId) || firstStopsProgress(tripId)) {
    const next = await once();
    result = { ...next, filled: result.filled + next.filled };
  }
  // The page is drawn again by onDone; if it cannot be (offline), the buttons work again.
  show(root, false);
  onDone?.(result);
}

/**
 * Wires the rows under `root` and listens for a saved stay. Returns the function that stops both.
 * @param {Element} root
 * @param {object} trip
 * @param {boolean} canEdit
 * @param {(result: { state: string, filled: number }) => void} onDone  called when a run ends
 * @param {{ fill?: typeof fillFirstStops, target?: EventTarget }} [given]  for tests
 */
export function bindFirstWay(root, trip, canEdit, onDone, { fill = fillFirstStops, target = globalThis } = {}) {
  if (!canEdit || !trip?.id) return () => {};
  const onClick = (event) => { if (event.target.closest?.('[data-first-way-plan]')) plan(trip.id, root, onDone, fill); };
  const onSaved = (event) => {
    const detail = event?.detail;
    if (detail?.tripId === trip.id && staysMoved(detail.before?.extras, detail.after?.extras)) plan(trip.id, root, onDone, fill, { moved: true });
  };
  root?.addEventListener('click', onClick);
  target?.addEventListener?.(BOOKING_SAVED_EVENT, onSaved);
  // A run started before this page was drawn again: its end still redraws the page.
  if (firstStopsProgress(trip.id)) plan(trip.id, null, onDone, fill);
  return () => {
    root?.removeEventListener('click', onClick);
    target?.removeEventListener?.(BOOKING_SAVED_EVENT, onSaved);
  };
}
