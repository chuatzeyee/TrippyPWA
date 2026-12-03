// The labelled area fallback (spec 002, D5): when no photo of the venue exists,
// a photo of the nearest landmark with a Wikipedia article, labelled
// "Near {landmark}". Stored apart from the venue photo (trips.extras.areaPhotos)
// so it is never counted or shown as the venue itself. Keyless and free.
import { NOT_A_PHOTO } from "./photo-common.mjs";
import { USER_AGENT } from "./photo-resolver.mjs";

const WIKI_API = "https://en.wikipedia.org/w/api.php";
const RADIUS_M = 500;

/** The nearest page whose lead image is a landscape photo at least 800 px wide. Exported for tests. */
export function pickAreaPage(pages) {
  return [...(pages || [])]
    .sort((a, b) => (a.index ?? 99) - (b.index ?? 99))
    .find((p) => {
      const t = p?.thumbnail;
      const file = String(p?.pageimage || "");
      return t?.source && t.width >= 800 && t.width >= t.height
        && /\.jpe?g$/i.test(file) && !NOT_A_PHOTO.test(file.replace(/_/g, " ")) && !/logo|map|diagram|plan/i.test(file);
    }) || null;
}

/**
 * "109 (department store)" -> "Near 109". A title joining two places with a
 * middle dot, dash or slash keeps the first, so no artefact glyph reaches the UI.
 */
const label = (title) => `Near ${String(title).replace(/\s*\([^)]*\)/g, "").split(/\s*[·•–—/|]\s*/)[0].trim()}`;

/** @returns {Promise<{ url: string, label: string, credit: { via: string, link: string } } | null>} */
export async function resolveAreaPhoto({ lat, lng }, { fetchImpl = fetch } = {}) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  // 0,0 is what a missing coordinate becomes after Number(): a point in the Gulf of Guinea, never a stop.
  if (lat === 0 && lng === 0) return null;
  const url = `${WIKI_API}?action=query&format=json&generator=geosearch&ggscoord=${lat}|${lng}&ggsradius=${RADIUS_M}`
    + "&ggslimit=10&prop=pageimages&piprop=thumbnail|name&pithumbsize=960";
  try {
    const res = await fetchImpl(url, { headers: { "User-Agent": USER_AGENT, accept: "application/json" }, signal: AbortSignal.timeout(6000) });
    if (!res.ok) { res.body?.cancel?.(); return null; }
    const hit = pickAreaPage(Object.values((await res.json())?.query?.pages || {}));
    if (!hit) return null;
    return { url: hit.thumbnail.source, label: label(hit.title), credit: { via: "Wikipedia", link: `https://en.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/ /g, "_"))}` } };
  } catch { return null; }
}
