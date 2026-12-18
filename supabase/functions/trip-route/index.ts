// Walking routes for the Trippy plugin on Even Realities glasses:
//   POST /functions/v1/trip-route        (OPTIONS gets 204; any other method gets 405)
//   body { "v": 1, "t": "<calendar link token>", "from": { "lat", "lng" }, "to": { "lat", "lng" } }
// and the answer is a walking route between the two points, worked out by Geoapify Routing from
// OpenStreetMap data, in the trimmed shape the glasses draw (../_shared/route-answer.mjs).
// In place of "to" a body may carry "board": { "name", "mode" }: the boarding point of a planned
// transport option (a bus stop, a station, a pier), known by name only. It is looked for with
// Geoapify Places among the public transport places within 1.5 km of "from", and the walk leads
// there; the answer then also says "to": { "lat", "lng", "name" }. A name that matches no place
// well answers "unfound" (../_shared/route-board.mjs). Such an ask is two requests to the
// service and counts twice.
// A body of "v": 2 (plugin 0.9.0) is either a find, { "find": { "name", "mode" }, "near": { "lat",
// "lng" } }: where a planned way starts, looked for within 3 km of a place of the plan, answered
// with the place alone; or a route by a way, { "from", "to", "mode": "walk" | "drive" }. A drive
// may be 300 km in a straight line (../_shared/route-request.mjs).
// A body of "v": 3 is a journey by public transport from where the wearer is, { "from", "to",
// "mode": "transit" }: Google Routes is asked first and, when it has no journey, no key, or is
// over its quota, Transitous (../_shared/route-transit-ask.mjs). The answer carries "transit":
// the walks, the rides and the changes in order (../_shared/route-transit.mjs). It needs no
// GEOAPIFY_KEY; without GOOGLE_ROUTES_KEY Transitous alone is asked, and TRANSITOUS_OFF=1
// switches that off. One count of route_ask() for such an ask.
// When neither has a journey, a metro journey in Shanghai or Suzhou is planned here from a
// timetable file (../_shared/route-transit-metro.mjs): cn-metro.json of the private Storage
// bucket "transit-data", read with the service role the first time such an ask comes and kept
// in memory. Without the file the answer is what the two sources said. No request leaves for it
// but that one download, which carries no position.
//
// Deployed with --no-verify-jwt: the plugin holds no Supabase key and no session. The token of
// the wearer's calendar link, in the POST body, is the only credential (calendar_feeds.token,
// migration 029). So the function is no open relay:
//   - A body that is not the contract gets 400. A malformed or unknown token gets 200 with
//     {"v":1,"linked":false}, as the calendar feed does.
//   - Two points more than 100 km apart (300 km for a drive) are refused before anything is looked up.
//   - Each ask is counted by route_ask() (migrations 030 and 031): 30 an hour and 60 a day for an account, 2500 a day
//     for everyone, under the free quota of the service. At a limit route_again() (031) says which
//     limit and for how long, and the Busy answer carries it. A ride (a taxi comes to the traveller)
//     and a name that names no place are answered "unfound" before the count, with no request. Without that function, without the
//     GEOAPIFY_KEY secret or without the database settings the answer is "setup": nothing runs
//     without its limit or its key.
//   - Every failure of a linked request is 200 with "ok": false and a reason (far, none, busy,
//     setup, service, unfound), so the glasses can say what happened.
// The token travels in the body, never in the address: the gateway logs the path only.
// The position of the phone and of the stop (or the name of the boarding point) pass through here
// once and are neither stored nor logged. NEVER LOGGED: the token, the body, a coordinate, a name,
// the address of a request to the service (it holds the key and the positions), an answer of the service, an error message. Only a short
// name and a status or code. Nothing is written to any table but the count of route_ask(): an
// account id and a time. The "last fetched" stamp of the calendar link is not touched.
// All of the logic is in ../_shared/route-answer.mjs (order of the checks),
// ../_shared/route-request.mjs (the body, the limits), ../_shared/route-geoapify.mjs (the
// service) and ../_shared/route-merge.mjs (steps shorter than 20 m merged into the turns that
// matter). This file only reads the request, the settings and the database.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { routeAnswer } from "../_shared/route-answer.mjs";
import { ROUTE_LIMITS } from "../_shared/route-request.mjs";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const GEOAPIFY_KEY = Deno.env.get("GEOAPIFY_KEY") || "";
const GOOGLE_ROUTES_KEY = Deno.env.get("GOOGLE_ROUTES_KEY") || "";
// Transitous needs no key. The switch is for the day its operators ask for fewer requests.
const TRANSITOUS_ON = (Deno.env.get("TRANSITOUS_OFF") || "") !== "1";

const CONFIGURED = SUPABASE_URL !== "" && SERVICE_KEY !== "";
// Made only when configured: createClient throws on an empty address, and the answer must be "setup".
const admin = CONFIGURED ? createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

// A short name and a code, never a message: see the header.
function logProblem(what: string, code: unknown): void {
  console.error("trip-route:", what, typeof code === "string" || typeof code === "number" ? code : "");
}

// The metro timetable (see the header): asked for only when an ask near Shanghai and Suzhou
// reaches the metro step, so trips elsewhere never download it. Kept for the life of the
// instance; a load that failed, was no timetable or took longer than the wait is not tried
// again for ten minutes. Never throws. It logs through the log it is handed, a short name and a
// code: a status of Storage, or one fixed word.
const METRO_BUCKET = "transit-data";
const METRO_FILE = "cn-metro.json";
const METRO_WAIT_MS = 2000;
const METRO_RETRY_MS = 600000;
const METRO_MAX_BYTES = 4000000;
type Log = (what: string, code: unknown) => void;
let metroData: unknown = null;
let metroFailedAt = 0;
let metroLoading: Promise<void> | null = null;

function metroFailed(log: Log, code: unknown): void {
  metroFailedAt = Date.now();
  log("metro file", code);
}

async function downloadMetro(log: Log): Promise<void> {
  try {
    if (!admin) return metroFailed(log, "not configured");
    const { data, error } = await admin.storage.from(METRO_BUCKET).download(METRO_FILE);
    const status = (error as { status?: unknown } | null)?.status;
    if (error || !data) return metroFailed(log, typeof status === "number" ? status : "error");
    if (data.size > METRO_MAX_BYTES) return metroFailed(log, "long");
    const text = await data.text();
    try {
      const file = JSON.parse(text);
      // A file of another version is said once here: the planner would only find no journey.
      if (file?.v === 1) metroData = file;
      else metroFailed(log, "shape");
    } catch {
      metroFailed(log, "parse");
    }
  } catch {
    metroFailed(log, "error");
  }
}

// `msLeft` is what is left of the time of the ask: the wait is no longer than that.
async function loadMetro(log: Log, msLeft: number): Promise<unknown> {
  if (metroData !== null) return metroData;
  if (Date.now() - metroFailedAt < METRO_RETRY_MS) return null;
  const loading = metroLoading ??= downloadMetro(log);
  let timer: number | undefined;
  const late = new Promise<"late">((done) => { timer = setTimeout(() => done("late"), Math.max(0, Math.min(METRO_WAIT_MS, msLeft))); });
  // A download still on its way after the wait goes on, and its file is there for a later ask.
  // One that never ends is let go of: the next try, ten minutes on, starts another.
  if (await Promise.race([loading, late]) === "late") metroFailed(log, "late");
  clearTimeout(timer);
  if (metroLoading === loading) metroLoading = null;
  return metroData;
}

// The body as text, or null when it is longer than the cap or cannot be read. Reading stops at the cap.
async function readCapped(req: Request, maxBytes: number): Promise<string | null> {
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  const whole = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    whole.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(whole);
}

// The owner of the link: the token is the filter, and it goes nowhere else.
async function lookup(token: string): Promise<{ userId: string | null; code?: unknown }> {
  if (!admin) return { userId: null, code: "not configured" };
  const { data, error } = await admin.from("calendar_feeds").select("user_id").eq("token", token).maybeSingle();
  if (error) return { userId: null, code: error.code || "error" };
  return { userId: typeof data?.user_id === "string" ? data.user_id : null };
}

// One ask, counted and recorded in one step by the database.
async function ask(userId: string): Promise<{ data: unknown; code?: unknown }> {
  if (!admin) return { data: null, code: "not configured" };
  const { data, error } = await admin.rpc("route_ask", { p_user_id: userId });
  return error ? { data: null, code: error.code || "error" } : { data };
}

// At a limit: which one, and in how many seconds an ask goes through again. Read only.
async function again(userId: string): Promise<{ data: unknown; code?: unknown }> {
  if (!admin) return { data: null, code: "not configured" };
  const { data, error } = await admin.rpc("route_again", { p_user_id: userId });
  return error ? { data: null, code: error.code || "error" } : { data };
}

serve(async (req: Request) => {
  const text = req.method === "POST" ? await readCapped(req, ROUTE_LIMITS.bodyBytes) : null;
  const answer = await routeAnswer({ method: req.method, text }, {
    configured: CONFIGURED,
    key: GEOAPIFY_KEY,
    googleKey: GOOGLE_ROUTES_KEY,
    transitous: TRANSITOUS_ON,
    metro: loadMetro,
    now: () => Date.now(),
    lookup,
    ask,
    again,
    fetchImpl: fetch,
    timeout: (ms: number) => AbortSignal.timeout(ms),
    log: logProblem,
  });
  return new Response(answer.body, { status: answer.status, headers: answer.headers });
});
