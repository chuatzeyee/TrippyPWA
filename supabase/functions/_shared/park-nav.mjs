// The Rides map of a theme park: its rides with a place and a queue time, which one to walk to,
// and how far each is. Pure: the children and the live feed of ThemeParks.wiki and a reading of
// the phone are handed in. The fetching, the map and the drawing are js/components/park-map.js.
import { distanceKm } from './park-live.mjs';

/** Beyond this straight line to a ride no walking route is asked for: the visitor is not at the park. */
export const PARK_NEAR_M = 5000;
const STATUS = Object.freeze({ OPERATING: 'open', DOWN: 'down', CLOSED: 'closed', REFURBISHMENT: 'closed' });
const STATUS_WORDS = Object.freeze({ open: 'Open', down: 'Down', closed: 'Closed', unknown: '' });
const clean = (value) => (typeof value === 'string' ? value.replace(/\s*[\u2013\u2014\u00b7\u2022\u2027\u2219]\s*/g, ', ').trim().slice(0, 80) : '');
const coordinate = (value, max) => (typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= max ? value : null);

/**
 * The rides of a park that have a place: [{ id, name, lat, lng, wait, status }].
 * wait: minutes in the standby queue, or null; status: open, down, closed or unknown.
 * @param {object} children  /v1/entity/{park}/children
 * @param {object} live      /v1/entity/{park}/live
 */
export function rideList(children, live) {
  const now = new Map((Array.isArray(live?.liveData) ? live.liveData : []).filter((row) => typeof row?.id === 'string').map((row) => [row.id, row]));
  const rides = [];
  for (const child of Array.isArray(children?.children) ? children.children : []) {
    if (child?.entityType !== 'ATTRACTION' || typeof child.id !== 'string') continue;
    const lat = coordinate(child.location?.latitude, 90);
    const lng = coordinate(child.location?.longitude, 180);
    const name = clean(child.name);
    if (lat === null || lng === null || (lat === 0 && lng === 0) || !name) continue;
    const row = now.get(child.id);
    const status = Object.hasOwn(STATUS, row?.status) ? STATUS[row.status] : 'unknown';
    const minutes = status === 'open' ? row?.queue?.STANDBY?.waitTime : null;
    rides.push({ id: child.id, name, lat, lng, status, wait: typeof minutes === 'number' && Number.isFinite(minutes) && minutes >= 0 && minutes <= 600 ? Math.round(minutes) : null });
  }
  return rides;
}

/**
 * The rides in the order to offer them: shortest queue first, the nearer of two equal queues
 * first when the phone has a reading, then open rides with no figure, then the rest. Each gains
 * `metres` from the reading (null without one).
 * @param {Array<object>} rides  from rideList
 * @param {{ lat: number, lng: number }|null} me
 */
export function rankRides(rides, me) {
  const group = (ride) => (ride.wait !== null ? 0 : ride.status === 'open' ? 1 : ride.status === 'unknown' ? 2 : 3);
  return rides.map((ride) => ({ ...ride, metres: me ? Math.round(distanceKm(me, ride) * 1000) : null }))
    .sort((a, b) => group(a) - group(b) || (a.wait ?? 0) - (b.wait ?? 0) || (a.metres ?? 0) - (b.metres ?? 0) || a.name.localeCompare(b.name));
}

/** The ride with the shortest queue (the nearest of equals), or null when no ride gives a figure. */
export function shortestWait(rides, me) {
  const first = rankRides(rides, me)[0];
  return first && first.wait !== null ? first : null;
}

/** What a row says of its queue: "15 min", or the word of its state. */
export const waitText = (ride) => (ride.wait !== null ? `${ride.wait} min` : STATUS_WORDS[ride.status] ?? '');

/** The box round every ride, for the first look of the map: [[south, west], [north, east]] or null. */
export function rideBounds(rides) {
  if (!rides.length) return null;
  const lats = rides.map((ride) => ride.lat);
  const lngs = rides.map((ride) => ride.lng);
  return [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]];
}

/** Whether a reading of the phone is near enough to a ride for a walk to be asked for. */
export const withinPark = (me, ride) => Boolean(me) && distanceKm(me, ride) * 1000 <= PARK_NEAR_M;
