// One reading of a planned way to a stop: which kind a mode word is, and whether a stop is itself
// a journey. Pure, no imports. This text lives twice, byte for byte, because the server may not
// import js/lib and js/lib may not import the server: supabase/functions/_shared/transport-kind.mjs
// (transport-fill.mjs) and js/lib/transport-kind.js (the app's trip-detail.js and the glasses'
// hud-options.js). transport-kind.test.mjs fails when the two differ.

const WALK = /^(walk|walking|on foot|foot|bicycle|bike|cycle)$/;
const PUBLIC = /\b(tram|bus|train|metro|mrt|subway|ferry|transit|public|rail|railway|lrt|monorail|coach|boat|shinkansen|underground|tube|skytrain|streetcar|cable ?car|gondola|ropeway|funicular)\b/;
const RIDE_CATEGORIES = new Set(['transport', 'flight', 'transfer']);
const RIDE_LEAD = /^(taxi|grab|uber|cab|train|shinkansen|bus|ferry|flight|fly|transfer|drive|car|metro|mrt|subway|tram)\b/i;

/** Past this many metres in a straight line a stop with no planned way is not offered as a walk. */
export const WALK_SANE_M = 3000;

/**
 * walk, public or private for a mode word; transit and public are public, anything else
 * (taxi, grab, uber, car, an empty word) is private.
 * @param {unknown} mode
 * @returns {'walk'|'public'|'private'}
 */
export function optionKind(mode) {
  const word = typeof mode === 'string' ? mode.toLowerCase().trim() : '';
  if (WALK.test(word)) return 'walk';
  return PUBLIC.test(word) ? 'public' : 'private';
}

const text = (value) => (typeof value === 'string' ? value.trim() : '');

/**
 * Whether a stop is a ride: its category says so, or its title or its own transport_mode opens
 * with a ride word ("Taxi to the airport", "train"). Such a stop is never a straight walk.
 * @param {unknown} stop  an activity row
 * @returns {boolean}
 */
export function isRideStop(stop) {
  if (!stop || typeof stop !== 'object') return false;
  const title = text(stop.title);
  // ponytail: a title counts only when it also says where to or from ("Train Street" is a place).
  const titled = RIDE_LEAD.test(title) && /\s(to|from)\s/i.test(title);
  return RIDE_CATEGORIES.has(text(stop.category).toLowerCase()) || titled || RIDE_LEAD.test(text(stop.transport_mode));
}
