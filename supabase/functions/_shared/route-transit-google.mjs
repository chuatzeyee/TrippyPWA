// Public transport for the glasses plugin, the one file that knows Google Routes
// (POST https://routes.googleapis.com/directions/v2:computeRoutes, travelMode TRANSIT). It builds
// the one request and turns the answer into the draft that ./route-transit.mjs holds to the
// contract. Pure (Deno and Node, tested in route-transit-google.test.mjs): no clock, no storage,
// no network, and nothing given is changed.
//
// Read from six live answers of 17 December 2026 (fixtures/transit/google-*.json):
//   G1. Where the service knows no timetable (Sapporo, Tokyo, Shanghai) the answer is 200 with
//       the body {}: no "routes" key at all. That is "no route here", and the next source is asked.
//   G2. A walk comes as many short WALK steps; they are added up to one walk.
//   G3. A ride says its line (nameShort, name), its vehicle type, a headsign, the two stops by
//       name, the count of stops, its two times and the time zone of each. It does not say the
//       stops between, so "before" is ''; and a stop has one name, in the language asked for, so
//       "local" is ''. ponytail: the local name would be a second paid request in the language
//       of the place; not made, the places this source answers were seen to write in Latin script.
//   G4. Two rides may follow one another with no walk between (a change at the same stop).
//   G5. The duration of the route is the walks and the rides added up: no wait at the start.
// The field mask is the one those answers were asked with. A narrower one was not tried.
import { finishTransit, momentOf } from "./route-transit.mjs";

export const GOOGLE_ENDPOINT = "https://routes.googleapis.com/directions/v2:computeRoutes";
export const GOOGLE_FIELD_MASK = [
  "routes.duration",
  "routes.distanceMeters",
  "routes.legs.steps.travelMode",
  "routes.legs.steps.distanceMeters",
  "routes.legs.steps.staticDuration",
  "routes.legs.steps.transitDetails",
].join(",");

/** Every documented vehicle type that reads as more than "other". */
export const GOOGLE_VEHICLES = Object.freeze({
  BUS: "bus", INTERCITY_BUS: "bus", TROLLEYBUS: "bus", SHARE_TAXI: "bus",
  SUBWAY: "subway", METRO_RAIL: "subway",
  TRAM: "tram", LIGHT_RAIL: "tram", CABLE_CAR: "tram",
  RAIL: "train", HEAVY_RAIL: "train", COMMUTER_TRAIN: "train", HIGH_SPEED_TRAIN: "train", LONG_DISTANCE_TRAIN: "train", MONORAIL: "train",
  FERRY: "ferry",
});

const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const round5 = (value) => Math.round(value * 1e5) / 1e5;
const waypoint = (point) => ({ location: { latLng: { latitude: round5(point.lat), longitude: round5(point.lng) } } });

/**
 * The one request. The key travels in a header and both positions in the body: neither is logged.
 * No departure time is said, which the service reads as now.
 * @param {{ lat: number, lng: number }} from
 * @param {{ lat: number, lng: number }} to
 * @param {string} key  the GOOGLE_ROUTES_KEY secret
 * @returns {{ url: string, init: { method: 'POST', headers: Record<string, string>, body: string } }}
 */
export function googleRequest(from, to, key) {
  return {
    url: GOOGLE_ENDPOINT,
    init: {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": GOOGLE_FIELD_MASK },
      body: JSON.stringify({ origin: waypoint(from), destination: waypoint(to), travelMode: "TRANSIT", languageCode: "en" }),
    },
  };
}

/** Seconds from a duration as the service writes it ("1043s"), or null. */
export function secondsOf(value) {
  const said = typeof value === "string" ? value.match(/^(\d{1,7})(?:\.\d+)?s$/) : null;
  return said ? Number(said[1]) : null;
}

function rideOf(details) {
  const stops = details.stopDetails;
  const line = isRecord(details.transitLine) ? details.transitLine : {};
  const local = isRecord(details.localizedValues) ? details.localizedValues : {};
  if (!isRecord(stops)) return null;
  return {
    kind: "ride",
    mode: Object.hasOwn(GOOGLE_VEHICLES, line.vehicle?.type ?? "") ? GOOGLE_VEHICLES[line.vehicle.type] : "other",
    line: line.nameShort,
    lineName: line.name,
    board: { name: stops.departureStop?.name, local: "", code: "" },
    alight: { name: stops.arrivalStop?.name, local: "", code: "" },
    // The service names no last stop of the run, only what the sign says.
    toward: "",
    headsign: details.headsign,
    stops: details.stopCount,
    before: "",
    leavesMs: momentOf(stops.departureTime),
    arrivesMs: momentOf(stops.arrivalTime),
    boardZone: local.departureTime?.timeZone,
    alightZone: local.arrivalTime?.timeZone,
  };
}

/**
 * The first route of an answer as the draft of a journey: walks and rides in order. A walk ends
 * at the stop of the ride after it; the last walk ends at the place asked for, which has no name here.
 * @param {unknown} data  the answer, parsed
 * @returns {object[] | null} null when the answer holds no route that can be read
 */
export function googleDrafts(data) {
  const route = isRecord(data) && Array.isArray(data.routes) ? data.routes[0] : null;
  if (!isRecord(route) || !Array.isArray(route.legs)) return null;
  const drafts = [];
  for (const leg of route.legs) {
    for (const step of isRecord(leg) && Array.isArray(leg.steps) ? leg.steps : []) {
      if (!isRecord(step)) return null;
      if (step.travelMode === "WALK") {
        drafts.push({ kind: "walk", metres: Number.isFinite(step.distanceMeters) ? step.distanceMeters : 0, seconds: secondsOf(step.staticDuration) ?? 0, to: "" });
      } else if (step.travelMode === "TRANSIT" && isRecord(step.transitDetails)) {
        const ride = rideOf(step.transitDetails);
        if (!ride) return null;
        drafts.push(ride);
      } else {
        return null;
      }
    }
  }
  // Each walk is named after the stop it leads to.
  return drafts.map((draft, index) => {
    const next = drafts.slice(index + 1).find((later) => later.kind === "ride");
    return draft.kind === "walk" && next && typeof next.board.name === "string" ? { ...draft, to: next.board.name } : draft;
  });
}

/**
 * Reads an answer of the service.
 * @param {unknown} data   the answer, parsed
 * @param {number} nowMs   the moment of the ask
 * @returns {object | null} the "transit" of the wire with source "google", or null
 */
export function readGoogle(data, nowMs) {
  const drafts = googleDrafts(data);
  return drafts ? finishTransit("google", drafts, nowMs) : null;
}
