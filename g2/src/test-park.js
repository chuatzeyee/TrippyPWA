// For the plugin tests about the rides of a theme park: the placed trip with one stop renamed to an
// invented park, an answer of the park function over invented rides, and a server that answers the
// park request by itself (the route request keeps `server.route`). A test helper only.
import { TAP, SWIPE_UP } from './test-kit.js';
import { PLACES } from '../../js/lib/hud-test-kit.js';
import { routeDistance } from '../../js/lib/hud-route.js';
import { distanceMetres } from '../../js/lib/hud-geo.js';

const M_PER_DEG = 111195;
const five = (value) => Math.round(value * 1e5) / 1e5;
export const PARK = { lat: PLACES.b4.latitude, lng: PLACES.b4.longitude };
export const PARK_TITLE = 'Hinokuni Theme Park';
export const PARK_VENUE = 'Hinokuni Bay Resort';
const onStop = (title, change) => (trip) => ({ ...trip, itinerary_days: trip.itinerary_days.map((day) => ({ ...day, activities: day.activities.map((stop) => (stop.title === title ? { ...stop, ...change } : stop)) })) });
/** The garden of the placed trip becomes a theme park; `more` may plan ways to it. */
export const parkTrip = (more = {}) => onStop('Suizenji Garden', { title: PARK_TITLE, venue_name: PARK_VENUE, ...more });
/** A reading about 290 m south west of the park stop: a sane walk to it and to every ride. */
export const NEAR = { latitude: PARK.lat - 0.002, longitude: PARK.lng - 0.002, accuracy: 9 };
export const NEAR_POINT = { lat: NEAR.latitude, lng: NEAR.longitude };

/** A ride `north` and `east` metres from the park stop, as the function answers it. */
export const ride = (name, wait, north, east, state = 'open') => ({ name, wait, state, lat: five(PARK.lat + north / M_PER_DEG), lng: five(PARK.lng + east / (M_PER_DEG * Math.cos((PARK.lat * Math.PI) / 180))) });
// Six rides in the order of the function: the queues, an open ride with no figure, down, closed.
export const RIDES = Object.freeze([
  ride('Comet Coaster', 5, 200, 100), ride('River Rapids', 15, -150, 300), ride('Sky Wheel', 40, 300, -200),
  ride('Ghost Manor', null, 100, 50), ride('Tea Cups', null, 0, 250, 'down'), ride('Log Flume', null, 50, -50, 'closed'),
]);
export const parkAnswer = (rides = RIDES, more = {}) => ({ v: 1, linked: true, ok: true, park: { name: PARK_TITLE, tz: 'Asia/Tokyo' }, open: true, at: null, rides: [...rides], ...more });
export const refusal = (reason) => ({ v: 1, linked: true, ok: false, reason });
/** Twenty rides, five minutes apart: three pages of the list. */
export const manyRides = () => Array.from({ length: 20 }, (unused, i) => ride(`Ride number ${i + 1}`, 5 * (i + 1), 20 * i, 10 * i));
/** The straight line from the reading NEAR to a ride, in the words of the list. */
export const awayOf = (to) => routeDistance(distanceMetres(NEAR_POINT, to));

const json = (body) => ({ status: 200, headers: new Headers({ 'content-type': 'application/json; charset=utf-8' }), json: async () => structuredClone(body) });
/**
 * Make the fake feed of a plugin answer the park request: `server.park` is a body of the park
 * function, 'offline', 'down' or a function that gives a body or a promise of one. The bodies it
 * was sent are in `server.parks`; every other request goes to the feed as before.
 */
export function withPark(made, park = parkAnswer()) {
  const { server } = made;
  const feed = server.fetch;
  server.park = park;
  server.parks = [];
  server.fetch = async (url, init) => {
    if (!String(url).endsWith('/functions/v1/trip-park')) return feed.call(server, url, init);
    server.parks.push({ url, init, body: JSON.parse(init.body) });
    const answer = typeof server.park === 'function' ? await server.park() : server.park;
    if (answer === 'offline') throw new TypeError('Load failed');
    return answer === 'down' ? { status: 503, headers: new Headers(), json: async () => { throw new Error('no body'); } } : json(answer);
  };
  return made;
}
/** The requests for a route (not for the rides) the plugin has made. */
export const routePosts = (made) => made.server.posts.map((post) => JSON.parse(post.body));

export async function taps(made, ...events) { for (const event of events) { await made.press(event); await made.flush(); } }
/** Open the park stop, its list, and the Rides row at the head of it. */
export async function openRides(made) {
  await made.openStop(PARK_TITLE);
  await taps(made, TAP);
  for (let i = 0; i < 4; i += 1) await taps(made, SWIPE_UP);
  await taps(made, TAP);
}
