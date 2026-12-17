// Walking routes for the glasses plugin, the request side of the trip-route function: the limits,
// what a well-formed request body is, and the straight line between two points.
// Pure (Deno and Node, tested in route-request.test.mjs): no clock, no storage, no network, and
// nothing given is changed. The reply is built in ./route-answer.mjs, the routing service is read
// in ./route-geoapify.mjs. Nothing here comes from js/lib: the plugin and the server share only
// the wire contract.

/**
 * Every limit of the function in one place. userHour, userDay and allDay are also constants inside
 * route_ask() and route_again() of migration 031 (its text test holds them equal).
 */
export const ROUTE_LIMITS = Object.freeze({
  bodyBytes: 1024,
  straightM: 100000,
  routeM: 200000,
  // A drive to where a journey starts may be long. ponytail: 300 km in a straight line and 500 km
  // by road, the length up to which the service charges one credit; raise both together.
  driveStraightM: 300000,
  driveRouteM: 500000,
  linePoints: 2000,
  steps: 200,
  nameChars: 80,
  upstreamMs: 8000,
  // A find is one or two Places requests and must end inside the 12 s the plugin waits: the ask
  // by name gets 3 s (a narrow one answers in about 1.3 s), the ask without it 4 s.
  placesNamedMs: 3000,
  placesMs: 4000,
  userHour: 30,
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

const BOARD_CAPS = Object.freeze({ name: 80, mode: 16 });
const shortText = (value, max) => (typeof value === "string" && Array.from(value.trim()).length <= max ? value.replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ").trim() : null);

/**
 * The boarding point of a request: a name of 1 to 80 characters and a mode of at most 16.
 * @returns {{ name: string, mode: string } | null} a new object, or null
 */
function boardOf(value) {
  if (!isRecord(value)) return null;
  const name = shortText(value.name, BOARD_CAPS.name);
  const mode = value.mode === undefined ? "" : shortText(value.mode, BOARD_CAPS.mode);
  return name && mode !== null ? { name, mode } : null;
}

/** The ways a route may be asked for. A walk is the way of every version 1 request. */
export const ROUTE_MODES = Object.freeze(["walk", "drive"]);

// Version 2 (plugin 0.9.0), one of two bodies and nothing between them:
//   { "v": 2, "t", "find": { "name", "mode" }, "near": { lat, lng } }   where a journey starts, by name
//   { "v": 2, "t", "from": { lat, lng }, "to": { lat, lng }, "mode": "walk" | "drive" }
// A function deployed before version 2 answers 400 to both, and the plugin shows the facts.
function readSecond(body, token) {
  const hasFind = body.find !== undefined;
  if (hasFind) {
    const find = boardOf(body.find);
    const near = pointOf(body.near);
    if (!find || !near || body.from !== undefined || body.to !== undefined || body.board !== undefined) return BAD_REQUEST;
    return { ok: true, token, from: null, to: null, board: null, find, near, mode: "walk" };
  }
  const from = pointOf(body.from);
  const to = pointOf(body.to);
  if (!from || !to || body.board !== undefined || !ROUTE_MODES.includes(body.mode)) return BAD_REQUEST;
  return { ok: true, token, from, to, board: null, find: null, near: null, mode: body.mode };
}

// Version 3 (the plugin that shows transit steps), one body: a journey by public transport from where the wearer is,
//   { "v": 3, "t", "from": { lat, lng }, "to": { lat, lng }, "mode": "transit" }
// and no other way: a walk or a drive is asked for with version 2. A function deployed before
// version 3 answers 400, and the plugin shows the facts of the plan.
function readThird(body, token) {
  const from = pointOf(body.from);
  const to = pointOf(body.to);
  if (!from || !to || body.mode !== "transit" || body.board !== undefined || body.find !== undefined || body.near !== undefined) return BAD_REQUEST;
  return { ok: true, token, from, to, board: null, find: null, near: null, mode: "transit" };
}

/**
 * Reads the text of a request body: { "v": 1, "t": "<64 hex>", "from": { lat, lng } } with exactly
 * one of "to": { lat, lng } (a walk to that point) and "board": { "name", "mode" } (a walk to the
 * boarding point of that name, which the function looks for near "from"). Both or neither is no
 * request. No other key is read. A malformed token is no error: it reads as token '' (a link that
 * is not there), as the calendar feed does. A body of version 2 is read by readSecond above: it
 * says `find` and `near` (where a journey starts, looked for by name near a place of the plan) or
 * `mode` beside `from` and `to` (a route by that way). A body of version 3 is read by readThird:
 * `from`, `to` and `mode` "transit".
 * @param {unknown} text  the body as sent, or anything else when it could not be read
 * @returns {{ ok: true, token: string, from: { lat: number, lng: number }, to: { lat: number, lng: number } | null, board: { name: string, mode: string } | null, find?: { name: string, mode: string } | null, near?: { lat: number, lng: number } | null, mode?: 'walk'|'drive'|'transit' } | { ok: false, reason: 'request' }}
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
  if (!isRecord(body) || (body.v !== 1 && body.v !== 2 && body.v !== 3)) return BAD_REQUEST;
  if (body.v === 2) return readSecond(body, typeof body.t === "string" && ROUTE_TOKEN_PATTERN.test(body.t) ? body.t : "");
  if (body.v === 3) return readThird(body, typeof body.t === "string" && ROUTE_TOKEN_PATTERN.test(body.t) ? body.t : "");
  const from = pointOf(body.from);
  const hasTo = body.to !== undefined;
  const hasBoard = body.board !== undefined;
  if (!from || hasTo === hasBoard) return BAD_REQUEST;
  const to = hasTo ? pointOf(body.to) : null;
  const board = hasBoard ? boardOf(body.board) : null;
  if (!to && !board) return BAD_REQUEST;
  const token = typeof body.t === "string" && ROUTE_TOKEN_PATTERN.test(body.t) ? body.t : "";
  return { ok: true, token, from, to, board };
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
