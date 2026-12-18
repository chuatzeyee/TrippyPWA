// Public transport for the glasses plugin, the one source that asks nobody: a metro journey
// worked out here from a timetable file (cn-metro.json, built by scripts/build-cn-metro.mjs from
// the feeds of the Shanghai and Suzhou metros, which neither Google nor Transitous covers). The
// earliest arrival leaving now, as the draft that ./route-transit.mjs holds to the contract.
// Pure (Deno and Node, tested in route-transit-metro.test.mjs): no clock, no storage, no
// network, nothing given is changed, and nothing is logged. What it keeps between calls is the
// check of a file and the stops near one another, by the file itself.
//
// The file: { v: 1, built, zone, box: [south, west, north, east],
//   stops: [[english, chinese, lat, lng]], lines: [[routeId, name, direction]],
//   services: [[days "1111100" from Monday, start, end, [added], [removed]]] (dates as 20261219),
//   seqs: [[stop, ...]], patterns: [[line, service, seq, [first-stop departures, minutes of the
//   service day, sorted], [arrival of each stop, minutes after the first departure],
//   [departure of each stop, left out when it is the arrival]]] }
import { straightMetres } from "./route-request.mjs";
import { CHOICE } from "./route-transit-motis.mjs";

/** How a metro journey is searched. */
export const METRO = Object.freeze({
  // The two cities and what lies between, [south, west, north, east]: an ask outside it never
  // has the file loaded.
  // ponytail: written here, not read from the file. A timetable of another city needs it wider
  // (scripts/check-cn-metro.mjs refuses a file whose box is not inside it).
  reach: Object.freeze([30.4, 120, 31.8, 122.3]),
  // On foot to and from every station within this many minutes.
  walkMin: 30,
  // From the street to the platform, before the first train: a point on a station is not on it.
  entryMin: 2,
  // From one train to the next in one station, and after a walk between two stops.
  changeMin: 4,
  // Changes that leave the station: [stop, line ('' for any), minutes], when the line is either of the two.
  changes: Object.freeze([
    ["Shanghai Railway Station", "", 8],
    ["Longyang Road", "Maglev", 8],
    ["Hongqiao Airport Terminal 2", "Airport Link Line", 8],
    ["Pudong Airport Terminal 1 & 2", "Airport Link Line", 8],
    ["Pudong Airport Terminal 1 & 2", "Maglev", 8],
  ].map(Object.freeze)),
  // Two stops this near in a straight line are one change on foot (Huaqiao of the two cities).
  linkM: 500,
  // No train is waited for longer: after the last one there is no journey, not the first of the morning.
  waitMin: 120,
  // ponytail: five rides at most, which Shanghai to Suzhou needs. Five with two changes on foot
  // and a walk at each end pass the 8 steps of the wire and are refused there: no journey then.
  rides: 5,
  // One ride more is taken only to be there this many minutes sooner, the end walk weighed in.
  gainMin: 3,
  // The walk from the last station weighs this much more than its minutes (CHOICE.walk of
  // ./route-transit-motis.mjs): a change is taken before a long walk that is hardly sooner.
  walkWeight: 0.5,
  // A journey may be this much slower than walking the whole way (a ride was asked for), no more.
  slowerMin: 10,
  // ponytail: no file has more stops (660 in December 2026); the stops near one another are
  // worked out pair by pair.
  maxStops: 5000,
  trains: Object.freeze(["Maglev", "Jinshan Railway", "Airport Link Line"]),
  // Suzhou's route 3 runs on as the official Line 11 from Weiting to Huaqiao.
  line11: Object.freeze({ route: "SUMW03", from: "唯亭", name: "Line 11" }),
});

const MIN_MS = 60000;
const DAY_MS = 86400000;
const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isPoint = (point) => isRecord(point) && Number.isFinite(point.lat) && Number.isFinite(point.lng);
const allOf = (list, test) => Array.isArray(list) && list.every(test);
const isText = (value) => typeof value === "string";
const indexIn = (list) => (value) => Number.isInteger(value) && value >= 0 && value < list.length;

function zoneOk(zone) {
  try {
    return isText(zone) && zone !== "" && new Intl.DateTimeFormat("en-GB", { timeZone: zone }) !== null;
  } catch {
    return false;
  }
}

function shapeOk(data) {
  if (!isRecord(data) || data.v !== 1 || !zoneOk(data.zone) || !allOf(data.box, Number.isFinite) || data.box.length !== 4) return false;
  const { stops, lines, services, seqs, patterns } = data;
  if (!allOf(stops, (stop) => Array.isArray(stop) && isText(stop[0]) && isText(stop[1]) && Number.isFinite(stop[2]) && Number.isFinite(stop[3])) || stops.length === 0 || stops.length > METRO.maxStops) return false;
  if (!allOf(lines, (line) => Array.isArray(line) && line.length >= 3 && line.slice(0, 3).every(isText))) return false;
  const isService = (service) => Array.isArray(service) && /^[01]{7}$/.test(service[0]) && Number.isInteger(service[1]) && Number.isInteger(service[2]) && allOf(service[3], Number.isInteger) && allOf(service[4], Number.isInteger);
  if (!allOf(services, isService) || !allOf(seqs, (seq) => allOf(seq, indexIn(stops)) && seq.length >= 2)) return false;
  const times = (list, seq) => allOf(list, Number.isFinite) && list.length === seq.length;
  return allOf(patterns, (pattern) => Array.isArray(pattern) && indexIn(lines)(pattern[0]) && indexIn(services)(pattern[1]) && indexIn(seqs)(pattern[2])
    && allOf(pattern[3], Number.isFinite) && times(pattern[4], seqs[pattern[2]]) && (pattern[5] === undefined || times(pattern[5], seqs[pattern[2]])));
}

const pointOf = (stop) => ({ lat: stop[2], lng: stop[3] });
// A walk as it is counted everywhere here: 1.3 times the straight line at 75 m a minute.
function walkOf(a, b) {
  const metres = straightMetres(a, b) * CHOICE.detour;
  return { metres: Math.round(metres), seconds: Math.round((metres / CHOICE.pace) * 60) };
}

// For each stop the other stops a change on foot reaches: [stop, metres, seconds].
function linksOf(stops) {
  const near = stops.map(() => []);
  for (let a = 0; a < stops.length; a += 1) {
    for (let b = a + 1; b < stops.length; b += 1) {
      if (Math.abs(stops[a][2] - stops[b][2]) > 0.01 || straightMetres(pointOf(stops[a]), pointOf(stops[b])) > METRO.linkM) continue;
      const walk = walkOf(pointOf(stops[a]), pointOf(stops[b]));
      near[a].push([b, walk.metres, walk.seconds]);
      near[b].push([a, walk.metres, walk.seconds]);
    }
  }
  return near;
}

// A file is checked once, and its links worked out once: kept by the file itself.
const checked = new WeakMap();
function linksIn(data) {
  if (typeof data !== "object" || data === null) return null;
  if (!checked.has(data)) checked.set(data, shapeOk(data) ? linksOf(data.stops) : null);
  return checked.get(data);
}

/** Whether a parsed file is a timetable this module can plan from. */
export const isMetroData = (data) => linksIn(data) !== null;

const inBox = (box, point) => isPoint(point) && point.lat >= box[0] && point.lat <= box[2] && point.lng >= box[1] && point.lng <= box[3];

/** Whether a point is near enough to the two cities for the file to be worth loading. */
export const inMetroReach = (point) => inBox(METRO.reach, point);

/** Whether a point lies inside the area the timetable covers (the box of all its stops, padded). */
export const inMetroArea = (data, point) => isMetroData(data) && inBox(data.box, point);

// The service day of a moment and the one before it, whose trains may run past midnight: where
// each begins, its date and its day of the week (Monday 0).
// ponytail: a day begins at the midnight of the clock. Right where no clock changes (China).
function daysOf(nowMs, zone) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(nowMs));
  const read = (type) => Number(parts.find((part) => part.type === type)?.value);
  const startMs = Math.floor(nowMs / 1000) * 1000 - (read("hour") * 3600 + read("minute") * 60 + read("second")) * 1000;
  return [0, 1].map((back) => {
    const day = new Date(Date.UTC(read("year"), read("month") - 1, read("day") - back));
    return { startMs: startMs - back * DAY_MS, date: day.getUTCFullYear() * 10000 + (day.getUTCMonth() + 1) * 100 + day.getUTCDate(), weekday: (day.getUTCDay() + 6) % 7 };
  });
}

const runsOn = (service, day) => service[3].includes(day.date) || (service[0][day.weekday] === "1" && service[1] <= day.date && day.date <= service[2] && !service[4].includes(day.date));
const leavesOf = (pattern) => pattern[5] ?? pattern[4];

// Every pattern that runs, with the start of its day: today's, and yesterday's that pass midnight.
function runsOf(data, days) {
  return days.flatMap((day, back) => data.patterns
    .filter((pattern) => pattern[3].length > 0 && runsOn(data.services[pattern[1]], day) && (back === 0 || pattern[3][pattern[3].length - 1] + pattern[4][pattern[4].length - 1] >= 1440))
    .map((pattern) => ({ pattern, startMs: day.startMs })));
}

// The first place of a sorted list that is no less than `min`.
function firstFrom(list, min) {
  let low = 0;
  let high = list.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (list[mid] < min) low = mid + 1;
    else high = mid;
  }
  return low;
}

const lineNameOf = (data, run) => data.lines[run.pattern[0]][1];

// How long after reaching a stop a train of `line` can be boarded there.
function changeMs(data, label, line) {
  if (label.kind === "access") return METRO.entryMin * MIN_MS;
  if (label.kind === "foot") return METRO.changeMin * MIN_MS;
  const name = data.stops[label.stop][0];
  const came = lineNameOf(data, label.run);
  const row = METRO.changes.find(([stop, named]) => stop === name && (named === "" || named === came || named === line));
  return (row ? row[2] : METRO.changeMin) * MIN_MS;
}

// Rounds of rides (RAPTOR): round k holds the earliest arrival at each stop with k rides, so a
// tie goes to fewer rides, and so does a gain of less than METRO.gainMin. Every loop runs over the file or over METRO.rides: it ends.
// ponytail: one label a stop and round. Where the change time hangs on the line arrived by
// (four stations), a later arrival by another line that would board sooner is not seen.
function search(data, near, runs, access, egress) {
  const best = data.stops.map(() => Infinity);
  let labels = [];
  for (const label of access) {
    labels[label.stop] = label;
    best[label.stop] = label.ms;
  }
  let end = null;
  for (let round = 1; round <= METRO.rides; round += 1) {
    const next = [];
    for (const run of runs) {
      const [, , seqIndex, departures, arrives] = run.pattern;
      const leaves = leavesOf(run.pattern);
      const seq = data.seqs[seqIndex];
      const line = lineNameOf(data, run);
      let trip = -1;
      let boardAt = -1;
      let from = null;
      for (let at = 0; at < seq.length; at += 1) {
        const stop = seq[at];
        const ms = trip < 0 ? Infinity : run.startMs + (departures[trip] + arrives[at]) * MIN_MS;
        if (ms < best[stop]) {
          best[stop] = ms;
          next[stop] = { kind: "ride", ms, stop, run, trip, boardAt, alightAt: at, prev: from };
        }
        const label = labels[stop];
        if (!label) continue;
        const ready = label.ms + changeMs(data, label, line);
        const first = firstFrom(departures, (ready - run.startMs) / MIN_MS - leaves[at]);
        const leavesMs = run.startMs + (departures[first] + leaves[at]) * MIN_MS;
        if (first < departures.length && (trip < 0 || first < trip) && leavesMs <= ready + METRO.waitMin * MIN_MS) {
          trip = first;
          boardAt = at;
          from = label;
        }
      }
    }
    // The way out, from where a train was left: before the walks to the stops near it, so that
    // no journey ends with two walks.
    let out = null;
    for (const walk of egress) {
      const label = next[walk.stop];
      const ms = label ? label.ms + walk.seconds * 1000 : Infinity;
      // A minute on foot counts half as much again as a minute seated, as for the other sources.
      const cost = ms + walk.seconds * 1000 * METRO.walkWeight;
      if (cost < (out ? out.cost : Infinity)) out = { ms, cost, label, walk };
    }
    if (out && (!end || out.cost <= end.cost - METRO.gainMin * MIN_MS)) end = out;
    for (const label of next.filter(Boolean)) {
      for (const [other, metres, seconds] of near[label.stop]) {
        const ms = label.ms + seconds * 1000;
        if (ms >= best[other]) continue;
        best[other] = ms;
        next[other] = { kind: "foot", ms, stop: other, metres, seconds, prev: label };
      }
    }
    if (next.length === 0) break;
    labels = next;
  }
  return end;
}

function rideDraft(data, label) {
  const { pattern, startMs } = label.run;
  const seq = data.seqs[pattern[2]];
  const [route, said, direction] = data.lines[pattern[0]];
  const board = data.stops[seq[label.boardAt]];
  const weiting = route.startsWith(METRO.line11.route) ? data.stops.find((stop) => stop[1] === METRO.line11.from) : null;
  const lineName = weiting && board[3] >= weiting[3] ? METRO.line11.name : said;
  const stopOf = (stop) => ({ name: stop[0], local: stop[1], code: "" });
  return {
    kind: "ride",
    mode: METRO.trains.includes(lineName) ? "train" : "subway",
    line: /^Line (\d+)$/.exec(lineName)?.[1] ?? "",
    lineName,
    board: stopOf(board),
    alight: stopOf(data.stops[seq[label.alightAt]]),
    // A loop has no last stop to name: its direction ("Outer loop") is what the signs say.
    toward: direction.includes("To ") ? data.stops[seq[seq.length - 1]][0] : direction,
    headsign: "",
    stops: label.alightAt - label.boardAt,
    before: label.alightAt - label.boardAt > 1 ? data.stops[seq[label.alightAt - 1]][0] : "",
    leavesMs: startMs + (pattern[3][label.trip] + leavesOf(pattern)[label.boardAt]) * MIN_MS,
    arrivesMs: label.ms,
    boardZone: data.zone,
    alightZone: data.zone,
  };
}

/**
 * The metro journey between two points that arrives first, leaving at `nowMs`.
 * @param {unknown} data   cn-metro.json, parsed
 * @param {{ lat: number, lng: number }} from
 * @param {{ lat: number, lng: number }} to
 * @param {number} nowMs
 * @returns {object[] | null} the drafts for finishTransit of ./route-transit.mjs (a walk, rides
 *   with a walk between them where a change is on foot, a walk); null when there is no journey
 *   (no station within 30 minutes on foot, no train within two hours of reaching a platform, the journey walks as long as
 *   the whole way on foot or is there more than ten minutes after such a walk) or the file is no timetable
 */
export function planMetro(data, from, to, nowMs) {
  const near = linksIn(data);
  if (!near || !isPoint(from) || !isPoint(to) || !Number.isFinite(nowMs)) return null;
  let days;
  try {
    days = daysOf(nowMs, data.zone);
  } catch {
    return null;
  }
  const walks = (point) => data.stops
    .map((stop, index) => ({ stop: index, ...walkOf(point, pointOf(stop)) }))
    .filter((walk) => walk.seconds <= METRO.walkMin * 60);
  const access = walks(from).map((walk) => ({ kind: "access", ms: nowMs + walk.seconds * 1000, stop: walk.stop, metres: walk.metres, seconds: walk.seconds, prev: null }));
  const egress = walks(to);
  if (access.length === 0 || egress.length === 0) return null;
  const end = search(data, near, runsOf(data, days), access, egress);
  if (!end) return null;

  const chain = [];
  for (let label = end.label; label; label = label.prev) chain.unshift(label);
  const drafts = [
    ...chain.map((label) => (label.kind === "ride" ? rideDraft(data, label) : { kind: "walk", metres: label.metres, seconds: label.seconds, to: data.stops[label.stop][0] })),
    { kind: "walk", metres: end.walk.metres, seconds: end.walk.seconds, to: "" },
  ];
  // No journey when it has the traveller walk as long as walking the whole way would take: asked
  // for a ride, a journey that is a little slower than the walk is still the answer.
  const walked = drafts.reduce((sum, draft) => sum + (draft.kind === "walk" ? draft.seconds : 0), 0);
  const whole = walkOf(from, to).seconds;
  // Nor one that is there more than METRO.slowerMin after a walk of the whole way would be.
  return walked >= whole || end.ms - nowMs > (whole + METRO.slowerMin * 60) * 1000 ? null : drafts;
}
