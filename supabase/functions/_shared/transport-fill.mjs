// Planned ways to the stops of a trip that has none (an imported plan, the first stop of a day):
// which stops need them, where the traveller is before each, the prompt, and the cleaning of the
// model's answer. Pure, plain .mjs (Deno and Node): no clock, no network, nothing given is changed.
// The function (fill-transport/index.ts) loads the rows, calls the model and writes.
// Rules held here:
//   Only a stop whose transport_options is empty is ever named to the model or written.
//   The start of a stop is the stop before it that day, else the stay of the night before, else
//   the last stop of the day before, else home at city level. No start: the stop is skipped.
//   The model's answer is untrusted text: short, plain, capped, at most three ways a stop.
import { optionKind, isRideStop } from './transport-kind.mjs';

export const BATCH = Object.freeze({ size: 20, max: 26 });
export const OPTION_CAPS = Object.freeze({ mode: 16, label: 120, duration: 16, cost: 16 });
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
  if (body.after === undefined || body.after === null) return { ok: true, tripId: body.tripId, after: -1 };
  return Number.isInteger(body.after) && body.after >= 0 && body.after <= AFTER_MAX ? { ok: true, tripId: body.tripId, after: body.after } : { ok: false };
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

/** The positions in `flat` of the stops that have no planned way. */
export const needsOf = (flat) => flat.flatMap((entry, i) => (isEmpty(entry.stop) ? [i] : []));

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

// After a journey (a flight, a train, a taxi) the traveller stands where it arrives, which the row does
// not say: only its title is given, never the place it was boarded.
const afterOf = (stop) => (isRideStop(stop) ? { kind: 'ride', name: `where the journey "${clip(stop.title, 80)}" ends` } : placeOf(stop));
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
export function originOf(index, flat, stays, home) {
  const here = flat[index];
  if (!here) return null;
  const before = flat[index - 1];
  if (before && before.day === here.day) return afterOf(before.stop);
  const night = dayBefore(here.date);
  const stay = night ? listOf(stays).filter(isObject).find((entry) => clip(entry.name, 80) && isoDay(entry.checkIn) && isoDay(entry.checkIn) <= night && night < isoDay(entry.checkOut)) : null;
  if (stay) return { kind: 'stay', name: clip(stay.name, 80), address: clip(stay.address, 120) || [stay.area, stay.city].map((part) => clip(part, 60)).filter(Boolean).join(', '), ...pointOf(stay.lat, stay.lng) };
  if (before) return afterOf(before.stop);
  return home ? { kind: 'home', name: `home in ${home}` } : null;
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
              properties: { mode: { type: 'string' }, label: { type: 'string' }, duration: { type: 'string' }, cost: { type: 'string' } },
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
export function buildPrompt({ flat, batch, stays, home, destination, currency, elders }) {
  const asked = [];
  const skipped = [];
  const lines = batch.flatMap((i) => {
    const origin = originOf(i, flat, stays, home);
    if (!origin) { skipped.push(i); return []; }
    asked.push(i);
    const { stop, date } = flat[i];
    const own = clip(stop.transport_mode, 40);
    const said = clip(stop.getting_there, 200);
    return [[
      `i=${i}`, date ? `date ${date}` : '', clip(stop.start_time, 12) ? `at ${clip(stop.start_time, 12)}` : '',
      `stop "${clip(stop.title, 100)}"`, spot(placeOf(stop)) ? `place: ${spot(placeOf(stop))}` : '', `category ${clip(stop.category, 30) || 'none'}`,
      `FROM: ${spot(origin)}`,
      isRideStop(stop) ? 'THIS STOP IS THE JOURNEY: give the ways to make this journey from FROM to the place the stop names (for a flight, to the departure airport or terminal); the mode the stop names is the recommended way' : '',
      own ? `planned mode: ${own}` : '', said ? `the plan says: ${said}` : '',
    ].filter(Boolean).join(' | ')];
  });
  const prompt = `TRIP: ${clip(destination, 120) || 'unknown destination'}. Prices in ${clip(currency, 8) || 'the local currency'}; for a journey that starts at home, in the currency of the home city.
For each stop below give "options": UP TO 3 realistic ways to get from FROM to the stop:
   a) "walk": walking (omit if the walk is longer than 25 min)
   b) "public": public transit (tram, metro, mrt, bus, train, ferry) with route number or name and line name
   c) "private": ride-share or taxi (Uber globally, Grab for Southeast Asia, DiDi for Australia/China, Gojek for Indonesia, Bolt for Europe/Africa), with a fare range as cost
Each option needs: mode (e.g. "walk", "tram", "mrt", "bus", "taxi", "grab"), label (human-readable), duration (e.g. "8 min"), cost (e.g. "A$5", "S$22-30", "Free").
For transit use the format "MRT Downtown Line from Fort Canning to Stevens" or "Bus 96 from Bourke St to Flinders": ALWAYS "from [boarding] to [alighting]" with real station or stop names. For a ride use "Taxi from [pick-up] to [drop-off]". For a walk use "Walk to [place]".
For multi-leg transit give the main leg only. When FROM is a home city without an address, name the usual line or the nearest main station as boarding only if the stop is served by it, and give fare ranges that cover the city.
When FROM is where a journey ends, start where that journey arrives; give no options for the stop if that is not clear.
When FROM and the stop are the same building, give one walk option with duration "1 min" and cost "Free".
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

/**
 * The model's answer, cleaned: for each asked stop that got at least one usable way, its options
 * (the recommended first). At most three ways, one of each kind but two public legs, no walk over
 * 25 minutes, every text capped.
 * @param {unknown} data   the parsed answer
 * @param {number[]} asked the positions the prompt named
 * @returns {Map<number, Array<{ mode: string, label: string, duration: string, cost: string }>>}
 */
export function cleanOptions(data, asked) {
  const allowed = new Set(asked);
  const out = new Map();
  for (const entry of listOf(data?.stops).filter(isObject)) {
    if (!Number.isInteger(entry.i) || !allowed.has(entry.i) || out.has(entry.i)) continue;
    const seen = { walk: 0, public: 0, private: 0 };
    const options = listOf(entry.options).filter(isObject).map((option) => Object.fromEntries(Object.entries(OPTION_CAPS).map(([key, max]) => [key, tidy(option[key], max)])))
      .map((option) => ({ ...option, mode: option.mode.toLowerCase() }))
      .filter((option) => option.mode || option.label)
      .filter((option) => {
        const kind = optionKind(option.mode);
        if (kind === 'walk' && (minutesOf(option.duration) ?? 0) > WALK_MAX_MIN) return false;
        seen[kind] += 1;
        return seen[kind] <= (kind === 'public' ? 2 : 1);
      });
    const best = options.findIndex((option) => optionKind(option.mode) === entry.recommended);
    const ordered = best > 0 ? [options[best], ...options.filter((unused, n) => n !== best)] : options;
    if (ordered.length) out.set(entry.i, ordered.slice(0, OPTION_MAX));
  }
  return out;
}

const blank = (value) => value === null || value === undefined || value === '';

/**
 * What to write for one stop: the options, and the four one-way fields from the first option only
 * when the row holds none of them. `guard` names the columns that must still be empty.
 * @returns {{ patch: object, guard: string[] }}
 */
export function writeOf(stop, options) {
  const scalars = ['getting_there', 'transport_mode', 'transport_duration', 'transport_cost'];
  if (!scalars.every((key) => blank(stop[key]))) return { patch: { transport_options: options }, guard: [] };
  const [first] = options;
  return {
    patch: { transport_options: options, getting_there: first.label, transport_mode: first.mode, transport_duration: first.duration, transport_cost: first.cost },
    guard: scalars,
  };
}
