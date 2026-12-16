// replan-days (spec 003, US2): a proposal for re-planning a few days of a trip
// around its bookings. Writes nothing to the plan; the app shows a preview and
// saves with the replace_days RPC when the traveller confirms.
//
// POST { tripId, days: [n...] } with the caller's JWT (owner or editor).
// 200 { ok: true, days: [{ day_number, title, theme, activities }] }
// 400 bad input, 401 no valid session, 403 not owner or editor, 409 a day is
// in the past, 429 daily budget for the trip used up, 502 the AI failed (retry).
//
// Privacy (FR-019): refs, links, seats and bags are stripped before any
// prompt; logs carry counts and timings only.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  buildPromptAndSchema, callGemini, callGeminiChain, validateItinerary, dedupeFoodVenues, toDbDays,
  accommodationVenues, FETCH_TIMEOUT, GEMINI_MODEL_CHAIN, GEMINI_PRIMARY_MODEL,
} from "../_shared/generation.ts";
import { bearerToken, corsHeadersFor, json, readJsonBody } from "../_shared/http.ts";
import { updateRowVersioned } from "../_shared/trip-row.mjs";
import { bookingFacts, factsByDay } from "../_shared/booking-facts.mjs";
import {
  parseReplanRequest, contiguousRanges, pastDays, canEditTrip, bumpReplanCalls,
  stripPersonal, isKept, replanBlock, mergeDay,
} from "../_shared/replan.mjs";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") || "";

const admin = createClient(SUPABASE_URL, SERVICE_KEY);

const MAX_BODY_BYTES = 2048;
// Wall clock is 150s; stop the AI in time to answer. The Flash-Lite models are
// faster (about 30s for a packed 4-day range), so the first try leaves them room.
const AI_DEADLINE_MS = 140_000;
const FALLBACK_RESERVE_MS = 35_000;
const MIN_CALL_MS = 15_000;
const MAX_OUTPUT_TOKENS = 40_000;

class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

function log(level: "info" | "warn" | "error", event: string, counts: Record<string, number | string | boolean> = {}) {
  console[level](JSON.stringify({ fn: "replan-days", event, ...counts }));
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
  const { data, error } = await admin.from("trips")
    .select("id, user_id, wizard_state, start_date, end_date, extras").eq("id", tripId).maybeSingle();
  if (error) throw new HttpError(502, "Could not load the trip, please try again");
  return data;
}

async function mayEdit(trip: any, user: { id: string; email: string }): Promise<boolean> {
  if (trip.user_id === user.id) return true;
  const { data, error } = await admin.from("trip_collaborators")
    .select("role, user_id, invited_email").eq("trip_id", trip.id).eq("role", "editor");
  if (error) throw new HttpError(502, "Could not check access, please try again");
  return canEditTrip(trip, data || [], user);
}

async function loadDays(tripId: string): Promise<any[]> {
  const { data, error } = await admin.from("itinerary_days")
    .select("id, day_number, date, title, theme, activities(*)").eq("trip_id", tripId).order("day_number");
  if (error) throw new HttpError(502, "Could not load the plan, please try again");
  return (data || []).map((d: any) => ({
    ...d,
    activities: [...(d.activities || [])].sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
  }));
}

// Counts this call against the trip's daily re-plan budget. A write that keeps
// losing races is let through: this is a cost guard, not access control.
async function overBudget(tripId: string, today: string): Promise<boolean> {
  let exceeded = false;
  const { written, raced } = await updateRowVersioned(admin, {
    table: "trips", id: tripId, columns: "extras",
    change: (fresh: any) => {
      const next = bumpReplanCalls(fresh.extras, today);
      exceeded = next.exceeded;
      return next.exceeded ? null : { extras: next.extras };
    },
    log: (msg: string) => log("warn", "budget write failed", { msg: msg.slice(0, 60) }),
  });
  if (!written && !exceeded) log("warn", "budget not counted", { raced });
  return exceeded;
}

// Every model in the shared chain in turn, inside the wall clock. A reply must
// hold every requested day complete; a busy model (429, 503) is skipped at once.
async function generateRange(prompt: string, systemPrompt: string, schema: unknown, expectedDays: number, deadline: number) {
  const result = await callGeminiChain(prompt, systemPrompt, schema, GEMINI_API_KEY, {
    models: chainFor(deadline), maxOutputTokens: MAX_OUTPUT_TOKENS, requireDays: true,
    timeoutMs: FETCH_TIMEOUT, deadline, minCallMs: MIN_CALL_MS,
    accept: (data) => completeReply(data, expectedDays),
    onAttempt: logAttempt,
    call: reservingCall(deadline),
  });
  return result.data || null;
}

// The Flash model is skipped when it cannot have its minimum time and still
// leave the faster Lite models their reserve.
function chainFor(deadline: number): string[] {
  const fits = deadline - Date.now() - FALLBACK_RESERVE_MS >= MIN_CALL_MS;
  return fits ? GEMINI_MODEL_CHAIN : GEMINI_MODEL_CHAIN.filter((m) => m !== GEMINI_PRIMARY_MODEL);
}

// The Flash model stops early enough to leave the reserve; the Lite models get all the time left.
function reservingCall(deadline: number): typeof callGemini {
  return (prompt, systemPrompt, schema, apiKey, model, maxOutputTokens, requireDays, timeoutMs) => {
    const capped = model === GEMINI_PRIMARY_MODEL
      ? Math.max(MIN_CALL_MS, Math.min(timeoutMs ?? FETCH_TIMEOUT, deadline - Date.now() - FALLBACK_RESERVE_MS))
      : timeoutMs;
    return callGemini(prompt, systemPrompt, schema, apiKey, model, maxOutputTokens, requireDays, capped);
  };
}

function completeReply(data: any, expectedDays: number): boolean {
  const { fatal } = validateItinerary(data, expectedDays);
  return !fatal && Array.isArray(data?.days) && data.days.length >= expectedDays;
}

// The provider's error text (status, reason) says why; it never holds the key or the prompt.
function logAttempt({ model, ms, ok, error }: { model: string; ms: number; ok: boolean; error: string }) {
  if (ok) log("info", "model ok", { model, ms });
  else if (/reply rejected/.test(error)) log("warn", "model reply incomplete", { model, ms });
  else log("warn", "model failed", { model, ms, error });
}

// Splitting a failed range into single days needs this much time left.
const SPLIT_MIN_MS = 30_000;

async function replanRange(trip: any, cleanWizard: any, days: any[], requested: Set<number>, range: { from: number; to: number }, deadline: number) {
  const byNumber = new Map(days.map((d) => [d.day_number, d]));
  const cleanDays = stripPersonal(days);
  const priorDays = cleanDays.filter((d: any) => d.day_number < range.from);
  const { prompt, systemPrompt, geminiSchema, expectedDays, currency } = buildPromptAndSchema(cleanWizard, {
    dayFrom: range.from, dayTo: range.to, includeExtras: false, priorDays,
    replan: replanBlock({ ...trip, itinerary_days: days }, range),
  });
  const data = await generateRange(prompt, systemPrompt, geminiSchema, expectedDays, deadline);
  if (!data && range.to > range.from && deadline - Date.now() > SPLIT_MIN_MS) {
    // Several days in one reply failed on every model: plan them one day at a time (smaller, faster
    // replies), each continuing from the days before it.
    log("info", "splitting range", { from: range.from, to: range.to });
    const out: any[] = [];
    for (let n = range.from; n <= range.to; n++) {
      const day = await replanRange(trip, cleanWizard, days, requested, { from: n, to: n }, deadline);
      out.push(...day);
    }
    return out;
  }
  if (!data) throw new HttpError(502, "Could not update these days right now. Your plan has not changed. Please try again.");

  // Meals must not repeat a venue on any day kept as it is; the hotel and the
  // traveller's own stops may.
  const keptVenues = days.filter((d) => d.day_number >= range.from && d.day_number <= range.to)
    .flatMap((d) => d.activities.filter(isKept).map((a: any) => a.venue_name));
  const others = days.filter((d) => !requested.has(d.day_number));
  dedupeFoodVenues(data, others, [...accommodationVenues(trip.extras, cleanWizard), ...keptVenues]);
  if (data.days.length < expectedDays) throw new HttpError(502, "Could not update these days right now. Your plan has not changed. Please try again.");

  const facts = factsByDay(bookingFacts({ ...trip, itinerary_days: days }));
  return toDbDays(data, currency).slice(0, expectedDays).map((d: any, i: number) => {
    const n = range.from + i;
    return {
      day_number: n,
      title: d.title,
      theme: d.theme,
      activities: mergeDay({ aiActivities: d.activities, original: byNumber.get(n), facts: facts.get(n) || [] }),
    };
  });
}

// The saved row has no origin (only the queued job was given one). The owner's home city puts it
// back, so a trip in the home city is re-planned as one: no flights, no arrival day.
// A trip that has a journey keeps its prompt as it was: the home city may have changed since it was planned.
async function withOrigin(wizard: any, trip: any): Promise<any> {
  if (wizard?.departureCity || !trip?.user_id || trip.extras?.flights || trip.extras?.transport) return wizard;
  const { data, error } = await admin.from("profiles").select("home_city").eq("id", trip.user_id).maybeSingle();
  if (error) log("warn", "home city unavailable for replan", { error: error.message });
  return data?.home_city ? { ...wizard, departureCity: data.home_city } : wizard;
}

async function handle(req: Request): Promise<{ status: number; body: unknown }> {
  if (req.method !== "POST") return { status: 405, body: { error: "Use POST" } };
  const { body, status } = await readJsonBody(req, MAX_BODY_BYTES);
  if (status) return { status, body: { error: status === 413 ? "Request too large" : "Send a JSON body" } };
  const input = parseReplanRequest(body);
  if (!input.ok) return { status: 400, body: { error: input.error } };

  const user = await callerOf(req);
  if (!user) return { status: 401, body: { error: "Please sign in again" } };
  const trip = await loadTrip(input.tripId);
  if (!trip || !(await mayEdit(trip, user))) return { status: 403, body: { error: "Only the owner or an editor can update this trip" } };

  const today = new Date().toISOString().slice(0, 10);
  if (pastDays(input.days, trip.start_date, today).length) return { status: 409, body: { error: "Days in the past cannot be changed" } };

  const days = await loadDays(trip.id);
  const have = new Set(days.map((d) => d.day_number));
  if (!input.days.every((n: number) => have.has(n))) return { status: 400, body: { error: "That day is not in this trip" } };

  if (await overBudget(trip.id, today)) return { status: 429, body: { error: "Too many updates for this trip today. Please try again tomorrow." } };
  if (!GEMINI_API_KEY) throw new HttpError(502, "Planning is unavailable right now. Please try again later.");

  const started = Date.now();
  const deadline = started + AI_DEADLINE_MS;
  const cleanWizard = await withOrigin(stripPersonal(trip.wizard_state || {}), trip);
  const requested = new Set<number>(input.days);
  const ranges = contiguousRanges(input.days);
  const results = await Promise.all(ranges.map((r) => replanRange(trip, cleanWizard, days, requested, r, deadline)));
  const out = results.flat();
  log("info", "proposal ready", {
    days: out.length, ranges: ranges.length, ms: Date.now() - started,
    stops: out.reduce((n, d) => n + d.activities.length, 0),
    clashes: out.reduce((n, d) => n + d.activities.filter((a: any) => a.clash).length, 0),
  });
  return { status: 200, body: { ok: true, days: out } };
}

serve(async (req: Request) => {
  const cors = corsHeadersFor(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { status, body } = await handle(req);
    return json(body, status, cors);
  } catch (err) {
    if (err instanceof HttpError) {
      log("warn", "failed", { status: err.status });
      return json({ error: err.message, retryable: err.status === 502 }, err.status, cors);
    }
    log("error", "unexpected", { name: (err as Error)?.name || "Error" });
    return json({ error: "Could not update these days right now. Your plan has not changed. Please try again.", retryable: true }, 502, cors);
  }
});
