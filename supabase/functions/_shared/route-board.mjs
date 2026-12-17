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
// Settled by live answers of the deployed function on 15 December 2026 (public stations in
// Hokkaido, Melbourne, Singapore, Tokyo and London; recorded in route-board-live.test.mjs):
//   name= filters on the local name of a place, so a romanised name of a place in Japan finds
//   nothing by it and the second ask (without name=) reads the 20 nearest. A narrow category
//   answers in about 1.3 s either way.
//   lang=en gives romanised names where the map holds them ("Odori", "Otaru ekimae", "Goryōkaku",
//   with the macron), so the match folds what a planner writes differently (nameTokens).
//   name= with a broad category (the whole of public_transport, or airport with it) does not
//   answer inside 8 s: it is never asked. A mode that says nothing searches rail, bus and tram
//   without name=, and a ride is not looked for at all (rideMode).
import { ROUTE_LIMITS, straightMetres } from "./route-request.mjs";

const ENDPOINT = "https://api.geoapify.com/v2/places";
/** How far from the wearer a boarding point may lie, and how many places one request reads (one credit). */
export const BOARD_LIMITS = Object.freeze({
  radiusM: 1500, places: 20,
  // Where a journey starts, looked for round the place the plan gives (the stop before, the stay):
  // ponytail: 3 km, twice the circle round the wearer, since a station may lie a short ride from
  // the stop before it. The match by name stays as strict; widen only with a live miss in hand.
  findRadiusM: 3000,
  // A station not found there is looked for once more by its name across the city: a rail station
  // has one name in a city, and the wearer may be far from where the journey starts (at work, with
  // the first ride of the day from home). Live miss: a start in Tampines asked for from Science Park.
  // ponytail: rail only, a bus stop name repeats; 50 km is the plugin's own limit for a start (START_RULE.farM).
  cityRadiusM: 50000,
});

const RAIL = "public_transport.subway,public_transport.train,public_transport.light_rail";
const BUS = "public_transport.bus";
const TRAM = "public_transport.tram";
// For a mode that says nothing ("namboku", ""): the three kinds nearly every boarding point is.
const ANY = `${RAIL},${BUS},${TRAM}`;
const CATEGORIES = Object.freeze([
  [/\bbus\b|\bcoach\b/, BUS],
  [/\btram\b|\bstreetcar\b/, TRAM],
  [/\b(mrt|metro|subway|train|rail|railway|lrt|underground|tube|skytrain|shinkansen)\b/, RAIL],
  [/\bferry\b|\bboat\b/, "public_transport.ferry"],
  [/\bmonorail\b/, "public_transport.monorail"],
  [/\bcable ?car\b|\bgondola\b|\bropeway\b|\bfunicular\b/, "public_transport.aerialway"],
]);
// A name that says the place is a station, whatever is boarded there.
const STATION = /\b(station|stn|sta|eki|ekimae|terminal|interchange)\b|[\u99c5\u7ad9\uc5ed]\s*$/i;

// Words that say what kind of place it is and nothing about which one.
// "eki", "mae" and "ekimae" are the Japanese for station and "in front of (the station)": the bus
// stop "Otaru ekimae" is where a bus "from Otaru Station" leaves.
const GENERIC = new Set(["station", "stop", "bus", "tram", "mrt", "metro", "subway", "terminal", "pier", "ferry", "interchange", "platform", "railway", "train", "rail", "lrt", "coach", "the", "at", "of", "eki", "ekimae", "mae"]);
// Words that stand in real names ("City Hall", "Airport West") but name no place alone ("the
// city", "your hotel"): they take part in the match and never carry it.
const VAGUE = new Set(["home", "house", "residence", "hotel", "hostel", "ryokan", "apartment", "accommodation", "your", "my", "our", "here", "nearest", "city", "town", "centre", "center", "downtown", "airport", "street", "road", "avenue"]);
const FOLDS = Object.freeze({ st: "street", rd: "road", ave: "avenue", av: "avenue", stn: "station", sta: "station" });
const CJK = /[぀-ヿ㐀-鿿가-힯]/u;

const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const round5 = (value) => Math.round(value * 1e5) / 1e5;
const refused = (reason) => ({ ok: false, reason });

// A ride (taxi, car, ride hail) comes to the traveller: it has no boarding point on a transit map,
// and looking for one (airports and every kind of public transport by name) timed out live every
// time. ponytail: such a mode is refused before any request (route-answer.mjs); a plugin from
// 0.10.0 on never asks for one.
const RIDE = /\b(taxi|cab|car|grab|uber|lyft|didi|gojek|bolt|ola|ride|rideshare|ride-share|private|transfer|shuttle|drive|driver|limousine|limo|van)\b/;

const lower = (value) => (typeof value === "string" ? value.toLowerCase() : "");
const ownCategory = (mode) => CATEGORIES.find(([pattern]) => pattern.test(lower(mode)))?.[1] ?? null;

/** Whether a mode is a ride and no public transport ("cable car" is public). */
export const rideMode = (mode) => !ownCategory(mode) && RIDE.test(lower(mode));

/**
 * The Places categories searched for a mode of transport and a name. A bus or a tram said to leave
 * from a station ("Otaru Station") is looked for among the stations too, in the same request: its
 * stop there has a name of its own. A mode that says nothing searches rail alone when the name
 * says station, else rail, bus and tram. Never the whole of public_transport.
 */
export function categoriesOf(mode, name = "") {
  const own = ownCategory(mode);
  const station = STATION.test(typeof name === "string" ? name : "");
  if (!own) return station ? RAIL : ANY;
  return (own === BUS || own === TRAM) && station ? `${own},${RAIL}` : own;
}

/** The category a match is preferred in when two kinds were asked for together: the mode's own. */
export const preferredOf = (mode) => ownCategory(mode);

/** Whether the ask by name is made: not for the broad search, which the service is slow to filter. */
export const asksByName = (mode, name = "") => categoriesOf(mode, name) !== ANY;
/** Whether the boarding point asked for is a rail station (see BOARD_LIMITS.cityRadiusM). */
export const isRail = (mode, name = "") => categoriesOf(mode, name) === RAIL;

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
    `categories=${categoriesOf(board.mode, board.name)}`,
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

// What a plan adds to a name that no map holds: a bracket ("(Namboku Line)"), an exit, a gate or a
// platform with its number or letter.
const EXTRAS = /\b(?:exit|gate|entrance|platform|bay|stand)\s+(?:no\.?\s*)?(?:\d{1,3}[a-z]?|[a-z]\d{0,3})\b/g;
const BRACKETS = /\([^)]*\)|\[[^\]]*\]/g;

/**
 * The words of a name that say which place it is: lower case, the marks of a romanised name
 * dropped ("Goryōkaku" is "goryokaku"), brackets, exits and platforms cut, folded, the generic
 * words dropped, and the station sign of a name in Chinese, Japanese or Korean script cut.
 */
export function nameTokens(name) {
  if (typeof name !== "string") return [];
  const plain = name.normalize("NFKC").toLowerCase().normalize("NFD").replace(/([a-z])\p{M}+/gu, "$1").normalize("NFC");
  const cut = plain.replace(BRACKETS, " ").replace(EXTRAS, " ");
  const words = (cut.trim() ? cut : plain).replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean);
  return words.map((word) => (CJK.test(word) && Array.from(word).length > 1 ? word.replace(/[駅站역]$/u, "") : word))
    .map((word) => FOLDS[word] ?? word).filter((word) => !GENERIC.has(word));
}

const telling = (token) => CJK.test(token) || Array.from(token).length >= 3;
const names = (token) => telling(token) && !VAGUE.has(token);

// A name as one word, for the names a planner joins or parts differently from the map
// ("Nakajimakoen" and "Nakajima-Koen") and spells with another long vowel ("Koen", "Kouen").
const joined = (tokens) => tokens.join("").replace(/ou|oo/g, "o").replace(/uu/g, "u");
// ponytail: one letter more or less is taken for the same name ("Iriguichi" for "Iriguchi") only
// on a joined name of 8 letters or more with no figure in it, and only when no place of the exact
// name is there. A letter changed is another name ("Mill Lane" is not "Hill Lane"). Drop this with
// the first wrong place seen.
function oneLetterApart(a, b) {
  if (Math.min(a.length, b.length) < 8 || Math.abs(a.length - b.length) !== 1 || /\d/.test(a + b)) return false;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  let at = 0;
  while (at < short.length && short[at] === long[at]) at += 1;
  return short.slice(at) === long.slice(at + 1);
}

/**
 * The place that is the boarding point asked for, or null.
 * @param {string} asked  the name the plan gives
 * @param {Array<{ name: string, lat: number, lng: number, distance: number, names?: string[], kinds?: string[] }>} places
 * @param {number} [radiusM]
 * @param {string|null} [prefer]  the category of the mode asked for: among places of the same
 *   name one of that kind goes first (the bus stop before the station it stands at)
 * @returns {{ name: string, lat: number, lng: number } | null} the nearest place of the same name:
 *   it holds every word asked for and no telling word more ("Harbour Street 2" for "Harbour St",
 *   never "Harbour Street North"), a name with nothing more before one with a number or letter
 *   more, and before a name that is the same only when written as one word or with one letter
 *   apart; null when the name asked for names no place ("the hotel"), or no place is of that name
 */
export function matchStop(asked, places, radiusM = BOARD_LIMITS.radiusM, prefer = null) {
  const wanted = nameTokens(asked);
  if (!wanted.some(names)) return null;
  const whole = joined(wanted);
  const nearest = (list) => list.reduce((near, place) => (place.distance < near.distance ? place : near));
  const same = (Array.isArray(places) ? places : []).flatMap((place) => {
    if (!(place.distance <= radiusM)) return [];
    // Every name the map holds for the place is tried (local, English, romanised); the best one counts.
    const fits = (place.names ?? [place.name]).flatMap((name) => {
      const have = nameTokens(name);
      const found = { ...place, name };
      if (wanted.every((token) => have.includes(token))) {
        const more = have.filter((token) => !wanted.includes(token));
        return more.some(telling) ? [] : [{ place: found, more: more.length }];
      }
      if (joined(have) === whole) return [{ place: found, more: 0.5 }];
      return oneLetterApart(joined(have), whole) ? [{ place: found, more: 0.75 }] : [];
    });
    return fits.length ? [fits.reduce((a, b) => (b.more < a.more ? b : a))] : [];
  });
  if (same.length === 0) return null;
  const least = Math.min(...same.map((entry) => entry.more));
  const best = same.filter((entry) => entry.more === least).map((entry) => entry.place);
  const own = prefer ? best.filter((place) => (place.kinds ?? []).some((kind) => kind === prefer || kind.startsWith(`${prefer}.`))) : [];
  const pick = nearest(own.length > 0 ? own : best);
  return { name: pick.name, lat: pick.lat, lng: pick.lng };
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
  const kinds = (Array.isArray(props.categories) ? props.categories : []).filter((value) => typeof value === "string").slice(0, 12);
  return { name, names, kinds, lat: round5(lat), lng: round5(lon), distance: straightMetres(from, { lat, lng: lon }) };
}

/**
 * Reads the answer of Places for one boarding point.
 * @param {number} status  the HTTP status of the service
 * @param {unknown} body   the body text of a 200 (or the value already parsed)
 * @param {string} asked   the name the plan gives
 * @param {{ lat: number, lng: number }} from  the centre of the circle: the wearer, or a place of the plan
 * @param {number} [radiusM]  the circle asked for
 * @param {string|null} [prefer]  the category a match is preferred in (matchStop)
 * @returns {{ ok: true, to: { name: string, lat: number, lng: number } } | { ok: false, reason: 'unfound'|'busy'|'setup'|'service' }}
 */
export function readPlaces(status, body, asked, from, radiusM = BOARD_LIMITS.radiusM, prefer = null) {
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
  const to = matchStop(asked, data.features.map((feature) => placeOf(feature, from)).filter(Boolean), radiusM, prefer);
  return to ? { ok: true, to } : refused("unfound");
}
