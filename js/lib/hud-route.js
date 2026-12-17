// A route for the glasses (a walk, or a drive to where a planned journey starts): the limits, the words, the answer of the route function read
// with care, and the route made ready to follow (hud-route-progress.js follows it). Pure: no clock,
// storage or network, and nothing given is changed.
// The route comes from a routing service working on OpenStreetMap data, through Trippy's own
// function (supabase/functions/trip-route). That function is not trusted here: the answer is
// checked again, and anything that is not exactly the agreed shape reads as null.
// ponytail: metric only, as hud-geo.js. The app has no distance unit of its own to follow.
import { plainDashes } from './plain-text.js';
import { validPoint, distanceMetres, bearing, compassWord } from './hud-geo.js';

export const ROUTE_LIMITS = Object.freeze({
  walkMaxM: 100000,          // ponytail: the owner had the 5 km limit removed; 100 km stays as a guard against a wrong point
  driveMaxM: 300000,         // a drive to where a journey starts may be long; the function holds the same line
  arriveM: 25, arriveMaxM: 40,
  offM: 40, offAccuracyCapM: 100, offCount: 3,
  mergeM: 15,
  ttlMs: 3600000,            // a route is kept an hour at most, in memory
  askGapMs: 15000,
  fixFreshMs: 30000, fixRoughM: 150,
  lastGoodMs: 3600000,       // with no reading, a journey may start from the last good one of the hour
  fixRoughFarM: 500,         // a drive or a journey by public transport starts well enough from a reading this rough (indoors)
  staleShowMs: 45000,
  stream: Object.freeze({ intervalMs: 5000, distanceFilter: 5 }),
  watchdogAskMs: 20000, watchdogRestartMs: 60000,
  mapMinMs: 10000, mapMovePx: 4,
  fetchMs: 12000,
});
const LINE = Object.freeze({ min: 2, max: 2000 });
const STEPS = Object.freeze({ min: 2, max: 200 });
const WAY_MIN_M = 10;

/** The kinds of a step, as the route function names them. */
export const ROUTE_KINDS = Object.freeze(['start', 'straight', 'slight-left', 'left', 'sharp-left', 'slight-right', 'right', 'sharp-right', 'back', 'roundabout', 'arrive', 'other']);
const REASONS = Object.freeze(['far', 'none', 'busy', 'setup', 'service', 'unfound']);
const NAME_MAX = 80;

/** Every fixed word of the route screens. What remains is "To go", never "Left" (that is a turn). */
export const ROUTE_WORDS = Object.freeze({
  // The manoeuvres, by kind.
  start: 'Start', straight: 'Straight', 'slight-left': 'Slight left', left: 'Left', 'sharp-left': 'Sharp left',
  'slight-right': 'Slight right', right: 'Right', 'sharp-right': 'Sharp right', back: 'Turn back', roundabout: 'Roundabout', arrive: 'Arrive', other: 'Continue',
  // The pages.
  route: 'Route', steps: 'Steps',
  // Labels and fixed values.
  onto: 'Onto', exit: 'Exit', toGo: 'To go', then: 'Then', head: 'Head', asOf: 'As of', stop: 'Stop', sends: 'Sends', to: 'To', mapData: 'Map data', limit: 'Limit',
  sendsValue: 'Position and stop', sendsBoard: 'Position and stop name', toValue: 'Trippy, then Geoapify', mapValue: 'OpenStreetMap', limitValue: '100 km', limitPlain: '3 km', limitDrive: '300 km',
  // What a refusal says under its state word: the limit reached and when to ask again, a service
  // that gave no answer, and the wait between two asks. The figures are those of route_ask()
  // (migration 031) and of askGapMs; hud-route.test.js holds them equal.
  away: 'Away', again: 'Again', service: 'Service', noAnswer: 'No answer', retry: 'Retry', retryAfter: 'After 15 s',
  limitHour: '30 an hour', limitDay: '60 a day', limitAll: 'All users',
  // States.
  ready: 'Ready', asking: 'Asking', arrived: 'Arrived', here: 'Here', far: 'Too far', noPosition: 'No position', weak: 'Weak signal', fromLast: 'From last position', fromBefore: 'From stop before', offline: 'Offline',
  none: 'No route', unfound: 'Not found', busy: 'Busy', setup: 'Not set up', failed: 'Failed', off: 'Off route',
  // Units.
  min: 'min', h: 'h',
});

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isAmount = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const kindOf = (kind) => (ROUTE_KINDS.includes(kind) ? kind : 'other');

const isPair = (value) => Array.isArray(value) && value.length === 2 && validPoint(value[0], value[1]) !== null;

function stepsOk(steps, points) {
  if (!Array.isArray(steps) || steps.length < STEPS.min || steps.length > STEPS.max) return false;
  let before = 0;
  for (const step of steps) {
    if (!isObject(step) || typeof step.kind !== 'string' || typeof step.name !== 'string' || !isAmount(step.metres)) return false;
    if (!Number.isInteger(step.at) || step.at < before || step.at >= points) return false;
    before = step.at;
  }
  return true;
}

function routeOk(route) {
  if (!isObject(route) || !isAmount(route.metres) || !isAmount(route.seconds)) return false;
  if (!Array.isArray(route.line) || route.line.length < LINE.min || route.line.length > LINE.max || !route.line.every(isPair)) return false;
  return stepsOk(route.steps, route.line.length);
}

/**
 * A busy function may say in how many seconds it can be asked again (`again`, 1 s to a day) and
 * which limit was reached (`limit`: hour, day or all): { again, limit } then, else {}.
 */
export const againOf = (body) => (body?.reason === 'busy' && Number.isInteger(body.again) && body.again >= 1 && body.again <= 86400
  ? { again: body.again, limit: BUSY_LIMITS.includes(body.limit) ? body.limit : 'hour' } : {});
const BUSY_LIMITS = Object.freeze(['hour', 'day', 'all']);

/**
 * The answer of the route function, read on its own terms; null for anything that is not one.
 * @param {unknown} body  the parsed JSON
 * @returns {{ kind: 'route', route: object } | { kind: 'unlinked' } | { kind: 'refused', reason: 'far'|'none'|'busy'|'setup'|'service'|'unfound', again?: number } | null}
 *   route is the wire route as sent: { metres, seconds, line: [[lat, lng]], steps: [{ kind, at, metres, name }] };
 *   an answer to a request by name also says `to`: { lat, lng, name }, the boarding point that was found
 */
export function readRouteAnswer(body) {
  if (!isObject(body) || body.v !== 1 || typeof body.linked !== 'boolean') return null;
  if (body.linked === false) return { kind: 'unlinked' };
  if (body.ok === false) return REASONS.includes(body.reason) ? { kind: 'refused', reason: body.reason, ...againOf(body) } : null;
  if (body.ok !== true || !routeOk(body.route)) return null;
  const to = isObject(body.to) && typeof body.to.name === 'string' ? validPoint(body.to.lat, body.to.lng) : null;
  return { kind: 'route', route: body.route, ...(to ? { to: { ...to, name: body.to.name.slice(0, NAME_MAX) } } : {}) };
}

/**
 * A street name the glasses can show whole, or ''. A name with any letter the font has no glyph
 * for is left out altogether: a row of question marks is no name.
 * @param {unknown} name
 * @param {(codePoint: number) => boolean} hasGlyph
 */
export function routeName(name, hasGlyph) {
  if (typeof name !== 'string') return '';
  try {
    const clean = plainDashes(name).normalize('NFC').replace(/\s+/g, ' ').trim();
    return [...clean].every((char) => hasGlyph(char.codePointAt(0)) === true) ? clean : '';
  } catch {
    return '';
  }
}

// Whether a step says nothing a walker needs: it goes straight on with no new name, or for a few
// metres only. A turn is never one of these.
// ponytail: short real turns stay, so a dense crossing still reads as two rows.
function joins(step, before, metres) {
  if (step.kind !== 'straight' && step.kind !== 'other') return false;
  return !step.name || step.name === before.name || metres < ROUTE_LIMITS.mergeM;
}

/**
 * The route made ready to follow.
 * @param {object} wire  a wire route that readRouteAnswer let through
 * @param {{ hasGlyph: (codePoint: number) => boolean }} given  the glyph test of the glasses font
 * @returns {{ metres: number, seconds: number, line: Array<{ lat: number, lng: number }>, cum: number[], length: number,
 *   steps: Array<{ n: number, kind: string, word: string, at: number, alongM: number, metres: number, name: string }>, startWay: string }}
 *   cum[i] is the metres along the line to point i; a step is walked for `metres` after its
 *   manoeuvre at point `at`; startWay is the compass word of the first stretch ('' when too short)
 */
export function buildRoute(wire, { hasGlyph }) {
  const line = wire.line.map(([lat, lng]) => ({ lat, lng }));
  const cum = line.reduce((sums, point, i) => (i === 0 ? [0] : [...sums, sums[i - 1] + (distanceMetres(line[i - 1], point) ?? 0)]), []);
  // The exit of a roundabout (a drive) is said before the street it leaves by: "Exit 2   Mill Road".
  const exitOf = (step) => (step.kind === 'roundabout' && Number.isInteger(step.exit) && step.exit >= 1 && step.exit <= 9 ? `${ROUTE_WORDS.exit} ${step.exit}` : '');
  const named = wire.steps.map((step) => ({ kind: kindOf(step.kind), at: step.at, name: [exitOf(step), routeName(step.name, hasGlyph)].filter(Boolean).join('   ') }));
  const last = named.length - 1;
  const kept = named.reduce((list, step, i) => {
    if (i === 0 || i === last) return [...list, step];
    return joins(step, list.at(-1), cum[named[i + 1].at] - cum[step.at]) ? list : [...list, step];
  }, []);
  const steps = kept.map((step, i) => ({
    n: i + 1, kind: step.kind, word: ROUTE_WORDS[step.kind], at: step.at, alongM: cum[step.at],
    metres: i < kept.length - 1 ? cum[kept[i + 1].at] - cum[step.at] : 0, name: step.name,
  }));
  const ahead = cum.findIndex((metres) => metres >= WAY_MIN_M);
  return {
    metres: wire.metres, seconds: wire.seconds, line, cum, length: cum.at(-1), steps,
    startWay: ahead > 0 ? compassWord(bearing(line[0], line[ahead])) : '',
  };
}

/** "10 m" to "990 m" in steps of ten, "1.2 km" up to 9.9 km, then whole kilometres. No "About". */
export function routeDistance(metres) {
  if (!isAmount(metres)) return '';
  if (metres < 995) return `${Math.max(10, Math.round(metres / 10) * 10)} m`;
  if (metres < 9950) return `${(Math.round(metres / 100) / 10).toFixed(1)} km`;
  return `${Math.round(metres / 1000)} km`;
}

/** "1 min" at least, minutes rounded up, "1 h 5 min" from an hour on. */
export function routeTime(seconds) {
  if (!isAmount(seconds)) return '';
  const W = ROUTE_WORDS;
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  if (minutes < 60) return `${minutes} ${W.min}`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} ${W.h} ${rest} ${W.min}` : `${Math.floor(minutes / 60)} ${W.h}`;
}

/** How near the end counts as there: 25 m, or the accuracy of the fix up to 40 m. */
export const arriveRadius = (accuracy) => Math.max(ROUTE_LIMITS.arriveM, Math.min(isAmount(accuracy) ? accuracy : 0, ROUTE_LIMITS.arriveMaxM));

/**
 * Whether a route may be asked for from this fix, decided on the phone before anything is sent.
 * @param {{ fix: { lat: number, lng: number, accuracy: number|null }|null, to: { lat: number, lng: number }|null, nowAge: number, byName?: boolean }} given
 *   nowAge: how old the fix is, in ms; byName: the place is known by name only (a boarding point the
 *   server looks for near the fix), so only the fix is judged here, never 'here' or 'far'
 *   maxM: the farthest the straight line may be (a stop with no planned way: WALK_SANE_M; a drive: driveMaxM; else walkMaxM)
 *   roughM: the roughest reading that will do (fixRoughM on foot; fixRoughFarM for a drive or public transport)
 * @returns {'ok'|'no-position'|'weak'|'here'|'far'} weak: there is a fresh reading, but too rough to start from
 */
export function askCheck({ fix, to, nowAge, byName = false, maxM = ROUTE_LIMITS.walkMaxM, roughM = ROUTE_LIMITS.fixRoughM }) {
  const L = ROUTE_LIMITS;
  const metres = !isObject(fix) ? null : byName ? (validPoint(fix.lat, fix.lng) ? 0 : null) : distanceMetres(fix, to);
  if (metres === null || !isAmount(nowAge) || nowAge > L.fixFreshMs) return 'no-position';
  if (isAmount(fix.accuracy) && fix.accuracy > roughM) return 'weak';
  if (byName) return 'ok';
  if (metres <= arriveRadius(fix.accuracy)) return 'here';
  return metres > maxM ? 'far' : 'ok';
}
