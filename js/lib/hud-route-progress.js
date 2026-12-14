// Following a route on the phone: which step the wearer is on, how far the coming manoeuvre and
// the end are, whether the wearer has left the route or arrived, and the words of the route pages.
// Pure: every reading is handed in and nothing leaves but words and numbers for the screen. No
// reading is sent anywhere to work this out.
// The arrow of the route page is the kind of the coming manoeuvre: the turn to make there, seen
// along the route. It is never the way the wearer faces (the phone gives no heading to trust).
import { ROUTE_LIMITS as L, ROUTE_WORDS as W, routeDistance, routeTime, arriveRadius } from './hud-route.js';
import { distanceMetres } from './hud-geo.js';

const EARTH_M = 6371008.8;
const RAD = Math.PI / 180;
const GAP = '   ';
// With a place along the route already known, the next one is looked for near it first.
const WINDOW = Object.freeze({ backM: 50, aheadM: 300 });
const isAmount = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;

// The nearest place to the fix on every stretch of the line, in metres on a flat sheet around the
// fix (true enough over the few hundred metres that matter).
function candidates(route, fix) {
  const east = EARTH_M * RAD * Math.cos(fix.lat * RAD);
  const north = EARTH_M * RAD;
  const flat = route.line.map((point) => ({ x: (point.lng - fix.lng) * east, y: (point.lat - fix.lat) * north }));
  return flat.slice(1).map((b, i) => {
    const a = flat[i];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const square = dx * dx + dy * dy;
    const t = square > 0 ? Math.min(1, Math.max(0, -(a.x * dx + a.y * dy) / square)) : 0;
    return { offM: Math.hypot(a.x + t * dx, a.y + t * dy), alongM: route.cum[i] + t * (route.cum[i + 1] - route.cum[i]) };
  });
}

const nearest = (list) => list.reduce((best, entry) => (best === null || entry.offM < best.offM ? entry : best), null);

/**
 * Where a reading stands on a route.
 * @param {object} route  from buildRoute (hud-route.js)
 * @param {{ lat: number, lng: number, accuracy: number|null }} fix  one reading of the phone
 * @param {object|null} prev  what this function said for the reading before, or null
 * @returns {{ state: 'on'|'off'|'arrived', alongM: number, offM: number, step: number, next: object, toTurnM: number,
 *   toGoM: number, secondsLeft: number, offCount: number }}
 *   step: the index of the step being walked; next: the step of the coming manoeuvre (the last
 *   step on the final stretch); offCount: the readings in a row beyond the route (off from three;
 *   one reading back on it clears the count, with no new request)
 */
export function progress(route, fix, prev) {
  const all = candidates(route, fix);
  const limit = Math.max(L.offM, 2 * Math.min(isAmount(fix.accuracy) ? fix.accuracy : 0, L.offAccuracyCapM));
  // ponytail: a route that crosses itself can still jump when the reading before is far behind.
  const near = prev ? nearest(all.filter((entry) => entry.alongM >= prev.alongM - WINDOW.backM && entry.alongM <= prev.alongM + WINDOW.aheadM)) : null;
  const found = near && near.offM <= limit ? near : nearest(all);
  const beyond = found.offM > limit;
  const offCount = beyond ? (prev?.offCount ?? 0) + 1 : 0;
  // A reading beyond the route does not move the place along it.
  const alongM = beyond && prev ? prev.alongM : found.alongM;
  const walking = route.steps.findLastIndex((step, i) => i < route.steps.length - 1 && step.alongM <= alongM + 0.5);
  const step = Math.max(0, walking);
  const next = route.steps[step + 1] ?? route.steps.at(-1);
  const toGoM = Math.max(0, route.length - alongM);
  const toEnd = distanceMetres(fix, route.line.at(-1));
  const arrived = toEnd !== null && toEnd <= arriveRadius(fix.accuracy);
  return {
    state: arrived ? 'arrived' : offCount >= L.offCount ? 'off' : 'on',
    alongM, offM: found.offM, step, next, toTurnM: Math.max(0, route.cum[next.at] - alongM), toGoM,
    secondsLeft: route.length > 0 ? (route.seconds * toGoM) / route.length : 0, offCount,
  };
}

/**
 * The words of the first route page.
 * @param {object} route  from buildRoute
 * @param {object} prog   from progress
 * @param {{ stale?: boolean, asOf?: string, where?: string }} given  stale: no reading for a while
 *   (then asOf is the clock of the last one); where: the straight line to the stop, for Off route
 * @returns {{ kind: string, word: string, turn: string, pairs: Array<{ label: string, value: string }> }}
 *   kind picks the arrow ('off' has its own); at most three pairs, and Then gives way first; when
 *   stale, As of stands in the place of Then and Head is left out
 */
export function routeView(route, prog, { stale = false, asOf = '', where = '' } = {}) {
  if (prog.state === 'off') return { kind: 'off', word: W.off, turn: '', pairs: where ? [{ label: W.stop, value: where }] : [] };
  const { next } = prog;
  const after = route.steps[next.n] ?? null;
  const last = stale ? (asOf ? { label: W.asOf, value: asOf } : null) : after ? { label: W.then, value: `${after.word}${GAP}${routeDistance(next.metres)}` } : null;
  // Without a reading for a while the way to head is the fact that gives way: As of must show.
  const lead = [
    prog.step === 0 && route.startWay && !(stale && asOf) ? { label: W.head, value: route.startWay } : null,
    next.name ? { label: W.onto, value: next.name } : null,
    { label: W.toGo, value: `${routeDistance(prog.toGoM)}${GAP}${routeTime(prog.secondsLeft)}` },
  ].filter(Boolean);
  return { kind: next.kind, word: next.word, turn: stale ? W.noPosition : routeDistance(prog.toTurnM), pairs: [...lead, last].filter(Boolean).slice(0, 3) };
}

/**
 * Every step as a row of the Steps pages.
 * @returns {Array<{ n: number, word: string, distance: string, name: string, here: boolean }>}
 */
export function stepRows(route, prog) {
  const last = route.steps.length - 1;
  return route.steps.map((step, i) => ({ n: step.n, word: step.word, distance: i === last ? '' : routeDistance(step.metres), name: step.name, here: Boolean(prog) && prog.step === i }));
}
