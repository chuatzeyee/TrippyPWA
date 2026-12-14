// The calendar link: a calendar app (Apple Calendar, Google Calendar, Outlook) reads
//   GET /functions/v1/trip-calendar/<token>.ics      (or ?t=<token>)
// (HEAD gets the same answer with no body; any other method gets 405)
// and gets the trips of the link's owner as one iCalendar file. Deployed with
// --no-verify-jwt: a calendar app sends no Supabase key, the token in the link
// is the only credential (calendar_feeds.token, 32 random bytes, migration 029).
//   - The token is looked up with the service role. The trips are then read for
//     the user id of that row and for no other id: nothing in the request names a user.
//   - An unknown, malformed or missing token gets 200 with an empty calendar,
//     never an error page: a link that was reset or turned off empties the
//     calendar on the phone and gives the app no reason to try again and again.
//   - A database failure gets 503 with a short text, so the app keeps what it
//     has and asks again later.
//   - The reply carries a strong ETag (a hash of the body); a matching
//     If-None-Match gets 304 with no body.
//   - calendar_feeds.last_fetched_at is written at most once in 10 minutes.
// The token and the request URL are never logged, and neither is an error
// message (it can hold the lookup URL, which holds the token): only a short
// name and a status or error code.
//
// The same link also answers the Trippy plugin for Even Realities glasses:
//   GET /functions/v1/trip-calendar/<token>.json     (HEAD too; OPTIONS gets 204)
// one trimmed trip of the link's owner as JSON (the one going on, else the next), with booking
// references only when the link shows them. Nothing about the .ics answer changes.
//   - Any origin may read it (Access-Control-Allow-Origin: *, no credentials): the page of the
//     plugin has no origin that could be listed, and the token in the path is the only key.
//   - An unknown, malformed, reset or turned off token gets 200 with {"v":1,"linked":false}, so
//     the glasses replace the trip they hold with "Not linked".
//   - A database failure gets 503 with the same CORS headers, so the glasses keep what they hold.
//   - The ETag is taken from the body without its generatedAt, so an unchanged trip answers 304.
//   - The trips are read with named columns, and only listed keys are sent. Nothing is written
//     but the same last_fetched_at stamp.
//   - <token>.json?v=2 answers version 2: a short list of the owner's trips (id, title, dates and
//     zone of those going on, the next five and those that ended in the last 14 days) and one
//     whole trip, the automatic one or with &trip=<id> a listed one. The id is matched in memory
//     against the rows read for the owner of the link and never enters a database filter: an id
//     of another account, of no trip or of a trip outside the list gets the automatic answer. A
//     link that is not there gets {"v":2,"linked":false}. Any request without v=2 is version 1
//     and is answered exactly as before, for the plugins already installed.
//   - Version 2 alone also sends the typical weather of each day (the seasonal estimate stored
//     with the plan, in Celsius), the coordinates of a stay, and "tempUnit":"F" when the owner's
//     profile asks for Fahrenheit. For that it makes one more read, profiles.prefs of the link's
//     owner; when that read fails the answer says Celsius and is never a 503. Version 1, the
//     calendar and the card make no such read.
//
// The same link also answers the Dashboard card of the glasses (the widget the Even app draws):
//   GET /functions/v1/trip-calendar/widget.json?t=<token>&trip=<id>&z=<zone>     (HEAD too)
// flat, display-ready strings for the card and its expanded view, with six small pictures (the
// logo and the icons of the facts and rows, base64 PNG of fixed drawings): the trip picked on the phone
// (&trip=, matched in memory as in version 2) or the automatic one, read on the clock of the trip
// and of the phone's zone (&z=). The Even app polls it every five minutes and can only add query
// parameters to a fixed address, so here the token travels as ?t=.
//   - Times, titles and place names only: never a booking reference (show_refs is not read for
//     it), an address, a note or an id.
//   - A missing, malformed, unknown, reset or turned off token gets 200 with the "Not linked"
//     card, so the card replaces the trip it held. Without a well-formed token nothing is read.
//   - Always 200 with Cache-Control: no-store, no ETag and never 304: the app wants a 2xx, and
//     the body changes every minute. A database failure gets the same 503, so the app keeps the
//     card it has.
//   - Nothing is written but the same last_fetched_at stamp.
// Pure parts: ./feed.mjs and ./glasses.mjs. Events and calendar text: ../_shared/trip-calendar.mjs.
// The trimmed trip: ../_shared/trip-glasses.mjs. The card: ../_shared/trip-widget.mjs, its
// pictures: ../_shared/trip-widget-art.mjs.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { calendarIcs } from "../_shared/trip-calendar.mjs";
import { NOT_LINKED_BODY, NOT_LINKED_BODY_2, glassesAnswer, glassesAnswer2, tempUnitOf } from "../_shared/trip-glasses.mjs";
import { widgetAnswer, widgetNotLinked } from "../_shared/trip-widget.mjs";
import { widgetPictures } from "../_shared/trip-widget-art.mjs";
import { etagMatches, etagOf, feedEvents, stampDue, utcDate } from "./feed.mjs";
import { GLASSES_CORS, GLASSES_HEADERS, GLASSES_TRIP_COLUMNS, WIDGET_HEADERS, feedRequest, glassesQuery, widgetQuery } from "./glasses.mjs";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const APP_URL = Deno.env.get("APP_URL") || "https://chuatzeyee.github.io/TrippyPWA/";

const CALENDAR_NAME = "Trippy";
const RETRY_AFTER_SECONDS = "600";
// Every column calendarTrips and tripEvents read, with the days and their stops.
const TRIP_COLUMNS = "id, user_id, title, status, start_date, end_date, timezone, wizard_state, extras, updated_at, itinerary_days(*, activities(*))";
const FEED_COLUMNS = "user_id, show_refs, last_fetched_at";

// The pictures of the card, made once when the function starts: about 1 KB for the six of an
// answer with zlib, about 10 KB without. A runtime with no node:zlib must not cost anyone their
// calendar, so its absence only leaves the pictures uncompressed.
const zlib = await import("node:zlib").catch(() => null);
const WIDGET_ART = widgetPictures({ deflate: zlib ? (raw: Uint8Array) => zlib.deflateSync(raw, { level: 9 }) : null });

const CALENDAR_HEADERS: Record<string, string> = {
  "Content-Type": "text/calendar; charset=utf-8",
  "Cache-Control": "private, no-cache",
  "X-Content-Type-Options": "nosniff",
};
const TEXT_HEADERS: Record<string, string> = {
  "Content-Type": "text/plain; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

type Kind = "ics" | "json" | "widget";

interface FeedRow {
  user_id: string;
  show_refs: boolean;
  last_fetched_at: string | null;
}

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

// A short name and a code, never a message: see the header.
function logProblem(what: string, code: unknown): void {
  console.error("trip-calendar:", what, typeof code === "string" || typeof code === "number" ? code : "");
}

// The glasses get the same 503 with the CORS headers: without them the plugin could not tell it from no network.
function unavailable(kind: Kind = "ics"): Response {
  return new Response("The calendar is not available right now. Try again later.", {
    status: 503, headers: { ...TEXT_HEADERS, ...(kind === "json" ? GLASSES_CORS : {}), "Retry-After": RETRY_AFTER_SECONDS },
  });
}

// 200 with the calendar, or 304 when the app already holds this exact body.
async function calendarReply(req: Request, body: string): Promise<Response> {
  const etag = await etagOf(body);
  const headers = { ...CALENDAR_HEADERS, ETag: etag };
  if (etagMatches(req.headers.get("If-None-Match"), etag)) return new Response(null, { status: 304, headers });
  return new Response(body, { status: 200, headers });
}

// 200 with the trip for the glasses, or 304 when they already hold it. `tagged` is the body
// without its generatedAt (for a body that has none, the body itself).
async function glassesReply(req: Request, body: string, tagged: string = body): Promise<Response> {
  const etag = await etagOf(tagged);
  const headers = { ...GLASSES_HEADERS, ETag: etag };
  if (etagMatches(req.headers.get("If-None-Match"), etag)) return new Response(null, { status: 304, headers });
  return new Response(body, { status: 200, headers });
}

// 200 with the Dashboard card, always whole: no tag, so never a 304 (see the header).
function widgetReply(card: unknown): Response {
  return new Response(JSON.stringify(card), { status: 200, headers: { ...WIDGET_HEADERS } });
}

// A failed stamp must not cost the reader their calendar: it is logged and the reply goes out.
async function stampFetched(feed: FeedRow, nowMs: number): Promise<void> {
  if (!stampDue(feed.last_fetched_at, nowMs)) return;
  const { error } = await admin.from("calendar_feeds")
    .update({ last_fetched_at: new Date(nowMs).toISOString() }).eq("user_id", feed.user_id);
  if (error) logProblem("stamp", error.code);
}

// Celsius or Fahrenheit, from the profile of the link's owner; asked for version 2 of the glasses
// answer alone. A failed read must not cost the glasses their trip: it is logged and reads as Celsius.
async function tempUnitFor(userId: string): Promise<string> {
  try {
    const { data, error } = await admin.from("profiles").select("prefs").eq("id", userId).maybeSingle();
    if (!error) return tempUnitOf(data?.prefs);
    logProblem("prefs read", error.code);
    return "C";
  } catch (err: unknown) {
    logProblem("prefs read", err instanceof Error ? err.name : "");
    return "C";
  }
}

// What a link that is not there gets: an empty calendar, "not linked" for the glasses (in the
// version asked), or the "Not linked" card.
function noLinkReply(req: Request, kind: Kind, nowMs: number): Promise<Response> {
  if (kind === "widget") return Promise.resolve(widgetReply(widgetNotLinked({ nowMs, zone: widgetQuery(req.url).zone, art: WIDGET_ART })));
  if (kind === "json") return glassesReply(req, glassesQuery(req.url).version === 2 ? NOT_LINKED_BODY_2 : NOT_LINKED_BODY);
  return calendarReply(req, calendarIcs([], { name: CALENDAR_NAME }));
}

async function feedReply(req: Request, kind: Kind, token: string, nowMs: number): Promise<Response> {
  if (!token) return noLinkReply(req, kind, nowMs);

  const feed = await admin.from("calendar_feeds").select(FEED_COLUMNS).eq("token", token).maybeSingle();
  if (feed.error) {
    logProblem("link read", feed.error.code);
    return unavailable(kind);
  }
  const row = feed.data as FeedRow | null;
  if (!row) return noLinkReply(req, kind, nowMs);

  // The owner's own trips only: the id comes from the row the token found.
  const trips = await admin.from("trips").select(kind === "ics" ? TRIP_COLUMNS : GLASSES_TRIP_COLUMNS).eq("user_id", row.user_id);
  if (trips.error) {
    logProblem("trips read", trips.error.code);
    return unavailable(kind);
  }
  if (kind === "widget") {
    // The card never reads show_refs; the trip id is matched inside widgetAnswer, never in a query.
    const query = widgetQuery(req.url);
    const card = widgetAnswer(trips.data ?? [], { nowMs, tripId: query.tripId, zone: query.zone, art: WIDGET_ART });
    await stampFetched(row, nowMs);
    return widgetReply(card);
  }
  if (kind === "json") {
    // Version 2 only for v=2; the trip id it may carry is matched inside glassesAnswer2, never in a query.
    const query = glassesQuery(req.url);
    const answer = query.version === 2
      ? glassesAnswer2(trips.data ?? [], { nowMs, refs: row.show_refs === true, tripId: query.tripId, tempUnit: await tempUnitFor(row.user_id) })
      : glassesAnswer(trips.data ?? [], { nowMs, refs: row.show_refs === true });
    await stampFetched(row, nowMs);
    return glassesReply(req, answer.body, answer.tagged);
  }
  const events = feedEvents(trips.data ?? [], { today: utcDate(nowMs), appUrl: APP_URL, refs: row.show_refs === true });
  await stampFetched(row, nowMs);
  return calendarReply(req, calendarIcs(events, { name: CALENDAR_NAME }));
}

// HEAD is answered as GET with no body: some calendar apps ask for the headers before they read.
function withoutBody(res: Response): Response {
  return new Response(null, { status: res.status, headers: res.headers });
}

async function reply(req: Request, kind: Kind, token: string): Promise<Response> {
  if (!SUPABASE_URL || !SERVICE_KEY) {
    logProblem("not configured", "");
    return unavailable(kind);
  }
  try {
    return await feedReply(req, kind, token, Date.now());
  } catch (err: unknown) {
    logProblem("failed", err instanceof Error ? err.name : "");
    return unavailable(kind);
  }
}

serve(async (req: Request) => {
  const { kind, token } = feedRequest(req.url);
  // The glasses' page may ask first whether it is allowed to read: it is, and nothing is looked up.
  if (kind === "json" && req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...GLASSES_CORS } });
  if (req.method !== "GET" && req.method !== "HEAD") {
    const headers = kind === "json" ? { ...TEXT_HEADERS, ...GLASSES_CORS, Allow: "GET, HEAD, OPTIONS" } : { ...TEXT_HEADERS, Allow: "GET, HEAD" };
    return new Response("Only GET is supported.", { status: 405, headers });
  }
  const res = await reply(req, kind, token);
  return req.method === "HEAD" ? withoutBody(res) : res;
});
