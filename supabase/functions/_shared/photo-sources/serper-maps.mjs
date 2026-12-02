// Google Maps place photo through Serper /maps (one-off free credits, keys
// rotate in serper.mjs). Linked, not copied; credited to Google Maps.
import { serperPost } from "../serper.mjs";
import { upsizeGoogleThumb } from "../photo-web.mjs";
import { matchPlace } from "../photo-identity.mjs";
import { unavailable, NOTHING } from "./http.mjs";

export const name = "serper";
export const photoSource = "maps";
export const configured = (keys) => Boolean(keys?.serper);

export async function lookup(id, { keys, fetchImpl = fetch, take }) {
  if (!configured(keys)) return unavailable("serper: no key");
  if (!(await take(name))) return unavailable("serper: monthly cap");
  const q = id.city && !id.query.toLowerCase().includes(id.city.toLowerCase()) ? `${id.query} ${id.city}` : id.query;
  const ask = async (zoom) => {
    const body = id.anchor ? { q, ll: `@${id.anchor.lat},${id.anchor.lng},${zoom}z` } : { q };
    const { data, problem } = await serperPost("maps", body, keys.serper, { fetchImpl });
    if (!data) return { problem };
    return { places: (data.places || []).filter((p) => p?.thumbnailUrl).map((p, rank) => ({ title: p.title, lat: p.latitude, lng: p.longitude, rank, raw: p })) };
  };
  let r = await ask(id.coordsTrusted ? 17 : 13);
  // A street-level view finds nothing when the stored point is off: look once more across the city.
  if (r.places && !r.places.length && id.coordsTrusted && (await take(name))) r = await ask(13);
  if (!r.places) return unavailable(`serper: ${String(r.problem).replace(/key \d+: /, "").slice(0, 60)}`);
  const places = r.places;
  const hit = matchPlace(places, id);
  if (!hit) return NOTHING;
  const p = hit.raw;
  const link = p.cid ? `https://maps.google.com/?cid=${p.cid}` : p.placeId ? `https://www.google.com/maps/place/?q=place_id:${p.placeId}` : "";
  return { status: "found", photo: { url: upsizeGoogleThumb(p.thumbnailUrl), source: photoSource, hotlink: true, credit: { via: "Google Maps", link } }, coords: { lat: hit.lat, lng: hit.lng } };
}
