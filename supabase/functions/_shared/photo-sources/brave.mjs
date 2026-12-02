// Web images from Brave Image Search (US$5 free credit a month, about 1,000
// searches), only from pages that name the venue, confirmed by the vision check.
import { looseNameMatch, strongNameMatch } from "../photo-identity.mjs";
import { getJson, unavailable, NOTHING } from "./http.mjs";

export const name = "brave";
export const photoSource = "web";
export const configured = (keys) => Boolean(keys?.brave);

const NOT_A_PHOTO_URL = /\.svg(\?|$)|logo|icon|sprite|avatar|favicon|placeholder|banner|badge|qr[-_]?code|map[-_]/i;
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

/**
 * A page names the venue: every distinctive word, or a loose match that shares
 * at least two of them (one shared word like "courtyard" is not enough).
 */
export function pageNamesVenue(page, id) {
  if (strongNameMatch(page, id)) return true;
  const words = new Set(String(page).toLowerCase().normalize("NFKC").split(/[^\p{L}\p{N}]+/u));
  const shared = id.distinct.filter((t) => words.has(t)).length;
  return shared >= Math.min(2, id.distinct.length) && id.names.some((n) => looseNameMatch(page, n));
}

/**
 * Up to 4 images from result pages whose title or address names the venue in
 * full (every distinctive word), so "Longhu Courtyard Restaurant" never takes a
 * "Courtyard by Marriott" page. Exported for tests.
 */
export function braveCandidates(json, id) {
  const out = [];
  const seen = new Set();
  for (const r of json?.results || []) {
    const img = r?.properties?.url;
    const page = `${r?.title || ""} ${decodeURIComponent(String(r?.url || "")).replace(/[-_/]+/g, " ")}`;
    if (!/^https:\/\//.test(img || "") || NOT_A_PHOTO_URL.test(img) || seen.has(img)) continue;
    if (!pageNamesVenue(page, id)) continue;
    seen.add(img);
    out.push({ url: img, source: photoSource, hotlink: true, credit: { via: hostOf(r.url), link: r.url } });
  }
  return out.slice(0, 4);
}

export async function lookup(id, { keys, fetchImpl = fetch, take, vision }) {
  if (!configured(keys)) return unavailable("brave: no key");
  if (!(await take(name))) return unavailable("brave: monthly cap");
  const q = `${id.query} ${id.city || ""}`.trim();
  const r = await getJson("brave", `https://api.search.brave.com/res/v1/images/search?q=${encodeURIComponent(q)}&count=20&safesearch=strict`, {
    headers: { Accept: "application/json", "X-Subscription-Token": keys.brave },
  }, fetchImpl);
  if (r.unavailable) return unavailable(r.unavailable);
  const cands = braveCandidates(r.data, id);
  return cands.length ? vision(cands, id) : NOTHING;
}
