// The one control that plans transport for a trip whose stops have none: a labelled button above
// the day cards, for the owner or an editor. Words only, no sentence:
//   Plan transport (idle), Planning 20 of 77 (working), Try again (failed), Limit reached.
// When a run ends with stops filled the trip is read again once (onDone) and the button goes.
import { needsTransport, missingCount, fillTransport, fillProgress } from '../services/transport-fill.js';

const WORDS = Object.freeze({ idle: 'Plan transport', working: 'Planning', of: 'of', failed: 'Try again', limit: 'Limit reached', label: 'Getting there' });
const esc = (value) => String(value).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
const workingWords = ({ filled, total }) => (total > 0 ? `${WORDS.working} ${filled} ${WORDS.of} ${total}` : WORDS.working);

/**
 * The row with the button, or '' when every stop has its ways or the reader may not edit.
 * @param {object} trip  the trip with itinerary_days and activities
 * @param {boolean} canEdit  owner or editor
 */
export function transportFillHtml(trip, canEdit) {
  if (!canEdit || !trip?.id || !needsTransport(trip)) return '';
  const busy = fillProgress(trip.id);
  return `<div class="td-transport-fill" data-transport-fill>
    <span class="td-transport-fill-label">${WORDS.label}</span>
    <button type="button" class="ui-btn td-transport-fill-btn" data-transport-fill-btn${busy ? ' disabled aria-busy="true"' : ''}>${esc(busy ? workingWords(busy) : WORDS.idle)}</button>
  </div>`;
}

/**
 * Wire the button under `root`. A run already in flight for the trip is joined.
 * @param {Element} root
 * @param {object} trip
 * @param {() => void} onDone  called once when a run filled at least one stop
 * @param {{ fill?: typeof fillTransport }} [given]  for tests
 */
export function bindTransportFill(root, trip, onDone, { fill = fillTransport } = {}) {
  const row = root?.querySelector('[data-transport-fill]');
  const button = row?.querySelector('[data-transport-fill-btn]');
  if (!button) return;
  const show = (words, busy, off = busy) => {
    button.textContent = words;
    button.disabled = off;
    if (busy) button.setAttribute('aria-busy', 'true'); else button.removeAttribute('aria-busy');
  };
  const start = async () => {
    const total = missingCount(trip);
    show(workingWords(fillProgress(trip.id) ?? { filled: 0, total }), true);
    const result = await fill(trip.id, { total, onProgress: (progress) => { if (button.isConnected) show(workingWords(progress), true); } });
    if (result.filled > 0) onDone?.();
    if (!button.isConnected) return;
    if (result.state === 'limit') show(WORDS.limit, false, true);
    else if (result.state === 'failed') show(WORDS.failed, false);
    else row.remove();
  };
  button.addEventListener('click', start);
  if (fillProgress(trip.id)) start();
}
