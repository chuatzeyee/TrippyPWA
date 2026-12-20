// The journey by public transport to a stop: its state, and the one rule about sending a position.
// The twin of route.js, and everything it touches comes in too, so it runs under fakes.
// The rule: a request is made by `ask` alone, and `ask` is called by one gesture alone, the tap on
// the Transit page while it says what would be sent and to whom. Never in the background and never
// again by itself. One at a time, and at most one in 15 seconds (`askable`). Whether there is a
// fresh position and whether the stop is here or too far is decided on the phone first, and then
// nothing is sent at all. A reading may take seconds to come: the request is made only while the
// page that was tapped is still up on the same stop. A wearer who has gone back, or on to another
// stop, or away and back again, sends nothing; the page they return to reads Ready.
// A page that says No position or Weak signal is judged again when a reading comes (`rejudge`, 1.1.9),
// on the phone alone: it sends nothing, and the page offers Ask again.
// What is held, in memory only: the stop asked for, the journey that came back and when. It reaches
// no storage, no status, no phone page and no log. It is dropped by an Ask, by `drop` (the page
// closed, Unlink, Location or Directions switched off), when another trip is shown, when the stop
// moved in the plan, and when its page is opened again after the journey has left: a timetable
// answer is for one departure. While its page stays up it is kept, so a wearer on the bus still
// reads the steps.
import { ROUTE_LIMITS as L, askCheck } from '../../js/lib/hud-route.js';
import { distanceMetres } from '../../js/lib/hud-geo.js';

const MOVED_M = 25;
const MINUTE = 60000;
// A journey may be opened again this long after it left (a bus a minute late is still that bus).
const LEFT_GRACE_MS = 2 * MINUTE;
/** The states in which a tap asks nothing: there is nothing to ask, or an answer is on its way. */
export const TRANSIT_QUIET = Object.freeze(['asking', 'here', 'far', 'up']);
const REFUSED = Object.freeze({ far: 'far', none: 'none', busy: 'busy', setup: 'setup', service: 'failed' });

const sameStop = (a, b) => Boolean(a && b) && a.tripId === b.tripId && a.key === b.key && (distanceMetres(a.to, b.to) ?? Infinity) <= MOVED_M;

/**
 * @param {object} given
 * @param {() => number} given.now   epoch ms
 * @param {() => ({ lat: number, lng: number, accuracy: number|null, ageMs: number }|null)} given.fix  the reading held, or null
 * @param {() => ({ lat: number, lng: number, ageMs: number }|null)} [given.last]  the last good reading, or null
 * @param {() => Promise<unknown>} given.readOnce  asks the phone for one reading, or waits for the one under way
 * @param {(points: { from: object, to: object }) => Promise<object>} given.fetchTransit  the request (route-fetch.js)
 * @param {() => void} [given.onChange]    the state changed: draw again
 * @param {() => void} [given.onUnlinked]  the function says the link is no longer one
 * @param {(kind: string, data: object) => void} [given.note]  Diagnostics (diag.js): the state said and the facts behind it, never a place
 */
export function createTransit({ now, fix, last = () => null, readOnce, fetchTransit, onChange = () => {}, onUnlinked = () => {}, note = () => {} }) {
  let held = null;        // { tripId, key, to, journey, askedAt, origin }
  let view = null;        // the stop of the Transit page now up: { tripId, key, to, state, againAt }
  let flying = null;
  let lastAskAt = -Infinity;
  let epoch = 0;
  let visit = 0;          // counts every time the page is opened on a stop or left

  const left = (kept) => now() > kept.askedAt + kept.journey.wait * MINUTE + LEFT_GRACE_MS;
  const stateNow = () => {
    if (!view) return null;
    if (held && sameStop(held, view)) return 'up';
    return flying && sameStop(flying, view) ? 'asking' : view.state;
  };
  const say = (target, state, againAt = null) => { note('transit.state', { state }); if (view && sameStop(view, target)) view = { ...view, state, againAt }; };

  // Where a journey starts when the phone has no reading good enough: the last good one of the
  // hour, else the stop before in the plan (which sends no position of the phone at all).
  // A phone too far from the stop (the plan looked at from home) starts from the stop before as well.
  function elsewhere(target) {
    const kept = last();
    return [
      kept && kept.ageMs <= L.lastGoodMs ? { point: { lat: kept.lat, lng: kept.lng }, origin: { kind: 'last', at: now() - kept.ageMs } } : null,
      target.prior ? { point: { lat: target.prior.lat, lng: target.prior.lng }, origin: { kind: 'prior', name: target.prior.name ?? '' } } : null,
    ].filter(Boolean);
  }

  function take(target, answer, origin = null) {
    if (answer?.kind === 'transit') { held = { tripId: target.tripId, key: target.key, to: target.to, journey: answer.transit, askedAt: now(), origin }; return; }
    if (answer?.kind === 'unlinked') { say(target, 'failed'); onUnlinked(); return; }
    const state = answer?.kind === 'refused' ? REFUSED[answer.reason] ?? 'failed' : answer?.kind === 'offline' ? 'offline' : 'failed';
    say(target, state, state === 'busy' && answer.again ? { at: now() + answer.again * 1000, limit: answer.limit } : null);
  }

  async function ask() {
    if (!view || flying || TRANSIT_QUIET.includes(stateNow()) || now() - lastAskAt < L.askGapMs) return false;
    const target = { tripId: view.tripId, key: view.key, to: view.to, prior: view.prior };
    const mine = epoch;
    const seen = visit;
    // Whether the page the tap was made on is still the one up.
    const stillUp = () => mine === epoch && seen === visit && Boolean(view) && sameStop(view, target);
    let sent = false;
    flying = target;
    onChange();
    try {
      let at = fix();
      if (!at || at.ageMs > L.fixFreshMs) { await readOnce(); at = fix(); }
      if (!stillUp()) return false;
      const check = askCheck({ fix: at, to: target.to, nowAge: at?.ageMs ?? Infinity, maxM: L.driveMaxM, roughM: L.fixRoughFarM });
      const others = ['no-position', 'weak', 'far'].includes(check) ? elsewhere(target) : [];
      const usable = others.find((other) => askCheck({ fix: { ...other.point, accuracy: null }, to: target.to, nowAge: 0, maxM: L.driveMaxM }) === 'ok') ?? null;
      note('transit.check', { check, fix: Boolean(at), ageMs: at?.ageMs ?? null, accM: at?.accuracy ?? null, lastAgeMs: last()?.ageMs ?? null, prior: Boolean(target.prior), used: usable ? usable.origin.kind : check === 'ok' ? 'fix' : 'none' });
      if (check !== 'ok' && !usable) { say(target, check); return false; }
      const from = usable ? usable.point : { lat: at.lat, lng: at.lng };
      lastAskAt = now();
      sent = true;
      const answer = await fetchTransit({ from, to: { lat: target.to.lat, lng: target.to.lng } });
      note('transit.answer', { out: answer?.kind ?? 'none', reason: answer?.reason ?? null });
      if (mine === epoch) take(target, answer, usable?.origin ?? null);
      return true;
    } catch (error) {
      note('transit.answer', { out: 'threw', error });
      if (mine === epoch) say(target, 'failed');
      return sent;
    } finally {
      if (mine === epoch) { flying = null; onChange(); }
    }
  }

  return {
    /** The Transit page of a stop is up: { tripId, key, to }. Sends nothing; a journey held for it that has not left shows again. */
    open(target) {
      if (sameStop(view, target)) return;
      if (held && (!sameStop(held, target) || left(held))) held = null;
      view = { tripId: target.tripId, key: target.key, to: target.to, prior: target.prior ?? null, state: 'ready', againAt: null };
      visit += 1;
    },
    /** The Transit page was left. A journey held stays until it has left; a failure is forgotten. */
    leave() { if (view) visit += 1; view = null; },
    /** The one way a position is sent: see the top of this file. Resolves to whether a request was made. */
    ask,
    /** A reading came: a page that said No position or Weak signal is judged again on the phone. Nothing is sent; the tap still asks. */
    rejudge() {
      if (!view || flying || !['no-position', 'weak'].includes(view.state)) return;
      const at = fix();
      const check = askCheck({ fix: at, to: view.to, nowAge: at?.ageMs ?? Infinity, maxM: L.driveMaxM, roughM: L.fixRoughFarM });
      if (check === 'no-position' || check === view.state) return;
      view = { ...view, state: check === 'ok' ? 'ready' : check, againAt: null };
      note('transit.state', { state: view.state });
    },
    /** Another trip is shown: a journey of the trip before is dropped. */
    keepTrip(tripId) { if (held && held.tripId !== tripId) held = null; },
    /** Forget everything. An answer on its way is thrown away. */
    drop() { held = null; view = null; flying = null; epoch += 1; },
    /**
     * What the Transit page shows now.
     * @returns {{ state: string|null, journey: object|null, since: number, askable: boolean, againAt: { at: number, limit: string }|null }}
     *   state: ready, asking, up, no-position, weak, here, far, offline, none, busy, setup or failed; null
     *   when no Transit page is up. journey: from readTransit, with a journey up; since: the whole
     *   minutes since it came. askable: a tap would ask now. againAt: when a busy function said it
     *   may be asked again and which limit was reached.
     */
    current() {
      const state = stateNow();
      const shown = state === 'up' ? held : null;
      return {
        from: !shown?.origin ? null : shown.origin.kind === 'last' ? { kind: 'last', ago: Math.floor((shown.askedAt - shown.origin.at) / MINUTE) } : shown.origin,
        state, journey: shown?.journey ?? null, since: shown ? Math.floor((now() - shown.askedAt) / MINUTE) : 0,
        askable: !flying && now() - lastAskAt >= L.askGapMs, againAt: state === 'busy' ? view?.againAt ?? null : null,
      };
    },
    /** Whether a journey is held at all (for tests). */
    holds: () => Boolean(held),
  };
}
