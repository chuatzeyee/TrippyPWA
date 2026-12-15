// The glasses side of the calendar link, the parts that need no network: which of the two answers
// a request asks for (the calendar as <token>.ics, or the trip for the glasses as <token>.json),
// which version of the .json answer and which trip (?v=2&trip=<id>), and the headers of that answer.
// Pure (Deno and Node, tested in glasses.test.mjs). The body comes from ../_shared/trip-glasses.mjs.
//
// The Dashboard card of the glasses (the Even app's widget) is a third answer, at one fixed path:
// widget.json?t=<token>&trip=<id>&z=<zone>. The Even app can only add query parameters to a fixed
// address, so here the token is read from ?t=. Tested in widget.test.mjs; the body comes from
// ../_shared/trip-widget.mjs.
//
// ponytail: one link for calendar and glasses. Resetting or turning off the link in Settings
// unlinks both; a separate glasses link when someone needs to end one without the other.
import { TOKEN_PATTERN, tokenFromUrl } from './feed.mjs';

const JSON_END = '.json';
const WIDGET_PATH = 'widget.json';

/**
 * Which answer a request asks for and the token it carries.
 * The .json kind reads its token from the last part of the path alone (never from ?t=). The widget
 * kind is the one path `widget.json`, and reads its token from ?t= alone.
 * @param {string | URL} url  the full request URL
 * @returns {{ kind: 'ics' | 'json' | 'widget', token: string }} token is '' when there is none or it is malformed
 */
export function feedRequest(url) {
  let last = '';
  try {
    last = new URL(typeof url === 'string' ? url : String(url?.href ?? '')).pathname.split('/').pop() || '';
  } catch {
    return { kind: 'ics', token: '' };
  }
  if (last === WIDGET_PATH) return { kind: 'widget', token: tokenFromUrl(url) };
  if (!last.endsWith(JSON_END)) return { kind: 'ics', token: tokenFromUrl(url) };
  const token = last.slice(0, -JSON_END.length);
  return { kind: 'json', token: TOKEN_PATTERN.test(token) ? token : '' };
}

/** A trip id as Postgres prints a uuid: lower case only, so one trip has one spelling and one cached answer. */
export const TRIP_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Which version of the .json answer a request asks for, and the trip it names.
 * Version 2 is asked with `v=2` and nothing else; every other request is version 1, the answer the
 * plugins already installed read. Only the first value of each parameter counts.
 * @param {string | URL} url  the full request URL
 * @returns {{ version: 1 | 2, tripId: string }} tripId is '' unless version is 2 and `trip` is a well-formed id
 */
export function glassesQuery(url) {
  let params;
  try {
    params = new URL(typeof url === 'string' ? url : String(url?.href ?? '')).searchParams;
  } catch {
    return { version: 1, tripId: '' };
  }
  if (params.get('v') !== '2') return { version: 1, tripId: '' };
  const tripId = params.get('trip') ?? '';
  return { version: 2, tripId: TRIP_ID_PATTERN.test(tripId) ? tripId : '' };
}

// A zone name as IANA writes one, before Intl is asked whether it is real.
const ZONE_PATTERN = /^[A-Za-z0-9_+\-/]{1,64}$/;

// The name Intl itself gives a zone, or '' when it knows none by that name. Anyone can send `z`,
// with no token, and Intl takes a name in any letter case, so the spelling of the caller is never
// kept and nothing is remembered here: the lists further in (the zone check and the clock formats of
// trip-widget-text.mjs) then hold real zone names only, however many spellings are tried.
function zoneNamed(value) {
  if (!ZONE_PATTERN.test(value)) return '';
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return '';
  }
}

/**
 * What a request for the Dashboard card names besides its token: the trip picked on the phone and
 * the zone of the phone. Both are optional; the Even app sends a setting that was never stored as
 * an empty value or leaves it out, and either way it reads as none. Only the first value of each
 * parameter counts.
 * @param {string | URL} url  the full request URL
 * @returns {{ tripId: string, zone: string }} tripId is '' unless `trip` is a well-formed id; zone
 *   is '' unless `z` is a short plain name that Intl accepts as a time zone, and is then the name
 *   Intl gives that zone, not the spelling that was sent
 */
export function widgetQuery(url) {
  let params;
  try {
    params = new URL(typeof url === 'string' ? url : String(url?.href ?? '')).searchParams;
  } catch {
    return { tripId: '', zone: '' };
  }
  const tripId = params.get('trip') ?? '';
  const zone = params.get('z') ?? '';
  return { tripId: TRIP_ID_PATTERN.test(tripId) ? tripId : '', zone: zoneNamed(zone) };
}

/**
 * The headers of the Dashboard card. It is read by the Even app on the phone, not by a page, so
 * there is no CORS; the body changes every minute (its "As of" line), so it is never stored and
 * carries no tag: the app asks for a 2xx every time, and a 304 would not be one.
 */
export const WIDGET_HEADERS = Object.freeze({
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
});

/**
 * The headers every .json answer carries, the 503 and the 204 to OPTIONS included. Any origin may
 * read it and no credentials are involved: the token in the path is the only key. The plugin's
 * page has an origin nobody documents, so no list of origins could name it.
 */
export const GLASSES_CORS = Object.freeze({
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'if-none-match',
  'Access-Control-Expose-Headers': 'ETag',
  'Access-Control-Max-Age': '86400',
});

/** The headers of a .json answer with a body. */
export const GLASSES_HEADERS = Object.freeze({
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'private, no-cache',
  'X-Content-Type-Options': 'nosniff',
  ...GLASSES_CORS,
});

/**
 * The columns the .json answer reads, each named: no `*`, so a column added later is not read
 * until it is listed here and in ../_shared/trip-glasses.mjs. wizard_state and extras arrive whole
 * (the choice of trip reads compareOf and importPending) and are trimmed before anything is sent.
 * The weather of a day and the planned ways to a stop (transport_duration, transport_cost,
 * transport_options) are read for every .json and card request and sent by version 2 alone.
 */
export const GLASSES_TRIP_COLUMNS = 'id, title, status, start_date, end_date, timezone, wizard_state, extras, updated_at, '
  + 'itinerary_days(id, day_number, date, title, weather, activities(id, sort_order, time_slot, start_time, title, venue_name, venue_address, '
  + 'category, duration_minutes, latitude, longitude, tips, getting_there, notes, transport_mode, transport_duration, transport_cost, transport_options, cost_amount, cost_currency, cost_note, booking))';
