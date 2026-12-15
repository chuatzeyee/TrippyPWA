// One reading of a planned way to a stop: which kind a mode word is, the plain word of its vehicle,
// and whether a stop is itself a journey. Pure, no imports. This text lives twice, byte for byte,
// because the server may not import js/lib and js/lib may not import the server:
// supabase/functions/_shared/transport-kind.mjs (transport-fill.mjs) and js/lib/transport-kind.js
// (the app's trip-detail.js and the glasses' hud-options.js). transport-kind.test.mjs fails when
// the two differ.
// A mode is free text a planner wrote. It is trusted only when it is a word of the lists below; a
// mode that is none of them (the name of a line: "namboku") is read from the label beside it.

const WALK = /^(walk|walking|on foot|foot|bicycle|bike|cycle)$/;
const PUBLIC = /\b(tram|bus|train|metro|mrt|subway|ferry|transit|public|rail|railway|lrt|monorail|coach|boat|shinkansen|underground|tube|skytrain|streetcar|cable ?car|gondola|ropeway|funicular)\b/;
const RIDE = /\b(taxi|cab|car|grab|uber|lyft|didi|gojek|bolt|ola|ride|rideshare|ride-share|private|transfer|shuttle|drive|driver|limousine|limo|van|tuk ?tuk|rickshaw)\b/;
// Words of a label that say public transport without naming the vehicle.
const PUBLIC_SAID = /\b(line|station|stn|platform|route)\b/;
// Words that say a kind and no vehicle: never shown or sent as the mode.
const BARE = /^(public|private|transit|ride)$/;
const RIDE_CATEGORIES = new Set(['transport', 'flight', 'transfer']);
const RIDE_LEAD = /^(taxi|grab|uber|cab|train|shinkansen|bus|ferry|flight|fly|transfer|drive|car|metro|mrt|subway|tram)\b/i;

/** Past this many metres in a straight line a stop with no planned way is not offered as a walk. */
export const WALK_SANE_M = 3000;

const lower = (value) => (typeof value === 'string' ? value.toLowerCase().trim() : '');
// What a label says before its "from" or "to": the service ("namboku line", "mk taxi"), of the first
// leg that is not a walk ("Walk to the stop, then Bus 4 from A to B" is a bus).
function serviceOf(label) {
  const legs = lower(label).split(/[,.;]\s+(?:then\s+)?(?:take\s+|change\s+to\s+)?/).filter(Boolean);
  return (legs.find((leg) => !/^walk\b/.test(leg)) ?? legs[0] ?? '').split(/\s+(?:from|to)\s+/)[0];
}

/**
 * walk, public or private for a way. A mode word of the lists decides alone (transit and public
 * are public; taxi, grab, car are private). A mode that is no such word is read from the label:
 * a ride word or a public word in its service, else a line or a station anywhere in it, is that
 * kind. With nothing to go by the way is private, as an empty mode always was.
 * @param {unknown} mode
 * @param {unknown} [label]  the words of the way ("Namboku Line from Odori Station to Susukino Station")
 * @returns {'walk'|'public'|'private'}
 */
export function optionKind(mode, label) {
  const word = lower(mode);
  if (WALK.test(word)) return 'walk';
  if (PUBLIC.test(word)) return 'public';
  if (RIDE.test(word)) return 'private';
  const service = serviceOf(label);
  if (/^walk\b/.test(service)) return 'walk';
  if (RIDE.test(service)) return 'private';
  return PUBLIC.test(service) || PUBLIC_SAID.test(lower(label)) ? 'public' : 'private';
}

/**
 * The plain word of the vehicle of a way, lower case: the mode when it is a word of the lists that
 * names a vehicle, else the vehicle the label names, else "train" for a line or a station, "transit"
 * for any other public way and '' for a ride that names none. Never the name of a line.
 * @param {unknown} mode
 * @param {unknown} [label]
 * @returns {string}
 */
export function modeWord(mode, label) {
  const word = lower(mode);
  const kind = optionKind(mode, label);
  if (kind === 'walk') return 'walk';
  const known = kind === 'public' ? PUBLIC : RIDE;
  if (known.test(word) && !BARE.test(word)) return word;
  const said = serviceOf(label).match(known)?.[1] ?? '';
  if (said && !BARE.test(said)) return said;
  if (kind === 'private') return '';
  return PUBLIC_SAID.test(lower(label)) ? 'train' : 'transit';
}

const text = (value) => (typeof value === 'string' ? value.trim() : '');

/**
 * Whether a stop is itself a journey: its category says so (transport, flight, transfer), or its
 * title opens with a ride word and says where to or from ("Taxi to the airport"). Such a stop is
 * never a straight walk. How a stop is reached (its transport_mode) says nothing here: a museum
 * reached by train is a place.
 * @param {unknown} stop  an activity row
 * @returns {boolean}
 */
export function isRideStop(stop) {
  if (!stop || typeof stop !== 'object') return false;
  const title = text(stop.title);
  // ponytail: a title counts only when it also says where to or from ("Train Street" is a place).
  const titled = RIDE_LEAD.test(title) && /\s(to|from)\s/i.test(title);
  return RIDE_CATEGORIES.has(text(stop.category).toLowerCase()) || titled;
}

/** Whether a stop is a flight: nothing is walked, ridden or planned to it but the stop before it. */
export const isFlightStop = (stop) => Boolean(stop) && typeof stop === 'object' && text(stop.category).toLowerCase() === 'flight';

const VEHICLE = /\b(taxi|cab|grab|uber|train|shinkansen|jr|rail|railway|express|bus|coach|ferry|boat|flight|fly|transfer|shuttle|drive|car|metro|mrt|subway|tram|limousine|ropeway|cable ?car)\b/i;
// Where to or from: the words, or a mark between two places (an arrow, a dash, a greater-than).
const BETWEEN = /\b(to|from|back)\b|[\u2192\u2794]|[-=]>|\s[-\u2013\u2014>]\s/i;
const NO_PLACE_NEEDED = /\b(transfer|shuttle)\b/i;
const ERRAND_LEAD = /^(pick ?up|collect|buy|book|store|pack)\b/i;

/**
 * Whether a stop is a journey the traveller makes: a flight, or a ride stop (isRideStop) whose
 * title names a vehicle and where to or from ("Airport bus back to North Station", "JR North >
 * South", "Airport transfer"). An errand filed under transport ("Store a case at the desk", "Land
 * at Terminal 1", "Check out, leave bags") is a place like any other: it is walked to, and the
 * traveller stands there afterwards. The one reading of the glasses (hud-rows.js) and the planner
 * (transport-fill.mjs).
 * ponytail: a title is all there is to go by. An errand that names a vehicle and a place ("Return
 * the car to the depot") reads as a journey; ERRAND_LEAD holds the openings seen so far.
 * @param {unknown} stop  an activity row
 * @returns {boolean}
 */
export function isJourneyStop(stop) {
  if (isFlightStop(stop)) return true;
  if (!isRideStop(stop)) return false;
  const title = text(stop.title).slice(0, 100);
  return VEHICLE.test(title) && !ERRAND_LEAD.test(title) && (BETWEEN.test(title) || NO_PLACE_NEEDED.test(title));
}
