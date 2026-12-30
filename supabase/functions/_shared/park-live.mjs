// Live theme park facts from ThemeParks.wiki (api.themeparks.wiki, free with attribution): which of
// its parks a stop of a trip is, and what its live feed and schedule say. Pure: no network, no clock
// of its own. The fetching and the drawing are js/components/park-live.js in the app and
// ./park-answer.mjs for the glasses. Runs in Deno and in the browser.

const STOP_WORDS = new Set(['the', 'park', 'parks', 'resort', 'theme', 'of', 'at', 'and', 'a', 'to', 'in', 'visit', 'day', 'tour', 'trip', 'full', 'explore', 'fun']);
/** The roughest fit of a stop's place to a park's: a park is a point, a stop may be its gate or its station. */
export const NEAR_KM = 40;
export const MAX_CANDIDATES = 6;

/** The telling words of a name: lower case, no accents or marks, none of the words every park has. */
export function nameTokens(text) {
  return String(text ?? '').normalize('NFKD').replace(/[\u0300-\u036f®™©]/g, '').toLowerCase()
    .split(/[^\p{L}\p{N}]+/u).filter((word) => word && !STOP_WORDS.has(word));
}

const subset = (small, big) => small.length > 0 && small.every((word) => big.has(word));

/**
 * The parks a stop may be, best first. A park fits when every telling word of its name is in the
 * stop's title or venue ("Tokyo DisneySea"), or when every telling word of the venue is in the name
 * of the park or of its resort ("Universal Studios" in Osaka: the distance check then says which).
 * @param {{ title?: string, venue_name?: string }} stop
 * @param {Array<{ name: string, parks: Array<{ id: string, name: string }> }>} destinations
 * @returns {Array<{ id: string, name: string, exact: boolean, score: number }>}
 */
export function parkCandidates(stop, destinations) {
  const venue = nameTokens(stop?.venue_name);
  const all = new Set([...nameTokens(stop?.title), ...venue]);
  if (all.size === 0) return [];
  const found = [];
  for (const destination of Array.isArray(destinations) ? destinations : []) {
    const resort = nameTokens(destination?.name);
    for (const park of Array.isArray(destination?.parks) ? destination.parks : []) {
      if (typeof park?.id !== 'string' || !/^[0-9a-f-]{36}$/.test(park.id)) continue;
      const name = nameTokens(park.name);
      const exact = subset(name, all);
      const loose = !exact && venue.length >= 2 && subset(venue, new Set([...name, ...resort]));
      if (!exact && !loose) continue;
      const score = (exact ? 10 + name.length : venue.length) + resort.filter((word) => all.has(word)).length * 0.5;
      found.push({ id: park.id, name: String(park.name), exact, score });
    }
  }
  return found.sort((a, b) => b.score - a.score).slice(0, MAX_CANDIDATES);
}

export function distanceKm(a, b) {
  const rad = (deg) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

const pointOf = (lat, lng) => {
  const point = { lat: Number(lat), lng: Number(lng) };
  const ok = Number.isFinite(point.lat) && Number.isFinite(point.lng) && Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180 && !(point.lat === 0 && point.lng === 0);
  return ok && lat != null && lng != null && lat !== '' && lng !== '' ? point : null;
};

/**
 * The one park a stop is, or null: a wrong park is worse than none. With a place for the stop, the
 * nearest candidate within NEAR_KM. Without one, only a single candidate whose whole name is in the
 * stop and has two telling words or more.
 * @param {object} stop  an activity of the trip (title, venue_name, latitude, longitude)
 * @param {Array<{ id: string, name: string, exact: boolean }>} candidates
 * @param {Record<string, { lat: number, lng: number, timezone: string }>} places  what is known of each candidate
 */
export function pickPark(stop, candidates, places) {
  const at = pointOf(stop?.latitude, stop?.longitude);
  const known = candidates.filter((c) => places?.[c.id]);
  if (at) {
    const near = known.map((c) => ({ ...c, km: distanceKm(at, places[c.id]) })).filter((c) => c.km <= NEAR_KM).sort((a, b) => a.km - b.km || b.score - a.score);
    return near.length ? { id: near[0].id, name: near[0].name, timezone: places[near[0].id].timezone } : null;
  }
  const sure = known.filter((c) => c.exact && nameTokens(c.name).length >= 2);
  return sure.length === 1 && candidates.filter((c) => c.exact).length === 1 ? { id: sure[0].id, name: sure[0].name, timezone: places[sure[0].id].timezone } : null;
}

/** The place and time zone in an answer of /v1/entity/{id}, or null when it is no park with a place. */
export function readEntity(json) {
  const at = pointOf(json?.location?.latitude, json?.location?.longitude);
  const timezone = typeof json?.timezone === 'string' && /^[A-Za-z_]+\/[A-Za-z_+\-/0-9]+$/.test(json.timezone) ? json.timezone : '';
  return at && timezone ? { ...at, timezone } : null;
}

// A name as the park writes it, without the dashes and dots the app never shows (the owner's rule).
const text = (value, max = 80) => (typeof value === 'string' ? value.replace(/\s*[\u2013\u2014\u00b7\u2022\u2027\u2219]\s*/g, ', ').trim().slice(0, max) : '');
const timeOf = (value) => { const ms = Date.parse(value); return Number.isFinite(ms) ? ms : null; };
const STATUS_WORDS = Object.freeze({ DOWN: 'Down', CLOSED: 'Closed', REFURBISHMENT: 'Refurbishment' });
export const LIVE_LIMITS = Object.freeze({ rides: 40, shows: 6 });

/**
 * What the page says of a park, from its live feed and its schedule.
 * @param {object} live      /v1/entity/{id}/live
 * @param {object} schedule  /v1/entity/{id}/schedule
 * @param {{ now: number, date?: string, today: string }} when  epoch ms; the day of the visit and today, as YYYY-MM-DD in the park's time zone
 * @returns {{ today: { open: number, close: number }|null, visit: { open: number, close: number }|null, openNow: boolean,
 *   rides: Array<{ name: string, wait: number|null, status: string }>, shows: Array<{ name: string, next: number }>, updated: number|null }}
 */
export function liveModel(live, schedule, { now, date = '', today }) {
  const days = Array.isArray(schedule?.schedule) ? schedule.schedule : [];
  const hoursOn = (day) => {
    const row = days.find((entry) => entry?.date === day && entry?.type === 'OPERATING');
    const open = timeOf(row?.openingTime);
    const close = timeOf(row?.closingTime);
    return open !== null && close !== null && close > open ? { open, close } : null;
  };
  const todayHours = hoursOn(today);
  const rows = Array.isArray(live?.liveData) ? live.liveData : [];
  const rides = [];
  const shows = [];
  let updated = null;
  for (const row of rows) {
    const name = text(row?.name);
    if (!name) continue;
    const seen = timeOf(row?.lastUpdated);
    if (seen !== null && (updated === null || seen > updated)) updated = seen;
    if (row.entityType === 'ATTRACTION') {
      const wait = row.status === 'OPERATING' ? row?.queue?.STANDBY?.waitTime : null;
      const minutes = typeof wait === 'number' && Number.isFinite(wait) && wait >= 0 && wait <= 600 ? Math.round(wait) : null;
      const status = row.status === 'OPERATING' ? (minutes === null ? 'Open' : '') : STATUS_WORDS[row.status] ?? '';
      if (minutes !== null || status) rides.push({ name, wait: minutes, status });
    } else if (row.entityType === 'SHOW' && row.status === 'OPERATING') {
      const next = (Array.isArray(row.showtimes) ? row.showtimes : []).map((slot) => timeOf(slot?.startTime)).filter((ms) => ms !== null && ms >= now).sort((a, b) => a - b)[0];
      if (next !== undefined) shows.push({ name, next });
    }
  }
  // Longest wait first; a ride with no figure after those with one; names keep ties steady.
  rides.sort((a, b) => (b.wait ?? -1) - (a.wait ?? -1) || a.name.localeCompare(b.name));
  shows.sort((a, b) => a.next - b.next || a.name.localeCompare(b.name));
  const running = rides.some((ride) => ride.wait !== null || ride.status === 'Open');
  return {
    today: todayHours,
    visit: date && date !== today ? hoursOn(date) : null,
    openNow: todayHours ? now >= todayHours.open && now < todayHours.close : running,
    rides: rides.slice(0, LIVE_LIMITS.rides),
    shows: shows.slice(0, LIVE_LIMITS.shows),
    updated,
  };
}
