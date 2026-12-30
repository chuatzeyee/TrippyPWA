// The rides of a theme park for the glasses: the limits, the words, the stop as it is asked for,
// the answer of the park function read with care, and the rows of the Rides page. Pure: no clock,
// storage or network, and nothing given is changed.
// The queue times come from ThemeParks.wiki through Trippy's own function
// (supabase/functions/trip-park), which is asked with the stop as the plan has it and the code of
// the link, never with a position of the phone. That function is not trusted here: the answer is
// checked again, and anything that is not exactly the agreed shape reads as null.
// The contract, version 1:
//   request   { v: 1, t: <code of the link>, stop: { title, venue, lat, lng } }   lat and lng both or neither
//   answers   { v: 1, linked: false }
//             { v: 1, linked: true, ok: false, reason: 'none' | 'service' | 'setup' }
//             { v: 1, linked: true, ok: true, park: { name, tz }, open, at: epoch ms | null,
//               rides: [{ name, wait: minutes | null, state: 'open' | 'down' | 'closed' | 'unknown', lat, lng }] }
//   thirty rides at most, the shortest queue first, then open rides with no figure, then the rest.
import { validPoint, distanceMetres } from './hud-geo.js';
import { routeName, routeDistance } from './hud-route.js';

export const PARK_LIMITS = Object.freeze({
  rides: 30,
  text: 120,          // the longest title or venue the function takes
  name: 80,           // a name is cut to this before a page fits it by pixels
  zone: 64,
  waitMax: 1440,      // a queue of more than a day is no queue
  freshMs: 60000,     // the feed is asked again when it is older than this (the function keeps it that long)
  staleMs: 180000,    // a list this old says when it was read
  keepMs: 600000,     // a list older than this gives way to the failure of the ask that should have renewed it
});
const STATES = Object.freeze(['open', 'down', 'closed', 'unknown']);
const REASONS = Object.freeze(['none', 'service', 'setup']);

/** Every fixed word of the Rides pages that the route pages do not already have (ROUTE_WORDS). */
export const PARK_WORDS = Object.freeze({
  rides: 'Rides', ride: 'Ride', queueTimes: 'Queue times', walk: 'Walk', fromHere: 'From here',
  open: 'Open', closed: 'Closed', down: 'Down', none: 'No rides', queue: 'Queue', min: 'min',
  // What the one request holds and who answers it, said on the page while it is asked.
  sends: 'Sends', sendsValue: 'Stop name and place', to: 'To', toValue: 'Trippy', times: 'Times', source: 'ThemeParks.wiki',
});

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const cut = (text, max) => [...text.replace(/\s+/g, ' ').trim()].slice(0, max).join('');

/**
 * The stop as the request names it, from a row of the day (`park` of hud-rows.js) and its place.
 * Trip data alone: the title and the venue the plan holds, and where the plan has the stop.
 * @param {{ title?: string, venue?: string }|null|undefined} park
 * @param {{ lat: number, lng: number }|null|undefined} point
 * @returns {{ title: string, venue: string, lat: number|null, lng: number|null }|null}  null when the row names nothing
 */
export function parkStop(park, point) {
  if (!isObject(park)) return null;
  const title = typeof park.title === 'string' ? cut(park.title, PARK_LIMITS.text) : '';
  const venue = typeof park.venue === 'string' ? cut(park.venue, PARK_LIMITS.text) : '';
  if (!title && !venue) return null;
  const at = isObject(point) ? validPoint(point.lat, point.lng) : null;
  return { title, venue, lat: at ? at.lat : null, lng: at ? at.lng : null };
}

/** What tells one ride from another across two answers: its name and its place. */
export const rideId = (ride) => `${ride.name}|${ride.lat.toFixed(5)}|${ride.lng.toFixed(5)}`;

function readRide(ride) {
  if (!isObject(ride) || typeof ride.name !== 'string' || typeof ride.state !== 'string') return null;
  const name = cut(ride.name, PARK_LIMITS.name);
  const at = validPoint(ride.lat, ride.lng);
  const waits = ride.wait === null || (Number.isInteger(ride.wait) && ride.wait >= 0 && ride.wait <= PARK_LIMITS.waitMax);
  if (!name || !at || !waits) return null;
  const state = STATES.includes(ride.state) ? ride.state : 'unknown';
  // Only an open ride has a queue: a figure beside Down or Closed would be a wrong fact.
  return { name, wait: state === 'open' ? ride.wait : null, state, lat: at.lat, lng: at.lng };
}

/**
 * The answer of the park function, read on its own terms; null for anything that is not one.
 * @param {unknown} body  the parsed JSON
 * @returns {{ kind: 'rides', park: { name: string, tz: string }, open: boolean, at: number|null,
 *   rides: Array<{ name: string, wait: number|null, state: 'open'|'down'|'closed'|'unknown', lat: number, lng: number }> }
 *   | { kind: 'unlinked' } | { kind: 'refused', reason: 'none'|'service'|'setup' } | null}
 *   a state the reader does not know reads as unknown; a name is cut to 80 characters; more than
 *   thirty rides, or one ride that is not the contract, and the whole answer is none
 */
export function readParkAnswer(body) {
  if (!isObject(body) || body.v !== 1 || typeof body.linked !== 'boolean') return null;
  if (body.linked === false) return { kind: 'unlinked' };
  if (body.ok === false) return REASONS.includes(body.reason) ? { kind: 'refused', reason: body.reason } : null;
  if (body.ok !== true || !isObject(body.park) || typeof body.park.name !== 'string' || typeof body.park.tz !== 'string') return null;
  if (typeof body.open !== 'boolean' || !(body.at === null || (Number.isSafeInteger(body.at) && body.at > 0))) return null;
  if (!Array.isArray(body.rides) || body.rides.length > PARK_LIMITS.rides) return null;
  const rides = body.rides.map(readRide);
  if (rides.includes(null)) return null;
  return { kind: 'rides', park: { name: cut(body.park.name, PARK_LIMITS.name), tz: cut(body.park.tz, PARK_LIMITS.zone) }, open: body.open, at: body.at, rides };
}

/** The queue of a ride in words: "15 min", or the word of its state; nothing for a ride that says neither. */
export function queueWords(ride) {
  if (!isObject(ride)) return '';
  if (ride.state === 'open') return Number.isInteger(ride.wait) ? `${ride.wait} ${PARK_WORDS.min}` : '';
  return ride.state === 'down' ? PARK_WORDS.down : ride.state === 'closed' ? PARK_WORDS.closed : '';
}

/**
 * A name of the feed that the glasses can show whole, or the plain word for it: a name with any
 * letter the font has no glyph for is never shown as question marks.
 * @param {unknown} name
 * @param {(codePoint: number) => boolean} hasGlyph
 * @param {string} [word]  what stands in for a name that cannot be drawn
 */
export const parkName = (name, hasGlyph, word = PARK_WORDS.ride) => routeName(name, hasGlyph) || word;

/**
 * The rows of the Rides page, in the order of the answer (the shortest queue first).
 * @param {Array<object>} rides  from readParkAnswer
 * @param {{ hasGlyph: (codePoint: number) => boolean, from?: { lat: number, lng: number }|null }} given
 *   from: the reading the phone holds, when there is one to measure from; it is used here and goes nowhere
 * @returns {Array<{ id: string, name: string, queue: string, away: string }>}
 *   away: the straight line to the ride ("120 m", "1.2 km"), '' without a reading
 */
export function rideRows(rides, { hasGlyph, from = null }) {
  return (Array.isArray(rides) ? rides : []).map((ride) => {
    const metres = from ? distanceMetres(from, ride) : null;
    return { id: rideId(ride), name: parkName(ride.name, hasGlyph), queue: queueWords(ride), away: metres === null ? '' : routeDistance(metres) };
  });
}

// Which stops are theme parks is the server's list of names (supabase/functions/_shared/park-guide.mjs),
// which a file of this layer may not import. Whoever builds rows for a screen hands the rule in
// once (g2/src/app-park.js does); until then no stop is a park.
let parkRule = () => false;
/** Hand in the rule that says whether a stop of the plan is at a theme park. */
export function setParkRule(rule) { parkRule = typeof rule === 'function' ? rule : () => false; }
/** Whether a stop of the plan is at a theme park, by the rule handed in. Never throws. */
export function isParkStop(stop) { try { return parkRule(stop) === true; } catch { return false; } }
