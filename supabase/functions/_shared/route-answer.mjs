// Walking routes for the glasses plugin, the answer side of the trip-route function: the wire
// kinds, the headers, the bodies, the cut of a long line, and the order of the checks from a
// request to its answer.
// Pure (Deno and Node, tested in route-answer.test.mjs): no clock, no storage and no network of
// its own. The database lookups, the routing request and the log are handed in by index.ts, so
// the whole order of the checks is tested without any of them. Nothing given is changed.
//
// NEVER LOGGED: the token, the body, a coordinate, the address of the routing request (it holds
// the key and both positions), an answer of the service, an error message. The log gets a short
// name and a status or code, and routeAnswer has no other way to write anything.
import { ROUTE_LIMITS, readRequest, straightMetres } from "./route-request.mjs";
import { geoapifyUrl, readGeoapify } from "./route-geoapify.mjs";
import { mergeTinySteps } from "./route-merge.mjs";
import { TRANSIT_LIMITS, transitBody } from "./route-transit.mjs";
import { askTransit, canAskTransit } from "./route-transit-ask.mjs";
import { placesUrl, readPlaces, BOARD_LIMITS, namesPlace, rideMode, asksByName, preferredOf, isRail } from "./route-board.mjs";

/** The twelve kinds a step may have on the wire. */
export const ROUTE_KINDS = Object.freeze([
  "start", "straight", "slight-left", "left", "sharp-left", "slight-right", "right", "sharp-right",
  "back", "roundabout", "arrive", "other",
]);

/** Why a linked request got no route. */
export const ROUTE_REASONS = Object.freeze(["far", "none", "busy", "setup", "service", "unfound"]);

/** On every answer: any origin may ask (the plugin's page has no origin that could be listed). */
export const ROUTE_CORS = Object.freeze({ "Access-Control-Allow-Origin": "*" });
const BASE_HEADERS = Object.freeze({ ...ROUTE_CORS, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
export const ROUTE_HEADERS = Object.freeze({ ...BASE_HEADERS, "Content-Type": "application/json; charset=utf-8" });
export const ROUTE_OPTIONS_HEADERS = Object.freeze({
  ...BASE_HEADERS,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Max-Age": "86400",
});
export const ROUTE_ALLOW = "POST, OPTIONS";

export const NOT_LINKED_BODY = '{"v":1,"linked":false}';
export const BAD_REQUEST_BODY = '{"v":1,"ok":false,"reason":"request"}';

/**
 * The body of a linked request that got no route. An unknown reason reads as "service". A busy
 * answer may say which limit was reached and in how many seconds an ask goes through again
 * (`wait` from readAgain): two more keys, which a plugin before 0.10.0 does not read.
 */
export function refusedBody(reason, wait = null) {
  const more = reason === "busy" && wait ? { again: wait.again, limit: wait.limit } : {};
  return JSON.stringify({ v: 1, linked: true, ok: false, reason: ROUTE_REASONS.includes(reason) ? reason : "service", ...more });
}

/**
 * What route_again() of migration 031 said ("hour:840", "day:7200", "all:60"), as
 * { limit, again }; null for anything else ("none", a function that is not there).
 */
export function readAgain(data) {
  const said = typeof data === "string" ? data.match(/^(hour|day|all):(\d{1,5})$/) : null;
  const again = said ? Number(said[2]) : 0;
  return said && again >= 1 && again <= 86400 ? { limit: said[1], again } : null;
}

/** The body of a find: where a journey starts, and no route. */
export const foundBody = (to) => JSON.stringify({ v: 1, linked: true, ok: true, to: { lat: to.lat, lng: to.lng, name: to.name } });

/**
 * The body of a route: the keys of the contract and no other, whatever the route object holds.
 * `to` (the boarding point that was found: its place and its name) is written for a board ask alone.
 */
export function routeBody(route, to = null) {
  return JSON.stringify({
    v: 1,
    linked: true,
    ok: true,
    ...(to ? { to: { lat: to.lat, lng: to.lng, name: to.name } } : {}),
    route: {
      metres: route.metres,
      seconds: route.seconds,
      line: route.line.map(([lat, lng]) => [lat, lng]),
      steps: route.steps.map((step) => ({ kind: step.kind, at: step.at, metres: step.metres, name: step.name, ...(step.exit ? { exit: step.exit } : {}) })),
    },
  });
}

/**
 * Cuts a line to at most `max` points: every second point that is no step boundary is dropped,
 * again and again until it fits, and every `at` is moved to the new index of its point.
 * ponytail: the cut looks at the count alone, never at the shape, so a bend between two
 * manoeuvres can lose its corner. 2000 points are more than a 12 km walk needs; a smarter cut
 * (by distance from the line) is not worth its code until a real route is seen to need it.
 * @param {number[][]} line
 * @param {{ at: number }[]} steps
 * @param {number} [max]
 * @returns {{ line: number[][], steps: object[] } | null} new arrays, or null when the step
 *   boundaries alone are more than `max`
 */
export function thinLine(line, steps, max = ROUTE_LIMITS.linePoints) {
  let points = line;
  let ats = steps.map((step) => step.at);
  while (points.length > max) {
    const fixed = new Set([0, points.length - 1, ...ats]);
    const newIndex = new Map();
    const kept = [];
    let loose = 0;
    points.forEach((point, index) => {
      const keep = fixed.has(index) || loose++ % 2 === 0;
      if (!keep) return;
      newIndex.set(index, kept.length);
      kept.push(point);
    });
    if (kept.length === points.length) return null;
    ats = ats.map((at) => newIndex.get(at));
    points = kept;
  }
  return { line: points, steps: steps.map((step, i) => ({ ...step, at: ats[i] })) };
}

/**
 * Holds a route read from the service to the guarantees of the contract: 2 to 200 steps, 2 to
 * 2000 points (cut when longer), `at` inside the line and never decreasing.
 * @returns {{ ok: true, route: object } | { ok: false, reason: 'service' }}
 */
export function fitRoute(route) {
  const broken = { ok: false, reason: "service" };
  const { line, steps } = route;
  if (!Array.isArray(line) || !Array.isArray(steps)) return broken;
  if (steps.length < 2 || steps.length > ROUTE_LIMITS.steps || line.length < 2) return broken;
  let before = 0;
  for (const step of steps) {
    if (!Number.isInteger(step.at) || step.at < before || step.at > line.length - 1) return broken;
    if (!ROUTE_KINDS.includes(step.kind)) return broken;
    before = step.at;
  }
  const cut = thinLine(line, steps);
  if (!cut) return broken;
  return { ok: true, route: { metres: route.metres, seconds: route.seconds, line: cut.line, steps: cut.steps } };
}

/** What route_ask() said, as 'ok' or the reason to refuse. */
export function askVerdict(data, errorCode) {
  if (errorCode !== null && errorCode !== undefined && errorCode !== "") {
    // The function of migration 030 is not there yet: fail closed, never run without a limit.
    return errorCode === "PGRST202" || errorCode === "42883" ? "setup" : "service";
  }
  if (data === "ok") return "ok";
  return data === "user" || data === "all" ? "busy" : "service";
}

const reply = (status, body, headers = ROUTE_HEADERS) => ({ status, headers: { ...headers }, body });
const refusedReply = (reason) => reply(200, refusedBody(reason));
const codeOf = (value) => (typeof value === "string" || typeof value === "number" ? value : "");
const nameOf = (err) => (err instanceof Error ? err.name : "");

/** One request to the routing service, read to a route or a reason. Never throws. */
async function askService(from, to, key, deps, mode = "walk") {
  let res;
  try {
    res = await deps.fetchImpl(geoapifyUrl(from, to, key, mode), { redirect: "error", signal: deps.timeout(ROUTE_LIMITS.upstreamMs) });
  } catch (err) {
    deps.log("upstream", nameOf(err));
    return { ok: false, reason: "service" };
  }
  if (res.status !== 200) {
    await res.body?.cancel?.().catch(() => undefined);
    deps.log(res.status === 401 || res.status === 403 ? "key refused" : "upstream", res.status);
    return readGeoapify(res.status, null, mode);
  }
  let text;
  try {
    text = await res.text();
  } catch (err) {
    deps.log("upstream body", nameOf(err));
    return { ok: false, reason: "service" };
  }
  const read = readGeoapify(200, text, mode);
  // The one place tiny steps are merged: on the whole line, before a long one is cut.
  const fitted = read.ok ? fitRoute(mergeTinySteps(read.route)) : read;
  if (!fitted.ok) deps.log("upstream answer", fitted.reason);
  return fitted;
}

/**
 * Places for a boarding point, read to its place or a reason. Never throws. Up to two requests:
 * by name (3 s at most: the service filters name= on the local name, and a narrow ask answers in
 * about a second), then, when that found nothing or did not answer, the nearest places of the
 * kind without the name (4 s). So a find ends inside the 12 s the plugin waits. A broad search
 * (a mode that says nothing) skips the ask by name, which the service does not answer in time.
 */
async function askPlaces(from, board, key, deps, radiusM = BOARD_LIMITS.radiusM) {
  const named = asksByName(board.mode, board.name) ? await askPlacesOnce(from, board, key, deps, true, radiusM, ROUTE_LIMITS.placesNamedMs) : null;
  if (named && (named.ok || (named.reason !== "unfound" && named.reason !== "service"))) return named;
  return askPlacesOnce(from, board, key, deps, false, radiusM, ROUTE_LIMITS.placesMs);
}

async function askPlacesOnce(from, board, key, deps, named, radiusM, ms) {
  let res;
  const prefer = preferredOf(board.mode);
  try {
    res = await deps.fetchImpl(placesUrl(from, board, key, named, radiusM), { redirect: "error", signal: deps.timeout(ms) });
    if (res.status !== 200) {
      await res.body?.cancel?.().catch(() => undefined);
      deps.log(res.status === 401 || res.status === 403 ? "key refused" : "places", res.status);
      return readPlaces(res.status, null, board.name, from, radiusM, prefer);
    }
    return readPlaces(200, await res.text(), board.name, from, radiusM, prefer);
  } catch (err) {
    deps.log(named ? "places by name" : "places", nameOf(err));
    return { ok: false, reason: "service" };
  }
}

// A name that names no place ("the hotel") and a ride (a taxi comes to the traveller) have no
// boarding point to look for: answered at once, before the count and with no request.
const noBoarding = (board) => !namesPlace(board.name) || rideMode(board.mode);

// One ask counted by route_ask(): 'ok' or the reason to refuse, logged unless it is the limit.
async function counted(userId, deps) {
  const count = await deps.ask(userId);
  const verdict = askVerdict(count.data, count.code);
  if (verdict !== "ok" && verdict !== "busy") deps.log("limit", codeOf(count.code));
  return verdict;
}

// The reply to an ask the count refused. At the limit the database is asked once more, read only,
// which limit it is and when an ask goes through again; without that answer (migration 031 not
// applied, a fault) the reply is the plain Busy of before.
async function countRefused(verdict, userId, deps) {
  if (verdict !== "busy" || typeof deps.again !== "function") return refusedReply(verdict);
  try {
    const said = await deps.again(userId);
    if (said?.code !== null && said?.code !== undefined) deps.log("again", codeOf(said.code));
    return reply(200, refusedBody("busy", readAgain(said?.data)));
  } catch (err) {
    deps.log("again", nameOf(err));
    return refusedReply("busy");
  }
}

const straightLimit = (mode) => (mode === "transit" ? TRANSIT_LIMITS.straightM : mode === "drive" ? ROUTE_LIMITS.driveStraightM : ROUTE_LIMITS.straightM);

// Version 3, a journey by public transport: its own sources (./route-transit-ask.mjs), the same
// link and the same count. One count, whichever sources are asked. Without a key for Google and
// with Transitous switched off there is nothing to ask: "setup", before the count.
async function transitReply(asked, userId, deps) {
  if (!canAskTransit(deps) || typeof deps.now !== "function") {
    deps.log("no transit source", "");
    return refusedReply("setup");
  }
  const verdict = await counted(userId, deps);
  if (verdict !== "ok") return countRefused(verdict, userId, deps);
  const found = await askTransit(asked.from, asked.to, deps);
  return found.ok ? reply(200, transitBody(found.transit)) : refusedReply(found.reason);
}

/**
 * From a request to its answer, each check failing closed, in the order of the contract:
 * method, body, token, straight line, configuration, link, key, a boarding point that can be
 * one, limit, then one routing request.
 * A board ask (a boarding point by name in place of "to") has no straight line to check: the
 * circle of the Places request bounds it. It makes two requests to the service and is counted
 * twice: limit, Places, the match, limit, routing. No match answers "unfound" and routes nowhere.
 * A body of version 2 is either a find (limit, Places, the match: the place is the answer) or a
 * route by a way (walk or drive; a drive has a longer straight line): one count each.
 * A body of version 3 is a journey by public transport (300 km in a straight line at most): link,
 * a source to ask, limit, then Google Routes and Transitous in turn. It needs no deps.key.
 * @param {{ method: string, text: unknown }} request  text: the body read with a cap, null when
 *   it was too long or could not be read
 * @param {object} deps
 * @param {boolean} deps.configured  SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set
 * @param {string} deps.key          GEOAPIFY_KEY, '' when not set
 * @param {(token: string) => Promise<{ userId: string | null, code?: unknown }>} deps.lookup
 *   the owner of the link; code set on a database error
 * @param {(userId: string) => Promise<{ data: unknown, code?: unknown }>} deps.ask  route_ask()
 * @param {(userId: string) => Promise<{ data: unknown, code?: unknown }>} [deps.again]  route_again(),
 *   asked only after route_ask() refused at a limit
 * @param {string} [deps.googleKey]    GOOGLE_ROUTES_KEY, '' when not set (version 3 alone)
 * @param {boolean} [deps.transitous]  whether Transitous may be asked (version 3 alone)
 * @param {() => number} [deps.now]    the clock in milliseconds (version 3 alone)
 * @param {Function} deps.fetchImpl
 * @param {(ms: number) => AbortSignal} deps.timeout
 * @param {(what: string, code: string | number) => void} deps.log
 * @returns {Promise<{ status: number, headers: Record<string, string>, body: string | null }>}
 */
export async function routeAnswer(request, deps) {
  if (request.method === "OPTIONS") return reply(204, null, ROUTE_OPTIONS_HEADERS);
  if (request.method !== "POST") return reply(405, BAD_REQUEST_BODY, { ...ROUTE_HEADERS, Allow: ROUTE_ALLOW });

  const asked = readRequest(request.text);
  if (!asked.ok) return reply(400, BAD_REQUEST_BODY);
  if (!asked.token) return reply(200, NOT_LINKED_BODY);
  // Before the database: the function is no general router, whoever asks.
  if (asked.to && straightMetres(asked.from, asked.to) > straightLimit(asked.mode)) return refusedReply("far");

  try {
    if (!deps.configured) {
      deps.log("not configured", "");
      return refusedReply("setup");
    }
    const link = await deps.lookup(asked.token);
    if (link.code !== null && link.code !== undefined) {
      deps.log("link read", codeOf(link.code));
      return refusedReply("service");
    }
    if (!link.userId) return reply(200, NOT_LINKED_BODY);
    if (asked.mode === "transit") return await transitReply(asked, link.userId, deps);
    if (!deps.key) {
      deps.log("no key", "");
      return refusedReply("setup");
    }
    // A boarding point that cannot be one is refused before the count: it costs the account nothing.
    if ((asked.find && noBoarding(asked.find)) || (asked.board && noBoarding(asked.board))) return refusedReply("unfound");
    // Counted before the routing request: one that fails there still counts.
    const verdict = await counted(link.userId, deps);
    if (verdict !== "ok") return countRefused(verdict, link.userId, deps);
    // Version 2, a find: where a journey starts, by name, near a place of the plan (or the wearer
    // when the plan has none). One count, Places alone, and the answer is the place: no route.
    if (asked.find) {
      const near = await askPlaces(asked.near, asked.find, deps.key, deps, BOARD_LIMITS.findRadiusM);
      // A station not found near there: once more by name across the city. A failure of that ask leaves the first answer.
      const wide = !near.ok && near.reason === "unfound" && isRail(asked.find.mode, asked.find.name)
        ? await askPlacesOnce(asked.near, asked.find, deps.key, deps, true, BOARD_LIMITS.cityRadiusM, ROUTE_LIMITS.placesNamedMs) : null;
      const place = wide?.ok ? wide : near;
      return place.ok ? reply(200, foundBody(place.to)) : refusedReply(place.reason);
    }
    let to = null;
    if (asked.board) {
      const place = await askPlaces(asked.from, asked.board, deps.key, deps);
      if (!place.ok) return refusedReply(place.reason);
      const second = await counted(link.userId, deps);
      if (second !== "ok") return countRefused(second, link.userId, deps);
      to = place.to;
    }
    const found = await askService(asked.from, to ?? asked.to, deps.key, deps, asked.mode);
    return found.ok ? reply(200, routeBody(found.route, to)) : refusedReply(found.reason);
  } catch (err) {
    deps.log("failed", nameOf(err));
    return refusedReply("service");
  }
}
