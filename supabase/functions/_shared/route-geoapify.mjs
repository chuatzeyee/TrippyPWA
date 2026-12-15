// Routes for the glasses plugin, the one file that knows the routing service: Geoapify Routing
// (https://api.geoapify.com/v1/routing, mode=walk or mode=drive), which works from OpenStreetMap data.
// A drive answers in the shape of a walk (read from the reference of 15 December 2026): the same
// legs, steps and instruction types, with roundabout_exit on a roundabout. The service also lists
// mode=transit and mode=approximated_transit, but its reference shows no answer of either (no
// line, no stop, no time of a ride), so neither is asked for: a step of a ride is never invented.
// It builds the address of the one request and turns the service's answer into the route of the
// wire contract. Another provider would be another file like this one; nothing else changes.
// Pure (Deno and Node, tested in route-geoapify.test.mjs): no clock, no storage, no network, and
// nothing given is changed.
//
// Written from the service's reference, not from a live answer (the key is the owner's to make).
// ASSUMED, to be settled by the owner's first real request (DEPLOY.md):
//   A1. "No route" comes as a 4xx. A 200 with an empty features list is read the same way.
//   A2. The daily quota answers 429.
//   A3. The last step may or may not be a DestinationReached; an arrive step is added when not.
//   A4. A step may come without an instruction; it reads as kind "other".
//   A5. With units=metric, distance is metres and time is seconds.
import { ROUTE_LIMITS } from "./route-request.mjs";

const ENDPOINT = "https://api.geoapify.com/v1/routing";

/** Every documented instruction.type that is a manoeuvre on foot, and its wire kind. */
export const GEOAPIFY_KINDS = Object.freeze({
  StartAt: "start", StartAtRight: "start", StartAtLeft: "start",
  DestinationReached: "arrive", DestinationReachedRight: "arrive", DestinationReachedLeft: "arrive",
  Straight: "straight",
  SlightRight: "slight-right", ExitRight: "slight-right", StayRight: "slight-right", MergeRight: "slight-right",
  SlightLeft: "slight-left", ExitLeft: "slight-left", StayLeft: "slight-left", MergeLeft: "slight-left",
  Right: "right", Left: "left",
  SharpRight: "sharp-right", SharpLeft: "sharp-left",
  TurnAroundRight: "back", TurnAroundLeft: "back",
  Roundabout: "roundabout",
  Merge: "other", None: "other",
});

const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const round5 = (value) => Math.round(value * 1e5) / 1e5;
const refused = (reason) => ({ ok: false, reason });

/**
 * The address of the one request. It holds the key and both positions: it is never logged.
 * @param {{ lat: number, lng: number }} from
 * @param {{ lat: number, lng: number }} to
 * @param {string} key  the GEOAPIFY_KEY secret
 * @param {'walk'|'drive'} [mode]
 * @returns {string}
 */
export function geoapifyUrl(from, to, key, mode = "walk") {
  const pair = (point) => `${point.lat.toFixed(5)},${point.lng.toFixed(5)}`;
  const query = [
    `waypoints=${pair(from)}%7C${pair(to)}`,
    `mode=${mode === "drive" ? "drive" : "walk"}`,
    "details=instruction_details",
    // A walk never boards a ferry. A drive is asked without it (the service charges a credit for
    // every avoid) and one that boards a ferry reads as no route (kindOf).
    ...(mode === "drive" ? [] : ["avoid=ferries"]),
    "units=metric",
    "lang=en",
    "format=geojson",
    `apiKey=${encodeURIComponent(key)}`,
  ];
  return `${ENDPOINT}?${query.join("&")}`;
}

/** The wire kind of an instruction type; a ferry or transit type is null (no walking route). */
export function kindOf(type) {
  if (typeof type !== "string") return "other";
  if (type.startsWith("Ferry") || type.startsWith("Transit") || type.startsWith("PostTransit")) return null;
  return Object.hasOwn(GEOAPIFY_KINDS, type) ? GEOAPIFY_KINDS[type] : "other";
}

/** A street name as sent (any script), without control characters, at most 80 characters. */
export function streetName(streets) {
  const first = Array.isArray(streets) ? streets[0] : undefined;
  if (typeof first !== "string") return "";
  const clean = first.replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ").replace(/\s+/g, " ").trim();
  return Array.from(clean).slice(0, ROUTE_LIMITS.nameChars).join("").trim();
}

/** The line as [lat, lng] pairs at 5 decimals (the service sends [lon, lat]), or null. */
function lineOf(geometry) {
  const coords = geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length === 0) return null;
  // A MultiLineString holds one line per leg; one leg here. A plain LineString is read too.
  const raw = Array.isArray(coords[0]) && Array.isArray(coords[0][0]) ? coords[0] : coords;
  const line = [];
  for (const pair of raw) {
    if (!Array.isArray(pair)) return null;
    const [lng, lat] = pair;
    if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    line.push([round5(lat), round5(lng)]);
  }
  return line.length >= 2 ? line : null;
}

/** The steps of the contract from the steps of the service; null for a ferry or transit step. */
function stepsOf(rawSteps, lastIndex, routeMetres) {
  const mapped = [];
  let at = 0;
  for (const raw of Array.isArray(rawSteps) ? rawSteps : []) {
    if (!isRecord(raw)) continue;
    const kind = kindOf(raw.instruction?.type);
    if (kind === null || raw.ferry === true) return null;
    const from = Number.isInteger(raw.from_index) ? raw.from_index : at;
    at = Math.min(lastIndex, Math.max(at, from));
    const metres = Number.isFinite(raw.distance) && raw.distance > 0 ? Math.round(raw.distance) : 0;
    // The exit of a roundabout, as the service counts it (a drive; a walk seldom has one).
    const exit = raw.instruction?.roundabout_exit;
    mapped.push({ kind, at, metres, name: streetName(raw.instruction?.streets), ...(kind === "roundabout" && Number.isInteger(exit) && exit >= 1 && exit <= 9 ? { exit } : {}) });
  }
  const walked = mapped.length > 0 && mapped[mapped.length - 1].kind === "arrive" ? mapped.slice(0, -1) : mapped;
  // "start" and "arrive" are the two ends only: one met on the way reads as "other".
  const middle = walked.map((step) => (step.kind === "start" || step.kind === "arrive" ? { ...step, kind: "other" } : step));
  const first = middle.length > 0 ? { ...middle[0], kind: "start", at: 0 } : { kind: "start", at: 0, metres: routeMetres, name: "" };
  return [first, ...middle.slice(1), { kind: "arrive", at: lastIndex, metres: 0, name: "" }];
}

/**
 * Reads the service's answer.
 * @param {number} status  the HTTP status of the service
 * @param {unknown} body   the body text of a 200 (or the value already parsed); not read otherwise
 * @returns {{ ok: true, route: { metres: number, seconds: number, line: number[][], steps: object[] } } | { ok: false, reason: 'far'|'none'|'busy'|'setup'|'service' }}
 *   The line and the steps are not yet cut to the limits of the contract: fitRoute in
 *   ./route-answer.mjs does that.
 */
export function readGeoapify(status, body, mode = "walk") {
  if (status === 401 || status === 403) return refused("setup");
  if (status === 429) return refused("busy");
  if (status !== 200) return refused(status >= 400 && status < 500 ? "none" : "service");

  let data = body;
  if (typeof body === "string") {
    try {
      data = JSON.parse(body);
    } catch {
      return refused("service");
    }
  }
  if (!isRecord(data) || !Array.isArray(data.features)) return refused("service");
  if (data.features.length === 0) return refused("none");
  const feature = data.features[0];
  const props = feature?.properties;
  if (!isRecord(feature) || !isRecord(props)) return refused("service");
  if (props.ferry === true) return refused("none");

  if (!Number.isFinite(props.distance) || props.distance < 0 || !Number.isFinite(props.time)) return refused("service");
  const metres = Math.max(1, Math.round(props.distance));
  const seconds = Math.max(0, Math.round(props.time));
  if (metres > (mode === "drive" ? ROUTE_LIMITS.driveRouteM : ROUTE_LIMITS.routeM)) return refused("far");

  const line = lineOf(feature.geometry);
  if (!line) return refused("service");
  const leg = Array.isArray(props.legs) ? props.legs[0] : undefined;
  const steps = stepsOf(leg?.steps, line.length - 1, metres);
  if (!steps) return refused("none");
  return { ok: true, route: { metres, seconds, line, steps } };
}
