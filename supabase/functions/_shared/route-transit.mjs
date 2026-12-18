// Public transport for the glasses plugin, the part every source shares: the limits, the words
// of the wire, how a name, a line and a clock time are written, and the one place a journey read
// from a source is held to the contract ("transit" in the answer of trip-route, body version 3).
// A source (./route-transit-google.mjs, ./route-transit-motis.mjs, ./route-transit-metro.mjs)
// hands in a draft: walks and
// rides in order, with times as milliseconds and the time zone of each stop. finishTransit
// folds, merges, names the changes, writes the clocks and refuses what the contract does not
// allow.
// Pure (Deno and Node, tested in route-transit.test.mjs): no clock, no storage, no network, and
// nothing given is changed.

/** Every limit of a transit ask in one place. */
export const TRANSIT_LIMITS = Object.freeze({
  straightM: 300000,
  steps: 8,
  textChars: 80,
  lineChars: 6,
  codeChars: 8,
  // A walk shorter than this at either end of the journey is not a step.
  foldM: 50,
  maxStops: 300,
  maxWalkM: 100000,
  // The whole ask ends inside ROUTE_LIMITS.upstreamMs: the first source gets 3 s of it, the
  // second what is left (5 s at most), the local names are asked for only with 1.5 s to spare,
  // and the file of the metro is waited for no longer than what is left.
  googleMs: 3000,
  motisMs: 5000,
  namesMs: 2500,
  namesSpareMs: 1500,
  answerChars: 1500000,
});

/** What a ride may be on the wire. */
export const TRANSIT_MODES = Object.freeze(["subway", "train", "bus", "tram", "ferry", "other"]);

/** Where an answer may come from. */
export const TRANSIT_SOURCES = Object.freeze(["google", "transitous", "metro"]);

const MINUTE_MS = 60000;
const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const cut = (text, max) => Array.from(text).slice(0, max).join("").trim();

/**
 * A text of a source as the glasses may show it: one line, no control character, a hyphen for
 * a long dash, a space for an arrow, a bullet or a middle dot, at most `max` characters.
 * @returns {string} '' for anything that is no text
 */
export function plainText(value, max = TRANSIT_LIMITS.textChars) {
  if (typeof value !== "string") return "";
  const clean = value
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ")
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/[\u2190-\u21ff\u00b7\u2022\u2026]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cut(clean, max);
}

const LETTERS = /\p{L}/gu;
const hasLower = (text) => /\p{Ll}/u.test(text);

/**
 * A name of a stop or a place. One written in capitals alone ("TAMPINES EAST") is written as a
 * name ("Tampines East"); one of three letters or fewer ("NUH") is left as it is.
 */
export function properName(value) {
  const text = plainText(value);
  if (hasLower(text) || (text.match(LETTERS) || []).length <= 3 || !/\p{Lu}/u.test(text)) return text;
  return text.toLowerCase().replace(/(^|[^\p{L}\p{N}'])(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase());
}

/**
 * The short code of a line ("DT", "27", "15E"): at most 6 characters, and never the number of a
 * trip (five digits or more, which some timetables put in the place of the line).
 * @returns {string} '' when there is none
 */
export function lineCode(value) {
  const text = plainText(typeof value === "string" ? value.normalize("NFKC") : value);
  if (text === "" || Array.from(text).length > TRANSIT_LIMITS.lineChars || /^\d{5,}$/.test(text)) return "";
  return text;
}

/** The code of a stop as its sign shows it ("DT32", "96041"), or ''. */
export function stopCode(value) {
  const text = plainText(typeof value === "string" ? value.normalize("NFKC") : value);
  return /^[\p{L}\p{N}-]+$/u.test(text) && Array.from(text).length <= TRANSIT_LIMITS.codeChars ? text : "";
}

// The kind of service some timetables write in brackets before a headsign: "(Local) Toride".
const SERVICE_TYPE = /^[(\uff08[\uff3b\u3010][^)\uff09\]\uff3d\u3011]{1,20}[)\uff09\]\uff3d\u3011]\s*(?=\S)/u;

/**
 * The last stop of a run from a headsign: of one that names both ends ("Bukit Panjang to Expo",
 * "A - B") the last part, and without a kind of service in brackets before it. For a headsign
 * alone: the name of a stop may hold " - " or " to " itself and is never cut (rideOf).
 */
export function towardOf(value) {
  const parts = plainText(value).replace(SERVICE_TYPE, "").split(/\s+(?:-|to|<->|>)\s+/i).filter((part) => part !== "");
  return properName(parts.length > 0 ? parts[parts.length - 1] : "");
}

/**
 * The minutes of a ride: the span of its two clocks, "leaves" to "arrives", each cut to its whole
 * minute as the clock shows it. 15:21:40 to 15:39:10 is 18, and two times in one minute are 0.
 * The glasses show this span, so the wire says the same.
 */
export function rideMinutes(leavesMs, arrivesMs) {
  return Math.floor(arrivesMs / MINUTE_MS) - Math.floor(leavesMs / MINUTE_MS);
}

// The name of a line: the one the source says, or, when the line has no short code, the short
// name that was too long to be one ("Airport Express"). Never the number of a trip.
function lineNameOf(draft, line) {
  const said = plainText(draft.lineName);
  if (said !== "") return said === line ? "" : said;
  const short = line === "" && typeof draft.line === "string" ? plainText(draft.line.normalize("NFKC")) : "";
  return /^\d{5,}$/.test(short) ? "" : short;
}

/**
 * The clock of a place at a moment, "HH:MM" on 24 hours.
 * @param {number} ms    the moment, milliseconds since 1970
 * @param {string} zone  an IANA time zone, as the source names it
 * @returns {string | null} null when the moment or the zone is none
 */
export function clockAt(ms, zone) {
  if (!Number.isFinite(ms) || typeof zone !== "string" || zone === "" || zone.length > 64) return null;
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms));
    const read = (type) => parts.find((part) => part.type === type)?.value;
    const clock = `${read("hour")}:${read("minute")}`;
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(clock) ? clock : null;
  } catch {
    return null;
  }
}

/** The moment an ISO time names, in milliseconds; NaN for anything else. */
export function momentOf(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) || value.length > 40) return NaN;
  return Date.parse(value);
}

const whole = (value, max) => (Number.isFinite(value) && value >= 0 ? Math.min(max, Math.round(value)) : null);
const minutesOf = (seconds) => Math.max(1, Math.round(seconds / 60));

function stopOf(value) {
  const stop = isRecord(value) ? value : {};
  const name = properName(stop.name);
  const local = plainText(stop.local);
  return { name, local: local.toLowerCase() === name.toLowerCase() ? "" : local, code: stopCode(stop.code) };
}

// A ride of the draft as the ride of the wire, or null when a fact the glasses need is missing.
function rideOf(draft) {
  const board = stopOf(draft.board);
  const alight = stopOf(draft.alight);
  const leaves = clockAt(draft.leavesMs, draft.boardZone);
  const arrives = clockAt(draft.arrivesMs, draft.alightZone);
  const stops = Number.isInteger(draft.stops) && draft.stops >= 1 && draft.stops <= TRANSIT_LIMITS.maxStops ? draft.stops : null;
  if (board.name === "" || alight.name === "" || !leaves || !arrives || stops === null || draft.arrivesMs < draft.leavesMs) return null;
  const line = lineCode(draft.line);
  return {
    kind: "ride",
    mode: TRANSIT_MODES.includes(draft.mode) ? draft.mode : "other",
    line,
    lineName: lineNameOf(draft, line),
    board,
    alight,
    // The name of the last stop as it is; a headsign only when the source names no last stop.
    toward: properName(draft.toward) || towardOf(draft.headsign),
    stops,
    minutes: rideMinutes(draft.leavesMs, draft.arrivesMs),
    leaves,
    arrives,
    before: stops > 1 ? properName(draft.before) : "",
  };
}

// Walks that follow one another are one walk, which ends where the last of them ends.
function mergeWalks(drafts) {
  const merged = [];
  for (const draft of drafts) {
    const last = merged[merged.length - 1];
    if (draft.kind === "walk" && last && last.kind === "walk") {
      merged[merged.length - 1] = { kind: "walk", metres: last.metres + draft.metres, seconds: last.seconds + draft.seconds, to: draft.to || last.to };
    } else {
      merged.push(draft);
    }
  }
  return merged;
}

function readDrafts(drafts) {
  const read = [];
  for (const draft of drafts) {
    if (!isRecord(draft)) return null;
    if (draft.kind === "ride") {
      read.push(draft);
      continue;
    }
    const metres = whole(draft.metres, TRANSIT_LIMITS.maxWalkM);
    const seconds = whole(draft.seconds, 86400);
    if (draft.kind !== "walk" || metres === null || seconds === null) return null;
    read.push({ kind: "walk", metres, seconds, to: typeof draft.to === "string" ? draft.to : "" });
  }
  return mergeWalks(read);
}

/**
 * Holds a journey read from a source to the contract.
 * @param {'google'|'transitous'|'metro'} source
 * @param {object[]} drafts  in order: { kind: 'walk', metres, seconds, to } and { kind: 'ride',
 *   mode, line, lineName, board: { name, local, code }, alight, toward (the name of the last stop
 *   of the run, kept whole), headsign (read only when toward is '': may name both ends), stops,
 *   before, leavesMs, arrivesMs, boardZone, alightZone }
 * @param {number} nowMs  the moment of the ask
 * @returns {object | null} the "transit" of the wire; null when there is no ride, more than
 *   8 steps, or a fact missing
 */
export function finishTransit(source, drafts, nowMs) {
  if (!TRANSIT_SOURCES.includes(source) || !Array.isArray(drafts) || !Number.isFinite(nowMs)) return null;
  const all = readDrafts(drafts);
  if (!all) return null;
  const first = all.findIndex((draft) => draft.kind === "ride");
  const last = all.findLastIndex((draft) => draft.kind === "ride");
  if (first < 0) return null;

  const steps = [];
  for (const [index, draft] of all.entries()) {
    if (draft.kind === "ride") {
      const ride = rideOf(draft);
      if (!ride) return null;
      steps.push(ride);
      continue;
    }
    const between = index > first && index < last;
    // Folded into the total: its time still counts, it is only not listed.
    if (!between && draft.metres < TRANSIT_LIMITS.foldM) continue;
    steps.push({ kind: between ? "change" : "walk", metres: draft.metres, minutes: minutesOf(draft.seconds), to: properName(draft.to) });
  }
  if (steps.length > TRANSIT_LIMITS.steps) return null;

  const walked = (from, to) => all.slice(from, to).reduce((sum, draft) => sum + (draft.kind === "walk" ? draft.seconds : 0), 0);
  const leaveMs = all[first].leavesMs - walked(0, first) * 1000;
  const arriveMs = all[last].arrivesMs + walked(last + 1, all.length) * 1000;
  const leave = clockAt(leaveMs, all[first].boardZone);
  const arrive = clockAt(Math.ceil(arriveMs / MINUTE_MS) * MINUTE_MS, all[last].alightZone);
  const minutes = Math.ceil(arriveMs / MINUTE_MS) - Math.floor(leaveMs / MINUTE_MS);
  if (!leave || !arrive || minutes < 1 || minutes > 2880) return null;
  return { source, minutes, leave, arrive, wait: Math.min(2880, Math.max(0, Math.floor((leaveMs - nowMs) / MINUTE_MS))), steps };
}

const stopBody = (stop) => ({ name: stop.name, local: stop.local, code: stop.code });

/** A step with the keys of the contract and no other, in their order. */
function stepBody(step) {
  if (step.kind !== "ride") return { kind: step.kind, metres: step.metres, minutes: step.minutes, to: step.to };
  return {
    kind: "ride", mode: step.mode, line: step.line, lineName: step.lineName, board: stopBody(step.board), alight: stopBody(step.alight),
    toward: step.toward, stops: step.stops, minutes: step.minutes, leaves: step.leaves, arrives: step.arrives, before: step.before,
  };
}

/** The body of a transit answer: the envelope of every answer of trip-route, and "transit". */
export function transitBody(transit) {
  return JSON.stringify({
    v: 1,
    linked: true,
    ok: true,
    transit: { source: transit.source, minutes: transit.minutes, leave: transit.leave, arrive: transit.arrive, wait: transit.wait, steps: transit.steps.map(stepBody) },
  });
}
