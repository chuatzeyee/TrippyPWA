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
// Pure parts: ./feed.mjs. Events and calendar text: ../_shared/trip-calendar.mjs.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { calendarIcs } from "../_shared/trip-calendar.mjs";
import { etagMatches, etagOf, feedEvents, stampDue, tokenFromUrl, utcDate } from "./feed.mjs";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const APP_URL = Deno.env.get("APP_URL") || "https://chuatzeyee.github.io/TrippyPWA/";

const CALENDAR_NAME = "Trippy";
const RETRY_AFTER_SECONDS = "600";
// Every column calendarTrips and tripEvents read, with the days and their stops.
const TRIP_COLUMNS = "id, user_id, title, status, start_date, end_date, timezone, wizard_state, extras, updated_at, itinerary_days(*, activities(*))";
const FEED_COLUMNS = "user_id, show_refs, last_fetched_at";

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

function unavailable(): Response {
  return new Response("The calendar is not available right now. Try again later.", {
    status: 503, headers: { ...TEXT_HEADERS, "Retry-After": RETRY_AFTER_SECONDS },
  });
}

// 200 with the calendar, or 304 when the app already holds this exact body.
async function calendarReply(req: Request, body: string): Promise<Response> {
  const etag = await etagOf(body);
  const headers = { ...CALENDAR_HEADERS, ETag: etag };
  if (etagMatches(req.headers.get("If-None-Match"), etag)) return new Response(null, { status: 304, headers });
  return new Response(body, { status: 200, headers });
}

// A failed stamp must not cost the reader their calendar: it is logged and the reply goes out.
async function stampFetched(feed: FeedRow, nowMs: number): Promise<void> {
  if (!stampDue(feed.last_fetched_at, nowMs)) return;
  const { error } = await admin.from("calendar_feeds")
    .update({ last_fetched_at: new Date(nowMs).toISOString() }).eq("user_id", feed.user_id);
  if (error) logProblem("stamp", error.code);
}

async function feedReply(req: Request, nowMs: number): Promise<Response> {
  const token = tokenFromUrl(req.url);
  if (!token) return calendarReply(req, calendarIcs([], { name: CALENDAR_NAME }));

  const feed = await admin.from("calendar_feeds").select(FEED_COLUMNS).eq("token", token).maybeSingle();
  if (feed.error) {
    logProblem("link read", feed.error.code);
    return unavailable();
  }
  const row = feed.data as FeedRow | null;
  if (!row) return calendarReply(req, calendarIcs([], { name: CALENDAR_NAME }));

  // The owner's own trips only: the id comes from the row the token found.
  const trips = await admin.from("trips").select(TRIP_COLUMNS).eq("user_id", row.user_id);
  if (trips.error) {
    logProblem("trips read", trips.error.code);
    return unavailable();
  }
  const events = feedEvents(trips.data ?? [], { today: utcDate(nowMs), appUrl: APP_URL, refs: row.show_refs === true });
  await stampFetched(row, nowMs);
  return calendarReply(req, calendarIcs(events, { name: CALENDAR_NAME }));
}

// HEAD is answered as GET with no body: some calendar apps ask for the headers before they read.
function withoutBody(res: Response): Response {
  return new Response(null, { status: res.status, headers: res.headers });
}

async function reply(req: Request): Promise<Response> {
  if (!SUPABASE_URL || !SERVICE_KEY) {
    logProblem("not configured", "");
    return unavailable();
  }
  try {
    return await feedReply(req, Date.now());
  } catch (err: unknown) {
    logProblem("failed", err instanceof Error ? err.name : "");
    return unavailable();
  }
}

serve(async (req: Request) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Only GET is supported.", { status: 405, headers: { ...TEXT_HEADERS, Allow: "GET, HEAD" } });
  }
  const res = await reply(req);
  return req.method === "HEAD" ? withoutBody(res) : res;
});
