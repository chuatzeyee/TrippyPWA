// Public transport for the glasses plugin, the asking: Google Routes first, and when it has no
// journey (or no key, or refuses, or is over its quota, or is late) Transitous; when there is no
// journey the reason is that of the last source asked: "none" only when that one answered and
// had no journey. Then, where the signs are not in Latin script, one more ask to
// Transitous for the names on them. When neither has a journey and both points lie inside the
// area of the metro timetable (Shanghai and Suzhou, which neither covers), a journey is planned
// here from that file (./route-transit-metro.mjs); it is no network source, and when it has no
// journey either the reason stays that of the last one asked. All the waiting ends inside
// ROUTE_LIMITS.upstreamMs: the loader of the file is told how long is left of it, and the
// planning after it takes some tens of milliseconds.
// No clock and no network of its own (tested in route-transit-ask.test.mjs with fakes): fetch,
// the timeout, the clock, the log and the loader of the timetable are handed in. Nothing given
// is changed.
//
// NEVER LOGGED: a coordinate, a name, the address or the body of a request, an answer, an error
// message. The log gets the short name of the source, and a status, a count of steps and the
// milliseconds it took; of the metro the name, the count and the milliseconds, or the one word
// "error".
import { ROUTE_LIMITS } from "./route-request.mjs";
import { TRANSIT_LIMITS, finishTransit } from "./route-transit.mjs";
import { inMetroArea, inMetroReach, planMetro } from "./route-transit-metro.mjs";
import { googleRequest, readGoogle } from "./route-transit-google.mjs";
import { localTagOf, readTransitous, transitousLocals, transitousRequest } from "./route-transit-motis.mjs";

const hasGoogle = (deps) => typeof deps.googleKey === "string" && deps.googleKey !== "";
const nameOf = (err) => (err instanceof Error ? err.name : "error");

/** Whether there is any source to ask: a key for Google, or Transitous not switched off. */
export const canAskTransit = (deps) => hasGoogle(deps) || deps.transitous === true;

/** Why a source that answered no journey did not: by its status alone. */
export function sourceReason(status) {
  if (status === 200) return "none";
  if (status === 429) return "busy";
  return status === 401 || status === 403 ? "setup" : "service";
}

/** One request, read as JSON. Never throws: { status, data } with status 0 when nothing came. */
async function getJson(request, ms, deps) {
  try {
    const res = await deps.fetchImpl(request.url, { ...request.init, redirect: "error", signal: deps.timeout(ms) });
    if (res.status !== 200) {
      await res.body?.cancel?.().catch(() => undefined);
      return { status: res.status, data: null, fault: "" };
    }
    const text = await res.text();
    if (text.length > TRANSIT_LIMITS.answerChars) return { status: 0, data: null, fault: "long" };
    return { status: 200, data: JSON.parse(text), fault: "" };
  } catch (err) {
    return { status: 0, data: null, fault: nameOf(err) };
  }
}

// One source asked and read: its journey, or the reason there is none. Logged either way.
async function askSource(name, request, ms, read, deps) {
  const began = deps.now();
  const got = await getJson(request, ms, deps);
  const transit = got.status === 200 ? read(got.data) : null;
  const took = `${Math.max(0, Math.round(deps.now() - began))} ms`;
  deps.log(`transit ${name}`, got.status === 0 ? `${got.fault} ${took}` : `${got.status} ${transit ? transit.steps.length : 0} steps ${took}`);
  return { transit, data: got.data, reason: transit ? "" : sourceReason(got.status) };
}

// The names on the signs, by stop id, or null: one more ask, only where there is time for it.
async function askLocals(from, to, startedMs, tag, msLeft, deps) {
  if (msLeft < TRANSIT_LIMITS.namesSpareMs) return null;
  const began = deps.now();
  const got = await getJson(transitousRequest(from, to, startedMs, tag), Math.min(TRANSIT_LIMITS.namesMs, msLeft), deps);
  const locals = got.status === 200 ? transitousLocals(got.data) : null;
  deps.log("transit names", `${got.status === 0 ? got.fault : got.status} ${locals ? Object.keys(locals).length : 0} stops ${Math.max(0, Math.round(deps.now() - began))} ms`);
  return locals;
}

// The metro planned from the timetable file, or null: a point far from the two cities, no
// file, a point outside its area, no journey. The loader is asked for the file only here and
// only for an ask near the two cities, so no other ask loads it; it is handed the log for a
// load that fails (a short name and a code, its own business) and how long it may wait. Logged
// here only when a journey was looked for, or when something threw.
async function askMetro(from, to, startedMs, msLeft, deps) {
  if (!inMetroReach(from) || !inMetroReach(to)) return null;
  const began = deps.now();
  try {
    const data = await deps.metro(deps.log, msLeft);
    if (!inMetroArea(data, from) || !inMetroArea(data, to)) return null;
    const drafts = planMetro(data, from, to, startedMs);
    const transit = drafts ? finishTransit("metro", drafts, startedMs) : null;
    deps.log("transit metro", `${transit ? transit.steps.length : 0} steps ${Math.max(0, Math.round(deps.now() - began))} ms`);
    return transit;
  } catch {
    deps.log("transit metro", "error");
    return null;
  }
}

/**
 * A journey by public transport between two points, leaving now.
 * @param {{ lat: number, lng: number }} from
 * @param {{ lat: number, lng: number }} to
 * @param {object} deps
 * @param {string} deps.googleKey     GOOGLE_ROUTES_KEY, '' when not set: Google is then not asked
 * @param {boolean} deps.transitous   false when Transitous is switched off
 * @param {Function} deps.fetchImpl
 * @param {(ms: number) => AbortSignal} deps.timeout
 * @param {() => number} deps.now     the clock, milliseconds
 * @param {(what: string, code: string | number) => void} deps.log
 * @param {(log: Function, msLeft: number) => Promise<unknown>} [deps.metro]  the metro
 *   timetable, parsed, or null; asked for only when the two sources have no journey near the two
 *   cities, and handed the log and the milliseconds it may wait
 * @returns {Promise<{ ok: true, transit: object } | { ok: false, reason: 'none'|'busy'|'setup'|'service' }>}
 */
export async function askTransit(from, to, deps) {
  const startedMs = deps.now();
  const left = () => ROUTE_LIMITS.upstreamMs - (deps.now() - startedMs);
  // What the wearer is told when there is no journey: what the last source asked said. Google
  // has no timetable for whole countries and says so with a 200, so its "none" must not hide a
  // Transitous that is busy, down or late.
  let reason = "service";

  if (hasGoogle(deps)) {
    const google = await askSource("google", googleRequest(from, to, deps.googleKey), Math.min(TRANSIT_LIMITS.googleMs, left()), (data) => readGoogle(data, startedMs), deps);
    if (google.transit) return { ok: true, transit: google.transit };
    reason = google.reason;
  }

  if (deps.transitous === true && left() > 0) {
    const motis = await askSource("transitous", transitousRequest(from, to, startedMs), Math.min(TRANSIT_LIMITS.motisMs, left()), (data) => readTransitous(data, startedMs), deps);
    if (motis.transit) {
      const tag = localTagOf(motis.data);
      const locals = tag ? await askLocals(from, to, startedMs, tag, left(), deps) : null;
      // The same answer read again with the names: the same journey, or the one without them.
      return { ok: true, transit: (locals && readTransitous(motis.data, startedMs, locals)) || motis.transit };
    }
    reason = motis.reason;
  }

  // ponytail: no metro when the two sources used all the time, though a plan from a file in
  // memory takes tens of milliseconds. Give them less (TRANSIT_LIMITS) if that is seen.
  if (typeof deps.metro === "function" && left() > 0) {
    const transit = await askMetro(from, to, startedMs, left(), deps);
    if (transit) return { ok: true, transit };
  }
  return { ok: false, reason };
}
