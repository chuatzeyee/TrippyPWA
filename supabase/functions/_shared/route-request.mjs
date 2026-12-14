// Walking routes for the glasses plugin, the request side of the trip-route function: the limits,
// what a well-formed request body is, and the straight line between two points.
// Pure (Deno and Node, tested in route-request.test.mjs): no clock, no storage, no network, and
// nothing given is changed. The reply is built in ./route-answer.mjs, the routing service is read
// in ./route-geoapify.mjs. Nothing here comes from js/lib: the plugin and the server share only
// the wire contract.

/**
 * Every limit of the function in one place. userHour, userDay and allDay are also constants inside
 * route_ask() of migration 030 (its text test holds them equal).
 */
export const ROUTE_LIMITS = Object.freeze({
  bodyBytes: 1024,
  straightM: 6000,
  routeM: 12000,
  linePoints: 2000,
  steps: 200,
  nameChars: 80,
  upstreamMs: 8000,
  userHour: 20,
  userDay: 60,
  allDay: 2500,
});

/**
 * A calendar link's secret: 32 random bytes as lower-case hex. Declared again here so that this
 * function imports nothing from trip-calendar; the test holds it equal to TOKEN_PATTERN there.
 */
export const ROUTE_TOKEN_PATTERN = /^[0-9a-f]{64}$/;

const EARTH_RADIUS_M = 6371008.8;
const BAD_REQUEST = Object.freeze({ ok: false, reason: "request" });

const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const radians = (degrees) => (degrees * Math.PI) / 180;

/**
 * A point of the request: two finite numbers in range, and not the 0,0 a broken reading gives.
 * @returns {{ lat: number, lng: number } | null} a new object, or null
 */
function pointOf(value) {
  if (!isRecord(value)) return null;
  const { lat, lng } = value;
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  if (lat === 0 && lng === 0) return null;
  return { lat, lng };
}

/**
 * Reads the text of a request body: { "v": 1, "t": "<64 hex>", "from": { lat, lng }, "to": { lat, lng } }.
 * No other key is read. A malformed token is no error: it reads as token '' (a link that is not
 * there), as the calendar feed does.
 * @param {unknown} text  the body as sent, or anything else when it could not be read
 * @returns {{ ok: true, token: string, from: { lat: number, lng: number }, to: { lat: number, lng: number } } | { ok: false, reason: 'request' }}
 */
export function readRequest(text) {
  if (typeof text !== "string") return BAD_REQUEST;
  if (new TextEncoder().encode(text).length > ROUTE_LIMITS.bodyBytes) return BAD_REQUEST;
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return BAD_REQUEST;
  }
  if (!isRecord(body) || body.v !== 1) return BAD_REQUEST;
  const from = pointOf(body.from);
  const to = pointOf(body.to);
  if (!from || !to) return BAD_REQUEST;
  const token = typeof body.t === "string" && ROUTE_TOKEN_PATTERN.test(body.t) ? body.t : "";
  return { ok: true, token, from, to };
}

/**
 * The straight line between two points in metres (haversine on a sphere of the mean earth radius).
 * @param {{ lat: number, lng: number }} a
 * @param {{ lat: number, lng: number }} b
 * @returns {number}
 */
export function straightMetres(a, b) {
  const dLat = radians(b.lat - a.lat);
  const dLng = radians(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}
