// Where a planned journey starts (its boarding point): the one find, and what it found. Everything
// it touches comes in, so it runs under fakes.
// The rule: a find is made by `find` alone, for one of two gestures. The tap that opens the Start
// page of a way when the plan says where to look (`find()`): it sends the name of the start and the
// place of the plan it is looked for round (`near` of the target: the stop before, else the stay of
// the night; hud-rows.js), and no position of the phone at all. And the tap on that page, under the
// footer that says so (`find({ wide: true })`): it may look round where the phone is, read as for a
// route. That is so when the plan gives no place, and after a start was not found round the place
// of the plan (the plan may have the traveller in the wrong part of town; a station of that name
// near the wearer is a true start).
// Round the wearer means round the fresh reading, else round the last good reading of the hour
// (1.1.9, as a route and a journey start from it: a phone in a pocket may give none). The footer of
// the page then says Sends last position before the tap (app-route.js says when).
// Nothing is sent: within 15 seconds of the last find for the same way; while a busy function said
// when it may be asked again; and round a wearer more than START_RULE.farM from the stop (at home
// before the trip, no station of the plan is near: the page says how far off the stop lies).
// What is held, in memory only: the starts looked for this session, found or not (MEMORY of them,
// by trip, name, mode and the place of the plan they were looked for round), so the same station
// is asked for once however often its pages are opened; a start not found round the wearer is not
// kept, since the wearer moves. They are places of stations, not of the wearer; they reach no
// storage, status, phone page or log, and `drop` forgets them (the page closed, Unlink, Location
// or Directions switched off).
import { ROUTE_LIMITS as L } from '../../js/lib/hud-route.js';
import { tooFarToFind } from '../../js/lib/hud-start.js';

// What each refusal of the function reads as.
const REFUSED = Object.freeze({ unfound: 'unfound', busy: 'busy', setup: 'setup' });
/** The states in which a tap finds again. */
export const RETRY_STATES = Object.freeze(['failed', 'offline', 'busy', 'no-position', 'unfound']);

/** How many starts are remembered. */
export const MEMORY = 50;
// ponytail: the place of the plan to two decimals (about a kilometre), so the stops of one
// neighbourhood share what was found for a name.
const memoryKey = (target) => [target.tripId, String(target.name).toLowerCase(), target.mode ?? '', target.near ? `${target.near.lat.toFixed(2)},${target.near.lng.toFixed(2)}` : 'here'].join('|');

/**
 * Whether a tap finds again for what is held: after a failure, and after a start that was not
 * found (round the wearer the wearer may have moved since; round a place of the plan the next find
 * looks round the wearer).
 */
export const mayRetry = (state) => RETRY_STATES.includes(state);

const same = (a, b) => Boolean(a && b) && a.tripId === b.tripId && a.key === b.key && a.opt === b.opt && a.name === b.name && (a.mode ?? '') === (b.mode ?? '');

/**
 * @param {object} given
 * @param {() => ({ lat: number, lng: number, accuracy: number|null, ageMs: number }|null)} given.fix  the reading held, or null
 * @param {() => ({ lat: number, lng: number, ageMs: number }|null)} [given.lastGood]  the last good reading, or null
 * @param {() => Promise<unknown>} given.readOnce  asks the phone for one reading
 * @param {(asked: { find: { name: string, mode: string }, near: { lat: number, lng: number } }) => Promise<object>} given.fetchStart  route-fetch.js
 * @param {() => void} [given.onChange]    the state changed: draw again
 * @param {() => void} [given.onUnlinked]  the function says the link is no longer one
 * @param {() => number} [given.now]       epoch ms, for when a busy function may be asked again
 * @param {(kind: string, data: object) => void} [given.note]  Diagnostics (diag.js): the state said and the facts behind it, never a place
 */
export function createStart({ fix, lastGood = () => null, readOnce, fetchStart, onChange = () => {}, onUnlinked = () => {}, now = () => Date.now(), note = () => {} }) {
  const known = new Map();   // memoryKey: { state: 'found'|'unfound', to }
  let view = null;     // the way whose Start page is up: { tripId, key, opt, name, mode, near, place }
  let held = null;     // { ...target, state, to, againAt }
  let flying = null;
  let last = null;     // the way last asked for and when: { target, at }
  let busyUntil = null;   // what a busy function said: { at: epoch ms, limit }
  let epoch = 0;

  // Whether the next find for a way looks round the wearer, so sends the position of the phone.
  const wideOf = (target) => !target.near || known.get(memoryKey(target))?.state === 'unfound';
  // Round a wearer this far from the stop (else from the place of the plan) nothing is looked for.
  const farOf = (target, at) => tooFarToFind(at, target.place ?? target.near ?? null);
  const fresh = (at) => Boolean(at) && at.ageMs <= L.fixFreshMs;
  const busyNow = () => (busyUntil && busyUntil.at > now() ? busyUntil : null);
  const askable = (target) => !flying && !busyNow() && !(last && same(last.target, target) && now() - last.at < L.askGapMs);

  async function find({ wide = false } = {}) {
    if (!view || !askable(view) || known.get(memoryKey(view))?.state === 'found') return false;
    const target = view;
    const round = wideOf(target);
    // The tap that opens a page never sends the position: only the tap on the page does.
    if ((round && !wide) || (same(held, target) && !mayRetry(held.state)) || (round && farOf(target, fix()))) return false;
    const mine = epoch;
    const say = (state, to = null, againAt = null) => { note('start.state', { state }); if (mine === epoch) held = { ...target, state, to, againAt }; };
    const keep = (state, to = null) => {
      if (mine !== epoch || (state === 'unfound' && round)) return;
      known.set(memoryKey(target), { state, to });
      if (known.size > MEMORY) known.delete(known.keys().next().value);
    };
    let sent = false;
    flying = target;
    held = null;
    onChange();
    try {
      let near = round ? null : target.near;
      if (!near) {
        let at = fix();
        if (!fresh(at)) { await readOnce(); at = fix(); }
        if (mine !== epoch) return false;
        // No fresh reading: the last good one of the hour, before the page says No position.
        const kept = fresh(at) ? null : lastGood();
        const spot = fresh(at) ? at : kept && kept.ageMs <= L.lastGoodMs ? kept : null;
        note('start.check', { check: spot ? 'ok' : 'no-position', fix: Boolean(at), ageMs: at?.ageMs ?? null, accM: at?.accuracy ?? null, wide, lastAgeMs: kept?.ageMs ?? null, used: !spot ? 'none' : spot === at ? 'fix' : 'last' });
        if (!spot) { say('no-position'); return false; }
        if (farOf(target, spot)) return false;   // `current` says Away from the reading now held
        near = { lat: spot.lat, lng: spot.lng };
      }
      last = { target, at: now() };
      sent = true;
      const answer = await fetchStart({ find: { name: target.name, mode: target.mode }, near });
      note('start.answer', { out: answer?.kind ?? 'none', reason: answer?.reason ?? null, wide: round });
      if (mine !== epoch) return true;
      if (answer?.kind === 'found') { say('found', answer.to); keep('found', answer.to); } else if (answer?.kind === 'unlinked') { say('failed'); onUnlinked(); } else {
        const state = answer?.kind === 'refused' ? REFUSED[answer.reason] ?? 'failed' : answer?.kind === 'offline' ? 'offline' : 'failed';
        const againAt = state === 'busy' && answer.again ? { at: now() + answer.again * 1000, limit: answer.limit } : null;
        if (againAt) busyUntil = againAt;
        say(state, null, againAt);
        if (state === 'unfound') keep('unfound');
      }
      return true;
    } catch (error) {
      note('start.answer', { out: 'threw', error });
      say('failed');
      return sent;
    } finally {
      if (mine === epoch) { flying = null; onChange(); }
    }
  }

  return {
    /** The Start page of a way is up. Sends nothing; what was found for it shows again. */
    open(target) { view = target; },
    /** A reading came: a page that said No position for want of one offers its find again (Find, or Retry). Nothing is sent. */
    rejudge() { if (held?.state === 'no-position' && fresh(fix())) held = null; },
    /** No Start page is up: a find has no way to look for (what was found stays remembered). */
    leave() { view = null; },
    /**
     * @param {{ wide?: boolean }} [given]  wide: the tap on the page itself, which may send the position
     * @returns {Promise<boolean>} whether a request was made
     */
    find,
    /**
     * @returns {{ state: 'idle'|'asking'|'found'|'unfound'|'busy'|'setup'|'failed'|'offline'|'no-position'|'far', to: { lat: number, lng: number, name: string }|null, againAt: { at: number, limit: string }|null, askable: boolean, wide: boolean }}
     *   for the way given. againAt: when a busy function may be asked again (epoch ms) and which
     *   limit it reached, when it said so. far: the next find would look round a wearer too far from
     *   the stop, so none is offered (`far` is then true, also over Not found). askable: a tap would find now. wide: that find looks round
     *   the wearer, so sends the position.
     */
    current(target) {
      const more = { askable: Boolean(target) && askable(target), wide: Boolean(target) && wideOf(target) };
      if (same(flying, target)) return { state: 'asking', to: null, againAt: null, ...more };
      const kept = target ? known.get(memoryKey(target)) : null;
      if (kept?.state === 'found') return { state: 'found', to: kept.to, againAt: null, ...more };
      // Too far to look round the wearer: a start not found round the plan stays Not found, with no tap.
      if (target && more.wide && farOf(target, fix())) return { state: kept ? kept.state : 'far', to: null, againAt: null, ...more, askable: false, far: true };
      if (busyNow() && target) return { state: 'busy', to: null, againAt: busyNow(), ...more };
      if (same(held, target)) return { state: held.state, to: held.to, againAt: null, ...more };
      return { state: kept ? kept.state : 'idle', to: null, againAt: null, ...more };
    },
    /** How many starts are remembered (for tests). */
    remembered: () => known.size,
    /** Forget everything. An answer on its way is thrown away. */
    drop() { view = null; held = null; flying = null; last = null; busyUntil = null; known.clear(); epoch += 1; },
  };
}
