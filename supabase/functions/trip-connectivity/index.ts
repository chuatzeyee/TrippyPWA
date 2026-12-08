// SIM and data for a trip the caller owns (or any trip, for the service role):
// what mobile data costs in each country of the trip on the traveller's home
// plan, a travel eSIM, a local SIM or pocket wifi. For each country not yet in
// trips.extras.connectivity (two at most per call):
//   - Serper /search, else Tavily: up to five searches (home plan roaming and
//     the carrier's own add-on prices, eSIMs, local SIMs, and pocket wifi for
//     three or more travellers)
//   - the first pages of each search are fetched (SSRF-checked) and read as
//     text; the ones that could be read go to the model, the carrier's own
//     pages and the eSIM sellers' own pages first; the lists of roaming
//     destinations the carrier's pages link to are fetched too (two at most)
//   - Gemini lists the options and their packs from those pages only; a price
//     or an amount of data the cited page does not print is dropped, an
//     allowance in the monthly plan is read by code from the carrier's own
//     pages, and of each seller's packs the one that serves the trip for
//     least is kept (cleanCountry)
// Facts only are stored, with the date and the cited links; the pick and the
// costs are worked out when the page is drawn. Nothing runs by itself: the
// first check and every recheck are a tap by the owner, and a forced check is
// allowed once a day or after the home plan changed. The write is a
// compare-and-swap on updated_at (trip-row.mjs), so other extras writers keep
// their keys. Pure parts: ./steps.mjs, ../_shared/connectivity.mjs and
// ../_shared/connectivity-prompt.mjs.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { bearerToken, corsHeadersFor, isServiceRoleRequest, json, overDailyLimit, readJsonBody } from "../_shared/http.ts";
import { callGeminiChain, GEMINI_MODEL_CHAIN } from "../_shared/generation.ts";
import { canCheckDns, readCapped, safeFetch } from "../_shared/photo-resolver.mjs";
import { updateRowVersioned } from "../_shared/trip-row.mjs";
import { serperPost } from "../_shared/serper.mjs";
import { tripCountriesFor } from "../_shared/connectivity.mjs";
import {
  CONNECTIVITY_SCHEMA, CONNECTIVITY_SYSTEM_PROMPT, PAGE_LIMITS, connectivityPrompt, pageText, pageTitle, pickPages, readPages, searchQueries, withLists,
} from "../_shared/connectivity-prompt.mjs";
import { isCarrierSite, roamingLists } from "../_shared/connectivity-plan.mjs";
import { checkPlan, countryEntry, homeFor, htmlString, isHtml, nextBlock, replyOf, requestOf, tripFacts } from "./steps.mjs";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") || "";
const SERPER_API_KEY = Deno.env.get("SERPER_API_KEY") || ""; // one key or several, comma separated
const TAVILY_API_KEY = Deno.env.get("TAVILY_API_KEY") || "";

const DAILY_LIMIT = 150;             // counted in the "alternatives" bucket (migration 020 knows only chat and alternatives)
const BODY_BYTES = 4_000;
const SEARCH_RESULTS = 8;
const SEARCH_TIMEOUT_MS = 10_000;
const PAGE_TIMEOUT_MS = 8_000;
const MODEL_TIMEOUT_MS = 40_000;
const MODEL_BUDGET_MS = 2 * MODEL_TIMEOUT_MS;
const MODEL_TOKENS = 8_000;          // an answer lists up to twelve packs for each seller: 3,800 tokens seen live for five sellers
const CALL_BUDGET_MS = 110_000;      // the app waits 120 s for the answer
const TRIP_COLUMNS = "user_id, extras, wizard_state, start_date, end_date, travelers, itinerary_days(id)";
const HOME_COLUMNS = "home_flag, home_country, home_currency";

type Country = { code: string; name: string };
type Home = { flag: string; country: string; carrier: string; plan: string; currency: string };
type Page = { n: number; key: string; url: string; host: string; title: string; snippet: string; text: string };
type Check = { home: Home; days: number; travellers: number; month: string; year: string; deadline: number };

const admin = createClient(SUPABASE_URL, SERVICE_KEY);

// The id of the signed-in caller when the trip is theirs (JWT verified by GoTrue), else null.
async function ownerId(token: string, tripId: string): Promise<string | null> {
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) return null;
  const { data: trip } = await admin.from("trips").select("user_id").eq("id", tripId).single();
  return trip?.user_id === data.user.id ? data.user.id : null;
}

// The home fields of one profile. Before migration 028 the carrier and plan
// columns are missing and the first read fails: the second gives the home without a plan.
async function profileRow(userId: string): Promise<Record<string, unknown>> {
  const read = (columns: string) => admin.from("profiles").select(columns).eq("id", userId).maybeSingle();
  const full = await read(`${HOME_COLUMNS}, home_carrier, home_plan`);
  if (!full.error) return (full.data as Record<string, unknown> | null) || {};
  console.error("trip-connectivity: profile read without the plan columns,", full.error.message);
  const base = await read(HOME_COLUMNS);
  return (base.data as Record<string, unknown> | null) || {};
}

// Tavily, when Serper has no credits left. Its answer is read as it comes (searchResults knows the shape).
async function tavily(q: string): Promise<{ answer: unknown; problem: string }> {
  if (!TAVILY_API_KEY) return { answer: null, problem: "" };
  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { Authorization: `Bearer ${TAVILY_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query: q, max_results: SEARCH_RESULTS }),
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    });
    if (!res.ok) { res.body?.cancel(); return { answer: null, problem: `tavily ${res.status}` }; }
    return { answer: await res.json(), problem: "" };
  } catch (err: any) {
    return { answer: null, problem: `tavily: ${err?.name === "TimeoutError" ? "timed out" : err?.message}` };
  }
}

// One web search: Serper, else Tavily. `problem` says why neither answered (never the query).
async function search(q: string): Promise<{ answer: unknown; problem: string }> {
  const { data, problem } = await serperPost("search", { q, num: SEARCH_RESULTS }, SERPER_API_KEY, { timeoutMs: SEARCH_TIMEOUT_MS });
  if (data) return { answer: data, problem: "" };
  const second = await tavily(q);
  return second.answer ? second : { answer: null, problem: [problem, second.problem].filter(Boolean).join("; ") };
}

// The words of one page, '' when it cannot be read (blocked, slow, not HTML, over the size limit); `problem` says why,
// by the page's host. readPages then takes the next page of that search, or this one by its snippet.
// `html`: the page as fetched, for its title and its links, kept only when `keep` asks (a page runs to a megabyte).
// `max`: the characters of text kept.
async function pageWords(page: { url: string; host: string }, keep = false, max: number = PAGE_LIMITS.text): Promise<{ text: string; problem: string; html: string }> {
  const unread = (why: string) => ({ text: "", problem: `page ${page.host}: ${why}`, html: "" });
  try {
    const res = await safeFetch(page.url, {}, PAGE_TIMEOUT_MS);
    if (!res) return unread("blocked");
    if (!res.ok) { res.body?.cancel(); return unread(String(res.status)); }
    const type = res.headers.get("content-type");
    if (!isHtml(type)) { res.body?.cancel(); return unread("not html"); }
    const bytes = await readCapped(res, PAGE_LIMITS.bytes);
    if (!bytes) return unread("too large");
    const html = htmlString(bytes, type);
    return { text: pageText(html, max), problem: "", html: keep ? html : "" };
  } catch (err: any) {
    return unread(err?.name === "TimeoutError" ? "timed out" : "failed");
  }
}

// The research step for one country: the searches, then the pages they point to, read as text.
// It sits behind this one function so that model grounding can replace it later.
async function gatherPages(country: Country, check: Check): Promise<{ pages: Page[]; searched: number; problems: string[] }> {
  const queries = searchQueries({ country, home: check.home, travellers: check.travellers, year: check.year });
  const found = await Promise.all(queries.map(({ q }) => search(q)));
  const byKey = Object.fromEntries(queries.map(({ key }, i) => [key, found[i].answer]));
  const tried = pickPages(byKey, { carrier: check.home.carrier, homeFlag: check.home.flag });
  const own = (page: { url: string }) => isCarrierSite(page.url, check.home.carrier, check.home.flag);
  const read = await Promise.all(tried.map((page) => pageWords(page, own(page))));
  // A plan card prints "28GB Asia (24 destinations)": the list behind those words says which countries they are.
  const links = [...new Set(tried.flatMap((page, i) => (own(page) ? roamingLists(read[i].html, page.url) : [])))]
    .slice(0, PAGE_LIMITS.lists).map((url) => ({ url, host: new URL(url).hostname }));
  const listed = await Promise.all(links.map((link) => pageWords(link, true, PAGE_LIMITS.listText)));
  const lists = links.map((link, i) => ({ url: link.url, title: pageTitle(listed[i].html), text: listed[i].text }));
  return {
    // `text` stays on each page: cleanCountry checks every price against it.
    pages: withLists(readPages(tried, read.map((r) => r.text), { plan: check.home.plan, carrier: check.home.carrier, homeFlag: check.home.flag }), lists),
    searched: found.filter((f) => f.answer).length,
    problems: [...found.map((f) => f.problem), ...read.map((r) => r.problem), ...listed.map((r) => r.problem)].filter(Boolean),
  };
}

// The model's reading of the pages, null when no model answered in time.
async function optionsFrom(country: Country, pages: Page[], check: Check): Promise<unknown> {
  const prompt = connectivityPrompt({ country, days: check.days, travellers: check.travellers, month: check.month, home: check.home, pages });
  const { data } = await callGeminiChain(prompt, CONNECTIVITY_SYSTEM_PROMPT, CONNECTIVITY_SCHEMA, GEMINI_API_KEY, {
    models: GEMINI_MODEL_CHAIN, maxOutputTokens: MODEL_TOKENS, requireDays: false, timeoutMs: MODEL_TIMEOUT_MS,
    deadline: Math.min(Date.now() + MODEL_BUDGET_MS, check.deadline),
    accept: (answer: any) => Array.isArray(answer?.options),
    onAttempt: ({ model, ms, ok, error }) => { if (!ok) console.error("trip-connectivity: options", model, `${ms}ms`, error); },
  });
  return data;
}

// One country, searched and read. `entry` is null when the check failed and the country must be tried again.
async function checkCountry(country: Country, check: Check): Promise<{ entry: object | null; problems: string[] }> {
  const { pages, searched, problems } = await gatherPages(country, check);
  const answer = pages.length ? await optionsFrom(country, pages, check) : null;
  return { entry: countryEntry({ country, home: check.home, pages, searched, answer, days: check.days, travellers: check.travellers }), problems };
}

// Searches the countries of `todo` and stores what was found beside the other extras keys.
async function runCheck(
  tripId: string, todo: Country[], opts: { countries: Country[]; check: Check; at: string; fresh: boolean },
): Promise<{ reply: Record<string, unknown> | null; problems: string[] }> {
  const checked = await Promise.all(todo.map((country) => checkCountry(country, opts.check)));
  const problems = [...new Set(checked.flatMap((c) => c.problems))];
  const entries = checked.map((c) => c.entry).filter(Boolean) as object[];
  if (!entries.length) return { reply: null, problems };
  const merged = (stored: unknown) => nextBlock(stored, entries, { countries: opts.countries, home: opts.check.home, at: opts.at, fresh: opts.fresh });
  const { written, row } = await updateRowVersioned(admin, {
    table: "trips", id: tripId, columns: "extras",
    change: (fresh: any) => ({ extras: { ...(fresh.extras || {}), connectivity: merged(fresh.extras?.connectivity) } }),
    log: (msg: string, detail?: string) => console.error("trip-connectivity:", msg, detail || ""),
  });
  // The block that was written, worked out again from the read it was computed from.
  return { reply: written ? replyOf(merged((row as any)?.extras?.connectivity), opts.countries) : null, problems };
}

serve(async (req: Request) => {
  const cors = corsHeadersFor(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const started = Date.now();
  try {
    const ask = requestOf((await readJsonBody(req, BODY_BYTES)).body);
    if (!ask) return json({ ok: false, error: "tripId required" }, 400, cors);
    // The trip owner (JWT verified by GoTrue), or a caller with the exact
    // service-role key, who may also name the home plan.
    const service = await isServiceRoleRequest(req);
    const caller = service ? null : await ownerId(bearerToken(req), ask.tripId);
    if (!service && !caller) return json({ ok: false, error: "Unauthorized" }, 401, cors);
    if (!GEMINI_API_KEY || !canCheckDns()) return json({ ok: false, error: "unavailable" }, 503, cors);

    const { data: trip } = await admin.from("trips").select(TRIP_COLUMNS).eq("id", ask.tripId).single();
    if (!trip) return json({ ok: false, error: "failed" }, 500, cors);
    // The home plan is the owner's profile, read for the verified user id; a user's body never sets it.
    const home: Home = homeFor(await profileRow(caller || trip.user_id), service ? ask.home : null);
    const countries: Country[] = tripCountriesFor(trip.wizard_state, home.flag);
    const today = new Date().toISOString().slice(0, 10);
    const plan = checkPlan({ stored: trip.extras?.connectivity, countries, home, force: ask.force, today });
    if (plan.reply) return json({ ok: true, ...plan.reply }, 200, cors);
    if (!service && await overDailyLimit(req, "alternatives", DAILY_LIMIT)) return json({ ok: false, error: "limit" }, 429, cors);

    const check: Check = { home, ...tripFacts(trip, today), deadline: started + CALL_BUDGET_MS };
    const { reply, problems } = await runCheck(ask.tripId, plan.todo, { countries, check, at: today, fresh: plan.fresh });
    // Why a search failed or a page could not be read, for the caller with the service key only (never shown to travellers).
    const debug = service && problems.length ? { problems } : {};
    if (!reply) return json({ ok: false, error: "failed", ...debug }, 500, cors);
    return json({ ok: true, ...reply, ...debug }, 200, cors);
  } catch (err: any) {
    console.error("trip-connectivity failed", err?.message);
    return json({ ok: false, error: "failed" }, 500, cors);
  }
});
