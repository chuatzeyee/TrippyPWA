// Which place a venue is, for the map photo sources (spec 002, research D2).
// Plain JS, no runtime APIs: Deno (edge) and Node (vitest, photo-eval).
//
// Rules, in order of trust:
//   - a place right on trusted coordinates (80 m, or Google's top hit within 150 m)
//   - a loosely named place within 500 m of trusted coordinates
//   - a strongly named place within 25 km of the anchor (the venue's point, or
//     the trip destination when the venue has none): AI coordinates are often
//     km off, but a full name match inside the city is the venue.
// Never another city, never another branch of a chain across town.
import { nameMatches } from "./photo-resolver.mjs";
import { haversineKm } from "./photo-common.mjs";

// Words that name a kind of place, not a particular one: sharing "records" or
// "coffee" does not make "Beat Records" the same shop as "Beatnik Records".
const GENERIC = new Set(["records", "record", "coffee", "cafe", "café", "restaurant", "store", "shop", "main", "branch",
  "bar", "bakery", "hotel", "market", "museum", "park", "garden", "shrine", "temple", "station", "house", "kitchen",
  "ramen", "sushi", "curry", "izakaya", "the", "and", "street", "center", "centre", "city", "tower", "building"]);
export const tokens = (s) => String(s || "").normalize("NFKC").toLowerCase().split(/[^\p{L}\p{N}]+/u)
  .filter((t) => t.length >= 3 && !GENERIC.has(t));

// Latin letters and digits only, no spaces: "FreshAir（フレッシュエアー）" -> "freshair".
export const compact = (s) => String(s || "").normalize("NFKC").toLowerCase().replace(/[^a-z0-9]+/g, "");

/**
 * Loose name match: a shared distinctive word, one name inside the other, or
 * the same letters once spaces go ("Fresh Air Records" / "FreshAir", "Robata
 * Oosuke" / "Osuke").
 */
export function looseNameMatch(a, b) {
  if (nameMatches(String(a || ""), [String(b || "")]) || nameMatches(String(b || ""), [String(a || "")])) return true;
  const tb = new Set(tokens(b));
  if (tokens(a).some((t) => t.length >= 4 && tb.has(t))) return true;
  const ca = compact(a), cb = compact(b);
  const shorter = ca.length <= cb.length ? ca : cb;
  const longer = ca.length <= cb.length ? cb : ca;
  return shorter.length >= 5 && longer.includes(shorter.slice(0, Math.min(shorter.length, 8)));
}

// An address tail: digits, floors, buildings, Japanese block words.
const ADDRESS_TAIL = /\d|\b(building|bldg|floor|fl|street|st|road|rd|avenue|ave|lane|chome|jo|ku|cho|soi|jalan|jl)\b|[丁目番地号階]/i;

/** The name to search with: no "(...)" notes, no address tail after a comma. */
export function searchName(name) {
  const full = String(name ?? "").replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  const parts = full.split(/\s*,\s*/);
  const keep = [parts[0]];
  for (const p of parts.slice(1)) { if (ADDRESS_TAIL.test(p)) break; keep.push(p); }
  return keep.join(", ") || full;
}

const finite = (n) => Number.isFinite(n) && n !== 0;

/**
 * @param {{ name: string, address?: string, lat?: number|null, lng?: number|null, dest?: { name?: string, lat?: number|null, lng?: number|null }|null }} v
 */
export function venueIdentity(v) {
  const query = searchName(v.name);
  const lat = Number(v.lat), lng = Number(v.lng);
  const coordsTrusted = finite(lat) && finite(lng);
  const dLat = Number(v.dest?.lat), dLng = Number(v.dest?.lng);
  const anchor = coordsTrusted ? { lat, lng } : (finite(dLat) && finite(dLng) ? { lat: dLat, lng: dLng } : null);
  const city = String(v.dest?.name || "").trim() || String(v.address || "").split(",").pop()?.trim() || "";
  const cityWords = new Set(tokens(city));
  return {
    name: v.name, query, city, coordsTrusted, anchor,
    lat: coordsTrusted ? lat : null, lng: coordsTrusted ? lng : null,
    names: [...new Set([v.name, query].filter(Boolean))],
    // The words that make this venue this venue (the city name does not).
    distinct: tokens(query).filter((t) => !cityWords.has(t)),
  };
}

/** Every distinctive word of the venue is in the title, or the title spells the whole name. */
export function strongNameMatch(title, id) {
  const cq = compact(id.query);
  if (cq.length >= 6 && compact(title).includes(cq)) return true;
  if (!id.distinct.length) return false;
  const tt = new Set(tokens(title));
  return id.distinct.every((t) => tt.has(t));
}

/**
 * The candidate place that is the venue, or null.
 * @param {Array<{ title: string, lat: number, lng: number, rank: number }>} places
 */
export function matchPlace(places, id) {
  const scored = (places || [])
    .filter((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng))
    .map((p) => {
      const atKm = id.coordsTrusted ? haversineKm(id.lat, id.lng, p.lat, p.lng) : Infinity;
      const anchorKm = id.anchor ? haversineKm(id.anchor.lat, id.anchor.lng, p.lat, p.lng) : Infinity;
      const strong = strongNameMatch(p.title, id);
      const loose = strong || id.names.some((n) => looseNameMatch(p.title, n));
      return { p, atKm, strong, loose, ok: atKm <= 0.08 || (p.rank === 0 && atKm <= 0.15) || (loose && atKm <= 0.5) || (strong && anchorKm <= 25) };
    })
    .filter((s) => s.ok)
    .sort((a, b) => (b.strong - a.strong) || (b.loose - a.loose) || (a.atKm - b.atKm));
  return scored[0]?.p || null;
}
