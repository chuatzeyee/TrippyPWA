// A journey by public transport for the glasses, from where the wearer is to a stop: the answer of
// the route function read with care, and what the Journey page and each Step page say. Pure: no
// clock, storage or network, and nothing given is changed.
// The journey comes from a timetable service (Google Routes first, Transitous when Google has no
// route), through Trippy's own function (supabase/functions/trip-route, a body of version 3). That
// function is not trusted here: the answer is checked again, and anything that is not exactly the
// agreed shape reads as null. Every time shown is the timetable's, in the clock of the place.
// A journey is steps in order: a walk (to a stop, or to the place itself), a ride (one vehicle from
// where it is boarded to where it is left) and a change (the walk between two rides).
// The rows of the Journey page add up to its total: the minutes of a ride are its timetable times
// (from the minute it leaves to the minute it arrives, the rule of the function too), and where the
// wearer stands at a stop before a ride leaves, that wait is a row of its own. The function rounds
// the time to leave down and the time to arrive up, and folds a walk of a few steps into the total,
// so a minute or two may be left over at the end: those belong to the last walk (journeyRows).
// The last walk of an answer names no place (its `to` is ''): it ends at the stop itself, whose
// title the page hands in as `place`.
// ponytail: metric only, as hud-geo.js. Times are read as clock minutes with no date: a wait or a
// ride of twelve hours or more reads as a slip of the answer and is left out of the sum.
import { plainDashes } from './plain-text.js';
import { againOf, routeDistance, ROUTE_WORDS } from './hud-route.js';

export const TRANSIT_LIMITS = Object.freeze({ steps: 8, text: 80, line: 6, name: 16, minutes: 2880, metres: 100000, stops: 300, rows: 4 });
export const TRANSIT_SOURCES = Object.freeze(['google', 'transitous', 'metro']);
export const TRANSIT_MODES = Object.freeze(['subway', 'train', 'bus', 'tram', 'ferry', 'other']);
const REASONS = Object.freeze(['none', 'busy', 'service', 'setup', 'far']);
const DAY = 1440;
const GAP = '   ';

/** Every fixed word of the transit pages. The state words are those of a route (ROUTE_WORDS). */
export const TRANSIT_WORDS = Object.freeze({
  // The pages and the row that opens them.
  transit: 'Transit', journey: 'Journey', step: 'Step', of: 'of', fromHere: 'From here',
  // The verbs of a step and of a row.
  walk: 'Walk', change: 'Change', ride: 'Ride', wait: 'Wait',
  // The vehicles, by mode. A mode the service does not name has no word: the verb stands alone.
  subway: 'Subway', train: 'Train', bus: 'Bus', tram: 'Tram', ferry: 'Ferry', other: '',
  // Labels.
  from: 'From', lastPosition: 'Last position', ago: 'ago', stopBefore: 'Stop before',
  leave: 'Leave', leaves: 'Leaves', arrive: 'Arrive', arrives: 'Arrives', rides: 'Rides', board: 'Board', toward: 'Toward', alight: 'Alight',
  before: 'Before', to: 'To', at: 'At', then: 'Then', from: 'From', plan: 'Plan', sends: 'Sends', away: 'Away', times: 'Times', source: 'Source',
  // Fixed values.
  sendsValue: 'Position and stop', toValue: 'Trippy, then Google or Transitous', timetable: 'Timetable', now: 'Now', in: 'In',
  google: 'Google', transitous: 'Transitous', metro: 'Metro', noChange: 'No change', oneChange: '1 change', changes: 'changes', firstStep: 'First step', lastStep: 'Last step',
  // Units.
  min: 'min', h: 'h', stop: 'stop', stops: 'stops',
});
const W = TRANSIT_WORDS;

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const whole = (value, low, high) => (Number.isInteger(value) && value >= low && value <= high ? value : null);
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const clockOf = (value) => (typeof value === 'string' && CLOCK.test(value) ? value : null);
// A plain line of text within its cap, white space closed up; null for anything else. '' is a text.
function textOf(value, max = TRANSIT_LIMITS.text) {
  if (typeof value !== 'string' || [...value].length > max || /[\u0000-\u0008\u000b-\u001f\u007f]/.test(value)) return null;
  return plainDashes(value).replace(/\s+/g, ' ').trim();
}
const none = (...values) => values.some((value) => value === null);

function placeOf(value) {
  if (!isObject(value)) return null;
  const place = { name: textOf(value.name), local: textOf(value.local), code: textOf(value.code) };
  return none(place.name, place.local, place.code) || !place.name ? null : place;
}

function walkOf(step) {
  const walk = { kind: step.kind, metres: whole(step.metres, 0, TRANSIT_LIMITS.metres), minutes: whole(step.minutes, 0, TRANSIT_LIMITS.minutes), to: textOf(step.to) };
  return none(walk.metres, walk.minutes, walk.to) ? null : walk;
}

function rideOf(step) {
  const ride = {
    kind: 'ride', mode: TRANSIT_MODES.includes(step.mode) ? step.mode : null, line: textOf(step.line, TRANSIT_LIMITS.line), lineName: textOf(step.lineName),
    board: placeOf(step.board), alight: placeOf(step.alight), toward: textOf(step.toward), stops: whole(step.stops, 1, TRANSIT_LIMITS.stops),
    minutes: whole(step.minutes, 0, TRANSIT_LIMITS.minutes), leaves: clockOf(step.leaves), arrives: clockOf(step.arrives), before: textOf(step.before),
  };
  return Object.values(ride).some((value) => value === null) ? null : ride;
}

const stepOf = (step) => (!isObject(step) ? null : step.kind === 'ride' ? rideOf(step) : step.kind === 'walk' || step.kind === 'change' ? walkOf(step) : null);

/**
 * A journey as the function sends it, checked field by field; null for anything that is not one.
 * @param {unknown} wire  the `transit` of an answer
 * @returns {{ source: 'google'|'transitous'|'metro', minutes: number, leave: string, arrive: string, wait: number, steps: object[] }|null}
 *   a copy that holds the agreed fields alone; the steps are those of the contract (walk, change, ride)
 */
export function readTransit(wire) {
  if (!isObject(wire) || !Array.isArray(wire.steps) || wire.steps.length < 1 || wire.steps.length > TRANSIT_LIMITS.steps) return null;
  const steps = wire.steps.map(stepOf);
  const journey = {
    source: TRANSIT_SOURCES.includes(wire.source) ? wire.source : null, minutes: whole(wire.minutes, 1, TRANSIT_LIMITS.minutes),
    leave: clockOf(wire.leave), arrive: clockOf(wire.arrive), wait: whole(wire.wait, 0, TRANSIT_LIMITS.minutes),
  };
  return none(...Object.values(journey), ...steps) ? null : { ...journey, steps };
}

/**
 * The answer of the route function to a body of version 3, read on its own terms; null for anything
 * that is not one. The envelope is that of a route (hud-route.js).
 * @param {unknown} body  the parsed JSON
 * @returns {{ kind: 'transit', transit: object } | { kind: 'unlinked' } | { kind: 'refused', reason: 'none'|'busy'|'service'|'setup'|'far', again?: number, limit?: string } | null}
 */
export function readTransitAnswer(body) {
  if (!isObject(body) || body.v !== 1 || typeof body.linked !== 'boolean') return null;
  if (body.linked === false) return { kind: 'unlinked' };
  if (body.ok === false) return REASONS.includes(body.reason) ? { kind: 'refused', reason: body.reason, ...againOf(body) } : null;
  const transit = body.ok === true ? readTransit(body.transit) : null;
  return transit ? { kind: 'transit', transit } : null;
}

const minutesOf = (clock) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
const clockAt = (minutes) => `${String(Math.floor((((minutes % DAY) + DAY) % DAY) / 60)).padStart(2, '0')}:${String((((minutes % DAY) + DAY) % DAY) % 60).padStart(2, '0')}`;
// The minutes from one clock time to a later one, over midnight too; null for a span of twelve
// hours or more (the later time is then the earlier one: a slip of the answer).
function span(from, to) {
  const minutes = (((to - from) % DAY) + DAY) % DAY;
  return minutes < DAY / 2 ? minutes : null;
}

/** "5 min", "1 h 5 min" from an hour on, "1 h" for a whole one. Zero is "0 min". */
export function transitTime(minutes) {
  if (!Number.isInteger(minutes) || minutes < 0) return '';
  if (minutes < 60) return `${minutes} ${W.min}`;
  return minutes % 60 ? `${Math.floor(minutes / 60)} ${W.h} ${minutes % 60} ${W.min}` : `${Math.floor(minutes / 60)} ${W.h}`;
}

/**
 * The same time in its short form, for a column too narrow for the long one: "1:05 h" from an hour
 * on, as the total of the Journey page reads; under an hour it is transitTime.
 */
export function transitShort(minutes) {
  if (!Number.isInteger(minutes) || minutes < 60) return transitTime(minutes);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')} ${W.h}`;
}

// Whether every letter of a name can be drawn in the glasses font.
const drawable = (words, hasGlyph) => { try { return [...words].every((char) => char === ' ' || hasGlyph(char.codePointAt(0)) === true); } catch { return false; } };

/**
 * The name of a boarding or alighting stop: the Latin name, the local one beside it when the
 * answer carries one the font can draw whole ("Odori 大通"), and with `code` its station code
 * three spaces on ("Tampines   DT32").
 * @param {{ name: string, local: string, code: string }} place
 * @param {(codePoint: number) => boolean} hasGlyph
 * @param {{ code?: boolean }} [given]
 */
export function stopName(place, hasGlyph, { code = true } = {}) {
  const local = place.local && place.local !== place.name && drawable(place.local, hasGlyph) ? place.local : '';
  return [[place.name, local].filter(Boolean).join(' '), code ? place.code : ''].filter(Boolean).join(GAP);
}

const JOINERS = new Set(['a', 'an', 'and', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'the', 'to', 'with']);
/**
 * The name of a line that has no code, short enough to stand where a code would: its first whole
 * words within 16 characters ("Airport Express"; "Hosp. Sta. Maria" of "Hosp. Sta. Maria - Caselas"),
 * with no joining word or sign left hanging. '' for a ride that has a code, and for one with no name.
 * A first word longer than that is kept whole: the page fits it.
 */
export function rideName(ride) {
  if (ride.line || !ride.lineName) return '';
  const all = ride.lineName.split(' ');
  const count = all.findIndex((unused, i) => [...all.slice(0, i + 1).join(' ')].length > TRANSIT_LIMITS.name);
  const kept = count < 0 ? all : all.slice(0, Math.max(1, count));
  const whole = (list) => (list.length > 1 && (JOINERS.has(list.at(-1).toLowerCase()) || !/[\p{L}\p{N}]/u.test(list.at(-1))) ? whole(list.slice(0, -1)) : list);
  return whole(kept).join(' ').replace(/[,;:&]+$/, '');
}

/**
 * The words of a ride: its vehicle and its line ("Bus 27", "Subway N"), the name of the line where
 * it has no code ("Bus Airport Express"), the verb alone without any of them.
 */
export const rideWords = (ride) => [W[ride.mode], ride.line || rideName(ride)].filter(Boolean).join(' ') || W.ride;

// When each step starts, as clock minutes: a ride by its timetable, a walk when the step before
// it ends (the first one when the journey leaves).
function startsOf(journey) {
  return journey.steps.reduce((starts, step, i) => {
    const before = journey.steps[i - 1];
    const free = i === 0 ? minutesOf(journey.leave) : before.kind === 'ride' ? minutesOf(before.arrives) : starts[i - 1] + before.minutes;
    return [...starts, step.kind === 'ride' ? minutesOf(step.leaves) : free];
  }, []);
}

// How long a ride takes: from the minute it leaves to the minute it arrives, the rule the function
// counts its `minutes` by, so the figure agrees with the two times on the page whatever the answer
// says. Its own minutes only when the two times are a slip.
const rideMinutes = (ride) => span(minutesOf(ride.leaves), minutesOf(ride.arrives)) ?? ride.minutes;

const row = (kind, step, minutes, to, more = {}) => ({ kind, step, mode: '', line: '', name: '', words: W[kind], minutes, to, ...more });

// Where a walk or a change ends: the stop the next ride is boarded at, named as that ride names it
// (with its local name) when it is that stop; else what the step says, '' for the last walk.
function endOf(journey, i, hasGlyph) {
  const [step, next] = [journey.steps[i], journey.steps[i + 1]];
  return next?.kind === 'ride' && next.board.name === step.to ? stopName(next.board, hasGlyph, { code: false }) : step.to;
}

// The rows the steps give, before the minutes left over are placed.
function stepRows(journey, hasGlyph, place) {
  const last = journey.steps.length - 1;
  return journey.steps.reduce(({ rows, at }, step, i) => {
    if (step.kind !== 'ride') return { rows: [...rows, row(step.kind, i, step.minutes, endOf(journey, i, hasGlyph) || (i === last ? place : ''))], at: at + step.minutes };
    const wait = span(at, minutesOf(step.leaves));
    const ride = row('ride', i, rideMinutes(step), stopName(step.alight, hasGlyph, { code: false }), { mode: step.mode, line: step.line, name: rideName(step), words: rideWords(step) });
    return { rows: [...rows, ...(wait ? [row('wait', null, wait, stopName(step.board, hasGlyph, { code: false }))] : []), ride], at: minutesOf(step.leaves) + ride.minutes };
  }, { rows: [], at: minutesOf(journey.leave) }).rows;
}

const sumOf = (rows) => rows.reduce((total, entry) => total + entry.minutes, 0);
// The minutes of the journey its steps do not account for (see the top of this file); 0 for none.
const leftOver = (journey) => Math.max(0, journey.minutes - sumOf(stepRows(journey, () => false, '')));

/**
 * The rows of the Journey page: every step, and before a ride the wait at its stop when there is
 * one. `adds` says whether they add up to the minutes of the journey.
 * Minutes left over at the end are never a wait (the wearer has arrived): a last walk is longer by
 * them, and a journey that ends on a ride has one more row for them, the Walk from where the ride
 * is left to the place itself (the walk of a few steps the function folded into the total).
 * ponytail: when its walks are longer than its timetable leaves room for, the rows say more than
 * the total by those minutes and `adds` is false. The total is the timetable's.
 * @param {object} journey  from readTransit
 * @param {(codePoint: number) => boolean} hasGlyph
 * @param {string} [place]  the title of the stop the journey leads to: where its last walk ends
 * @returns {{ rows: Array<{ kind: 'walk'|'change'|'ride'|'wait', step: number|null, mode: string, line: string, name: string, words: string, minutes: number, to: string }>, adds: boolean }}
 *   step: the number of the step a row stands for, null for a wait and for the walk that was folded;
 *   name: of a ride whose line has no code, its line by name; to: where the row ends (a wait: where it is waited)
 */
export function journeyRows(journey, hasGlyph, place = '') {
  const rows = stepRows(journey, hasGlyph, place);
  const over = journey.minutes - sumOf(rows);
  if (over <= 0) return { rows, adds: over === 0 };
  const end = rows.at(-1);
  if (end.kind === 'ride') return { rows: [...rows, row('walk', null, over, place)], adds: true };
  return { rows: [...rows.slice(0, -1), { ...end, minutes: end.minutes + over }], adds: true };
}

// "In 4 min" until the journey leaves, "Now" in its minute, '' once it has left.
const leaveIn = (minutes) => (minutes > 0 ? `${W.in} ${transitTime(minutes)}` : minutes === 0 ? W.now : '');

/**
 * What the Journey page says.
 * @param {object} journey  from readTransit
 * @param {{ hasGlyph: (codePoint: number) => boolean, since?: number, place?: string }} given
 *   since: the whole minutes since the answer came, so the wait until it leaves counts down;
 *   place: the title of the stop the journey leads to (where its last walk ends)
 * @returns {{ total: string, unit: string, facts: Array<{ label: string, value: string }>, rows: object[], adds: boolean, pages: number, source: string }}
 *   total and unit: the whole journey large ("36" and "min"; from 100 minutes on "1:45" and "h");
 *   facts: Leave (the time and the wait until then), Arrive, Rides (how many and the changes);
 *   rows: journeyRows, each with `time` ("5 min", "1 h 5 min") and `short` (the same, "1:05 h"
 *   from an hour on, for a column the long form does not fit); pages: of four rows
 */
export function journeyView(journey, { hasGlyph, since = 0, place = '', from = null }) {
  // Where the journey starts when not where the phone is now: in place of the count of rides, which the rows show.
  const start = from?.kind === 'last' ? [W.lastPosition, `${transitTime(Math.max(0, from.ago))} ${W.ago}`].join(GAP) : from?.kind === 'prior' ? from.name || W.stopBefore : '';
  const { rows, adds } = journeyRows(journey, hasGlyph, place);
  const rides = journey.steps.filter((step) => step.kind === 'ride').length;
  const changes = Math.max(0, rides - 1);
  const long = journey.minutes >= 100;
  return {
    total: long ? `${Math.floor(journey.minutes / 60)}:${String(journey.minutes % 60).padStart(2, '0')}` : String(journey.minutes), unit: long ? W.h : W.min,
    facts: [
      { label: W.leave, value: [journey.leave, leaveIn(journey.wait - Math.max(0, since))].filter(Boolean).join(GAP) },
      { label: W.arrive, value: journey.arrive },
      start ? { label: W.from, value: start } : { label: W.rides, value: [String(rides), changes === 0 ? W.noChange : changes === 1 ? W.oneChange : `${changes} ${W.changes}`].join(GAP) },
    ],
    rows: rows.map((entry) => ({ ...entry, time: transitTime(entry.minutes), short: transitShort(entry.minutes) })), adds,
    pages: Math.max(1, Math.ceil(rows.length / TRANSIT_LIMITS.rows)), source: W[journey.source],
  };
}

// The ride a walk or a change leads to: its words and when it leaves ("Bus 27   Leaves 15:22").
const thenOf = (ride) => (ride?.kind === 'ride' ? [rideWords(ride), `${W.leaves} ${ride.leaves}`].join(GAP) : '');
const stopsOf = (count) => `${count} ${count === 1 ? W.stop : W.stops}`;
const rowsOf = (pairs) => pairs.map(([label, value]) => ({ label, value })).filter((row) => row.value);

// The facts of the line of a step, in the long form of its time and in the short one.
const lineOf = (lead, minutes, rest = []) => ({
  line: [lead, transitTime(minutes), ...rest].filter(Boolean).join(GAP), tight: [lead, transitShort(minutes), ...rest].filter(Boolean).join(GAP),
  // The same with the label of its first fact left off ("07:25   17 min   13 stops"), for a line two digits too wide.
  bare: [lead.startsWith(`${W.leaves} `) ? lead.slice(W.leaves.length + 1) : lead, transitShort(minutes), ...rest].filter(Boolean).join(GAP),
});

function walkView(journey, i, starts, hasGlyph, place) {
  const step = journey.steps[i];
  const next = journey.steps[i + 1];
  const before = journey.steps[i - 1];
  const leave = clockAt(starts[i]);
  if (step.kind === 'change') {
    const at = before?.kind === 'ride' ? stopName(before.alight, hasGlyph) : '';
    const to = next?.kind === 'ride' ? stopName(next.board, hasGlyph) : step.to;
    return {
      verb: W.change, badge: next?.kind === 'ride' ? badgeOf(next) : { label: '', code: '', words: '' },
      ...lineOf(`${W.leave} ${leave}`, step.minutes, [step.metres > 0 ? routeDistance(step.metres) : '']),
      rows: rowsOf([[W.at, at], [W.to, to === at ? '' : to], [W.board, thenOf(next)], [W.toward, next?.kind === 'ride' ? next.toward : '']]),
    };
  }
  // A walk to a stop names it with its code when the ride after it is boarded there; the last walk
  // ends at the place itself, takes the minutes left over, and arrives when the journey does.
  const to = next?.kind === 'ride' && next.board.name === step.to ? stopName(next.board, hasGlyph) : step.to || (next ? '' : place);
  return {
    verb: W.walk, badge: { label: '', code: '', words: routeDistance(step.metres) },
    ...lineOf(`${W.leave} ${leave}`, pieceMinutes(journey, i)),
    rows: rowsOf([[W.to, to], [W.then, thenOf(next)], [W.arrive, next ? '' : journey.arrive]]),
  };
}

// How long a step takes on its page and on the strip: a ride by its timetable, the last walk with
// the minutes left over (as its row of the Journey page).
const pieceMinutes = (journey, i) => {
  const step = journey.steps[i];
  if (step.kind === 'ride') return rideMinutes(step);
  return step.minutes + (step.kind === 'walk' && i === journey.steps.length - 1 ? leftOver(journey) : 0);
};

// What stands beside the verb of a ride: the vehicle small over the line code in a box; a ride
// with no line code has the name of its line there under the vehicle, and with no name either its
// vehicle in words alone.
function badgeOf(ride) {
  if (ride.line) return { label: W[ride.mode], code: ride.line, words: '' };
  const name = rideName(ride);
  return name ? { label: W[ride.mode], code: '', words: name } : { label: '', code: '', words: W[ride.mode] };
}

function rideView(step, hasGlyph) {
  return {
    verb: W.ride, badge: badgeOf(step),
    ...lineOf(`${W.leaves} ${step.leaves}`, rideMinutes(step), [stopsOf(step.stops)]),
    // The stop before the one to get off at is named only when there is one to pass; a ride with
    // none to name says when it arrives in that row (a time beside a station code would be two
    // bare numbers side by side).
    rows: rowsOf([[W.board, stopName(step.board, hasGlyph)], [W.toward, step.toward], [W.alight, stopName(step.alight, hasGlyph)], step.stops > 1 && step.before ? [W.before, step.before] : [W.arrives, step.arrives]]),
  };
}

/**
 * What the page of one step says.
 * @param {object} journey  from readTransit
 * @param {number} index    the step, counted from 0; held to the steps there are
 * @param {{ hasGlyph: (codePoint: number) => boolean, place?: string }} given
 *   place: the title of the stop the journey leads to (where its last walk ends)
 * @returns {{ n: number, of: number, kind: string, verb: string, badge: { label: string, code: string, words: string },
 *   line: string, tight: string, rows: Array<{ label: string, value: string }>, strip: { pieces: Array<{ kind: string, minutes: number, here: boolean }>, leave: string, arrive: string }, end: string }}
 *   badge: beside the verb, a line code to box under its vehicle word (`label`, `code`) or plain
 *   words (a distance, a vehicle, the name of a line under its vehicle word); line: the timetable
 *   facts of the step, labelled, three spaces between two; tight: the same with its time in the
 *   short form ("1:05 h"), for a line the long one does not fit; rows: four
 *   labelled facts at most; strip: the whole journey piece by piece, the step in hand marked;
 *   end: First step or Last step, '' between
 */
export function stepView(journey, index, { hasGlyph, place = '' }) {
  const at = Math.min(Math.max(Number.isInteger(index) ? index : 0, 0), journey.steps.length - 1);
  const step = journey.steps[at];
  const made = step.kind === 'ride' ? rideView(step, hasGlyph) : walkView(journey, at, startsOf(journey), hasGlyph, place);
  return {
    n: at + 1, of: journey.steps.length, kind: step.kind, ...made, rows: made.rows.slice(0, TRANSIT_LIMITS.rows),
    strip: {
      pieces: journey.steps.map((entry, i) => ({ kind: entry.kind, minutes: pieceMinutes(journey, i), here: i === at })),
      leave: journey.leave, arrive: journey.arrive,
    },
    end: journey.steps.length < 2 ? '' : at === 0 ? W.firstStep : at === journey.steps.length - 1 ? W.lastStep : '',
  };
}

/**
 * The plan's own way to the stop, as facts for a page that has no journey to show: Plan (the
 * vehicle, its line and how long), From and To. [] without a way.
 * @param {object|null|undefined} option  one of stopOptions (hud-options.js)
 * @returns {Array<{ label: string, value: string }>}
 */
export function planRows(option) {
  if (!isObject(option)) return [];
  return rowsOf([[W.plan, [[option.word, option.line].filter(Boolean).join(' '), option.duration].filter(Boolean).join(GAP)], [W.from, option.from], [W.to, option.to]]);
}

/** The state words of the transit page are those of a route: one word for one state everywhere. */
export const TRANSIT_STATES = Object.freeze({
  ready: ROUTE_WORDS.ready, asking: ROUTE_WORDS.asking, here: ROUTE_WORDS.here, far: ROUTE_WORDS.far, 'no-position': ROUTE_WORDS.noPosition, weak: ROUTE_WORDS.weak,
  offline: ROUTE_WORDS.offline, none: ROUTE_WORDS.none, busy: ROUTE_WORDS.busy, setup: ROUTE_WORDS.setup, failed: ROUTE_WORDS.failed,
});
