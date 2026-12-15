// Walking routes for the glasses plugin, the boarding point of a planned transport option: the
// bus stop, station, tram stop or pier where the journey to a stop of the plan begins. A plan
// names it in words only ("Bus 96 from Bourke St to Flinders"), so it is looked for by name among
// the public transport places near the wearer, with Geoapify Places
// (https://api.geoapify.com/v2/places), which works from OpenStreetMap data. Places and not the
// geocoder: every answer of Places is a transit place, where a geocoder may answer a street or a
// cafe of the same name.
// Pure (Deno and Node, tested in route-board.test.mjs): no clock, no storage, no network, and
// nothing given is changed. The request is made in ./route-answer.mjs.
//
// A wrong place is worse than none. Places has no confidence of its own, so the match is judged
// here (matchStop): the name found must be the name asked for (every word asked for, and no
// telling word more: "Shinjuku" is not "Shinjuku-sanchome"), the name asked for must name a place
// ("the hotel" names none), and the place must lie inside the circle asked for. Anything else is "unfound", and the glasses
// keep showing the facts of the option.
//
// Written from the service's reference, not from a live answer (the key is the owner's).
// ASSUMED, to be settled by the owner's first real request (DEPLOY.md):
//   A6. Whether name= matches part of a name. The check here stands either way; if the service
//       wants the whole name, most asks read "unfound" and name= should be left out of the address.
//   A7. Whether lang=en gives English names where OpenStreetMap holds the local script. If not,
//       a name asked for in English reads "unfound" there, which is the honest answer.
import { ROUTE_LIMITS, straightMetres } from "./route-request.mjs";

const ENDPOINT = "https://api.geoapify.com/v2/places";
/** How far from the wearer a boarding point may lie, and how many places one request reads (one credit). */
export const BOARD_LIMITS = Object.freeze({
  radiusM: 1500, places: 20,
  // Where a journey starts, looked for round the place the plan gives (the stop before, the stay):
  // ponytail: 3 km, twice the circle round the wearer, since a station may lie a short ride from
  // the stop before it. The match by name stays as strict; widen only with a live miss in hand.
  findRadiusM: 3000,
});

const RAIL = "public_transport.subway,public_transport.train,public_transport.light_rail";
const CATEGORIES = Object.freeze([
  [/\bbus\b|\bcoach\b/, "public_transport.bus"],
  [/\btram\b|\bstreetcar\b/, "public_transport.tram"],
  [/\b(mrt|metro|subway|train|rail|railway|lrt|underground|tube|skytrain)\b/, RAIL],
  [/\bferry\b|\bboat\b/, "public_transport.ferry"],
  [/\bmonorail\b/, "public_transport.monorail"],
  [/\bcable ?car\b|\bgondola\b|\bropeway\b/, "public_transport.aerialway"],
]);

// Words that say what kind of place it is and nothing about which one.
const GENERIC = new Set(["station", "stop", "bus", "tram", "mrt", "metro", "subway", "terminal", "pier", "ferry", "interchange", "platform", "railway", "train", "rail", "lrt", "coach", "the", "at", "of"]);
// Words that stand in real names ("City Hall", "Airport West") but name no place alone ("the
// city", "your hotel"): they take part in the match and never carry it.
const VAGUE = new Set(["home", "house", "residence", "hotel", "hostel", "ryokan", "apartment", "accommodation", "your", "my", "our", "here", "nearest", "city", "town", "centre", "center", "downtown", "airport", "street", "road", "avenue"]);
const FOLDS = Object.freeze({ st: "street", rd: "road", ave: "avenue", av: "avenue", stn: "station", sta: "station" });
const CJK = /[぀-ヿ㐀-鿿가-힯]/u;

const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const round5 = (value) => Math.round(value * 1e5) / 1e5;
const refused = (reason) => ({ ok: false, reason });

// Where a ride (taxi, car, ride hail) may pick up: a stay, an airport, a taxi rank, a station.
// ASSUMED A8: these four category names are the service's own; a wrong one answers 400 ("service").
// ponytail: stays and taxi ranks are left out: asking for every hotel of a city centre by name timed
// out live (8 s). A pick-up at a stay is where the traveller already is.
const PICKUP = "airport,public_transport";
const RIDE = /\b(taxi|cab|car|grab|uber|lyft|ride|private|transfer|shuttle|drive)\b/;

/** The Places categories searched for a mode of transport; any other word searches every kind. */
export function categoriesOf(mode) {
  const word = typeof mode === "string" ? mode.toLowerCase() : "";
  return CATEGORIES.find(([pattern]) => pattern.test(word))?.[1] ?? (RIDE.test(word) ? PICKUP : "public_transport");
}

/**
 * The address of the one Places request. It holds the key and the wearer's position: never logged.
 * Longitude stands first in a circle and a bias, as the service wants it.
 * @param {{ lat: number, lng: number }} from  where the wearer is
 * @param {{ name: string, mode: string }} board
 * @param {string} key  the GEOAPIFY_KEY secret
 */
export function placesUrl(from, board, key, named = true, radiusM = BOARD_LIMITS.radiusM) {
  const at = `${from.lng.toFixed(5)},${from.lat.toFixed(5)}`;
  const query = [
    `categories=${categoriesOf(board.mode)}`,
    `filter=circle:${at},${radiusM}`,
    `bias=proximity:${at}`,
    // ponytail: the service filters name= on the local name, so an English name finds nothing in
    // Japan; the second ask goes without it and reads the 20 nearest. Raise the limit (a credit
    // per 20) if busy districts miss the stop.
    ...(named ? [`name=${encodeURIComponent(board.name)}`] : []),
    `limit=${BOARD_LIMITS.places}`,
    "lang=en",
    `apiKey=${encodeURIComponent(key)}`,
  ];
  return `${ENDPOINT}?${query.join("&")}`;
}

/** Whether a name asked for names a place at all ("home" and "the hotel" name none): asked before any request. */
export const namesPlace = (asked) => nameTokens(asked).some((token) => names(token));

/** The words of a name that say which place it is: lower case, folded, the generic ones dropped. */
export function nameTokens(name) {
  if (typeof name !== "string") return [];
  const words = name.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean);
  return words.map((word) => FOLDS[word] ?? word).filter((word) => !GENERIC.has(word));
}

const telling = (token) => CJK.test(token) || Array.from(token).length >= 3;
const names = (token) => telling(token) && !VAGUE.has(token);

/**
 * The place that is the boarding point asked for, or null.
 * @param {string} asked  the name the plan gives
 * @param {Array<{ name: string, lat: number, lng: number, distance: number }>} places
 * @returns {{ name: string, lat: number, lng: number } | null} the nearest place of the same name:
 *   it holds every word asked for and no telling word more ("Harbour Street 2" for "Harbour St",
 *   never "Harbour Street North"), a name with nothing more before one with a number or letter
 *   more; null when the name asked for names no place ("the hotel"), or no place is of that name
 */
export function matchStop(asked, places, radiusM = BOARD_LIMITS.radiusM) {
  const wanted = nameTokens(asked);
  if (!wanted.some(names)) return null;
  const nearest = (list) => list.reduce((near, place) => (place.distance < near.distance ? place : near));
  const same = (Array.isArray(places) ? places : []).flatMap((place) => {
    if (!(place.distance <= radiusM)) return [];
    // Every name the map holds for the place is tried (local, English, romanised); the best one counts.
    const fits = (place.names ?? [place.name]).flatMap((name) => {
      const have = nameTokens(name);
      if (!wanted.every((token) => have.includes(token))) return [];
      const more = have.filter((token) => !wanted.includes(token));
      return more.some(telling) ? [] : [{ place: { ...place, name }, more: more.length }];
    });
    return fits.length ? [fits.reduce((a, b) => (b.more < a.more ? b : a))] : [];
  });
  if (same.length === 0) return null;
  const whole = same.filter((entry) => entry.more === 0);
  const best = nearest((whole.length > 0 ? whole : same).map((entry) => entry.place));
  return { name: best.name, lat: best.lat, lng: best.lng };
}

// One feature of the answer as a place, or null when it is not a named point on the globe. How far
// it lies from the wearer is worked out here, not taken from the service.
function placeOf(feature, from) {
  const props = feature?.properties;
  if (!isRecord(props) || typeof props.name !== "string") return null;
  const { lat, lon } = props;
  if (typeof lat !== "number" || typeof lon !== "number" || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180 || (lat === 0 && lon === 0)) return null;
  const clean = (text) => Array.from(text.replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ").replace(/\s+/g, " ").trim()).slice(0, ROUTE_LIMITS.nameChars).join("").trim();
  const raw = isRecord(props.datasource?.raw) ? props.datasource.raw : {};
  const other = [...Object.values(isRecord(props.name_international) ? props.name_international : {}),
    ...Object.entries(raw).filter(([key]) => /^(name|alt_name|official_name|short_name)(:|$)/.test(key)).map(([, value]) => value)];
  const names = [...new Set([props.name, ...other].filter((value) => typeof value === "string").map(clean).filter(Boolean))].slice(0, 12);
  const name = Array.from(props.name.replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ").replace(/\s+/g, " ").trim()).slice(0, ROUTE_LIMITS.nameChars).join("").trim();
  if (!name) return null;
  return { name, names, lat: round5(lat), lng: round5(lon), distance: straightMetres(from, { lat, lng: lon }) };
}

/**
 * Reads the answer of Places for one boarding point.
 * @param {number} status  the HTTP status of the service
 * @param {unknown} body   the body text of a 200 (or the value already parsed)
 * @param {string} asked   the name the plan gives
 * @param {{ lat: number, lng: number }} from  the centre of the circle: the wearer, or a place of the plan
 * @param {number} [radiusM]  the circle asked for
 * @returns {{ ok: true, to: { name: string, lat: number, lng: number } } | { ok: false, reason: 'unfound'|'busy'|'setup'|'service' }}
 */
export function readPlaces(status, body, asked, from, radiusM = BOARD_LIMITS.radiusM) {
  if (status === 401 || status === 403) return refused("setup");
  if (status === 429) return refused("busy");
  if (status !== 200) return refused("service");
  let data = body;
  if (typeof body === "string") {
    try {
      data = JSON.parse(body);
    } catch {
      return refused("service");
    }
  }
  if (!isRecord(data) || !Array.isArray(data.features)) return refused("service");
  const to = matchStop(asked, data.features.map((feature) => placeOf(feature, from)).filter(Boolean), radiusM);
  return to ? { ok: true, to } : refused("unfound");
}
