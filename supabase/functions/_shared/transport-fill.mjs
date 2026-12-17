// Planned ways to the stops of a trip that has none (an imported plan, the first stop of a day):
// which stops need them, where the traveller is before each, the prompt, and the cleaning of the
// model's answer. Pure, plain .mjs (Deno and Node): no clock, no network, nothing given is changed.
// The function (fill-transport/index.ts) loads the rows, calls the model and writes.
// Rules held here:
//   Only a stop whose transport_options is empty is ever named to the model or written, but for a
//   `firsts` call: that one plans the first stop of each day again from the stay, over what it held.
//   A flight is never named or written: the way to the airport is the stop before it.
//   A mode is the plain word of a vehicle from MODES, never the name of a line: the answer's
//   schema says so, and the cleaner reads any other mode from the label (transport-kind.mjs).
//   A walk is kept only when it leads to a real place: never on a stop that is itself a journey,
//   never on a stop that stores no place, never to a gate, a desk, a lobby or a room.
//   The start of a stop is the stop before it that day, else the stay of the night before. With
//   no stay: home at city level for every day of a trip in the traveller's own city; on any other
//   trip home only for the very first stop (told to answer only a ride to the departure), and a
//   later day is skipped, never planned from where the evening before ended. No start: skipped.
//   The model's answer is untrusted text: short, plain, capped, at most three ways a stop.
//   A stop the model answered with no usable way is counted (noneOf), so a run that rightly
//   fills nothing is not read as a failure.
import { optionKind, modeWord, isJourneyStop, isFlightStop } from './transport-kind.mjs';

export const BATCH = Object.freeze({ size: 20, max: 26 });
export const OPTION_CAPS = Object.freeze({ mode: 16, label: 120, duration: 16, cost: 16 });
/** The words a mode may be: the vehicle, in the words the glasses and the route function know. */
export const MODES = Object.freeze(['walk', 'bus', 'tram', 'train', 'subway', 'metro', 'mrt', 'lrt', 'monorail', 'ferry', 'cable car', 'taxi', 'grab', 'uber', 'didi', 'gojek', 'bolt', 'car']);
const OPTION_MAX = 3;
const WALK_MAX_MIN = 25;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const listOf = (value) => (Array.isArray(value) ? value : []);
/** Untrusted value to one line of at most `max` characters, for a prompt. */
export const clip = (value, max) => (value === null || value === undefined || typeof value === 'object' ? '' : String(value).replace(/\s+/g, ' ').trim().slice(0, max));
const isoDay = (value) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : '');
const dayBefore = (iso) => (iso ? new Date(Date.parse(`${iso}T00:00:00Z`) - 86400000).toISOString().slice(0, 10) : '');
const coord = (value, max) => (value === null || value === '' || !Number.isFinite(Number(value)) || Math.abs(Number(value)) > max ? null : Math.round(Number(value) * 1e4) / 1e4);
const pointOf = (lat, lng) => (coord(lat, 90) === null || coord(lng, 180) === null || (coord(lat, 90) === 0 && coord(lng, 180) === 0) ? {} : { lat: coord(lat, 90), lng: coord(lng, 180) });

export const AFTER_MAX = 2000;

/**
 * { ok, tripId, after } for a body of { tripId: uuid, after?: 0 to AFTER_MAX }, else { ok: false }.
 * after: the position (in flatStops order) of the last stop an earlier call asked for; -1 when absent.
 */
export function parseRequest(body) {
  if (!isObject(body) || typeof body.tripId !== 'string' || !UUID.test(body.tripId)) return { ok: false };
  // firsts: plan the first stop of each day again from the stay (see firstsOf). Only `true` asks for it.
  if (body.firsts !== undefined && body.firsts !== true) return { ok: false };
  const mode = body.firsts === true ? { firsts: true } : {};
  if (body.after === undefined || body.after === null) return { ok: true, tripId: body.tripId, after: -1, ...mode };
  return Number.isInteger(body.after) && body.after >= 0 && body.after <= AFTER_MAX ? { ok: true, tripId: body.tripId, after: body.after, ...mode } : { ok: false };
}

/**
 * Every stop of the trip in the order it is travelled: by day number, then sort order.
 * @param {object[]} days  itinerary_days rows, each with activities
 * @returns {Array<{ stop: object, day: number, date: string }>}
 */
export function flatStops(days) {
  return listOf(days).filter(isObject).slice().sort((a, b) => (Number(a.day_number) || 0) - (Number(b.day_number) || 0))
    .flatMap((day) => listOf(day.activities).filter(isObject).slice().sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0))
      .map((stop) => ({ stop, day: Number(day.day_number) || 0, date: isoDay(day.date) })));
}

// Empty means null or []: any other value (a string, an object) is something stored, and is left alone.
const isEmpty = (stop) => stop.transport_options === null || stop.transport_options === undefined || (Array.isArray(stop.transport_options) && stop.transport_options.length === 0);

/** The positions in `flat` of the stops that have no planned way. Never a flight. */
export const needsOf = (flat) => flat.flatMap((entry, i) => (isEmpty(entry.stop) && !isFlightStop(entry.stop) ? [i] : []));

/**
 * The next stops in need past position `after`: BATCH.size of them, on to the end of that day,
 * BATCH.max at most. The cursor keeps every call moving forward, so a stop the model leaves
 * without a way is not asked again in the same run.
 */
export function batchOf(flat, needs, after = -1) {
  const ahead = needs.filter((i) => i > after);
  const first = ahead.slice(0, BATCH.size);
  const last = flat[first.at(-1)]?.day;
  const rest = ahead.slice(BATCH.size, BATCH.max);
  const until = rest.findIndex((i) => flat[i].day !== last);
  return [...first, ...(until < 0 ? rest : rest.slice(0, until))];
}

// A stop that is a journey the traveller makes (isJourneyStop of transport-kind.mjs, the reading the
// glasses share): a flight, or a stop filed as transport whose title names a vehicle and where to or
// from, in words or with an arrow or a dash ("Airport bus back to North Station", "JR North > South").
// A train leg of the Trains tab (js/lib/trains.js) is always such a title. An errand filed under
// transport ("Store a case at the desk", "Land at Terminal 1") is a place like any other.
export const isJourney = isJourneyStop;
// Whether a stop stores where it is: coordinates or an address. A title alone is no place.
const hasPlace = (stop) => pointOf(stop.latitude, stop.longitude).lat !== undefined || Boolean(clip(stop.venue_address, 120));

// After a journey (a flight, a train, a taxi) the traveller stands where it arrives, which the row does
// not say: only its title is given, never the place it was boarded.
const afterOf = (stop) => (isJourney(stop) ? { kind: 'ride', name: `where the journey "${clip(stop.title, 80)}" ends` } : placeOf(stop));
const placeOf = (stop) => ({ kind: 'stop', name: clip(stop.venue_name, 80) || clip(stop.title, 80), address: clip(stop.venue_address, 120), ...pointOf(stop.latitude, stop.longitude) });

/**
 * What Trippy knows of home, at city level: the departure city of the plan, else the home city of
 * the profile. '' when neither is known. Never an address.
 */
export function homeOf(wizardState, profile) {
  const state = isObject(wizardState) ? wizardState : {};
  const city = clip(state.departureCity, 80) || clip(state.profile?.homeCity, 80) || clip(profile?.home_city, 80);
  if (!city) return '';
  const country = clip(profile?.home_country, 60);
  return country && !city.toLowerCase().includes(country.toLowerCase()) ? `${city}, ${country}` : city;
}

/**
 * Where the traveller is before the stop at `index`.
 * @param {number} index  a position in `flat`
 * @param {ReturnType<typeof flatStops>} flat
 * @param {object[]} stays  extras.accommodation
 * @param {string} home  homeOf(): a city, or ''
 * @returns {{ kind: 'stop'|'stay'|'home'|'ride', name: string, address?: string, lat?: number, lng?: number }|null}
 */
export function originOf(index, flat, stays, home, { dayOf = false, homeTrip = false } = {}) {
  const here = flat[index];
  if (!here) return null;
  const before = flat[index - 1];
  if (before && before.day === here.day) return afterOf(before.stop);
  const stay = stayFor(here.date, stays, dayOf && startsTrip(here, flat));
  // "Home" saved as the stay with no place of its own is the home city, which the prompt has a rule for.
  if (stay && home && /^home$/i.test(clip(stay.name, 80).trim()) && !clip(stay.address, 120) && !clip(stay.area, 60) && !clip(stay.city, 60)) return { kind: 'home', name: `home in ${home}` };
  if (stay) return { kind: 'stay', name: clip(stay.name, 80), address: clip(stay.address, 120) || [stay.area, stay.city].map((part) => clip(part, 60)).filter(Boolean).join(', '), ...pointOf(stay.lat, stay.lng) };
  // No stay holds the night. A trip in the traveller's own city starts every day from home. On
  // any other trip a later day has no known start (where the evening before ended is not where
  // the traveller slept): it is skipped until a stay is named, and the app asks for one. The very
  // first stop may be the ride from home to the departure: `away` has the prompt say so.
  // A night spent on the way (a sleeper train, a late flight): the morning starts where it arrives.
  if (before && isJourney(before.stop)) return afterOf(before.stop);
  if (!home || (before && !homeTrip)) return null;
  return { kind: 'home', name: `home in ${home}`, ...(homeTrip ? {} : { away: true }) };
}

/**
 * Whether the trip is in the traveller's own city: the wizard's mark, else one destination that
 * carries the name of the home city (homeOf).
 * @param {object} wizardState
 * @param {string} home  homeOf(): "City" or "City, Country", or ''
 */
export function isHomeTrip(wizardState, home) {
  const state = isObject(wizardState) ? wizardState : {};
  if (state.isHomeCityTrip === true) return true;
  const city = clip(home, 80).split(',')[0].trim().toLowerCase();
  return Boolean(city) && state.multiCity !== true && clip(state.destination?.name, 80).trim().toLowerCase() === city;
}

// The app's reading of a booked stay (js/lib/trip-extras.js isBookedStay).
const isBooked = (stay) => Boolean(stay.booked || clip(stay.bookingRef, 40) || /^\s*pre-?\s*booked\s*$|^\s*booked\s*$/i.test(clip(stay.badge, 40)));
// The stay with a name and dates that holds the night `night` (checked in by then, not yet out):
// a booked one before one that only carries dates.
function stayOfNight(night, stays) {
  if (!night) return null;
  const held = listOf(stays).filter(isObject).filter((entry) => clip(entry.name, 80) && isoDay(entry.checkIn) && isoDay(entry.checkIn) <= night && night < isoDay(entry.checkOut));
  return held.find(isBooked) || held[0] || null;
}
// Whether the stop is of the first day of the trip, and no journey itself: the one day that may
// start from the stay it checks into (see stayFor).
const startsTrip = (entry, flat) => entry.day === flat[0]?.day && !isJourney(entry.stop);

/**
 * The stay a day starts from: the one of the night before; with `dayOf`, else the one of the night
 * of that day itself. The callers pass `dayOf` for one day only: the first day of a trip that has
 * no journey to arrive by. A stay with no dates is never one. js/lib/trip-extras.js stayForDay is the same rule for the app.
 */
export const stayFor = (date, stays, dayOf = false) => stayOfNight(dayBefore(isoDay(date)), stays) || (dayOf ? stayOfNight(isoDay(date), stays) : null);

/**
 * The positions in `flat` of the first stop of each day that has a stay to start from. Never a
 * flight. These are the stops a `firsts` call plans again, whatever way they hold.
 */
export const firstsOf = (flat, stays, dayOf = false) => flat.flatMap((entry, i) => (
  flat[i - 1]?.day !== entry.day && !isFlightStop(entry.stop) && stayFor(entry.date, stays, dayOf && startsTrip(entry, flat)) ? [i] : []));

/**
 * `flat` with the stored way of the stops at `positions` blanked, so a prompt that plans them
 * again is not led by the way they held. The other entries are the same objects; nothing given changes.
 */
export function forgetWays(flat, positions) {
  const again = new Set(positions);
  return flat.map((entry, i) => (again.has(i)
    ? { ...entry, stop: { ...entry.stop, getting_there: '', transport_mode: '', transport_duration: '', transport_cost: '' } } : entry));
}

/** The schema of the answer, in the shape the generator's schemas take. */
export const SCHEMA = Object.freeze({
  type: 'object',
  properties: {
    stops: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          i: { type: 'integer' },
          recommended: { type: 'string', enum: ['walk', 'public', 'private'] },
          options: {
            type: 'array',
            items: {
              type: 'object',
              properties: { mode: { type: 'string', enum: [...MODES] }, label: { type: 'string' }, duration: { type: 'string' }, cost: { type: 'string' } },
              required: ['mode', 'label', 'duration', 'cost'],
            },
          },
        },
        required: ['i', 'recommended', 'options'],
      },
    },
  },
  required: ['stops'],
});

export const SYSTEM_PROMPT = 'You are a travel planner who knows local transport: lines, stations, ride apps and typical fares. Answer with JSON only. Facts only: never invent a line, a station or an address.';

const spot = (place) => [place.name, place.address, place.lat !== undefined ? `(${place.lat}, ${place.lng})` : ''].filter(Boolean).join(', ');

/**
 * The prompt for one batch. Booking references, notes and tips are never part of it.
 * @param {{ flat: ReturnType<typeof flatStops>, batch: number[], stays: object[], home: string, destination: string, currency: string, elders: boolean }} given
 * @returns {{ prompt: string, asked: number[], skipped: number[] }}  asked: the positions the prompt
 *   names (the answer's `i`); skipped: positions with no known start, which are not asked for
 */
export function buildPrompt({ flat, batch, stays, home, destination, currency, elders, dayOf = false, homeTrip = false }) {
  const asked = [];
  const skipped = [];
  const lines = batch.flatMap((i) => {
    const origin = originOf(i, flat, stays, home, { dayOf, homeTrip });
    if (!origin) { skipped.push(i); return []; }
    asked.push(i);
    const { stop, date } = flat[i];
    const own = clip(stop.transport_mode, 40);
    const said = clip(stop.getting_there, 200);
    return [[
      `i=${i}`, date ? `date ${date}` : '', clip(stop.start_time, 12) ? `at ${clip(stop.start_time, 12)}` : '',
      `stop "${clip(stop.title, 100)}"`, spot(placeOf(stop)) ? `place: ${spot(placeOf(stop))}` : '', `category ${clip(stop.category, 30) || 'none'}`,
      `FROM: ${spot(origin)}`,
      origin.away ? 'HOME IS NOT WHERE THIS TRIP GOES: give options only if this stop is how the traveller leaves home (the ride to the airport, station or port of departure, or the journey out of the home city itself). If the stop is at the destination (an arrival, a transfer there, a check-in), give no options ("options": [])' : '',
      isJourney(stop) ? 'THIS STOP IS THE JOURNEY: give the ways to make this journey from FROM to the place the stop names, never a walk; the mode the stop names is the recommended way' : '',
      !isJourney(stop) && !hasPlace(stop) ? 'NO PLACE KNOWN: no walk option; a public or private way only if the stop names a district or a venue you know, else no options' : '',
      own ? `planned mode: ${own}` : '', said ? `the plan says: ${said}` : '',
    ].filter(Boolean).join(' | ')];
  });
  const prompt = `TRIP: ${clip(destination, 120) || 'unknown destination'}. Prices in ${clip(currency, 8) || 'the local currency'}; for a journey that starts at home, in the currency of the home city.
For each stop below give "options": UP TO 3 realistic ways to get from FROM to the stop:
   a) "walk": walking (omit if the walk is longer than 25 min)
   b) "public": public transit (tram, metro, subway, mrt, bus, train, ferry) with route number or name and line name
   c) "private": ride-share or taxi (Uber globally, Grab for Southeast Asia, DiDi for Australia/China, Gojek for Indonesia, Bolt for Europe/Africa), with a fare range as cost
Each option needs: mode, label (human-readable), duration (e.g. "8 min"), cost (e.g. "A$5", "S$22-30", "Free").
"mode" is the VEHICLE and one of: ${MODES.join(', ')}. NEVER the name of a line, a route or an operator: a subway line is mode "subway" and its name goes in the label ("Subway Namboku Line from Odori to Susukino").
For transit use the format "MRT Downtown Line from Fort Canning to Stevens" or "Bus 96 from Bourke St to Flinders": ALWAYS "from [boarding] to [alighting]" with real station or stop names. For a ride use "Taxi from [pick-up] to [drop-off]" with FROM as the pick-up. For a walk use "Walk to [place]" with the real name of the stop's venue.
The boarding point is where the traveller gets on FIRST: a station or stop within a short walk of FROM, never one further along the route. For a journey of several legs write the first leg in that format and the rest after it ("Bus 18 from Park Gate to North Station, then Subway Red Line from North Station to Central"); when no stop is within a walk of FROM give no public option.
Write a station or stop as its operator writes it in English, and write the same station the same way every time ("Nakajima-Koen Station", never also "Nakajimakoen"). A bus or tram stop has its own name: use it, not the name of the station beside it, unless they are the same.
NEVER a walk to a gate, a desk, a counter, a lobby, a room, a platform or a terminal, and never a walk when the traveller is already in the building or the airport of the stop: give no options for such a stop ("options": []).
When FROM is a home city without an address, name the usual line or the nearest main station as boarding only if the stop is served by it, and give fare ranges that cover the city.
When FROM is where a journey ends, start where that journey arrives; give no options for the stop if that is not clear.
Set "recommended" to the kind (walk, public or private) a sensible traveller would take; when the plan already says a mode, that kind.${elders ? '\nTRAVELLING WITH ELDERS: prefer taxi, ride-share or a direct ride over any walk longer than 10 minutes.' : ''}
Answer for every i listed, with the same i. Nothing else.

STOPS:
${lines.join('\n')}`;
  return { prompt, asked, skipped };
}

// One short plain line: no control characters or angle brackets, no long dashes, dots or bullets.
function tidy(value, max) {
  if (typeof value !== 'string') return '';
  const plain = value.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/[\u2012-\u2015]/g, '-').replace(/\s*[\u00b7\u2022]\s*/g, ', ').replace(/\u2026/g, '').replace(/\s+/g, ' ').trim();
  return Array.from(plain).slice(0, max).join('').trim();
}

// The minutes a duration says ("1 h 10 min", "35 min"), or null.
function minutesOf(duration) {
  const hours = duration.match(/(\d+(?:\.\d+)?)\s*h/i);
  const mins = duration.match(/(\d+)\s*m/i);
  return hours || mins ? Math.round(Number(hours?.[1] ?? 0) * 60) + Number(mins?.[1] ?? 0) : null;
}

// A walk that leads to no place of its own: its whole target is a word for a kind of place ("Walk
// to restaurant", "Walk to departure gate"), or it ends inside a building ("Walk to Harbour Inn
// front desk"). A named place that ends in such a word stays ("Walk to North Ferry Terminal").
// ponytail: two small lists of words; extend them with what is seen.
const GENERIC_TARGET = /^(?:(?:the|your|my|hotel|departure|boarding|front|check-?in)\s+)*(?:gate|desk|reception|lobby|counter|room|platform|terminal|restaurant|venue|destination|stop|there)(?:\s+(?:[a-z]?\d{1,3}[a-z]?|[a-z]))?$/i;
const INSIDE = /\b(?:front\s+desk|reception\s+desk|lobby|(?:departure|boarding)\s+gate|gate\s+[a-z]?\d{1,3}[a-z]?|(?:hotel|your|my)\s+room)$/i;
export function leadsNowhere(label) {
  const target = label.replace(/^walk(?:\s+\d+\s*(?:m|km|min))?\s*(?:to\s+)?/i, '').replace(/[.\s]+$/, '');
  return /^walk\b/i.test(label) && (GENERIC_TARGET.test(target) || INSIDE.test(target));
}

/**
 * The model's answer, cleaned: for each asked stop that got at least one usable way, its options
 * (the recommended first). At most three ways, one of each kind but two public legs, no walk over
 * 25 minutes, every text capped. The mode of each way is the plain word of its vehicle: a mode that
 * is none (the name of a line) is read from the label, and a ride that names no vehicle is a taxi.
 * A walk is dropped on a stop that is itself a journey, on a stop that stores no place, and when
 * its label leads to no place of its own (a gate, a desk, a room).
 * @param {unknown} data   the parsed answer
 * @param {number[]} asked the positions the prompt named
 * @param {ReturnType<typeof flatStops>} [flat]  the stops, by position: what a walk is held against
 * @returns {Map<number, Array<{ mode: string, label: string, duration: string, cost: string }>>}
 */
export function cleanOptions(data, asked, flat = []) {
  const allowed = new Set(asked);
  const out = new Map();
  for (const entry of listOf(data?.stops).filter(isObject)) {
    if (!Number.isInteger(entry.i) || !allowed.has(entry.i) || out.has(entry.i)) continue;
    const stop = flat[entry.i]?.stop;
    const noWalk = isObject(stop) && (isJourney(stop) || !hasPlace(stop));
    const seen = { walk: 0, public: 0, private: 0 };
    const kindOf = (option) => optionKind(option.mode, option.label);
    const options = listOf(entry.options).filter(isObject).map((option) => Object.fromEntries(Object.entries(OPTION_CAPS).map(([key, max]) => [key, tidy(option[key], max)])))
      .filter((option) => option.mode || option.label)
      .map((option) => ({ ...option, mode: (modeWord(option.mode, option.label) || 'taxi').slice(0, OPTION_CAPS.mode) }))
      .filter((option) => {
        const kind = kindOf(option);
        if (kind === 'walk' && (noWalk || leadsNowhere(option.label) || (minutesOf(option.duration) ?? 0) > WALK_MAX_MIN)) return false;
        seen[kind] += 1;
        return seen[kind] <= (kind === 'public' ? 2 : 1);
      });
    const best = options.findIndex((option) => kindOf(option) === entry.recommended);
    const ordered = best > 0 ? [options[best], ...options.filter((unused, n) => n !== best)] : options;
    if (ordered.length) out.set(entry.i, ordered.slice(0, OPTION_MAX));
  }
  return out;
}

/**
 * How many of the asked stops the model answered and was rightly or wrongly left without a usable
 * way: an entry with that `i` in the answer, and nothing for it after cleaning. Such a stop was
 * planned and has no way (a desk, a room, the airport the traveller is already in); a stop the
 * answer does not name at all is not counted, since the model said nothing of it.
 * @param {unknown} data  the parsed answer
 * @param {number[]} asked
 * @param {Map<number, unknown>} cleaned  cleanOptions of the same answer
 * @returns {number}
 */
export function noneOf(data, asked, cleaned) {
  const allowed = new Set(asked);
  return new Set(listOf(data?.stops).filter(isObject).map((entry) => entry.i).filter((i) => Number.isInteger(i) && allowed.has(i) && !cleaned.has(i))).size;
}

const blank = (value) => value === null || value === undefined || value === '';

/**
 * What to write for one stop: the options, and the four one-way fields from the first option only
 * when the row holds none of them. `guard` names the columns that must still be empty.
 * @returns {{ patch: object, guard: string[] }}
 */
export function writeOf(stop, options, replace = false) {
  const scalars = ['getting_there', 'transport_mode', 'transport_duration', 'transport_cost'];
  const [first] = options;
  // A first stop planned again from the stay: the old way goes, in all five fields.
  if (replace) return { patch: { transport_options: options, getting_there: first.label, transport_mode: first.mode, transport_duration: first.duration, transport_cost: first.cost }, guard: [] };
  if (!scalars.every((key) => blank(stop[key]))) return { patch: { transport_options: options }, guard: [] };
  return {
    patch: { transport_options: options, getting_there: first.label, transport_mode: first.mode, transport_duration: first.duration, transport_cost: first.cost },
    guard: scalars,
  };
}
