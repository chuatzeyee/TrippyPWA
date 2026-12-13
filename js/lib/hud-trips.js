// The Trips list of the glasses and the choice of the automatic trip, from the short list feed
// version 2 sends ({ id, title, start_date, end_date, timezone } per trip). Pure: `now` and the
// zone of the phone are passed in; nothing here reads the clock, storage or the network.
import { tripStatus } from './trip-status.js';
import { HUD_LIMITS } from './hud-text.js';
import { HUD_WORDS, clean, dateOnly, isObject, listOf, shortDate } from './hud-rows.js';

const W = HUD_WORDS;
const PHASE_RANK = { live: 0, upcoming: 1, past: 2 };

// One list entry placed in time, or null for an entry that cannot be shown. Each trip is placed by
// the date in its own zone (the zone of the phone when the entry has none), as tripStatus does.
function placed(entry, now, deviceZone) {
  if (!isObject(entry) || typeof entry.id !== 'string' || !entry.id) return null;
  const title = clean(entry.title);
  const start = dateOnly(entry.start_date);
  if (!title || !start) return null;
  const endDate = dateOnly(entry.end_date);
  const end = endDate && endDate >= start ? endDate : start;
  const status = tripStatus({ start_date: start, end_date: end, timezone: entry.timezone }, [], now, deviceZone);
  if (!(status.phase in PHASE_RANK)) return null;
  return { id: entry.id, title, start, end, phase: status.phase, text: status.text };
}

function placedAll(trips, now, deviceZone) {
  try {
    return listOf(trips).map((entry) => placed(entry, now, deviceZone)).filter(Boolean);
  } catch {
    return [];   // a `now` that is no date: nothing can be placed
  }
}

const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// Live by start, upcoming by start, past by the latest end; ties by id.
function inOrder(a, b) {
  if (a.phase !== b.phase) return PHASE_RANK[a.phase] - PHASE_RANK[b.phase];
  return (a.phase === 'past' ? byText(b.end, a.end) : byText(a.start, b.start)) || byText(a.id, b.id);
}

/**
 * The rows of the Trips list.
 * @param {object} given
 * @param {object[]} given.trips            the list entries of the feed
 * @param {Date|number|string} given.now
 * @param {string} given.deviceZone
 * @param {string|null} [given.shownId]     the trip on screen; it is listed first
 * @param {string[]} [given.storedIds]      the trips held in storage
 * @param {boolean} [given.offline]         the last read failed: a trip not stored cannot be opened
 * @returns {Array<{ id: string, title: string, start: string, state: string, phase: 'live'|'upcoming'|'past',
 *   shown: boolean, stored: boolean, openable: boolean }>} at most 20; never throws
 */
export function tripRows({ trips, now, deviceZone, shownId = null, storedIds = [], offline = false } = {}) {
  const stored = new Set(listOf(storedIds));
  const rows = placedAll(trips, now, deviceZone).sort(inOrder).map((trip) => {
    const has = stored.has(trip.id);
    const openable = has || offline !== true;
    const state = trip.phase === 'past' ? `${W.ended} ${shortDate(trip.end)}` : trip.text;
    return { id: trip.id, title: trip.title, start: shortDate(trip.start), state: openable ? state : W.notStored, phase: trip.phase, shown: trip.id === shownId, stored: has, openable };
  });
  // ponytail: at most 20 rows (the list limit of the glasses); the feed sends 17 at most.
  return [...rows.filter((row) => row.shown), ...rows.filter((row) => !row.shown)].slice(0, HUD_LIMITS.listItems);
}

/**
 * The trip shown when none is chosen, by the rule of the server (glassesTrip): the first live
 * trip, else the first that has not begun, in start order then id. For use when the feed's own
 * `auto` is stale, as it is offline across a midnight.
 * @returns {string|null}
 */
export function autoTripId(trips, now, deviceZone) {
  const current = placedAll(trips, now, deviceZone).filter((trip) => trip.phase !== 'past').sort(inOrder);
  return current[0]?.id ?? null;
}

/** Whether a list entry has ended, in its own zone. False for an entry that cannot be read. */
export function tripEnded(entry, now, deviceZone) {
  try {
    return placed(entry, now, deviceZone)?.phase === 'past';
  } catch {
    return false;
  }
}
