// Where a stop lies from the phone, in modest words: "Here", "About 400 m NE", "About 2 km".
// Pure: the position is handed in and only words leave; nothing here reads the clock, a sensor,
// storage or the network. The coordinates of a plan were written by the planner and can be off, so
// the distance is rounded to coarse steps and always says About.
// ponytail: a compass word only, still never an arrow from where the wearer faces. The phone reports a
// heading "when available" and nothing says it is filled standing still or that it is the way the
// wearer looks; the heading is carried and shown on the Display test alone until hardware answers.
// The arrow of the route page (hud-route-progress.js) is another thing: the turn to make at the
// coming manoeuvre along a route, which needs no heading.
// ponytail: metric only. The app has no distance unit of its own to follow.
// HUD_WORDS is read inside the functions, never at the top: hud-rows.js imports this file too.
import { HUD_WORDS } from './hud-rows.js';

const EARTH_M = 6371008.8;
const RAD = Math.PI / 180;
const POINTS = Object.freeze(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']);
const HERE = Object.freeze({ min: 75, max: 150 });
const STALE_MS = 180000;       // a fix older than three minutes says nothing
const ROUGH_M = 1000;          // nor does one worse than a kilometre
const FAR_M = 995000;          // nor a stop this far off: the wearer is not on that leg yet
const turn = (deg) => ((deg % 360) + 360) % 360;

/** { lat, lng } for two finite numbers inside the globe that are not both 0 (0,0 is "unset"); else null. */
export function validPoint(lat, lng) {
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return null;
  return { lat, lng };
}

const pointOf = (value) => (value && typeof value === 'object' ? validPoint(value.lat, value.lng) : null);

/** Metres between two points along the globe, unrounded; null when either is no point. */
export function distanceMetres(a, b) {
  const [from, to] = [pointOf(a), pointOf(b)];
  if (!from || !to) return null;
  const dLat = (to.lat - from.lat) * RAD;
  const dLng = (to.lng - from.lng) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(from.lat * RAD) * Math.cos(to.lat * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The way from a to b at the start, in degrees from true north (0 up to 360); null without two points a metre apart. */
export function bearing(a, b) {
  const metres = distanceMetres(a, b);
  if (metres === null || metres < 1) return null;
  const dLng = (b.lng - a.lng) * RAD;
  const y = Math.sin(dLng) * Math.cos(b.lat * RAD);
  const x = Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) - Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos(dLng);
  return turn(Math.atan2(y, x) / RAD);
}

/** One of the eight points of the compass for an angle from north; '' for what is no number. */
export function compassWord(deg) {
  return typeof deg === 'number' && Number.isFinite(deg) ? POINTS[Math.round(turn(deg) / 45) % 8] : '';
}

/** "About 400 m", "About 2 km", "About 120 km"; '' from 995 km on and for what is no distance. */
export function aboutDistance(metres) {
  if (typeof metres !== 'number' || !Number.isFinite(metres) || metres < 0 || metres >= FAR_M) return '';
  const W = HUD_WORDS;
  if (metres < 950) return `${W.about} ${Math.max(100, Math.round(metres / 100) * 100)} m`;
  if (metres < 99500) return `${W.about} ${Math.max(1, Math.round(metres / 1000))} km`;
  return `${W.about} ${Math.round(metres / 10000) * 10} km`;
}

/** How near counts as Here: the accuracy of the fix, held between 75 and 150 metres. */
export function hereRadius(accuracy) {
  const metres = typeof accuracy === 'number' && Number.isFinite(accuracy) ? accuracy : 0;
  return Math.min(HERE.max, Math.max(HERE.min, metres));
}

/**
 * A fix the screens may use, as a new object; null for one that is stale, too rough or no point.
 * @param {*} position  { lat, lng, accuracy, heading, ageMs }: accuracy in metres or null, heading in
 *   degrees from true north or null, ageMs how long ago the plugin received it
 * @returns {{ lat: number, lng: number, accuracy: number|null, heading: number|null, ageMs: number }|null}
 */
export function usablePosition(position) {
  const point = pointOf(position);
  if (!point) return null;
  const { accuracy, heading, ageMs } = position;
  if (typeof ageMs !== 'number' || !Number.isFinite(ageMs) || ageMs < 0 || ageMs > STALE_MS) return null;
  const known = typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy >= 0;
  if (known && accuracy > ROUGH_M) return null;
  return { ...point, accuracy: known ? accuracy : null, heading: typeof heading === 'number' && Number.isFinite(heading) ? turn(heading) : null, ageMs };
}

/**
 * Where a point lies from a fix: "Here", a rounded distance, or the distance with a compass word.
 * Here needs a fix good to 150 m. Inside the error circle of a rougher fix nothing can be said.
 * The compass word is given only from twice the error on (150 m at least), where it cannot be
 * turned around by the error itself.
 * @param {*} position  a fix as usablePosition takes it
 * @param {*} point     { lat, lng } of the stop, or null
 * @returns {string} '' whenever nothing honest can be said
 */
export function whereText(position, point) {
  const from = usablePosition(position);
  const metres = from ? distanceMetres(from, point) : null;
  if (metres === null || metres >= FAR_M) return '';
  const error = from.accuracy ?? 0;
  if (error <= HERE.max && metres <= hereRadius(error)) return HUD_WORDS.here;
  if (metres < error) return '';
  const way = metres >= 2 * Math.max(error, HERE.min) ? compassWord(bearing(from, point)) : '';
  return [aboutDistance(metres), way].filter(Boolean).join(' ');
}
