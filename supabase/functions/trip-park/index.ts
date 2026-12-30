// Rides of a theme park for the Trippy plugin on Even Realities glasses:
//   POST /functions/v1/trip-park        (OPTIONS gets 204; any other method gets 405)
//   body { "v": 1, "t": "<calendar link token>", "stop": { "title", "venue", "lat", "lng" } }
// and the answer names the park of ThemeParks.wiki the stop is and lists its rides with their
// queue times and places, shortest queue first (../_shared/park-answer.mjs has the contract).
//
// Deployed with --no-verify-jwt: the plugin holds no Supabase key and no session. The token of
// the wearer's calendar link, in the POST body, is the only credential, as in trip-route. A body
// that is not the contract gets 400; a malformed or unknown token gets 200 {"v":1,"linked":false}.
// Nothing is written to any table and no position of the phone is read. What leaves for
// api.themeparks.wiki is the id of a park and nothing of the wearer. Answers of that service are
// kept in the memory of the instance: the list of parks a day, a feed a minute.
// NEVER LOGGED: the token, the body, a name, a coordinate. Only a short word and a code.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { PARK_API, PARK_LIMITS, newParkCache, parkAnswer } from "../_shared/park-answer.mjs";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const CONFIGURED = SUPABASE_URL !== "" && SERVICE_KEY !== "";
const admin = CONFIGURED ? createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
const cache = newParkCache();

function logProblem(what: string, code: unknown): void {
  console.error("trip-park:", what, typeof code === "string" || typeof code === "number" ? code : "");
}

async function lookup(token: string): Promise<{ userId: string | null; code?: unknown }> {
  if (!admin) return { userId: null, code: "not configured" };
  const { data, error } = await admin.from("calendar_feeds").select("user_id").eq("token", token).maybeSingle();
  if (error) return { userId: null, code: error.code || "error" };
  return { userId: typeof data?.user_id === "string" ? data.user_id : null };
}

// One GET of the public feed. The path is built here from ids of that service alone.
async function getJson(path: string): Promise<unknown> {
  const response = await fetch(`${PARK_API}${path}`, { signal: AbortSignal.timeout(PARK_LIMITS.fetchMs), headers: { "User-Agent": "Trippy (trip-park; github.com/chuatzeyee/TrippyPWA)" } });
  if (!response.ok) throw new Error("park feed");
  return await response.json();
}

serve(async (req: Request) => {
  let text: string | null = null;
  if (req.method === "POST") {
    text = await req.text().catch(() => null);
    if (text !== null && text.length > PARK_LIMITS.bodyBytes) text = null;
  }
  const answer = await parkAnswer({ method: req.method, text }, { configured: CONFIGURED, lookup, getJson, now: () => Date.now(), cache, log: logProblem });
  return new Response(answer.body, { status: answer.status, headers: answer.headers });
});
