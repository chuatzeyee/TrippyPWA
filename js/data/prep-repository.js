// Prep ticks kept with the trip (spec 003, US5): trips.extras.prep.ticks holds
// the same three stores the device keeps ({ quick, checklist, entryDone }, keys
// from js/lib/tick-keys.js and js/lib/entry-rules.js). The device copy in
// localStorage becomes a mirror, so every existing reader (readTicks) keeps
// working. On opening a trip, ticks only this device had are added to the trip
// once (the trip wins on any key it already has); each tick a writer announces
// (TICKS_EVENT) is then written to the trip on a fresh read.
import { readTicks } from './tick-store.js';
import { changeTripExtras } from './chat-repository.js';

const STORES = ['quick', 'checklist', 'entryDone'];
/** The `store` name a TICKS_EVENT carries, to the store it means. */
export const STORE_OF = Object.freeze({ 'trip-quick': 'quick', checklist: 'checklist', 'entry-done': 'entryDone' });
const DEVICE_PREFIX = Object.freeze({ quick: 'trip-quick-', checklist: 'checklist-', entryDone: 'entry-done-' });

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
/** Always the three stores, each a new plain object. */
export function normaliseTicks(ticks) {
  const t = isObject(ticks) ? ticks : {};
  return Object.fromEntries(STORES.map((s) => [s, isObject(t[s]) ? { ...t[s] } : {}]));
}

/**
 * The trip's ticks plus any key only the device has.
 * @returns {{ ticks: object, changed: boolean }} changed: the trip gained a key
 */
export function mergeTicks(tripTicks, deviceTicks) {
  const trip = normaliseTicks(tripTicks);
  const device = normaliseTicks(deviceTicks);
  let changed = false;
  const ticks = Object.fromEntries(STORES.map((s) => {
    const extra = Object.keys(device[s]).filter((k) => !Object.hasOwn(trip[s], k));
    if (extra.length) changed = true;
    return [s, { ...Object.fromEntries(extra.map((k) => [k, device[s][k]])), ...trip[s] }];
  }));
  return { ticks, changed };
}

/** `ticks` with one key of one store set. */
export function applyTick(ticks, store, key, checked) {
  const t = normaliseTicks(ticks);
  return { ...t, [store]: { ...t[store], [key]: Boolean(checked) } };
}

function writeDeviceTicks(tripId, ticks) {
  try {
    for (const s of STORES) globalThis.localStorage?.setItem(DEVICE_PREFIX[s] + tripId, JSON.stringify(ticks[s]));
  } catch { /* private mode: the trip still holds them */ }
}

const withTicks = (extras, ticks) => ({ ...extras, prep: { ...(isObject(extras?.prep) ? extras.prep : {}), ticks } });

/**
 * On opening a trip: mirror the trip's ticks on this device, and (owner or
 * editor only) save ticks only this device had to the trip.
 * @param {{ id: string, extras?: object }} trip
 * @param {{ canEdit: boolean, readDevice?: Function, writeDevice?: Function, changeExtras?: Function }} opts
 * @returns {Promise<object>} the ticks now on the device
 */
export async function syncTicksOnOpen(trip, { canEdit, readDevice = readTicks, writeDevice = writeDeviceTicks, changeExtras = changeTripExtras } = {}) {
  if (!trip?.id) return normaliseTicks(null);
  const device = readDevice(trip.id);
  const { ticks, changed } = mergeTicks(trip.extras?.prep?.ticks, device);
  writeDevice(trip.id, ticks);
  if (canEdit && changed) {
    await changeExtras(trip.id, (fresh) => withTicks(fresh, mergeTicks(fresh?.prep?.ticks, device).ticks));
  }
  return ticks;
}

/**
 * Save one announced tick to the trip.
 * @param {string} tripId
 * @param {{ store: string, key: string, checked: boolean }} detail  a TICKS_EVENT detail
 * @returns {Promise<boolean>} false when the event names no known store or key
 */
export async function pushTick(tripId, detail, { changeExtras = changeTripExtras } = {}) {
  const store = STORE_OF[detail?.store];
  if (!tripId || !store || !detail?.key) return false;
  const { error } = await changeExtras(tripId, (fresh) => withTicks(fresh, applyTick(fresh?.prep?.ticks, store, detail.key, detail.checked)));
  return !error;
}
