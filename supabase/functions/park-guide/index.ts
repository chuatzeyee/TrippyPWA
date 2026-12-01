// Theme park guides for a trip the caller owns. For each theme park stop not
// yet in trips.extras.parkGuides (three at most per call):
//   - Serper /search: the park's official map page or PDF (linked, not copied)
//   - Serper /images + a Gemini vision check: a map image of the park (linked
//     with a credit and its source page, like web venue photos)
//   - Gemini: a suggested route, crowd tips and Express pass advice
// Each park is stored once, found or not, so it is never searched again:
// extras.parkGuides[key] = { name, page, image, guide, at }. The write is a
// compare-and-swap on updated_at (trip-row.mjs), so other extras writers keep
// their keys. Pure parts: ../_shared/park-guide.mjs.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { bearerToken, corsHeadersFor, json, overDailyLimit } from "../_shared/http.ts";
import { callGemini, GEMINI_FALLBACK_MODEL, GEMINI_PRIMARY_MODEL } from "../_shared/generation.ts";
import { canCheckDns, imageDims, readCapped, safeFetch } from "../_shared/photo-resolver.mjs";
import { updateRowVersioned } from "../_shared/trip-row.mjs";
import {
  cleanGuide, GUIDE_SCHEMA, GUIDE_SYSTEM_PROMPT, guidePrompt, mapImageCandidates, mapVisionPrompt, pickMapPage, themeParks,
} from "../_shared/park-guide.mjs";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") || "";
const SERPER_API_KEY = Deno.env.get("SERPER_API_KEY") || "";
const GEMINI_API = "https://generativelanguage.googleapis.com/v1beta/models";

const PARKS_PER_CALL = 3;
const DAILY_LIMIT = 30;              // counted in the "alternatives" bucket (migration 020 knows only chat and alternatives)
const SEARCH_TIMEOUT_MS = 10_000;
const VISION_TIMEOUT_MS = 30_000;
const GUIDE_TIMEOUT_MS = 40_000;
const MAP_PREVIEW_BYTES = 4_000_000; // park maps are big, detailed images
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const admin = createClient(SUPABASE_URL, SERVICE_KEY);

async function isTripOwner(token: string, tripId: string): Promise<boolean> {
  if (!token) return false;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) return false;
  const { data: trip } = await admin.from("trips").select("user_id").eq("id", tripId).single();
  return trip?.user_id === data.user.id;
}

async function serper(path: "search" | "images", q: string): Promise<any> {
  if (!SERPER_API_KEY) return null;
  try {
    const res = await fetch(`https://google.serper.dev/${path}`, {
      method: "POST",
      headers: { "X-API-KEY": SERPER_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ q, num: 10 }),
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    });
    return res.ok ? await res.json() : (res.body?.cancel(), null);
  } catch { return null; }
}

// A link the app will open must still answer.
async function stillThere(url: string): Promise<boolean> {
  try {
    const res = await safeFetch(url, {}, SEARCH_TIMEOUT_MS);
    res?.body?.cancel();
    return Boolean(res?.ok);
  } catch { return false; }
}

async function mapPreview(url: string) {
  try {
    const res = await safeFetch(url, {}, SEARCH_TIMEOUT_MS);
    if (!res?.ok) { res?.body?.cancel(); return null; }
    const type = (res.headers.get("content-type") || "").split(";")[0].trim();
    if (!/^image\/(jpeg|png|webp)$/.test(type)) { res.body?.cancel(); return null; }
    const bytes = await readCapped(res, MAP_PREVIEW_BYTES);
    const dims = bytes && imageDims(bytes);
    if (!dims || dims.width < 800) return null;
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { inlineData: { mimeType: type, data: btoa(bin) }, width: dims.width, height: dims.height };
  } catch { return null; }
}

const VISION_SCHEMA = {
  type: "object",
  properties: { images: { type: "array", items: { type: "object", properties: { index: { type: "integer" }, ok: { type: "boolean" } }, required: ["index", "ok"] } } },
  required: ["images"],
};

// The first candidate the vision check confirms is this park's own map. Any failure rejects.
async function confirmedMap(name: string) {
  const cands = mapImageCandidates(await serper("images", `${name} park map`), name);
  const previews = await Promise.all(cands.map((c) => mapPreview(c.url)));
  const sent = cands.map((c, i) => ({ ...c, preview: previews[i] })).filter((c) => c.preview);
  if (!sent.length || !GEMINI_API_KEY) return null;
  const parts: any[] = [{ text: mapVisionPrompt(name) }];
  sent.forEach((c, i) => parts.push({ text: `Image ${i}:` }, { inlineData: c.preview!.inlineData }));
  try {
    const res = await fetch(`${GEMINI_API}/${GEMINI_FALLBACK_MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json", responseJsonSchema: VISION_SCHEMA, maxOutputTokens: 512 } }),
      signal: AbortSignal.timeout(VISION_TIMEOUT_MS),
    });
    if (!res.ok) { res.body?.cancel(); return null; }
    const text = ((await res.json()).candidates?.[0]?.content?.parts || []).filter((p: any) => !p.thought).map((p: any) => p.text || "").join("");
    const ok = (JSON.parse(text).images || []).filter((v: any) => v.ok).map((v: any) => v.index).sort((a: number, b: number) => a - b)[0];
    const pick = Number.isInteger(ok) ? sent[ok] : null;
    return pick ? { url: pick.url, page: pick.page, domain: pick.domain, width: pick.preview!.width, height: pick.preview!.height } : null;
  } catch { return null; }
}

async function officialMapPage(name: string) {
  const page = pickMapPage(await serper("search", `${name} park map`), name);
  return page && await stillThere(page.url) ? page : null;
}

async function parkAdvice(park: { name: string; date: string }, city: string) {
  const weekday = park.date ? WEEKDAYS[new Date(`${park.date}T00:00:00Z`).getUTCDay()] : "";
  const prompt = guidePrompt({ name: park.name, city, date: park.date, weekday });
  let { data } = await callGemini(prompt, GUIDE_SYSTEM_PROMPT, GUIDE_SCHEMA, GEMINI_API_KEY, GEMINI_PRIMARY_MODEL, 4_000, false, GUIDE_TIMEOUT_MS);
  if (!data) ({ data } = await callGemini(prompt, GUIDE_SYSTEM_PROMPT, GUIDE_SCHEMA, GEMINI_API_KEY, GEMINI_FALLBACK_MODEL, 4_000, false, GUIDE_TIMEOUT_MS));
  return cleanGuide(data);
}

serve(async (req: Request) => {
  const cors = corsHeadersFor(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { tripId } = await req.json().catch(() => ({}));
    if (typeof tripId !== "string" || !/^[0-9a-f-]{36}$/i.test(tripId)) return json({ ok: false, error: "tripId required" }, 400, cors);
    if (!(await isTripOwner(bearerToken(req), tripId))) return json({ ok: false, error: "Unauthorized" }, 401, cors);
    if (!GEMINI_API_KEY || !canCheckDns()) return json({ ok: false, error: "unavailable" }, 503, cors);

    const { data: trip } = await admin.from("trips")
      .select("extras, wizard_state, itinerary_days(date, day_number, activities(title, venue_name, category))").eq("id", tripId).single();
    const done = trip?.extras?.parkGuides || {};
    const days = [...(trip?.itinerary_days || [])].sort((a: any, b: any) => a.day_number - b.day_number);
    const todo = themeParks(days).filter((p) => !done[p.key]).slice(0, PARKS_PER_CALL);
    if (!todo.length) return json({ ok: true, parkGuides: done, remaining: 0 }, 200, cors);
    if (await overDailyLimit(req, "alternatives", DAILY_LIMIT)) return json({ ok: false, error: "limit" }, 429, cors);

    const ws = trip?.wizard_state || {};
    const city = String((ws.multiCity ? ws.destinations?.[0]?.name : ws.destination?.name) || "");
    const at = new Date().toISOString().slice(0, 10);
    const found = await Promise.all(todo.map(async (p) => {
      const [page, image, guide] = await Promise.all([officialMapPage(p.name), confirmedMap(p.name), parkAdvice(p, city)]);
      return [p.key, { name: p.name, page, image, guide, at }] as const;
    }));

    const { written, row } = await updateRowVersioned(admin, {
      table: "trips", id: tripId, columns: "extras",
      change: (fresh: any) => ({ extras: { ...(fresh.extras || {}), parkGuides: { ...(fresh.extras?.parkGuides || {}), ...Object.fromEntries(found) } } }),
      log: (msg: string, detail?: string) => console.error("park-guide:", msg, detail || ""),
    });
    const parkGuides = { ...(row?.extras?.parkGuides || done), ...Object.fromEntries(found) };
    const remaining = themeParks(days).filter((p) => !parkGuides[p.key]).length;
    return json({ ok: written, parkGuides, remaining, ...(written ? {} : { error: "failed" }) }, written ? 200 : 500, cors);
  } catch (err: any) {
    console.error("park-guide failed", err?.message);
    return json({ ok: false, error: "failed" }, 500, cors);
  }
});
