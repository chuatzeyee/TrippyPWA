// fill-transport: planned ways (walk, public, private) to the stops of a trip that have none.
// An imported plan stores no transport options; this fills them in the generator's own shape.
// One call fills one batch of about 20 stops; the app calls again while stops are left.
//
// POST { tripId, after?, firsts? } with the caller's JWT (owner or editor). JWT verification stays ON.
//   firsts: true plans the first stop of each day again from the stay the traveller named, and
//   replaces the way those stops held (they are the only stops this function ever writes over).
//   after: the `next` of the call before, so each call asks for the stops past the last one asked
// 200 { ok: true, filled, left, skipped, none, next, more }
//   left: stops still without options after this call; skipped: stops with no known start;
//   none: stops the model answered with no usable way (a desk, a room: nothing to plan);
//   next: the position of the last stop this call looked at; more: stops in need lie past it
// 400 bad input, 401 no valid session, 403 not owner or editor,
// 429 { ok: false, error: "limit" }, 502 { ok: false, error: "failed", retryable: true }
//
// Without `firsts`, only a stop whose transport_options is empty is written, and the write itself
// is guarded by that (and, for the four one-way fields, by their being empty), so nothing a
// traveller or the generator wrote is replaced. With `firsts`, the first stop of each day that has
// a stay to start from is written over, and no other stop is touched. Booking references, notes and tips never reach the prompt.
// Logs carry counts and timings only.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { callGeminiChain } from "../_shared/generation.ts";
import { bearerToken, corsHeadersFor, json, overDailyLimit, readJsonBody } from "../_shared/http.ts";
import { canEditTrip } from "../_shared/replan.mjs";
import {
  parseRequest, flatStops, needsOf, firstsOf, forgetWays, batchOf, homeOf, isHomeTrip, buildPrompt, cleanOptions, noneOf, writeOf, SCHEMA, SYSTEM_PROMPT,
} from "../_shared/transport-fill.mjs";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") || "";

const admin = createClient(SUPABASE_URL, SERVICE_KEY);

const MAX_BODY_BYTES = 512;
const AI_DEADLINE_MS = 100_000;
const MAX_OUTPUT_TOKENS = 8000;
// Shares the per-account daily bucket of the other small AI helpers (migration 020).
const DAILY_LIMIT = 60;
const STOP_COLUMNS = "id, sort_order, start_time, title, venue_name, venue_address, category, latitude, longitude, getting_there, transport_mode, transport_duration, transport_cost, transport_options";

class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

function log(level: "info" | "warn" | "error", event: string, counts: Record<string, number | string | boolean> = {}) {
  console[level](JSON.stringify({ fn: "fill-transport", event, ...counts }));
}

// Verifies the JWT with GoTrue (anon client getUser). Never trusts claims alone.
async function callerOf(req: Request): Promise<{ id: string; email: string } | null> {
  const token = bearerToken(req);
  if (!token || !SUPABASE_URL || !ANON_KEY) return null;
  try {
    const client = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data, error } = await client.auth.getUser();
    if (error || !data?.user) return null;
    return { id: data.user.id, email: data.user.email || "" };
  } catch {
    return null;
  }
}

async function loadTrip(tripId: string): Promise<any | null> {
  const { data, error } = await admin.from("trips").select("id, user_id, wizard_state, extras").eq("id", tripId).maybeSingle();
  if (error) throw new HttpError(502, "load trip");
  return data;
}

async function mayEdit(trip: any, user: { id: string; email: string }): Promise<boolean> {
  if (trip.user_id === user.id) return true;
  const { data, error } = await admin.from("trip_collaborators")
    .select("role, user_id, invited_email").eq("trip_id", trip.id).eq("role", "editor");
  if (error) throw new HttpError(502, "load access");
  return canEditTrip(trip, data || [], user);
}

async function loadDays(tripId: string): Promise<any[]> {
  const { data, error } = await admin.from("itinerary_days")
    .select(`id, day_number, date, activities(${STOP_COLUMNS})`).eq("trip_id", tripId).order("day_number");
  if (error) throw new HttpError(502, "load plan");
  return data || [];
}

async function loadHome(userId: string): Promise<any | null> {
  const { data } = await admin.from("profiles").select("home_city, home_country").eq("id", userId).maybeSingle();
  return data || null;
}

// One stop: the write lands only while the row still has no options (and, when the one-way
// fields are written too, while they are still empty). Returns whether a row was written.
// `replace` (a first stop planned again from the stay) writes whatever the row holds.
async function writeStop(stop: any, options: unknown[], replace = false): Promise<boolean> {
  const { patch, guard } = writeOf(stop, options, replace);
  let query = admin.from("activities").update(patch).eq("id", stop.id);
  if (!replace) query = stop.transport_options === null ? query.is("transport_options", null) : query.eq("transport_options", "[]");
  for (const column of guard) query = stop[column] === null ? query.is(column, null) : query.eq(column, "");
  const { data, error } = await query.select("id");
  if (error) { log("warn", "write failed", { code: String(error.code || "").slice(0, 12) }); return false; }
  return (data || []).length > 0;
}

async function handle(req: Request): Promise<{ status: number; body: unknown }> {
  if (req.method !== "POST") return { status: 405, body: { ok: false, error: "method" } };
  const { body, status } = await readJsonBody(req, MAX_BODY_BYTES);
  if (status) return { status, body: { ok: false, error: "input" } };
  const input = parseRequest(body);
  if (!input.ok) return { status: 400, body: { ok: false, error: "input" } };

  const user = await callerOf(req);
  if (!user) return { status: 401, body: { ok: false, error: "session" } };
  const trip = await loadTrip(input.tripId);
  if (!trip || !(await mayEdit(trip, user))) return { status: 403, body: { ok: false, error: "access" } };

  const stays = trip.extras?.accommodation || [];
  // firsts: the first stop of each day, planned again from the stay. A trip with no journey to
  // arrive by (no flights, no transport) starts its first day from the stay as well.
  const firsts = input.firsts === true;
  const dayOf = firsts && !trip.extras?.flights && !trip.extras?.transport;
  const stored = flatStops(await loadDays(trip.id));
  const needs = firsts ? firstsOf(stored, stays, dayOf) : needsOf(stored);
  const flat = firsts ? forgetWays(stored, needs) : stored;
  const batch = batchOf(flat, needs, input.after);
  const next = batch.length ? batch[batch.length - 1] : input.after;
  const more = needs.some((i) => i > next);
  if (!batch.length) return { status: 200, body: { ok: true, filled: 0, left: needs.length, skipped: 0, none: 0, next, more: false } };

  if (await overDailyLimit(req, "alternatives", DAILY_LIMIT)) return { status: 429, body: { ok: false, error: "limit" } };
  if (!GEMINI_API_KEY) throw new HttpError(502, "no model key");

  const started = Date.now();
  const state = trip.wizard_state || {};
  const home = homeOf(state, await loadHome(trip.user_id));
  const { prompt, asked, skipped } = buildPrompt({
    flat, batch, stays, dayOf, home, homeTrip: isHomeTrip(state, home),
    destination: [state.destination?.name, state.destination?.country].filter(Boolean).join(", "),
    currency: state.destination?.currencyCode || "", elders: state.elders === true,
  });
  if (!asked.length) return { status: 200, body: { ok: true, filled: 0, left: needs.length, skipped: skipped.length, none: 0, next, more } };

  const result = await callGeminiChain(prompt, SYSTEM_PROMPT, SCHEMA, GEMINI_API_KEY, {
    requireDays: false, maxOutputTokens: MAX_OUTPUT_TOKENS, deadline: started + AI_DEADLINE_MS,
    accept: (data) => Array.isArray(data?.stops),
    onAttempt: ({ model, ms, ok }) => log(ok ? "info" : "warn", ok ? "model ok" : "model failed", { model, ms }),
  });
  if (!result.data) throw new HttpError(502, "model");

  const cleaned = cleanOptions(result.data, asked, flat);
  const written = await Promise.all([...cleaned].map(([i, options]) => writeStop(stored[i].stop, options, firsts)));
  const filled = written.filter(Boolean).length;
  const none = noneOf(result.data, asked, cleaned);
  log("info", "filled", { firsts, asked: asked.length, answered: cleaned.size, filled, none, skipped: skipped.length, left: needs.length - filled, ms: Date.now() - started });
  return { status: 200, body: { ok: true, filled, left: needs.length - filled, skipped: skipped.length, none, next, more } };
}

serve(async (req: Request) => {
  const cors = corsHeadersFor(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { status, body } = await handle(req);
    return json(body, status, cors);
  } catch (err) {
    if (err instanceof HttpError) log("warn", "failed", { status: err.status, at: err.message });
    else log("error", "unexpected", { name: (err as Error)?.name || "Error" });
    return json({ ok: false, error: "failed", retryable: true }, 502, cors);
  }
});
