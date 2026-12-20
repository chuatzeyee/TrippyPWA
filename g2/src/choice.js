// Which trip the glasses show. Pure: the stored choice, the list of the feed and the two stored
// trips go in, the trip to show comes out. Automatic unless the owner chose one: a pin (kept in
// storage) lasts until that trip ends or leaves the list; a trip that has already ended can only be
// looked at for the session (kept in memory), since a pin on it would end at once.
import { autoTripId, tripEnded, tripRows } from '../../js/lib/hud-trips.js';
import { tripZone } from '../../js/lib/trip-status.js';

const SLOT_KEYS = Object.freeze(['a', 'b']);
export const EMPTY_SLOTS = Object.freeze({ a: null, b: null });
export const AUTOMATIC = Object.freeze({ v: 1, tripId: null });

const entriesOf = (list) => (Array.isArray(list?.trips) ? list.trips : []);
const entryOf = (list, id) => entriesOf(list).find((entry) => entry.id === id) ?? null;

/** The key of the slot holding a trip, or null. */
export const slotKeyOf = (slots, id) => (id ? SLOT_KEYS.find((key) => slots[key]?.id === id) ?? null : null);

/** The ids of the stored trips, the one fetched last first. */
export function storedIds(slots) {
  return SLOT_KEYS.map((key) => slots[key]).filter(Boolean).sort((a, b) => (b.syncedAt ?? 0) - (a.syncedAt ?? 0)).map((record) => record.id);
}

/**
 * Where a fetched trip goes: the slot already holding its id, else an empty slot, else the slot
 * that does not hold `keepId` (the automatic trip, the one the glasses must open offline), else
 * the slot fetched longest ago.
 * @returns {{ key: 'a'|'b', slots: { a: object|null, b: object|null } }} new slots
 */
export function placeTrip(slots, record, keepId = null) {
  const older = (slots.a?.syncedAt ?? 0) <= (slots.b?.syncedAt ?? 0) ? 'a' : 'b';
  const kept = slotKeyOf(slots, keepId);
  const spare = kept ? SLOT_KEYS.find((name) => name !== kept) : older;
  const key = slotKeyOf(slots, record.id) ?? SLOT_KEYS.find((name) => !slots[name]) ?? spare;
  return { key, slots: { ...slots, [key]: record } };
}

/** A list entry for a stored trip, in the shape the feed sends ({ id, title, start_date, end_date, timezone }). */
function entryOfTrip(record) {
  const zone = tripZone(record.trip, '');
  return { id: record.id, title: record.trip.title, start_date: record.trip.start_date, end_date: record.trip.end_date, ...(zone ? { timezone: zone } : {}) };
}

/**
 * Every trip the Trips list can name: the list of the feed, then the stored trips it does not hold
 * (all there is after a read of a version 1 server, which sends no list).
 */
export function knownTrips(list, slots) {
  const listed = entriesOf(list);
  const ids = new Set(listed.map((entry) => entry.id));
  return [...listed, ...SLOT_KEYS.map((key) => slots[key]).filter((record) => record && !ids.has(record.id)).map(entryOfTrip)];
}

/**
 * The rows of the Trips list on the glasses. Offline (the last read failed) a trip that is not
 * stored cannot be opened; without a link, or with one refused, there are none.
 * @param {object} st    the state of data.js: link, refused, list, slots, syncFailed
 * @param {{ now: number, deviceZone: string }} when
 * @param {string|null} shownId  the trip on the glasses
 */
export function listRows(st, when, shownId) {
  if (!st.link || st.refused) return [];
  return tripRows({ trips: knownTrips(st.list, st.slots), ...when, shownId, storedIds: storedIds(st.slots), offline: st.syncFailed });
}

/** The same rows for the picker of the phone page, always by date: no row moves under the finger. */
export function pickerRows(st, when, rows) {
  const order = tripRows({ trips: knownTrips(st.list, st.slots), ...when }).map((row) => row.id);
  return [...rows].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

/** Whether a pin still stands: its trip is in the list and has not ended in its own zone. */
export function pinHolds(choice, list, now, deviceZone) {
  const entry = entryOf(list, choice?.tripId);
  return Boolean(entry) && !tripEnded(entry, now, deviceZone);
}

/**
 * The trip shown when nothing is chosen: by the dates of the list, else as the server said (a
 * version 1 server sends no list). Before any list was read, the newest stored trip.
 */
export function automaticId(list, slots, now, deviceZone) {
  if (!list) return storedIds(slots)[0] ?? null;
  return autoTripId(entriesOf(list), now, deviceZone) ?? list.auto ?? null;
}

/** The slots without the trips a list no longer names (deleted, or ended long ago). */
export function listedSlots(slots, trips) {
  const ids = new Set(trips.map((entry) => entry.id));
  return Object.fromEntries(SLOT_KEYS.map((key) => [key, slots[key] && ids.has(slots[key].id) ? slots[key] : null]));
}

/**
 * @param {object} given
 * @param {{ tripId: string|null }} given.choice   the stored choice; null id is automatic
 * @param {string|null} given.sessionId            a trip looked at for this session only
 * @param {{ auto: string|null, trips: object[] }|null} given.list  the stored list of the feed
 * @param {{ a: object|null, b: object|null }} given.slots          the stored trips
 * @returns {{ id: string|null, source: 'session'|'pin'|'auto', slot: object|null }}
 *   slot is the stored record { id, syncedAt, refs, trip } of that trip, null when it is not stored
 */
export function resolveTrip({ choice, sessionId = null, list, slots, now, deviceZone }) {
  const found = (id, source) => ({ id, source, slot: slots[slotKeyOf(slots, id)] ?? null });
  if (sessionId) return found(sessionId, 'session');
  if (choice?.tripId && pinHolds(choice, list, now, deviceZone)) return found(choice.tripId, 'pin');
  return found(automaticId(list, slots, now, deviceZone), 'auto');
}

/**
 * What choosing a trip means: the trip automatic would show anyway clears the pin; a trip of the
 * list that has not ended is pinned; any other (ended, or stored but no longer listed) is held for
 * the session alone.
 * @returns {'auto'|'pin'|'session'}
 */
export function choiceKind({ id, list, slots, now, deviceZone }) {
  if (!id || id === automaticId(list, slots, now, deviceZone)) return 'auto';
  const entry = entryOf(list, id);
  return entry && !tripEnded(entry, now, deviceZone) ? 'pin' : 'session';
}
