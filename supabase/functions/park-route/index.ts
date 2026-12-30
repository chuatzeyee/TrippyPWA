// Walking routes inside a theme park, for the Rides map of the Trippy website:
//   POST /functions/v1/park-route   body { "from": { "lat", "lng" }, "to": { "lat", "lng" } }
// The answer is the walking route of trip-route (../_shared/route-answer.mjs): the same checks,
// the same service (Geoapify, on OpenStreetMap data), the same count of asks for an account
// (route_ask(), migrations 030 and 031) and the same answers, "linked": true with a route or
// "ok": false with a reason.
//
// Deployed WITH JWT verification: only a signed-in person can ask, and the account of the session
// is the one counted. trip-route takes the calendar link of the glasses instead; here the session
// stands in its place, so the body carries no link.
// The two positions (the phone and the ride) pass through here once and are neither stored nor
// logged. NEVER LOGGED: the body, a coordinate, the address of a request to the service, an
// answer of the service, an error message. Only a short name and a status or code.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeadersFor, getCallerUserId, json } from "../_shared/http.ts";
import { routeAnswer } from "../_shared/route-answer.mjs";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const GEOAPIFY_KEY = Deno.env.get("GEOAPIFY_KEY") || "";
const CONFIGURED = SUPABASE_URL !== "" && SERVICE_KEY !== "";
const admin = CONFIGURED ? createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
const BODY_BYTES = 400;
// routeAnswer wants the link of the glasses in the body; the session has already said who asks.
const SESSION = "0".repeat(64);

const point = (value: unknown): { lat: number; lng: number } | null => {
  const at = value as { lat?: unknown; lng?: unknown } | null;
  const lat = at?.lat, lng = at?.lng;
  return typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
};

function logProblem(what: string, code: unknown): void {
  console.error("park-route:", what, typeof code === "string" || typeof code === "number" ? code : "");
}

serve(async (req: Request) => {
  const cors = corsHeadersFor(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, cors);
  const userId = await getCallerUserId(req);
  if (!userId) return json({ error: "Unauthorized" }, 401, cors);

  let from = null, to = null;
  try {
    const text = await req.text();
    if (text.length > BODY_BYTES) return json({ v: 1, ok: false, reason: "request" }, 400, cors);
    const body = JSON.parse(text);
    from = point(body?.from);
    to = point(body?.to);
  } catch {
    return json({ v: 1, ok: false, reason: "request" }, 400, cors);
  }
  if (!from || !to) return json({ v: 1, ok: false, reason: "request" }, 400, cors);

  const answer = await routeAnswer({ method: "POST", text: JSON.stringify({ v: 2, t: SESSION, from, to, mode: "walk" }) }, {
    configured: CONFIGURED,
    key: GEOAPIFY_KEY,
    googleKey: "",
    transitous: false,
    metro: async () => null,
    now: () => Date.now(),
    lookup: async () => ({ userId }),
    ask: async (id: string) => {
      if (!admin) return { data: null, code: "not configured" };
      const { data, error } = await admin.rpc("route_ask", { p_user_id: id });
      return error ? { data: null, code: error.code || "error" } : { data };
    },
    again: async (id: string) => {
      if (!admin) return { data: null, code: "not configured" };
      const { data, error } = await admin.rpc("route_again", { p_user_id: id });
      return error ? { data: null, code: error.code || "error" } : { data };
    },
    fetchImpl: fetch,
    timeout: (ms: number) => AbortSignal.timeout(ms),
    log: logProblem,
  });
  return new Response(answer.body, { status: answer.status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
});
