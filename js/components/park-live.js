// Live queue times, show times and opening hours on a theme park stop, from ThemeParks.wiki (the
// free tier: read from the browser with no key, credit shown). The stop is matched to one of its
// parks by name and checked by distance (js/lib/park-live.js). Asked for when a trip with such a
// stop is opened, on the Refresh button and once a minute while the Rides map is open, never otherwise: the feed changes once a
// minute and answers are kept for that long. Nothing of the trip is sent: only the id of the park.
import { escapeHtml as esc } from '../data/day-builder.js';
import { formatClock } from '../lib/locale.js';
import { logger } from '../lib/logger.js';
import { liveModel, parkCandidates, pickPark, readEntity } from '../../supabase/functions/_shared/park-live.mjs';

const API = 'https://api.themeparks.wiki/v1';
const SITE = 'https://www.themeparks.wiki';
const LIST_KEY = 'trippy-parks-list-v1';
const LIST_MS = 24 * 3600 * 1000;
const LIVE_MS = 60 * 1000;
const FETCH_MS = 12000;

const memory = { list: null, places: new Map(), live: new Map(), children: new Map() };

async function getJson(path, fetchImpl) {
  const signal = typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(FETCH_MS) : undefined;
  const response = await fetchImpl(`${API}${path}`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal });
  if (!response.ok) throw new Error(`parks ${response.status}`);
  return response.json();
}

// Every park of the service, kept a day in this tab's storage: about 200 names.
async function parkList(fetchImpl, now) {
  if (memory.list) return memory.list;
  try {
    const kept = JSON.parse(sessionStorage.getItem(LIST_KEY) || 'null');
    if (kept && now - kept.at < LIST_MS && Array.isArray(kept.destinations)) { memory.list = kept.destinations; return memory.list; }
  } catch { /* no storage, or not ours: asked again */ }
  const json = await getJson('/destinations', fetchImpl);
  memory.list = (Array.isArray(json?.destinations) ? json.destinations : []).map((d) => ({ name: String(d?.name ?? ''), parks: (Array.isArray(d?.parks) ? d.parks : []).map((p) => ({ id: p?.id, name: String(p?.name ?? '') })) }));
  try { sessionStorage.setItem(LIST_KEY, JSON.stringify({ at: now, destinations: memory.list })); } catch { /* private mode */ }
  return memory.list;
}

async function placeOf(id, fetchImpl) {
  if (!memory.places.has(id)) memory.places.set(id, getJson(`/entity/${id}`, fetchImpl).then(readEntity).catch(() => null));
  return memory.places.get(id);
}

/** The park of the service a stop is, or null. Never throws. */
export async function findPark(stop, { fetchImpl = fetch, now = Date.now() } = {}) {
  try {
    const candidates = parkCandidates(stop, await parkList(fetchImpl, now));
    if (!candidates.length) return null;
    const places = {};
    await Promise.all(candidates.map(async (c) => { const place = await placeOf(c.id, fetchImpl); if (place) places[c.id] = place; }));
    return pickPark(stop, candidates, places);
  } catch (error) {
    logger.warn('data', 'Park list failed', { error: error?.message });
    return null;
  }
}

async function liveOf(park, { fetchImpl, now, fresh }) {
  const kept = memory.live.get(park.id);
  if (!fresh && kept && now - kept.at < LIVE_MS) return kept;
  const [live, schedule] = await Promise.all([getJson(`/entity/${park.id}/live`, fetchImpl), getJson(`/entity/${park.id}/schedule`, fetchImpl).catch(() => null)]);
  const entry = { at: now, live, schedule };
  memory.live.set(park.id, entry);
  return entry;
}

/** The rides of a park with their places (kept for the sitting) and its live feed (kept a minute), for the Rides map. */
export async function parkRides(park, { fetchImpl = fetch } = {}) {
  if (!memory.children.has(park.id)) memory.children.set(park.id, getJson(`/entity/${park.id}/children`, fetchImpl).catch((error) => { memory.children.delete(park.id); throw error; }));
  const [children, entry] = await Promise.all([memory.children.get(park.id), liveOf(park, { fetchImpl, now: Date.now(), fresh: false })]);
  return { children, live: entry.live };
}

const dayIn = (ms, timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
const clockIn = (ms, timeZone) => formatClock(new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms));
const hoursText = (hours, timeZone) => `${clockIn(hours.open, timeZone)} to ${clockIn(hours.close, timeZone)}`;
const dayText = (date) => new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(Date.parse(`${date}T00:00:00Z`));

/** The slot every stop that could be a park carries; filled once its park is known. */
export function parkLiveSlotHtml(activity) {
  if (!activity || String(activity.category || '').toLowerCase() === 'transport' || !(activity.venue_name || activity.title)) return '';
  return `<div class="td-parklive" data-park-live hidden data-title="${esc(activity.title || '')}" data-venue="${esc(activity.venue_name || '')}" data-lat="${esc(activity.latitude ?? '')}" data-lng="${esc(activity.longitude ?? '')}"></div>`;
}

/** The panel of one park: labelled facts and two aligned lists, no sentences. */
export function parkLiveHtml(park, model, { date = '', today, now }) {
  const tz = park.timezone;
  const facts = [
    ['Now', model.openNow ? 'Open' : 'Closed'],
    model.today ? ['Today', hoursText(model.today, tz)] : null,
    model.visit ? [dayText(date), hoursText(model.visit, tz)] : null,
    ['Park time', clockIn(now, tz)],
  ].filter(Boolean);
  const waits = model.rides.filter((ride) => ride.wait !== null);
  const summary = [model.openNow ? 'open' : 'closed', waits.length ? `${waits.length} queue times` : '', model.shows.length ? `${model.shows.length} shows` : ''].filter(Boolean).join(', ');
  const rideRows = model.rides.map((ride) => `<li class="td-parklive-row"><span class="td-parklive-name">${esc(ride.name)}</span><span class="td-parklive-val${ride.wait !== null && ride.wait >= 45 ? ' td-parklive-val--long' : ''}">${ride.wait !== null ? `${ride.wait} min` : esc(ride.status)}</span></li>`).join('');
  const showRows = model.shows.map((show) => `<li class="td-parklive-row"><span class="td-parklive-name">${esc(show.name)}</span><span class="td-parklive-val">${clockIn(show.next, tz)}</span></li>`).join('');
  return `
    <details class="td-park td-parklive-panel" data-park-id="${esc(park.id)}" data-park-name="${esc(park.name)}" data-park-tz="${esc(park.timezone)}"${model.openNow ? ' open' : ''}>
      <summary class="td-park-summary">Live at the park: ${esc(summary)}</summary>
      <dl class="td-parklive-facts">${facts.map(([key, value]) => `<div><dt>${esc(key)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>
      ${rideRows && model.openNow ? `<h4 class="td-park-head">Queue times</h4><ul class="td-parklive-list">${rideRows}</ul>` : ''}
      ${showRows ? `<h4 class="td-park-head">Next shows</h4><ul class="td-parklive-list">${showRows}</ul>` : ''}
      <p class="td-parklive-foot">
        <button type="button" class="btn btn--sm btn--pill btn--primary" data-park-map-open>Rides map</button>
        <button type="button" class="btn btn--sm btn--pill" data-park-live-refresh>Refresh</button>
        <span class="td-park-credit">${model.updated ? `Updated ${clockIn(model.updated, tz)}. ` : ''}Live data from <a href="${SITE}" target="_blank" rel="noopener noreferrer">ThemeParks.wiki</a></span>
      </p>
    </details>`;
}

async function fill(slot, { fetchImpl, fresh = false, wasOpen = null }) {
  const stop = { title: slot.dataset.title, venue_name: slot.dataset.venue, latitude: slot.dataset.lat, longitude: slot.dataset.lng };
  const park = await findPark(stop, { fetchImpl });
  if (!park || !slot.isConnected) return;
  try {
    const now = Date.now();
    const entry = await liveOf(park, { fetchImpl, now, fresh });
    if (!slot.isConnected) return;
    const today = dayIn(now, park.timezone);
    // The day of the visit is the day card the stop sits in.
    const day = slot.closest('[data-day-date]')?.dataset.dayDate ?? '';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : '';
    const model = liveModel(entry.live, entry.schedule, { now, date, today });
    if (!model.today && !model.visit && !model.rides.length && !model.shows.length) return;
    slot.innerHTML = parkLiveHtml(park, model, { date, today, now });
    if (wasOpen !== null) slot.querySelector('details').open = wasOpen;
    slot.hidden = false;
  } catch (error) {
    logger.warn('data', 'Park live failed', { park: park.id, error: error?.message });
  }
}

/** Fill every park slot under `root`. Safe to call after each draw: answers are kept a minute. */
export function mountParkLive(root, { fetchImpl = fetch } = {}) {
  if (!root || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
  for (const slot of root.querySelectorAll('[data-park-live]')) if (!slot.dataset.asked) { slot.dataset.asked = '1'; fill(slot, { fetchImpl }); }
  if (root.dataset.parkLiveBound) return;
  root.dataset.parkLiveBound = '1';
  root.addEventListener('click', (event) => {
    const opener = event.target.closest('[data-park-map-open]');
    if (opener) {
      const panel = opener.closest('[data-park-id]');
      const park = { id: panel.dataset.parkId, name: panel.dataset.parkName, timezone: panel.dataset.parkTz };
      import('./park-map.js').then(({ openParkMap }) => openParkMap(park, { load: () => parkRides(park, { fetchImpl }) })).catch((error) => logger.warn('data', 'Rides map failed', { error: error?.message }));
      return;
    }
    const button = event.target.closest('[data-park-live-refresh]');
    const slot = button?.closest('[data-park-live]');
    if (!slot) return;
    button.disabled = true;
    fill(slot, { fetchImpl, fresh: true, wasOpen: true }).finally(() => { if (button.isConnected) button.disabled = false; });
  });
}

/** For tests: forget everything kept. */
export function resetParkLive() { memory.list = null; memory.places.clear(); memory.live.clear(); memory.children.clear(); }
