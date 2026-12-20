// The walking route to a stop: its state, and the one rule about sending a position. Everything it
// touches comes in (the clock, the reading of the phone, the request), so it runs under fakes.
// The rule: a request is made by `ask` alone, and `ask` is called by one gesture alone, the tap on
// the Route page (the effect that nav.js names ask). Never in the background, never again by itself: not when
// the wearer leaves the route, not when a route grows old, not after a failure. One at a time, and
// at most one in 15 seconds (`askable` says when a tap would ask, so the page offers it only then). Whether there is a fresh position, the stop is here or too far to
// walk is decided on the phone first, and then nothing is sent at all.
// A planned way that begins at a boarding point known by name only has a target with `board`
// ({ name, mode }) and no `to`: the server looks for the place near the wearer, so here and too far
// cannot be judged on the phone, and the answer says where the place is (`found`).
// A route to where a planned journey starts (start.js found the place) has a target with `to` and
// `mode`: walk or drive. The same stop and way by another mode is another target. A walk to a
// start carries `maxM`, the walk of the Start rule (hud-start.js): beyond it nothing is sent.
// What is held, in memory only: the stop asked for and the route that came back, with how far
// along it the wearer is. It reaches no storage, no status, no phone page and no log. It is dropped
// after an hour, by an Ask (for this or another stop), on arrival and by `drop` (the page closed,
// Unlink, Location or Directions switched off, another trip), and when the stop moved in the plan.
// A page that says No position or Weak signal is judged again when a reading comes (`rejudge`, 1.1.9):
// on the phone alone. It sends nothing: the page offers Ask again, and the tap is still the one way.
// Progress along the route is worked out here from each reading (hud-route-progress.js); no
// reading is sent for it.
import { ROUTE_LIMITS as L, buildRoute, askCheck } from '../../js/lib/hud-route.js';
import { progress } from '../../js/lib/hud-route-progress.js';
import { distanceMetres } from '../../js/lib/hud-geo.js';
import { WALK_SANE_M } from '../../js/lib/hud-options.js';

// A stop whose place moved more than this in the plan is another stop: its route is dropped.
const MOVED_M = 25;
export const STEPS_A_PAGE = 8;
/** The states in which a tap asks nothing: there is nothing to ask, or an answer is on its way. */
export const QUIET_STATES = Object.freeze(['asking', 'here', 'far', 'arrived']);
// What each refusal of the function reads as. A fault of the service is a plain failure.
const REFUSED = Object.freeze({ far: 'far', none: 'none', busy: 'busy', setup: 'setup', service: 'failed', unfound: 'unfound' });

// The same target: the same stop and way, and the same place (within 25 m) or the same boarding name.
const sameStop = (a, b) => Boolean(a && b) && a.tripId === b.tripId && a.key === b.key && (a.opt ?? null) === (b.opt ?? null) && (a.mode ?? 'walk') === (b.mode ?? 'walk')
  && (a.board || b.board ? a.board?.name === b.board?.name : (distanceMetres(a.to, b.to) ?? Infinity) <= MOVED_M);
const targetOf = (given) => ({ tripId: given.tripId, key: given.key, opt: given.opt ?? null, to: given.to ?? null, board: given.board ?? null, mode: given.mode ?? 'walk', maxM: given.maxM ?? null, prior: given.prior ?? null });

/**
 * @param {object} given
 * @param {() => number} given.now   epoch ms
 * @param {() => ({ lat: number, lng: number, accuracy: number|null, ageMs: number }|null)} given.fix  the reading held, or null
 * @param {() => ({ lat: number, lng: number, ageMs: number }|null)} [given.last]  the last good reading, or null
 * @param {() => Promise<unknown>} given.readOnce  asks the phone for one reading and resolves when that ended
 * @param {(points: { from: object, to: object|null, board: object|null }) => Promise<object>} given.fetchRoute  the request (route-fetch.js)
 * @param {(codePoint: number) => boolean} given.hasGlyph  the glyph test of the glasses font
 * @param {() => void} [given.onChange]    the state changed: draw again
 * @param {() => void} [given.onUnlinked]  the function says the link is no longer one
 * @param {(kind: string, data: object) => void} [given.note]  Diagnostics (diag.js): the state said and the facts behind it, never a place
 */
export function createRoute({ now, fix, last = () => null, readOnce, fetchRoute, hasGlyph, onChange = () => {}, onUnlinked = () => {}, note = () => {} }) {
  let held = null;        // { tripId, key, to, askedAt, route, prog, progAt }
  let view = null;        // the stop of the Route page now up: { tripId, key, to, state }
  let flying = null;      // the stop an answer is on its way for
  let lastAskAt = -Infinity;
  let epoch = 0;          // raised by drop: an answer of an older epoch is thrown away

  function expire() {
    if (held && now() - held.askedAt > L.ttlMs) held = null;
  }
  const stateNow = () => {
    if (!view) return null;
    if (held && sameStop(held, view)) return held.prog.state === 'off' ? 'off' : 'up';
    return flying && sameStop(flying, view) ? 'asking' : view.state;
  };
  // A state for the stop asked for, when the Route page still shows that stop.
  // `againAt`: when a busy function said it may be asked again and which limit it reached ({ at: epoch ms, limit }), else null.
  const say = (target, state, againAt = null) => { note('route.state', { state }); if (view && sameStop(view, target)) view = { ...view, state, againAt }; };

  // Whether a route to a target may be asked for from a reading, decided on the phone. A stop with no planned way is walked to only when it is a sane walk from there.
  const judgeFor = (target) => (from, nowAge) => askCheck({ fix: from, to: target.to, nowAge, byName: Boolean(target.board), roughM: L.fixRoughFarM, maxM: target.maxM ?? (target.opt === null ? WALK_SANE_M : target.mode === 'drive' ? L.driveMaxM : L.walkMaxM) });

  // Where a route starts when the phone has no reading good enough: the last good one of the hour,
  // else the stop before in the plan (which sends no position of the phone at all). As in transit.js.
  function elsewhere(target) {
    const kept = last();
    return [
      kept && kept.ageMs <= L.lastGoodMs ? { point: { lat: kept.lat, lng: kept.lng }, origin: { kind: 'last', at: now() - kept.ageMs } } : null,
      target.prior ? { point: { lat: target.prior.lat, lng: target.prior.lng }, origin: { kind: 'prior', name: target.prior.name ?? '' } } : null,
    ].filter(Boolean);
  }

  function take(target, answer, at, origin = null) {
    if (answer?.kind === 'route') {
      const route = buildRoute(answer.route, { hasGlyph });
      const prog = progress(route, at, null);
      if (prog.state === 'arrived') { say(target, 'arrived'); return; }
      say(target, 'ready');
      held = { ...target, found: answer.to ?? null, askedAt: now(), route, prog, progAt: now() - at.ageMs, origin };
      return;
    }
    if (answer?.kind === 'unlinked') { say(target, 'failed'); onUnlinked(); return; }
    const state = answer?.kind === 'refused' ? REFUSED[answer.reason] ?? 'failed' : answer?.kind === 'offline' ? 'offline' : 'failed';
    say(target, state, state === 'busy' && answer.again ? { at: now() + answer.again * 1000, limit: answer.limit } : null);
  }

  async function ask() {
    expire();
    if (!view || flying || QUIET_STATES.includes(stateNow()) || now() - lastAskAt < L.askGapMs) return false;
    const target = targetOf(view);
    const mine = epoch;
    let sent = false;
    flying = target;
    onChange();
    try {
      let at = fix();
      // A reading that has grown old: one single reading is awaited first.
      if (!at || at.ageMs > L.fixFreshMs) { await readOnce(); at = fix(); }
      // The reading may come late: nothing is sent once the page that was tapped is no longer up.
      if (mine !== epoch || !view || !sameStop(view, target)) return false;
      const judge = judgeFor(target);
      const check = judge(at, at?.ageMs ?? Infinity);
      // A phone too far from the stop (the plan looked at from home) starts from the stop before as well.
      const others = ['no-position', 'weak', 'far'].includes(check) ? elsewhere(target) : [];
      const usable = others.find((other) => judge({ ...other.point, accuracy: null }, 0) === 'ok') ?? null;
      note('route.check', { check, fix: Boolean(at), ageMs: at?.ageMs ?? null, accM: at?.accuracy ?? null, lastAgeMs: last()?.ageMs ?? null, prior: Boolean(target.prior), used: usable ? usable.origin.kind : check === 'ok' ? 'fix' : 'none' });
      // A refusal on the phone shows as itself, also over a route that was held for this stop.
      if (check !== 'ok' && !usable) { if (held && sameStop(held, target)) held = null; say(target, check); return false; }
      const from = usable ? { ...usable.point, accuracy: null, heading: null, ageMs: 0 } : at;
      held = null;
      lastAskAt = now();
      sent = true;
      const answer = await fetchRoute({ from: { lat: from.lat, lng: from.lng }, to: target.board ? null : { lat: target.to.lat, lng: target.to.lng }, board: target.board, mode: target.mode });
      note('route.answer', { out: answer?.kind ?? 'none', reason: answer?.reason ?? null });
      if (mine === epoch) take(target, answer, from, usable?.origin ?? null);
      return true;
    } catch (error) {
      note('route.answer', { out: 'threw', error });
      if (mine === epoch) say(target, 'failed');
      return sent;
    } finally {
      if (mine === epoch) { flying = null; onChange(); }
    }
  }

  return {
    /** The Route page of a stop is up: { tripId, key, to } or, for a planned way, { tripId, key, opt, to|board }. Sends nothing; a route held for it shows again. */
    open(target) {
      expire();
      if (held && held.tripId === target.tripId && held.key === target.key && !sameStop(held, target)) held = null;
      if (!sameStop(view, target)) view = { ...targetOf(target), state: 'ready' };
    },
    /** The Route page was left. A route held stays (for an hour); a failure is forgotten. */
    leave() { view = null; },
    /** The one way a position is sent: see the top of this file. Resolves to whether a request was made. */
    ask,
    /** A new reading while the Route page is up: where the wearer now is along the route. */
    update() {
      expire();
      const at = fix();
      if (!view || !held || !sameStop(held, view) || !at) return;
      const prog = progress(held.route, at, held.prog);
      if (prog.state === 'arrived') { held = null; view = { ...view, state: 'arrived' }; return; }
      held = { ...held, prog, progAt: now() - at.ageMs };
    },
    /**
     * A reading came. A page that said No position or Weak signal for want of one is judged again,
     * on the phone alone: it reads Ready (the tap asks), or Here, Too far or Weak signal. Nothing is sent.
     */
    rejudge() {
      if (!view || flying || !['no-position', 'weak'].includes(view.state)) return;
      const at = fix();
      const check = judgeFor(view)(at, at?.ageMs ?? Infinity);
      if (check === 'no-position' || check === view.state) return;
      view = { ...view, state: check === 'ok' ? 'ready' : check, againAt: null };
      note('route.state', { state: view.state });
    },
    /** Another trip is shown: a route of the trip before is dropped. */
    keepTrip(tripId) { if (held && held.tripId !== tripId) held = null; },
    /** Forget everything (see the top of this file for when). An answer on its way is thrown away. */
    drop() { held = null; view = null; flying = null; epoch += 1; },
    /**
     * What the Route page shows now.
     * @returns {{ state: string|null, pages: number, route: object|null, prog: object|null, progAt: number|null, stale: boolean, found: object|null }}
     *   state: ready, asking, up, off, arrived, no-position, here, far, offline, none, busy, setup or
     *   failed, or unfound (no boarding point of that name); null when no Route page is up. found: the boarding point the route leads to ({ lat, lng, name }). stale: no reading for 45 seconds. askable: a tap
     *   would ask now (false while an answer is on its way and for 15 seconds after a request);
     *   againAt: when a busy function said it may be asked again and which limit was reached ({ at: epoch ms, limit }), else null
     */
    current() {
      expire();
      const state = stateNow();
      const shown = state === 'up' || state === 'off' ? held : null;
      return {
        state, pages: shown ? 1 + Math.ceil(shown.route.steps.length / STEPS_A_PAGE) : 1, route: shown?.route ?? null, prog: shown?.prog ?? null,
        progAt: shown?.progAt ?? null, stale: Boolean(shown) && now() - shown.progAt > L.staleShowMs,
        askable: !flying && now() - lastAskAt >= L.askGapMs, found: shown?.found ?? null,
        // Where the route starts when not where the phone was: { kind: 'last', ago: minutes } or { kind: 'prior', name }.
        from: !shown?.origin ? null : shown.origin.kind === 'last' ? { kind: 'last', ago: Math.floor((shown.askedAt - shown.origin.at) / 60000) } : shown.origin,
        againAt: state === 'busy' ? view?.againAt ?? null : null,
      };
    },
    /** Whether a route is held at all (for tests and for the stream rule). */
    holds: () => Boolean(held),
  };
}
