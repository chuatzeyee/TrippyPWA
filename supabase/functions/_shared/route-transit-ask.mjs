// Public transport for the glasses plugin, the asking: Google Routes first, and when it has no
// journey (or no key, or refuses, or is over its quota, or is late) Transitous; when there is no
// journey the reason is that of the last source asked: "none" only when that one answered and
// had no journey. Then, where the signs are not in Latin script, one more ask to
// Transitous for the names on them. All of it ends inside ROUTE_LIMITS.upstreamMs.
// No clock and no network of its own (tested in route-transit-ask.test.mjs with fakes): fetch,
// the timeout, the clock and the log are handed in. Nothing given is changed.
//
// NEVER LOGGED: a coordinate, a name, the address or the body of a request, an answer, an error
// message. The log gets the short name of the source, and a status, a count of steps and the
// milliseconds it took.
import { ROUTE_LIMITS } from "./route-request.mjs";
import { TRANSIT_LIMITS } from "./route-transit.mjs";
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
  return { ok: false, reason };
}
