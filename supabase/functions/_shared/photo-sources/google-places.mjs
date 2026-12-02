// Google Places API (New), inside its free monthly allowance (spec 002, D3/D4):
//   1. Text Search, fields id, displayName, location, photos (Text Search Pro: 5,000 free a month)
//   2. Place Photo media with skipHttpRedirect (Place Details Photos: 1,000 free a month)
// Two budget counters ("places-search", "places-photo") stop it before any bill.
// The photo is linked (photoUri), credited to Google Maps and the photo's author.
import { matchPlace } from "../photo-identity.mjs";
import { getJson, unavailable, NOTHING } from "./http.mjs";

const API = "https://places.googleapis.com/v1";
export const name = "places";
export const photoSource = "places";
export const configured = (keys) => Boolean(keys?.places);

export async function lookup(id, { keys, fetchImpl = fetch, take }) {
  if (!configured(keys)) return unavailable("places: no key");
  if (!(await take("places-search"))) return unavailable("places: monthly cap");
  const body = { textQuery: id.city && !id.query.toLowerCase().includes(id.city.toLowerCase()) ? `${id.query} ${id.city}` : id.query, pageSize: 5 };
  if (id.anchor) body.locationBias = { circle: { center: { latitude: id.anchor.lat, longitude: id.anchor.lng }, radius: id.coordsTrusted ? 2000 : 20000 } };
  const search = await getJson("places", `${API}/places:searchText`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": keys.places, "X-Goog-FieldMask": "places.id,places.displayName,places.location,places.photos" },
    body: JSON.stringify(body),
  }, fetchImpl);
  if (search.unavailable) return unavailable(search.unavailable);
  // Only places with photos: a photo-less neighbour ("... Podium") must not shadow the venue.
  const cands = (search.data?.places || []).filter((p) => p?.photos?.length).map((p, rank) => ({ title: p.displayName?.text || "", lat: p.location?.latitude, lng: p.location?.longitude, rank, raw: p }));
  const hit = matchPlace(cands, id);
  const photo = hit?.raw?.photos?.[0];
  if (!photo?.name) return NOTHING;
  if (!(await take("places-photo"))) return unavailable("places: monthly photo cap");
  const media = await getJson("places", `${API}/${photo.name}/media?maxWidthPx=1200&skipHttpRedirect=true&key=${encodeURIComponent(keys.places)}`, {}, fetchImpl);
  if (media.unavailable) return unavailable(media.unavailable);
  if (!/^https:\/\//.test(media.data?.photoUri || "")) return NOTHING;
  const author = photo.authorAttributions?.[0] || {};
  return {
    status: "found",
    photo: { url: media.data.photoUri, source: photoSource, hotlink: true, credit: { via: "Google Maps", creator: author.displayName || "", link: author.uri || `https://www.google.com/maps/place/?q=place_id:${hit.raw.id}` } },
    coords: { lat: hit.lat, lng: hit.lng },
  };
}
