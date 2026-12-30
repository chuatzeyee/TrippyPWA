// Rides of a theme park for the Trippy plugin on Even Realities glasses (the trip-park function):
// which park of ThemeParks.wiki a stop of the trip is, and its rides with their queue times and
// places, shortest queue first. The plugin may only talk to Trippy's server, so the server reads
// the public feed for it. Pure but for what is handed in (the link lookup, the fetch, the clock,
// the caches); ../trip-park/index.ts only wires it.
//
// The request carries the link of the wearer (the only credential, as in trip-route) and the
// stop as the plan has it: its title, its venue and its place. No position of the phone is asked
// for or read here. NEVER LOGGED: the link, the body, a name, a coordinate. A short word and a code.
import { ROUTE_TOKEN_PATTERN } from "./route-request.mjs";
import { parkCandidates, pickPark, readEntity, liveModel } from "./park-live.mjs";
import { rideList, rankRides } from "./park-nav.mjs";

export const PARK_LIMITS = Object.freeze({ bodyBytes: 1200, text: 120, rides: 30, listMs: 24 * 3600 * 1000, liveMs: 60 * 1000, fetchMs: 8000 });
export const PARK_API = "https://api.themeparks.wiki/v1";
export const PARK_REASONS = Object.freeze(["none", "service", "setup"]);
const HEADERS = Object.freeze({ "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff" });
const reply = (status, body) => ({ status, body: body === null ? null : JSON.stringify(body), headers: status === 204 ? { ...HEADERS, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Max-Age": "86400" } : HEADERS });
const refused = (reason) => reply(200, { v: 1, linked: true, ok: false, reason: PARK_REASONS.includes(reason) ? reason : "service" });
const BAD = { v: 1, ok: false, reason: "request" };

const textOf = (value) => (value === undefined || value === null ? "" : typeof value === "string" && value.length <= PARK_LIMITS.text ? value : null);
const numberOf = (value, max) => (value === undefined || value === null ? null : typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= max ? value : NaN);

/** The body of a request, or null when it is not the contract. */
export function readParkRequest(text) {
  if (typeof text !== "string" || new TextEncoder().encode(text).length > PARK_LIMITS.bodyBytes) return null;
  let body;
  try { body = JSON.parse(text); } catch { return null; }
  if (!body || typeof body !== "object" || Array.isArray(body) || body.v !== 1) return null;
  const stop = body.stop;
  if (!stop || typeof stop !== "object" || Array.isArray(stop)) return null;
  const title = textOf(stop.title);
  const venue = textOf(stop.venue);
  const lat = numberOf(stop.lat, 90);
  const lng = numberOf(stop.lng, 180);
  if (title === null || venue === null || Number.isNaN(lat) || Number.isNaN(lng) || (!title && !venue) || (lat === null) !== (lng === null)) return null;
  return { token: typeof body.t === "string" && ROUTE_TOKEN_PATTERN.test(body.t) ? body.t : "", stop: { title, venue_name: venue, latitude: lat, longitude: lng } };
}

/** Caches of one instance of the function: the list of parks, the place of each, the feed of each. */
export const newParkCache = () => ({ list: null, listAt: 0, places: new Map(), children: new Map(), live: new Map() });

async function parkOf(stop, deps) {
  const { cache, getJson, now } = deps;
  if (!cache.list || now() - cache.listAt > PARK_LIMITS.listMs) {
    const json = await getJson("/destinations");
    cache.list = (Array.isArray(json?.destinations) ? json.destinations : []).map((d) => ({ name: String(d?.name ?? ""), parks: (Array.isArray(d?.parks) ? d.parks : []).map((p) => ({ id: p?.id, name: String(p?.name ?? "") })) }));
    cache.listAt = now();
  }
  const candidates = parkCandidates(stop, cache.list);
  const places = {};
  await Promise.all(candidates.map(async (candidate) => {
    if (!cache.places.has(candidate.id)) cache.places.set(candidate.id, readEntity(await getJson(`/entity/${candidate.id}`).catch(() => null)));
    const place = cache.places.get(candidate.id);
    if (place) places[candidate.id] = place;
  }));
  return pickPark(stop, candidates, places);
}

/**
 * @param {{ method: string, text: string|null }} request
 * @param {{ configured: boolean, lookup: (token: string) => Promise<{ userId: string|null, code?: unknown }>, getJson: (path: string) => Promise<any>,
 *   now: () => number, cache: ReturnType<typeof newParkCache>, log: (what: string, code: unknown) => void }} deps
 * @returns {Promise<{ status: number, body: string|null, headers: Record<string, string> }>}
 */
export async function parkAnswer(request, deps) {
  if (request.method === "OPTIONS") return reply(204, null);
  if (request.method !== "POST") return reply(405, BAD);
  const asked = readParkRequest(request.text);
  if (!asked) return reply(400, BAD);
  if (!asked.token) return reply(200, { v: 1, linked: false });
  try {
    if (!deps.configured) { deps.log("not configured", ""); return refused("setup"); }
    const link = await deps.lookup(asked.token);
    if (link.code !== null && link.code !== undefined) { deps.log("link read", typeof link.code === "string" || typeof link.code === "number" ? link.code : "error"); return refused("service"); }
    if (!link.userId) return reply(200, { v: 1, linked: false });
    const park = await parkOf(asked.stop, deps);
    if (!park) return refused("none");
    const now = deps.now();
    if (!deps.cache.children.has(park.id)) deps.cache.children.set(park.id, await deps.getJson(`/entity/${park.id}/children`));
    const kept = deps.cache.live.get(park.id);
    const feed = kept && now - kept.at < PARK_LIMITS.liveMs ? kept : { at: now, live: await deps.getJson(`/entity/${park.id}/live`) };
    deps.cache.live.set(park.id, feed);
    const rides = rankRides(rideList(deps.cache.children.get(park.id), feed.live), null).slice(0, PARK_LIMITS.rides);
    const model = liveModel(feed.live, null, { now, today: "" });
    return reply(200, {
      v: 1, linked: true, ok: true, park: { name: park.name.slice(0, PARK_LIMITS.text), tz: park.timezone }, open: model.openNow, at: model.updated,
      rides: rides.map((ride) => ({ name: ride.name, wait: ride.wait, state: ride.status, lat: Math.round(ride.lat * 1e5) / 1e5, lng: Math.round(ride.lng * 1e5) / 1e5 })),
    });
  } catch {
    deps.log("park read", "error");
    return refused("service");
  }
}
