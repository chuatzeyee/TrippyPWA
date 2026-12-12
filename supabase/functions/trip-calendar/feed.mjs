// The calendar link, the parts of the trip-calendar function that need no network: which token a
// request URL carries, the tag that lets a calendar app skip an unchanged answer, whether the
// "last fetched" stamp is due, and the events of a user's trips.
// Pure (Deno and Node, tested in feed.test.mjs): no clock is read (the instant is passed in), no
// storage, no network, and nothing given is changed. etagOf uses globalThis.crypto.subtle, which
// only computes. The database reads and the reply are in index.ts; the events and the calendar
// text come from ../_shared/trip-calendar.mjs.
import { calendarTrips, tripEvents } from "../_shared/trip-calendar.mjs";

/** A link's secret: 32 random bytes as lower-case hex (calendar_feeds.token, migration 029). */
export const TOKEN_PATTERN = /^[0-9a-f]{64}$/;

/** A row is stamped as fetched at most this often, so an hourly reader costs one write, not many. */
export const STAMP_EVERY_MS = 10 * 60_000;

const ETAG_HEX = 32;

/**
 * The token a request carries: the last part of the path (`<token>.ics` or `<token>`), else `?t=`.
 * The path is read as it was sent, never decoded.
 * @param {string | URL} url  the full request URL
 * @returns {string} the token, or '' when there is none or it is malformed
 */
export function tokenFromUrl(url) {
  let parsed;
  try {
    parsed = new URL(typeof url === "string" ? url : String(url?.href ?? ""));
  } catch {
    return "";
  }
  const last = parsed.pathname.split("/").pop() || "";
  const fromPath = last.endsWith(".ics") ? last.slice(0, -4) : last;
  if (TOKEN_PATTERN.test(fromPath)) return fromPath;
  const fromQuery = parsed.searchParams.get("t") || "";
  return TOKEN_PATTERN.test(fromQuery) ? fromQuery : "";
}

/**
 * A strong entity tag for a reply body: the first 32 hex characters of its SHA-256, in quotes.
 * @param {string} body
 * @returns {Promise<string>}
 */
export async function etagOf(body) {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(body)));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `"${hex.slice(0, ETAG_HEX)}"`;
}

/**
 * Whether an If-None-Match header names this tag. A tag marked weak (W/) counts, as the header's
 * comparison is the weak one, and so does `*`.
 * @param {unknown} header  the header value, or null when it was not sent
 * @param {string} etag  a tag from etagOf
 * @returns {boolean}
 */
export function etagMatches(header, etag) {
  if (typeof header !== "string" || !etag) return false;
  const sent = header.split(",").map((part) => part.trim().replace(/^W\//, ""));
  return sent.includes("*") || sent.includes(etag);
}

/**
 * Whether calendar_feeds.last_fetched_at should be written again.
 * @param {unknown} lastFetchedAt  the stored timestamp, or null
 * @param {number} nowMs  the current instant
 * @returns {boolean} true when it was never set, cannot be read, is 10 minutes old or is ahead of now
 */
export function stampDue(lastFetchedAt, nowMs) {
  const last = typeof lastFetchedAt === "string" ? Date.parse(lastFetchedAt) : NaN;
  if (!Number.isFinite(last)) return true;
  return last > nowMs || nowMs - last >= STAMP_EVERY_MS;
}

/**
 * The UTC date of an instant, the `today` of calendarTrips.
 * @param {number} nowMs
 * @returns {string} 'YYYY-MM-DD'
 */
export function utcDate(nowMs) {
  if (typeof nowMs !== "number" || !Number.isFinite(nowMs)) throw new TypeError("trip-calendar: utcDate needs an instant in epoch ms");
  return new Date(nowMs).toISOString().slice(0, 10);
}

/**
 * Every event of a user's calendar: the trips a calendar should hold, in their order, each as its events.
 * @param {object[]} trips  full trips rows with itinerary_days and activities
 * @param {{ today: string, appUrl?: string, refs?: boolean }} options  refs: booking references are written only for `true`
 * @returns {object[]} a new array
 */
export function feedEvents(trips, options) {
  const { today, appUrl = "", refs = false } = options ?? {};
  return calendarTrips(trips, { today }).flatMap((trip) => tripEvents(trip, { appUrl, refs: refs === true }));
}
