// Web images from pages that name the venue (Tavily, 1,000 free searches a
// month), each confirmed by the vision check before use. Linked, credited to the page.
import { tavilyCandidates } from "../photo-web.mjs";
import { pageNamesVenue } from "./brave.mjs";
import { getJson, unavailable, NOTHING } from "./http.mjs";

export const name = "tavily";
export const photoSource = "web";
export const configured = (keys) => Boolean(keys?.tavily);

export async function lookup(id, { keys, fetchImpl = fetch, take, vision }) {
  if (!configured(keys)) return unavailable("tavily: no key");
  if (!(await take(name))) return unavailable("tavily: monthly cap");
  const r = await getJson("tavily", "https://api.tavily.com/search", {
    method: "POST",
    headers: { Authorization: `Bearer ${keys.tavily}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: `${id.query} ${id.city || ""}`.trim(), include_images: true, include_image_descriptions: true, max_results: 6, search_depth: "basic" }),
  }, fetchImpl);
  if (r.unavailable) return unavailable(r.unavailable);
  // Only pages that name the venue (see pageNamesVenue).
  const named = (r.data?.results || []).filter((x) => pageNamesVenue(`${x?.title || ""} ${decodeURIComponent(String(x?.url || "")).replace(/[-_/]+/g, " ")}`, id));
  const cands = tavilyCandidates({ results: named }, { names: id.names });
  return cands.length ? vision(cands, id) : NOTHING;
}
