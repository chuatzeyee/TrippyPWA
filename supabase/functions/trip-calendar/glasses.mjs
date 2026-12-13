// The glasses side of the calendar link, the parts that need no network: which of the two answers
// a request asks for (the calendar as <token>.ics, or the trip for the glasses as <token>.json),
// which version of the .json answer and which trip (?v=2&trip=<id>), and the headers of that answer.
// Pure (Deno and Node, tested in glasses.test.mjs). The body comes from ../_shared/trip-glasses.mjs.
//
// ponytail: one link for calendar and glasses. Resetting or turning off the link in Settings
// unlinks both; a separate glasses link when someone needs to end one without the other.
import { TOKEN_PATTERN, tokenFromUrl } from './feed.mjs';

const JSON_END = '.json';

/**
 * Which answer a request asks for and the token it carries.
 * The .json kind reads its token from the last part of the path alone (never from ?t=).
 * @param {string | URL} url  the full request URL
 * @returns {{ kind: 'ics' | 'json', token: string }} token is '' when there is none or it is malformed
 */
export function feedRequest(url) {
  let last = '';
  try {
    last = new URL(typeof url === 'string' ? url : String(url?.href ?? '')).pathname.split('/').pop() || '';
  } catch {
    return { kind: 'ics', token: '' };
  }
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
 */
export const GLASSES_TRIP_COLUMNS = 'id, title, status, start_date, end_date, timezone, wizard_state, extras, updated_at, '
  + 'itinerary_days(id, day_number, date, title, activities(id, sort_order, time_slot, start_time, title, venue_name, venue_address, '
  + 'category, duration_minutes, latitude, longitude, tips, getting_there, notes, transport_mode, cost_amount, cost_currency, cost_note, booking))';
