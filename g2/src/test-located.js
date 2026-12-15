// For the plugin tests about Location and the temperature unit: the plugin started over the
// invented placed trip (js/lib/hud-test-kit.js), with a host that answers an invented reading.
import { KEYS } from './store.js';
import { DEFAULT_SETTINGS } from './settings.js';
import { placedTrip, tokyo, LIVE_ID } from '../../js/lib/hud-test-kit.js';
import { readyApp, linkedStore, threeTrips, openStop as openFromSelect, MORNING } from './test-feed.js';

// 600 m south west of the lunch stop (b3) of the placed trip. Every figure is one of a kind, so
// it can be looked for in whatever the plugin writes, sends or reports.
export const READING = { latitude: 32.7991234, longitude: 130.7034567, accuracy: 23.4567, heading: 214.3456, altitude: 31.7654, speed: 1.2345, timestamp: 1741665600123 };
export const SECRETS = ['32.7991', '130.7034', '23.4567', '214.3456', '31.7654', '1.2345', '1741665600123'];
export const LATE_MORNING = tokyo('2027-03-11', '11:00');   // the lunch stop, which has a place, is next

function recorder() {
  const writes = [];
  const items = new Map();
  return { writes, getItem: (key) => items.get(key) ?? null, setItem: (key, value) => { writes.push([key, value]); items.set(key, value); }, removeItem: (key) => { items.delete(key); } };
}

/**
 * The plugin over the placed trip. `location` and `directions` are the stored switches; `reading`
 * what the host answers; `stream` whether the host has a stream of readings.
 */
export async function located({ location = true, directions = false, stream = false, reading = READING, at = MORNING, edit = (trip) => trip, ...more } = {}) {
  // `edit` changes the placed trip before it is stored and served (the planned ways to a stop).
  const trips = [edit(placedTrip({ id: LIVE_ID })), ...threeTrips().slice(1)];
  const stored = linkedStore({
    [KEYS.a]: { v: 1, id: LIVE_ID, syncedAt: at, refs: false, trip: trips[0] },
    ...(location === null ? {} : { [KEYS.settings]: { ...DEFAULT_SETTINGS, location, directions } }),
  });
  const backup = recorder();
  const made = await readyApp({ trips, stored, at, backup, bridgeOptions: { locate: reading, stream }, ...more });
  const flush = async () => { await new Promise((resolve) => { setTimeout(resolve, 0); }); await made.app.settled(); };
  await flush();
  const asks = () => made.bridge.calls.filter(([name]) => name === 'locate');
  const openStop = async (title) => {
    await openFromSelect(made, title);
    await flush();
  };
  return { ...made, backup, flush, asks, openStop };
}
