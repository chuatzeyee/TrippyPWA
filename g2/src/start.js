// Where a planned journey starts (its boarding point, its named pick-up): the one find, and what it
// found. Everything it touches comes in, so it runs under fakes.
// The rule: a find is made by `find` alone, and `find` is called for one gesture alone: the tap that
// opens the Start page of a way when the plan says where to look, else the tap on that page (also
// the tap there that tries again). It sends the name of the start
// and the place it is looked for round. That place is the plan's own (`near` of the target: the
// stop before, else the stay of the night; hud-rows.js) and then no position of the phone is sent
// at all. Only when the plan gives no such place is it where the phone is, read as for a route.
// What is held, in memory only: the last start found ({ lat, lng, name }) and for which way. It is
// the place of a station, not of the wearer; it reaches no storage, status, phone page or log, and
// `drop` forgets it (the page closed, Unlink, Location or Directions switched off).
import { ROUTE_LIMITS as L } from '../../js/lib/hud-route.js';

// What each refusal of the function reads as.
const REFUSED = Object.freeze({ unfound: 'unfound', busy: 'busy', setup: 'setup' });
/** The states in which a tap finds again. */
export const RETRY_STATES = Object.freeze(['failed', 'offline', 'busy', 'no-position']);

const same = (a, b) => Boolean(a && b) && a.tripId === b.tripId && a.key === b.key && a.opt === b.opt && a.name === b.name;

/**
 * @param {object} given
 * @param {() => ({ lat: number, lng: number, accuracy: number|null, ageMs: number }|null)} given.fix  the reading held, or null
 * @param {() => Promise<unknown>} given.readOnce  asks the phone for one reading
 * @param {(asked: { find: { name: string, mode: string }, near: { lat: number, lng: number } }) => Promise<object>} given.fetchStart  route-fetch.js
 * @param {() => void} [given.onChange]    the state changed: draw again
 * @param {() => void} [given.onUnlinked]  the function says the link is no longer one
 */
export function createStart({ fix, readOnce, fetchStart, onChange = () => {}, onUnlinked = () => {} }) {
  let view = null;     // the way whose Start page is up: { tripId, key, opt, name, mode, near }
  let held = null;     // { ...target, state, to }
  let flying = null;
  let epoch = 0;

  async function find() {
    if (!view || flying || (same(held, view) && !RETRY_STATES.includes(held.state))) return false;
    const target = view;
    const mine = epoch;
    const say = (state, to = null) => { if (mine === epoch) held = { ...target, state, to }; };
    flying = target;
    held = null;
    onChange();
    try {
      let near = target.near;
      if (!near) {
        let at = fix();
        if (!at || at.ageMs > L.fixFreshMs) { await readOnce(); at = fix(); }
        if (mine !== epoch) return false;
        if (!at || at.ageMs > L.fixFreshMs) { say('no-position'); return false; }
        near = { lat: at.lat, lng: at.lng };
      }
      const answer = await fetchStart({ find: { name: target.name, mode: target.mode }, near });
      if (answer?.kind === 'found') say('found', answer.to);
      else if (answer?.kind === 'unlinked') { say('failed'); onUnlinked(); } else say(answer?.kind === 'refused' ? REFUSED[answer.reason] ?? 'failed' : answer?.kind === 'offline' ? 'offline' : 'failed');
      return true;
    } catch {
      say('failed');
      return false;
    } finally {
      if (mine === epoch) { flying = null; onChange(); }
    }
  }

  return {
    /** The Start page of a way is up. Sends nothing; what was found for it shows again. */
    open(target) { view = target; },
    find,
    /** @returns {{ state: 'idle'|'asking'|'found'|'unfound'|'busy'|'setup'|'failed'|'offline'|'no-position', to: { lat: number, lng: number, name: string }|null }} for the way given */
    current(target) {
      if (same(flying, target)) return { state: 'asking', to: null };
      return same(held, target) ? { state: held.state, to: held.to } : { state: 'idle', to: null };
    },
    /** Forget everything. An answer on its way is thrown away. */
    drop() { view = null; held = null; flying = null; epoch += 1; },
  };
}
