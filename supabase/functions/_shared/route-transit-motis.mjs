// Public transport for the glasses plugin, the one file that knows Transitous (the MOTIS routing
// service of the community at https://api.transitous.org, GET /api/v5/plan). It builds the
// request, chooses one of the journeys the service offers and turns it into the draft that
// ./route-transit.mjs holds to the contract. Pure (Deno and Node, tested in
// route-transit-motis.test.mjs): no clock, no storage, no network, and nothing given is changed.
//
// Read from live answers of 17 December 2026 (fixtures/transit/motis-*.json):
//   M1. No journey is 200 with "itineraries": []. With the service's own 15 minutes for the walk
//       at either end Sapporo Station to Maruyama Zoo read so; with 30 it answers.
//   M2. A stop has ONE name, in the language asked for: language=en gives "ODORI", "Tokyo",
//       language=ja gives the name on the signs. No language gives what the timetable holds,
//       sometimes both in one text. So the Latin names come from the ask in English, and where
//       signs are in another script a second ask in that language gives "local", stop by stop
//       id. A stop the timetable has no English name for stays as it is in both.
//   M3. detailedLegs=false leaves out the lines on the map and the turns of each walk; a walk
//       between two stops then says no distance, and the straight line between them is written.
//   M4. A ride says the first and the last stop of its run (tripFrom, tripTo), every stop
//       between its two ends here (intermediateStops), a stop code where the timetable has one
//       ("DT32", "G16") and the time zone of each stop. Its headsign may name both ends.
//   M5. The Sapporo subway comes as REGIONAL_RAIL with the number of the trip as its short
//       name: ./route-transit-lines.mjs names the line.
import { straightMetres } from "./route-request.mjs";
import { finishTransit, lineCode, momentOf, plainText } from "./route-transit.mjs";
import { sapporoLine } from "./route-transit-lines.mjs";

export const TRANSITOUS_ENDPOINT = "https://api.transitous.org/api/v5/plan";
/** Who asks, as the service's usage policy wants it said. */
export const TRANSITOUS_AGENT = "Trippy/1.0 (+https://chuatzeyee.github.io/TrippyPWA; Data Protection Officer, chuatzeyee@outlook.sg)";

/** Every mode of the service that is a ride here. A plane, a bicycle or a car is none. */
export const MOTIS_MODES = Object.freeze({
  BUS: "bus", COACH: "bus",
  SUBWAY: "subway",
  TRAM: "tram", CABLE_CAR: "tram",
  FERRY: "ferry",
  RAIL: "train", HIGHSPEED_RAIL: "train", LONG_DISTANCE: "train", NIGHT_RAIL: "train", REGIONAL_FAST_RAIL: "train", REGIONAL_RAIL: "train", SUBURBAN: "train", METRO: "train",
  FUNICULAR: "other", AERIAL_LIFT: "other", AREAL_LIFT: "other", OTHER: "other",
});

/**
 * The language of the signs where they are not in Latin script, by the time zone of the place.
 * ponytail: seven zones. Anywhere else "local" stays '' and the Latin name is all there is; a
 * zone is one line more here.
 */
export const LOCAL_TAGS = Object.freeze({
  "Asia/Tokyo": "ja", "Asia/Seoul": "ko", "Asia/Shanghai": "zh", "Asia/Taipei": "zh", "Asia/Hong_Kong": "zh", "Asia/Macau": "zh", "Asia/Bangkok": "th",
});

/** How journeys are weighed against one another, in minutes. */
export const CHOICE = Object.freeze({
  // One change is worth eight minutes of a longer journey.
  change: 8,
  // A minute on foot counts half as much again as a minute seated.
  walk: 0.5,
  // A walk between two stops is taken as 1.3 times the straight line at 75 m a minute.
  detour: 1.3,
  pace: 75,
  // A journey that has left a minute ago cannot be caught.
  goneMs: 60000,
  legs: 24,
});

const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isRide = (leg) => Object.hasOwn(MOTIS_MODES, leg.mode);
const pair = (point) => `${point.lat.toFixed(5)},${point.lng.toFixed(5)}`;
const pointOf = (place) => (isRecord(place) && Number.isFinite(place.lat) && Number.isFinite(place.lon) ? { lat: place.lat, lng: place.lon } : null);
const between = (a, b) => (pointOf(a) && pointOf(b) ? straightMetres(pointOf(a), pointOf(b)) : null);

/**
 * One request. The address holds both positions: it is never logged.
 * @param {{ lat: number, lng: number }} from
 * @param {{ lat: number, lng: number }} to
 * @param {number} nowMs       the moment of the ask: journeys that leave from now on
 * @param {string} [language]  'en' for the answer, a tag of LOCAL_TAGS for the names on the signs
 * @returns {{ url: string, init: { headers: Record<string, string> } }}
 */
export function transitousRequest(from, to, nowMs, language = "en") {
  const query = [
    `fromPlace=${pair(from)}`,
    `toPlace=${pair(to)}`,
    `time=${encodeURIComponent(new Date(Math.floor(nowMs / 1000) * 1000).toISOString().replace(".000Z", "Z"))}`,
    // 30 minutes on foot at either end: the service's own 15 finds nothing for a place a
    // kilometre and a half from its station (M1).
    "maxPreTransitTime=1800",
    "maxPostTransitTime=1800",
    "searchWindow=600",
    "numItineraries=3",
    "detailedLegs=false",
    `language=${/^[a-z]{2,3}$/.test(language) ? language : "en"}`,
  ];
  return { url: `${TRANSITOUS_ENDPOINT}?${query.join("&")}`, init: { headers: { "User-Agent": TRANSITOUS_AGENT, Accept: "application/json" } } };
}

// What the choice needs to know of one journey, or null when it is none to offer: a leg that is
// neither a walk nor a ride, a cancelled ride, no ride at all, a time that cannot be read.
function measure(itinerary, nowMs) {
  const legs = isRecord(itinerary) && Array.isArray(itinerary.legs) ? itinerary.legs : [];
  if (legs.length === 0 || legs.length > CHOICE.legs || !legs.every(isRecord)) return null;
  if (!legs.every((leg) => leg.mode === "WALK" || isRide(leg)) || legs.some((leg) => leg.cancelled === true)) return null;
  const rides = legs.filter(isRide);
  const startMs = momentOf(legs[0].startTime);
  const endMs = momentOf(legs[legs.length - 1].endTime);
  if (rides.length === 0 || !Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs || startMs < nowMs - CHOICE.goneMs) return null;
  const walkSeconds = legs.reduce((sum, leg) => sum + (leg.mode === "WALK" && Number.isFinite(leg.duration) ? leg.duration : 0), 0);
  const cost = (endMs - nowMs) / 60000 + CHOICE.change * (rides.length - 1) + CHOICE.walk * (walkSeconds / 60);
  return { itinerary, endMs, changes: rides.length - 1, cost, idle: legs.some((leg, index) => rideSlowerThanWalk(leg, legs[index - 1])) };
}

/**
 * A ride of one stop that walking beats: the walk between its two stops (estimated from the
 * straight line) takes no longer than the wait for it and the ride together.
 * ponytail: an estimate, no walking route is asked for; a river between two stops is not seen.
 */
export function rideSlowerThanWalk(leg, before) {
  if (!isRecord(leg) || !isRide(leg) || (Array.isArray(leg.intermediateStops) && leg.intermediateStops.length > 0)) return false;
  const metres = between(leg.from, leg.to);
  const leavesMs = momentOf(leg.startTime);
  const arrivesMs = momentOf(leg.endTime);
  if (metres === null || !Number.isFinite(leavesMs) || !Number.isFinite(arrivesMs)) return false;
  const reachedMs = isRecord(before) ? momentOf(before.endTime) : NaN;
  const sinceMs = Number.isFinite(reachedMs) && reachedMs <= leavesMs ? reachedMs : leavesMs;
  return (metres * CHOICE.detour) / CHOICE.pace <= (arrivesMs - sinceMs) / 60000;
}

/**
 * The journeys of an answer worth offering, the best first: the earliest arrival counted from
 * now, a change and the minutes on foot weighed in (CHOICE). A journey with a ride of one stop
 * that walking beats is never among them.
 * @param {unknown} itineraries  "itineraries" of the answer
 * @param {number} nowMs
 * @returns {object[]} the itineraries as given, in a new array
 */
export function rankItineraries(itineraries, nowMs) {
  if (!Array.isArray(itineraries) || !Number.isFinite(nowMs)) return [];
  return itineraries
    .map((itinerary) => measure(itinerary, nowMs))
    .filter((measured) => measured && !measured.idle)
    .sort((a, b) => a.cost - b.cost || a.endMs - b.endMs || a.changes - b.changes)
    .map((measured) => measured.itinerary);
}

const idOf = (place) => (isRecord(place) && typeof place.stopId === "string" && place.stopId !== "" && place.stopId.length <= 120 ? place.stopId : "");
const localOf = (place, locals) => (locals && idOf(place) !== "" && Object.hasOwn(locals, idOf(place)) ? locals[idOf(place)] : "");
const stopOf = (place, locals) => ({ name: place?.name, local: localOf(place, locals), code: place?.stopCode });

const hasLatin = (text) => /\p{Script=Latin}/u.test(text);

// Where the run ends: the name of its last stop, whole. The headsign instead when there is no
// such name, or when that name has no Latin letter and the headsign has ("足立梅田町" against
// "Adachi-Umedachō", M2): the headsign is then read by towardOf of ./route-transit.mjs.
function towardDraft(leg) {
  const last = plainText(leg.tripTo?.name);
  const sign = plainText(leg.headsign);
  return last !== "" && (hasLatin(last) || !hasLatin(sign)) ? { toward: last, headsign: "" } : { toward: "", headsign: sign };
}

function rideDraft(leg, locals) {
  const passed = Array.isArray(leg.intermediateStops) ? leg.intermediateStops : [];
  // The short name as the source says it: one too long for a code is the name of the line
  // when there is no other (finishTransit).
  const said = leg.routeShortName === leg.tripShortName ? "" : leg.routeShortName;
  const short = lineCode(said);
  // A long name in brackets is the two ends of the line as a program wrote them, not a name.
  const long = /^\(.*\)$/.test(plainText(leg.routeLongName)) ? "" : plainText(leg.routeLongName);
  const named = short === "" && long === "" ? sapporoLine(leg.agencyName, [leg.tripFrom?.name, leg.tripTo?.name]) : null;
  return {
    kind: "ride",
    mode: named ? named.mode : MOTIS_MODES[leg.mode],
    line: named ? named.line : said,
    lineName: named ? named.lineName : long,
    board: stopOf(leg.from, locals),
    alight: stopOf(leg.to, locals),
    ...towardDraft(leg),
    stops: passed.length + 1,
    before: passed.length > 0 ? passed[passed.length - 1]?.name : "",
    leavesMs: momentOf(leg.startTime),
    arrivesMs: momentOf(leg.endTime),
    boardZone: leg.from?.tz,
    alightZone: leg.to?.tz,
  };
}

function walkDraft(leg) {
  const metres = Number.isFinite(leg.distance) ? leg.distance : between(leg.from, leg.to) ?? 0;
  // The two ends of the journey are named START and END by the service: only a stop has a name.
  return { kind: "walk", metres, seconds: Number.isFinite(leg.duration) ? leg.duration : 0, to: idOf(leg.to) !== "" ? leg.to.name : "" };
}

/** The draft of one itinerary: its walks and rides in order. */
export function motisDrafts(itinerary, locals = null) {
  return itinerary.legs.map((leg) => (leg.mode === "WALK" ? walkDraft(leg) : rideDraft(leg, locals)));
}

/**
 * The name of every stop of an answer by its stop id: asked for in the language of the signs,
 * this is where "local" comes from.
 * @param {unknown} data  an answer, parsed
 * @returns {Record<string, string>} a new object with no prototype, 2000 stops at most
 */
export function transitousLocals(data) {
  const locals = Object.create(null);
  let count = 0;
  const note = (place) => {
    const id = idOf(place);
    const name = plainText(place?.name);
    if (id === "" || name === "" || count >= 2000 || id in locals) return;
    locals[id] = name;
    count += 1;
  };
  for (const itinerary of isRecord(data) && Array.isArray(data.itineraries) ? data.itineraries : []) {
    for (const leg of isRecord(itinerary) && Array.isArray(itinerary.legs) ? itinerary.legs : []) {
      if (!isRecord(leg)) continue;
      note(leg.from);
      note(leg.to);
      for (const stop of Array.isArray(leg.intermediateStops) ? leg.intermediateStops : []) note(stop);
    }
  }
  return locals;
}

/** The language to ask the names on the signs in, from the time zone of the answer; null when Latin script is theirs. */
export function localTagOf(data) {
  const itineraries = isRecord(data) && Array.isArray(data.itineraries) ? data.itineraries : [];
  for (const itinerary of itineraries) {
    for (const leg of isRecord(itinerary) && Array.isArray(itinerary.legs) ? itinerary.legs : []) {
      const zone = leg?.from?.tz;
      if (typeof zone === "string") return Object.hasOwn(LOCAL_TAGS, zone) ? LOCAL_TAGS[zone] : null;
    }
  }
  return null;
}

/**
 * Reads an answer of the service: the best journey that fits the contract.
 * @param {unknown} data    the answer, parsed
 * @param {number} nowMs    the moment of the ask
 * @param {Record<string, string> | null} [locals]  transitousLocals of the ask in the language of the signs
 * @returns {object | null} the "transit" of the wire with source "transitous", or null
 */
export function readTransitous(data, nowMs, locals = null) {
  if (!isRecord(data)) return null;
  for (const itinerary of rankItineraries(data.itineraries, nowMs)) {
    const transit = finishTransit("transitous", motisDrafts(itinerary, locals), nowMs);
    if (transit) return transit;
  }
  return null;
}
