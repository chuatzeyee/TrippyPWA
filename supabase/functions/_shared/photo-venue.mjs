// One venue's photo, end to end (spec 002). Used by resolve-trip-photos (Deno)
// and scripts/photo-eval.mjs (Node); storage and budget are injected.
//
//   1. Licensed sources (photo-resolver.mjs), stored by the caller.
//   2. Map and web sources (photo-sources/), linked, in order, first accepted wins.
//   3. Outcome: found | retry (some source could not answer: try again later)
//      | none (every source searched and found nothing).
// A transient failure is never recorded as "no photo" (FR-007).
import { venueIdentity } from "./photo-identity.mjs";
import { resolvePhotoCandidates, geocodeVenue } from "./photo-resolver.mjs";
import { visionCheck } from "./photo-web.mjs";
import { SOURCES } from "./photo-sources/index.mjs";
import { gcjToWgs } from "./china-offset.mjs";

// Matched only by a name in a file title, so they must pass the vision check.
const NAME_MATCHED = new Set(["commons", "openverse"]);
// Linked map photos: must load as a real photo before they are accepted.
const CHECK_LINK = new Set(["maps", "places"]);

/**
 * @param {{ name: string, address?: string, category?: string, website?: string, lat?: number|null, lng?: number|null,
 *           dest?: { name?: string, lat?: number|null, lng?: number|null }|null }} v
 * @param {{ keys: object, keepLicensed: (cand: object) => Promise<string|null>, realPhoto: (url: string) => Promise<boolean>,
 *           take?: (counter: string) => Promise<boolean>, enabled?: string[]|null, fetchImpl?: typeof fetch,
 *           sources?: object[], licensed?: Function, geocode?: Function, vision?: Function }} deps
 * @returns {Promise<{ status: 'found', photo: object, coords?: { lat: number, lng: number } } | { status: 'retry'|'none', reasons: string[] }>}
 */
export async function resolveVenuePhoto(v, deps) {
  const {
    keys = {}, keepLicensed, realPhoto, take = async () => true, enabled = null, fetchImpl = fetch,
    sources = SOURCES, licensed = resolvePhotoCandidates, geocode = geocodeVenue,
  } = deps;
  const vision = deps.vision || ((cands, id) => visionCheck(cands, { query: id.query, category: id.category, city: id.city }, keys.gemini || {}, fetchImpl));
  const reasons = [];

  let id = { ...venueIdentity(v), category: v.category || "" };
  let { lat, lng } = id;
  if (!id.coordsTrusted) {
    const geo = await geocode(v.name, { address: v.address || "", bias: id.anchor || undefined }).catch(() => null);
    // Good enough to look near for licensed photos, not to accept an unnamed map place on.
    if (geo) { ({ lat, lng } = geo); id = { ...id, anchor: { lat, lng } }; }
  }
  // Coordinates the caller may save: geocoded now, or moved by a map match below.
  const geocoded = !id.coordsTrusted && Number.isFinite(lat) ? { geocoded: { lat, lng } } : {};

  // 1. Licensed, stored.
  const cands = await licensed({ query: v.name, kind: "venue", category: v.category, city: id.city, website: v.website || "", lat, lng, maxWidth: 960 }).catch(() => []);
  for (const c of cands.filter((x) => !NAME_MATCHED.has(x.source)).slice(0, 4)) {
    const url = await keepLicensed(c);
    if (url) return { status: "found", photo: { ...c, url, stored: true }, ...geocoded };
  }
  const fuzzy = cands.filter((c) => NAME_MATCHED.has(c.source)).slice(0, 3);
  if (fuzzy.length) {
    const r = await vision(fuzzy, id);
    if (r.status === "found") {
      const url = await keepLicensed(r.photo);
      if (url) return { status: "found", photo: { ...r.photo, url, stored: true }, ...geocoded };
    } else if (r.status === "unavailable") reasons.push(r.reason);
  }

  // 2. Map and web sources, linked.
  const ctx = { keys, fetchImpl, take, vision };
  for (const s of sources) {
    if (!s.configured(keys) || (enabled && !enabled.includes(s.name))) continue;
    let r;
    try { r = await s.lookup(id, ctx); } catch { r = { status: "unavailable", reason: `${s.name}: error` }; }
    if (r.status === "unavailable") { reasons.push(r.reason); continue; }
    if (r.status !== "found") continue;
    if (CHECK_LINK.has(r.photo.source) && !(await realPhoto(r.photo.url))) continue;
    return { status: "found", photo: r.photo, ...geocoded, ...(r.coords ? { coords: r.coords } : {}) };
  }

  // 3. Nothing accepted.
  return reasons.length ? { status: "retry", reasons, ...geocoded } : { status: "none", reasons: [], ...geocoded };
}

export const MAX_ATTEMPTS = 4;
export const RETRY_AFTER_MS = 6 * 60 * 60 * 1000;
const MOVED_KM = 0.3;

function kmBetween(a, b) {
  const r = (d) => (d * Math.PI) / 180;
  const x = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

/**
 * What the worker writes for one venue's result.
 * @returns {{ activity: object, attempts: { attempts: number, next_try_at: string, last_reason: string } | null }}
 *   activity: the activities columns to update; attempts: the photo_attempts row to upsert, or null to delete it
 */
export function photoOutcome(result, act, prevAttempts = 0, now = new Date()) {
  const stored = { lat: Number(act.latitude), lng: Number(act.longitude) };
  const hasStored = Number.isFinite(stored.lat) && Number.isFinite(stored.lng) && !(stored.lat === 0 && stored.lng === 0);
  // A map match comes from Google, whose points in mainland China are shifted (china-offset.mjs).
  const point = result.coords ? gcjToWgs(result.coords) : result.geocoded;
  const coords = point && (!hasStored || kmBetween(stored, point) > MOVED_KM) ? { latitude: point.lat, longitude: point.lng } : {};
  if (result.status === "found") {
    return { activity: { photo_url: result.photo.url, photo_source: result.photo.source, ...coords }, attempts: null };
  }
  if (result.status === "retry") {
    const attempts = prevAttempts + 1;
    return {
      activity: { photo_source: attempts >= MAX_ATTEMPTS ? "none" : "retry", ...coords },
      attempts: { attempts, next_try_at: new Date(now.getTime() + RETRY_AFTER_MS).toISOString(), last_reason: (result.reasons || []).join("; ").slice(0, 200) },
    };
  }
  return { activity: { photo_source: "none", ...coords }, attempts: null };
}
