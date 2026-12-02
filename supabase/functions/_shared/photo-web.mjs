// Web venue photos, used only after the licensed sources (photo-resolver.mjs)
// found nothing:
//   1. Serper /maps: the Google Maps place at the venue's coordinates and its
//      photo. Anchored by location, so the right place is very likely.
//   2. Tavily web search with images: pages that name the venue (its own
//      site, Tabelog, blogs, guides), each image confirmed by a Gemini vision
//      check before use.
// These photos belong to their owners and are NOT copied into Storage: the
// app links them with a credit and a link to the source page. A broken link
// falls back to the placeholder in the app.
import { serperPost } from "./serper.mjs";
import { nameMatches, safeFetch, readCapped, imageDims, looksLikePhoto, MAX_IMAGE_BYTES } from "./photo-resolver.mjs";

const TAVILY_SEARCH = "https://api.tavily.com/search";
const GEMINI_API = "https://generativelanguage.googleapis.com/v1beta/models";
const TIMEOUT_MS = 10_000;
const VISION_TIMEOUT_MS = 25_000;
const PREVIEW_BYTES = 900_000;

function haversineKm(lat1, lng1, lat2, lng2) {
  const r = (d) => (d * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Name matching lives in photo-identity.mjs; re-exported for older callers and tests.
import { looseNameMatch } from "./photo-identity.mjs";
export { looseNameMatch };

/** A Google user-content thumbnail at a usable size: exactly 960 x 720, cropped ("-p"), so a portrait photo is not 504 px wide. */
export function upsizeGoogleThumb(url) {
  const u = String(url || "");
  if (!/googleusercontent\.com\//.test(u)) return u;
  return /=([wsh]\d|[wh]\d+-)/.test(u) ? u.replace(/=[^=/]*$/, "=w960-h720-p-k-no") : `${u}=w960-h720-p-k-no`;
}

/**
 * The Serper /maps place that is the venue: within 80 m of its coordinates,
 * or within 2 km with a matching name. Exported for tests.
 */
export function pickSerperPlace(places, { names, lat, lng }) {
  const scored = (places || [])
    .filter((p) => p && p.thumbnailUrl && Number.isFinite(p.latitude) && Number.isFinite(p.longitude))
    .map((p, rank) => ({ p, rank, km: haversineKm(lat, lng, p.latitude, p.longitude), named: names.some((n) => looseNameMatch(p.title, n)) }))
    // Google's best match for the name, right at the venue, is the venue even
    // when it is written differently (Japanese-only titles, other spellings).
    .filter(({ km, named, rank }) => km <= 0.08 || (rank === 0 && km <= 0.15) || (named && km <= 2))
    .sort((a, b) => (b.named - a.named) || (a.km - b.km));
  return scored[0]?.p || null;
}

/** Google Maps place photo via Serper, or null. `key`: one key or several, comma separated (serper.mjs). */
export async function serperMapsPhoto({ query, names, lat, lng }, key, fetchImpl = fetch) {
  if (!key || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  try {
    const { data } = await serperPost("maps", { q: query, ll: `@${lat},${lng},17z` }, key, { fetchImpl, timeoutMs: TIMEOUT_MS });
    if (!data) return null;
    const place = pickSerperPlace(data.places, { names: names?.length ? names : [query], lat, lng });
    if (!place) return null;
    const link = place.cid ? `https://maps.google.com/?cid=${place.cid}` : place.placeId ? `https://www.google.com/maps/place/?q=place_id:${place.placeId}` : "";
    return { url: upsizeGoogleThumb(place.thumbnailUrl), source: "maps", hotlink: true, credit: { via: "Google Maps", link } };
  } catch { return null; }
}

const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const NOT_A_PHOTO_URL = /\.svg(\?|$)|logo|icon|sprite|avatar|favicon|placeholder|banner|badge|qr[-_]?code|map[-_]/i;

/**
 * Image candidates from a Tavily response: only images from result pages whose
 * title or URL names the venue, at most 2 per page. Exported for tests.
 */
export function tavilyCandidates(json, { names }) {
  const out = [];
  for (const r of json?.results || []) {
    const page = `${r.title || ""} ${decodeURIComponent(String(r.url || "")).replace(/[-_/]+/g, " ")}`;
    if (!names.some((n) => looseNameMatch(page, n))) continue;
    for (const img of (r.images || []).slice(0, 2)) {
      const url = typeof img === "string" ? img : img?.url;
      if (!/^https:\/\//.test(url || "") || NOT_A_PHOTO_URL.test(url)) continue;
      out.push({ url, source: "web", hotlink: true, description: typeof img === "object" ? img.description || "" : "", credit: { via: hostOf(r.url), link: r.url } });
    }
  }
  const seen = new Set();
  return out.filter((c) => !seen.has(c.url) && seen.add(c.url)).slice(0, 4);
}

export async function tavilyPhotos({ query, names, city }, key, fetchImpl = fetch) {
  if (!key) return [];
  try {
    const res = await fetchImpl(TAVILY_SEARCH, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query: `${query} ${city || ""}`.trim(), include_images: true, include_image_descriptions: true, max_results: 6, search_depth: "basic" }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) { res.body?.cancel(); return []; }
    return tavilyCandidates(await res.json(), { names: names?.length ? names : [query] });
  } catch { return []; }
}

/** Downloaded preview for the vision check, only if it is a real photo. */
async function preview(url) {
  try {
    const res = await safeFetch(url, {}, TIMEOUT_MS);
    if (!res?.ok) { res?.body?.cancel(); return null; }
    const type = (res.headers.get("content-type") || "").split(";")[0].trim();
    if (!/^image\/(jpeg|png|webp)$/.test(type)) { res.body?.cancel(); return null; }
    const bytes = await readCapped(res, Math.min(PREVIEW_BYTES, MAX_IMAGE_BYTES));
    if (!bytes || !looksLikePhoto(imageDims(bytes), bytes.byteLength, type)) return null;
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { mimeType: type, data: btoa(bin) };
  } catch { return null; }
}

const VISION_SCHEMA = {
  type: "object",
  properties: { images: { type: "array", items: { type: "object", properties: { index: { type: "integer" }, ok: { type: "boolean" } }, required: ["index", "ok"] } } },
  required: ["images"],
};

// Used when a caller names no model. Flash-Lite answers in about a second and
// stayed up on 2026-12-02 while every Flash model returned 503 for hours.
export const VISION_DEFAULT_MODELS = ["gemini-3.5-flash-lite", "gemini-2.5-flash-lite"];

/** Models to try, in order: `models` when given, else `model`, else the default list. Blanks and repeats removed. */
export function visionModels({ models, model } = {}, fallback = VISION_DEFAULT_MODELS) {
  const list = Array.isArray(models) && models.length ? models : model ? [model] : fallback;
  return [...new Set(list.filter((m) => typeof m === "string" && m.trim()))];
}

// Least time worth giving a further model inside one check's time limit.
const MIN_CALL_MS = 3000;

// Busy, over quota or down: another model may well answer.
const tryNextModel = (status) => status === 429 || status >= 500;
const replyText = (json) => (json?.candidates?.[0]?.content?.parts || []).filter((p) => !p?.thought).map((p) => p?.text || "").join("");

function safeParse(parse, text) {
  try { return parse(text) ?? null; } catch { return null; }
}

/** One generateContent call on one model: { ok, value } or { ok: false, final, reason }. */
async function geminiAttempt(model, geminiKey, body, { timeoutMs, parse, fetchImpl }) {
  try {
    const res = await fetchImpl(`${GEMINI_API}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) { res.body?.cancel(); return { ok: false, final: !tryNextModel(res.status), reason: `http ${res.status}` }; }
    const value = safeParse(parse, replyText(await res.json()));
    return value === null ? { ok: false, final: false, reason: "bad answer" } : { ok: true, value };
  } catch (err) {
    return { ok: false, final: false, reason: err?.name === "TimeoutError" ? "timeout" : "bad answer" };
  }
}

/**
 * The same generateContent request on each model in turn, until one gives an
 * answer `parse` accepts (anything but null). Moves on after HTTP 429 or 5xx,
 * a timeout, a network error or an unusable reply; any other HTTP error
 * (a bad request) would fail on every model, so it stops there. timeoutMs is
 * the limit for all models together; a further model is tried only while at
 * least minCallMs of it is left. Node and Deno.
 * @returns {Promise<{ ok: true, value: any, model: string } | { ok: false, reason: string }>}
 */
export async function geminiFirstAnswer(models, geminiKey, body, { timeoutMs, parse, fetchImpl = fetch, minCallMs = MIN_CALL_MS, now = Date.now }) {
  // timeoutMs bounds the whole check, not each model, so a slow model never
  // makes a check (or a resolve-trip-photos run) take longer than before.
  const deadline = now() + timeoutMs;
  let reason = "no model";
  for (const model of models) {
    const left = deadline - now();
    if (left < minCallMs && reason !== "no model") break;
    const r = await geminiAttempt(model, geminiKey, body, { timeoutMs: Math.max(left, 1), parse, fetchImpl });
    if (r.ok) return { ok: true, value: r.value, model };
    reason = r.reason;
    if (r.final) break;
  }
  return { ok: false, reason };
}

const VISION_PROMPT = (query, category, city) => `These images were found on web pages about "${query}", a ${category || "place"} in ${city || "the destination"}. For each image, ok = true only if it is a real photo of this venue: its outside, its inside, or its own food, drinks or products. ok = false for: a logo, menu, map, screenshot or text graphic; people posing or any person as the main subject; a stock photo, or any image with a watermark or stock-site text; a sign, storefront or building showing a DIFFERENT business name than this venue; a different place; a generic dish or scene that could be anywhere and gives no sense of this venue; a vehicle (bus, tram, boat) as the main subject; a construction site or hoarding; a sign on its own; or a close-up of an object or detail that does not show what the place looks like. When unsure, ok = false.`;

// A parsed verdict list, even an empty one, is a clean answer: no next model.
const parseVerdicts = (text) => {
  const images = JSON.parse(text)?.images;
  return Array.isArray(images) ? images : [];
};

/**
 * First candidate a Gemini vision check confirms shows this venue (outside,
 * inside or its own food and drinks) as a real photo. Tri-state, so a failed
 * check is never mistaken for "no good image":
 *   { status: 'found', photo } | { status: 'nothing' } | { status: 'unavailable', reason }
 * `models` (or one `model`) are tried in order; 'unavailable' only when every one failed.
 */
export async function visionCheck(cands, { query, category, city }, { geminiKey, models, model } = {}, fetchImpl = fetch) {
  if (!cands.length) return { status: "nothing" };
  if (!geminiKey) return { status: "unavailable", reason: "vision: no key" };
  const previews = await Promise.all(cands.map((c) => preview(c.url)));
  const sent = cands.filter((_, i) => previews[i]);
  if (!sent.length) return { status: "nothing" };
  const parts = [{ text: VISION_PROMPT(query, category, city) }];
  previews.filter(Boolean).forEach((inlineData, i) => parts.push({ text: `Image ${i}:` }, { inlineData }));
  const body = { contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json", responseJsonSchema: VISION_SCHEMA, maxOutputTokens: 512 } };
  const answer = await geminiFirstAnswer(visionModels({ models, model }), geminiKey, body, { timeoutMs: VISION_TIMEOUT_MS, parse: parseVerdicts, fetchImpl });
  if (!answer.ok) return { status: "unavailable", reason: `vision: ${answer.reason}` };
  const okIndex = answer.value.filter((v) => v?.ok).map((v) => v.index).sort((a, b) => a - b)[0];
  return Number.isInteger(okIndex) && sent[okIndex] ? { status: "found", photo: sent[okIndex] } : { status: "nothing" };
}

/** visionCheck as a plain pick: the photo, or null for any other outcome. */
export async function visionPick(cands, place, opts) {
  const r = await visionCheck(cands, place, opts);
  return r.status === "found" ? r.photo : null;
}

/**
 * Best web photo for a venue, or null: Serper first (exact place), then Tavily
 * with the vision check. Each source runs only if its key is set.
 */
export async function resolveWebPhoto(place, { serperKey = "", tavilyKey = "", geminiKey = "", models, model = "" } = {}) {
  const names = [...new Set([place.query, ...(place.names || [])].filter(Boolean))];
  const maps = await serperMapsPhoto({ ...place, names }, serperKey);
  if (maps) return maps;
  const web = await tavilyPhotos({ ...place, names }, tavilyKey);
  return web.length ? visionPick(web, place, { geminiKey, models, model }) : null;
}
