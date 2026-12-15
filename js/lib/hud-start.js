// Where a planned journey starts, for the glasses: the boarding point of a public way (a station, a
// stop, a pier) or the named pick-up of a ride, and the ways to get there from where the wearer is.
// Pure: no clock, storage or network, and nothing given is changed.
// The plan names a start in words only. The route function looks for it by name (a body of version
// 2 with `find` and `near`) round the place the plan has the traveller at before the stop (the stop
// before it that day, else the stay of the night: `before` of a row, hud-rows.js), and round the
// wearer only when the plan gives no such place. The answer is the place alone; how far it lies is
// worked out on the phone.
import { validPoint, distanceMetres, bearing, compassWord } from './hud-geo.js';
import { routeDistance } from './hud-route.js';
import { WALK_SANE_M } from './transport-kind.js';

/**
 * Which ways to a start are offered, by the straight line from the wearer.
 * ponytail: two numbers and no more. A walk up to 3 km (the sane walk of every other rule here);
 * a ride (transit, drive) from 1 km on, under which nobody takes one to reach a station. Between
 * the two all three are listed. Without a reading all three are listed too: the phone cannot judge.
 */
export const START_RULE = Object.freeze({ walkMaxM: WALK_SANE_M, rideMinM: 1000 });
export const START_WAYS = Object.freeze(['walk', 'transit', 'drive']);

/** Every fixed word of the Start page. */
export const START_WORDS = Object.freeze({
  start: 'Start', finding: 'Finding', found: 'Found', unfound: 'Not found', failed: 'Failed', offline: 'Offline', busy: 'Busy', setup: 'Not set up', noPosition: 'No position',
  walk: 'Walk', transit: 'Transit', drive: 'Drive', way: 'Way', away: 'Away', steps: 'Steps', notOffered: 'Not offered', plan: 'Plan', near: 'Near', planPlace: 'Plan', wearer: 'Position',
});

const REASONS = Object.freeze(['unfound', 'busy', 'setup', 'service', 'far', 'none']);
const NAME_MAX = 80;
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/**
 * The ways offered to a start that lies `metres` off.
 * @param {number|null} metres  the straight line from the wearer; null when not known
 * @returns {Array<'walk'|'transit'|'drive'>} in the order of the list; never empty
 */
export function startWays(metres) {
  if (typeof metres !== 'number' || !Number.isFinite(metres) || metres < 0) return [...START_WAYS];
  return START_WAYS.filter((way) => (way === 'walk' ? metres <= START_RULE.walkMaxM : metres >= START_RULE.rideMinM));
}

/**
 * The name of the start of a planned way and what it is looked for as; null for a way with none
 * (a walk, a public way that names no boarding point, a ride with no named pick-up).
 * @param {object} option  one of stopOptions (hud-options.js)
 * @returns {{ name: string, mode: string }|null}
 */
// A ride from where the traveller already is ("Taxi from home", "from the hotel") comes to them:
// there is no start to find, and the name is no place a map knows.
const SELF_PLACE = /^(?:(?:my|your|our|the)\s+)?(?:home|house|hotel|hostel|ryokan|apartment|accommodation|residence|airbnb|stay|villa|lobby)$/i;

export function startOf(option) {
  if (!isObject(option) || option.kind === 'walk') return null;
  const name = option.kind === 'public' ? option.board : option.pickup;
  if (option.kind === 'private' && SELF_PLACE.test(String(name ?? '').trim())) return null;
  return name ? { name, mode: option.mode || (option.kind === 'private' ? 'taxi' : '') } : null;
}

/**
 * The answer of the route function to a find; null for anything that is not one.
 * @returns {{ kind: 'found', to: { lat: number, lng: number, name: string } } | { kind: 'unlinked' } | { kind: 'refused', reason: string } | null}
 */
export function readStartAnswer(body) {
  if (!isObject(body) || body.v !== 1 || typeof body.linked !== 'boolean') return null;
  if (body.linked === false) return { kind: 'unlinked' };
  if (body.ok === false) return REASONS.includes(body.reason) ? { kind: 'refused', reason: body.reason } : null;
  const to = body.ok === true && isObject(body.to) && typeof body.to.name === 'string' ? validPoint(body.to.lat, body.to.lng) : null;
  return to ? { kind: 'found', to: { ...to, name: body.to.name.slice(0, NAME_MAX) } } : null;
}

/**
 * How far and which way a start lies from a reading: { metres, words: "2.0 km NE" }; null without both.
 * The compass word is left out under 150 m, where the error of a reading could turn it round.
 */
export function startAway(fix, point) {
  const metres = distanceMetres(fix, point);
  if (metres === null) return null;
  const way = metres >= 150 ? compassWord(bearing(fix, point)) : '';
  return { metres, distance: routeDistance(metres), words: [routeDistance(metres), way].filter(Boolean).join(' ') };
}
