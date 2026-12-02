// Re-planning a few days of a trip around its bookings (spec 003, US2): the
// pure parts of the replan-days function. Request parsing, day ranges, the
// owner or editor check, the per-trip daily budget, the prompt blocks
// (BOOKED FACTS, KEEP, DAYS AFTER) and the merge that puts the traveller's
// own and booked stops back exactly as they were.
// Confirmation numbers, links, seats and bags never reach a prompt (FR-019).
// Plain JS, no runtime APIs: Deno and Node.

import { bookingFacts, factsByDay, factsPrompt } from "./booking-facts.mjs";

export const MAX_REPLAN_DAYS = 4;
export const MAX_DAY_NUMBER = 366;
export const REPLAN_CALLS_PER_DAY = 20;

// The activity columns replace_days inserts (migration 027).
export const PROPOSAL_COLUMNS = Object.freeze([
  "time_slot", "sort_order", "start_time", "title", "description",
  "venue_name", "venue_address", "place_id", "category", "duration_minutes",
  "cost_amount", "cost_currency", "cost_note", "latitude", "longitude",
  "booking_url", "tips", "getting_there", "transport_mode", "transport_duration",
  "transport_cost", "transport_options", "photo_url", "photo_source", "notes", "origin", "booking",
]);

// Keys that hold personal booking details, removed at any depth before prompting.
const PERSONAL_KEYS = new Set(["bookingRef", "ref", "url", "manageUrl", "seats", "seat", "baggage", "bags"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FOOD_CATEGORIES = /restaurant|cafe|coffee|food|bar|dessert|dining|breakfast|lunch|dinner/i;
const DEFAULT_STOP_MINUTES = 60;
const ARRIVAL_BUFFER_MINUTES = 90;
const FLIGHT_DEPARTURE_BUFFER_MINUTES = 180;
const GROUND_DEPARTURE_BUFFER_MINUTES = 60;

const isObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const text = (v) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\s+/g, " ").trim() : "");
const key = (v) => text(v).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const activitiesOf = (day) => (Array.isArray(day?.activities) ? day.activities : []);

/** Validates { tripId, days }: a uuid and 1 to 4 whole day numbers (returned sorted, unique). */
export function parseReplanRequest(body) {
  if (!isObject(body)) return { ok: false, error: "Send a trip and the days to update" };
  const { tripId, days } = body;
  if (typeof tripId !== "string" || !UUID_RE.test(tripId)) return { ok: false, error: "Unknown trip" };
  if (!Array.isArray(days) || days.length === 0 || days.length > MAX_REPLAN_DAYS * 2) {
    return { ok: false, error: `Choose between 1 and ${MAX_REPLAN_DAYS} days` };
  }
  if (!days.every((d) => Number.isInteger(d) && d >= 1 && d <= MAX_DAY_NUMBER)) return { ok: false, error: "Day numbers must be whole numbers from 1" };
  const unique = [...new Set(days)].sort((a, b) => a - b);
  if (unique.length > MAX_REPLAN_DAYS) return { ok: false, error: `Choose between 1 and ${MAX_REPLAN_DAYS} days` };
  return { ok: true, tripId, days: unique };
}

/** Sorted day numbers into runs of consecutive days: [2,3,5] -> [{2,3},{5,5}]. */
export function contiguousRanges(days) {
  return [...days].sort((a, b) => a - b).reduce((ranges, d) => {
    const last = ranges[ranges.length - 1];
    return last && d === last.to + 1
      ? [...ranges.slice(0, -1), { from: last.from, to: d }]
      : [...ranges, { from: d, to: d }];
  }, []);
}

/** Days whose date (start + day - 1) is before `today` ('YYYY-MM-DD', UTC). */
export function pastDays(days, startDate, today) {
  const start = /^(\d{4}-\d{2}-\d{2})/.exec(text(startDate))?.[1];
  if (!start) return [];
  const base = Date.parse(`${start}T00:00:00Z`);
  const now = Date.parse(`${today}T00:00:00Z`);
  return days.filter((d) => base + (d - 1) * 86_400_000 < now);
}

/**
 * Owner, or an editor whose invite this account has claimed (user_id set). An
 * invite email alone is not enough to rewrite days (same rule as replace_days).
 */
export function canEditTrip(trip, collaborators, user) {
  if (!user?.id || !trip) return false;
  if (trip.user_id === user.id) return true;
  return (Array.isArray(collaborators) ? collaborators : []).some((c) => c?.role === "editor" && c.user_id && c.user_id === user.id);
}

/** Counts one re-plan call in trips.extras.replanCalls; exceeded when the day's budget is used up. */
export function bumpReplanCalls(extras, today, limit = REPLAN_CALLS_PER_DAY) {
  const base = isObject(extras) ? extras : {};
  const prev = base.replanCalls?.day === today ? Number(base.replanCalls.calls) || 0 : 0;
  if (prev >= limit) return { exceeded: true, extras: base };
  return { exceeded: false, extras: { ...base, replanCalls: { day: today, calls: prev + 1 } } };
}

/** A deep copy without refs, links, seats or bags (FR-019). */
export function stripPersonal(value) {
  if (Array.isArray(value)) return value.map(stripPersonal);
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([k]) => !PERSONAL_KEYS.has(k))
    .map(([k, v]) => [k, stripPersonal(v)]));
}

/** A stop re-planning must keep: added or edited by the traveller, or booked. */
export function isKept(activity) {
  return activity?.origin === "user" || Boolean(isObject(activity?.booking) && activity.booking.booked);
}

function keepLine(dayNumber, a) {
  const time = text(a.start_time) || "no set time";
  const what = text(a.title) || text(a.venue_name) || "a stop";
  const where = [text(a.venue_name), text(a.venue_address)].filter(Boolean).join(", ");
  return `- Day ${dayNumber}: ${time} ${what}${where ? ` at ${where}` : ""}`;
}

function keepBlock(itineraryDays, range) {
  const lines = itineraryDays
    .filter((d) => d.day_number >= range.from && d.day_number <= range.to)
    .flatMap((d) => activitiesOf(d).filter(isKept).map((a) => keepLine(d.day_number, a)));
  if (!lines.length) return "";
  return `KEEP (the traveller's own stops):
${lines.join("\n")}
Include each of these stops on its day at exactly the time shown, with the same title and venue, unless it clashes with a booked fact above. Plan the rest of the day around them.`;
}

function daysAfterBlock(itineraryDays, range) {
  const later = itineraryDays.filter((d) => d.day_number > range.to);
  const next = later.find((d) => d.day_number === range.to + 1);
  if (!next) return "";
  const first = activitiesOf(next).find((a) => text(a.title) || text(a.venue_name));
  const where = first ? [text(first.venue_name), text(first.venue_address)].filter(Boolean).join(", ") : "";
  const firstLine = first
    ? `Day ${next.day_number}${text(next.title) ? ` (${text(next.title)})` : ""} starts with ${text(first.title) || text(first.venue_name)}${where ? ` at ${where}` : ""}${text(first.start_time) ? ` at ${text(first.start_time)}` : ""}.`
    : `Day ${next.day_number}${text(next.title) ? ` (${text(next.title)})` : ""} follows.`;
  const food = [...new Map(later.flatMap(activitiesOf)
    .filter((a) => FOOD_CATEGORIES.test(text(a.category)) && key(a.venue_name))
    .map((a) => [key(a.venue_name), text(a.venue_name)])).values()];
  return `DAYS AFTER (already planned, do not change them):
${firstLine} End day ${range.to} so the traveller is where day ${next.day_number} begins.${food.length ? `\nRestaurants, cafes and bars used on later days (do not use them in these days): ${food.join("; ")}` : ""}`;
}

/**
 * The re-plan blocks appended to the generation prompt for one day range.
 * Built from booking facts and stop names, places and times only: no refs,
 * links, seats or bags.
 */
export function replanBlock(trip, range) {
  const itineraryDays = Array.isArray(trip?.itinerary_days) ? trip.itinerary_days : [];
  const days = Array.from({ length: range.to - range.from + 1 }, (_, i) => range.from + i);
  const facts = factsPrompt(factsByDay(bookingFacts(trip)), days);
  const blocks = [
    `RE-PLAN: the rest of this trip is already planned. Re-plan only days ${range.from} to ${range.to} so they fit the traveller's bookings.`,
    facts ? `BOOKED FACTS (fixed, never move or drop these):\n${facts}` : "",
    keepBlock(itineraryDays, range),
    daysAfterBlock(itineraryDays, range),
  ];
  return blocks.filter(Boolean).join("\n\n");
}

/** One stop with only the replace_days columns; origin is 'user' or 'ai'. */
export function proposalActivity(a) {
  const picked = Object.fromEntries(PROPOSAL_COLUMNS.filter((c) => a?.[c] !== undefined).map((c) => [c, a[c]]));
  return {
    ...picked,
    origin: a?.origin === "user" ? "user" : "ai",
    booking: isObject(a?.booking) ? a.booking : {},
  };
}

const minutesOf = (v) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(text(v));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const durationOf = (a) => {
  const n = Number(a?.duration_minutes);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_STOP_MINUTES;
};

// Why a kept stop clashes with a booked fact of its day, or '' when it does not.
function clashReason(stop, facts, dayActivities) {
  const start = minutesOf(stop.start_time);
  if (start === null) return "";
  const end = start + durationOf(stop);
  for (const f of facts) {
    const at = minutesOf(f.time);
    if (at === null) continue;
    if (f.kind === "arrival" && start < at + ARRIVAL_BUFFER_MINUTES) return `Before ${f.label} lands`;
    if (f.kind === "departure") {
      const buffer = /^flight\b/i.test(f.label) ? FLIGHT_DEPARTURE_BUFFER_MINUTES : GROUND_DEPARTURE_BUFFER_MINUTES;
      if (end > at - buffer) return `Too close to ${f.label}`;
    }
    if (f.kind === "booking" && f.activityId !== stop.id) {
      const booked = dayActivities.find((a) => a.id && a.id === f.activityId);
      if (start < at + durationOf(booked) && end > at) return `Overlaps ${f.label} at ${f.time}`;
    }
  }
  return "";
}

/**
 * The proposed stops of one day: the AI's new stops (origin 'ai') plus every
 * kept stop of the original day exactly as it was (time, origin, booking,
 * photo). An AI copy of a kept stop is dropped in favour of the original. A
 * kept stop that overlaps a booked fact time gets clash and clashReason.
 * Sorted by start time; sort_order renumbered. Inputs are not changed.
 */
export function mergeDay({ aiActivities, original, facts }) {
  const dayActivities = activitiesOf(original);
  const kept = dayActivities.filter(isKept);
  const keptKeys = new Set(kept.flatMap((a) => [key(a.venue_name), key(a.title)]).filter(Boolean));
  const fresh = (Array.isArray(aiActivities) ? aiActivities : [])
    .filter((a) => !(keptKeys.has(key(a.venue_name)) || keptKeys.has(key(a.title))))
    .map((a) => proposalActivity({ ...a, origin: "ai", booking: {} }));
  const restored = kept.map((a) => {
    const reason = clashReason(a, Array.isArray(facts) ? facts : [], dayActivities);
    const stop = proposalActivity(a);
    return reason ? { ...stop, clash: true, clashReason: reason } : stop;
  });
  // Stops without a time sit after the stop before them.
  let last = -1;
  const ordered = [...fresh, ...restored].map((a, i) => {
    const m = minutesOf(a.start_time);
    if (m !== null) last = m;
    return { a, sortKey: m ?? (i < fresh.length ? last : Number.MAX_SAFE_INTEGER), i };
  });
  return ordered
    .sort((x, y) => x.sortKey - y.sortKey || x.i - y.i)
    .map(({ a }, index) => ({ ...a, sort_order: index }));
}
