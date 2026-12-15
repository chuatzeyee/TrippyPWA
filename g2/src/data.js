// What the plugin knows: the link, the settings, the chosen trip, the list of trips and the two
// stored trips, kept in step with storage (store.js). One read of the feed is applied here.
// Everything that changes the state runs in one queue, so an answer that arrives after an unlink
// or another choice is dropped and never written back. Nothing here draws, and nothing is logged.
// The link, the pinned trip and the zone of the phone are also kept where the Even app reads them
// for the Dashboard card (card.js): after the load, a link, an unlink and every change of the pin.
import { zonedToday } from '../../js/lib/trip-status.js';
import { dateLine } from '../../js/lib/hud-rows.js';
import { feedUrl } from './link.js';
import { fetchFeed } from './sync.js';
import { DEFAULT_SETTINGS, withSetting } from './settings.js';
import { AUTOMATIC, EMPTY_SLOTS, resolveTrip, choiceKind, pinHolds, placeTrip, listedSlots } from './choice.js';
import { KEYS, loadState, saveItem, saveTrip, clearSlot, clearState, clearTrips } from './store.js';
import { saveCard } from './card.js';

const START = Object.freeze({
  link: '', refused: false, settings: DEFAULT_SETTINGS, choice: AUTOMATIC, sessionId: null, list: null, slots: EMPTY_SLOTS,
  stored: 'none', syncFailed: false, lastReadAt: -Infinity, card: null,
});
const UNLINKED = Object.freeze({ link: '', refused: false, choice: AUTOMATIC, sessionId: null, list: null, slots: EMPTY_SLOTS, stored: 'none', syncFailed: false });
const idOf = (trip) => (trip && trip.id !== null && trip.id !== undefined && trip.id !== '' ? String(trip.id) : null);

/**
 * @param {object} given  bridge (getItem, setItem), backup (the WebView's own storage or null),
 *   fetchImpl, origin (the one origin the feed is read from), now (epoch ms), deviceZone
 */
export function createData({ bridge, backup = null, fetchImpl, origin, now, deviceZone }) {
  let s = START;
  let tail = Promise.resolve();
  const set = (changes) => { s = { ...s, ...changes }; };
  // One change at a time, in the order asked.
  const queued = (work) => { const run = tail.then(work); tail = run.catch(() => null); return run; };
  const today = () => zonedToday(now(), deviceZone, deviceZone);
  const resolved = () => resolveTrip({ choice: s.choice, sessionId: s.sessionId, list: s.list, slots: s.slots, now: now(), deviceZone });
  // The id the feed is asked for; '' asks for the automatic trip. The plugin places the trips of
  // the list itself (a trip with no zone by the phone's date, the server by UTC), so when its
  // automatic trip is not the server's it asks for its own by id.
  function askedId() {
    const want = resolved();
    if (want.source !== 'auto') return want.id ?? '';
    return want.id && s.list && want.id !== s.list.auto && (s.list.trips ?? []).some((entry) => entry.id === want.id) ? want.id : '';
  }

  // What the Dashboard card is asked with; `card` says whether the Even app's storage read it back.
  // ponytail: the card follows the pin alone. A trip opened for the session (one that has ended)
  // and a trip this phone places differently from the server stay on the server's automatic rule.
  async function mirror() {
    set({ card: await saveCard(bridge, { code: s.link, trip: s.choice.tripId ?? '', zone: deviceZone }) });
  }

  // For the phone page: "09:38" on the day of the read, "Sun 17 Jan 22:10" on any later day.
  function syncedWords(model, syncedAt) {
    if (!model.synced || syncedAt === null) return model.synced;
    const day = zonedToday(syncedAt, model.zone, deviceZone);
    return day === zonedToday(now(), model.zone, deviceZone) ? model.synced : `${dateLine(day)} ${model.synced}`;
  }

  async function pin(tripId) {
    if (s.choice.tripId === tripId) return;
    set({ choice: tripId ? { v: 1, tripId } : AUTOMATIC });
    await saveItem(bridge, backup, KEYS.choice, s.choice);
    await mirror();
  }

  async function apply(answer, asked) {
    if (!answer.linked) {
      // The link was reset or turned off: the code is kept (the phone page says so), the trips are not.
      set({ ...UNLINKED, link: s.link, refused: true });
      await saveItem(bridge, backup, KEYS.link, { v: 2, link: s.link, refused: true });
      await clearTrips(bridge, backup);
      await mirror();
      return;
    }
    const syncedAt = now();
    if (s.refused) await saveItem(bridge, backup, KEYS.link, { v: 2, link: s.link, refused: false });
    set({ refused: false, syncFailed: false, list: { v: 1, syncedAt, refs: answer.refs, auto: answer.auto, trips: answer.trips, tempUnit: answer.tempUnit === 'F' ? 'F' : 'C' } });
    await saveItem(bridge, backup, KEYS.list, s.list);
    // A version 2 list is the whole truth: a stored trip it no longer names (deleted, or ended
    // long ago) is forgotten. A version 1 answer has no list and says nothing about the others.
    if (answer.version === 2) {
      const kept = listedSlots(s.slots, answer.trips);
      for (const key of ['a', 'b']) if (s.slots[key] && !kept[key]) await clearSlot(bridge, backup, key);
      set({ slots: kept });
    }
    const id = idOf(answer.trip);
    // References switched off in Trippy: a stored trip that still holds them is forgotten until
    // it is read again.
    if (!answer.refs) {
      for (const key of ['a', 'b']) {
        if (!s.slots[key]?.refs || s.slots[key].id === id) continue;
        await clearSlot(bridge, backup, key);
        set({ slots: { ...s.slots, [key]: null } });
      }
    }
    if (id) {
      const record = { v: 1, id, syncedAt, refs: answer.refs, trip: answer.trip };
      // The trip a relaunch would show (the pin, else the automatic one) keeps its slot.
      const placed = placeTrip(s.slots, record, resolveTrip({ choice: s.choice, sessionId: null, list: s.list, slots: s.slots, now: now(), deviceZone }).id);
      set({ slots: placed.slots });
      set({ stored: await saveTrip(bridge, backup, placed.key, record, today()) });
    }
    // Asked for one trip and given the automatic one: that trip is no longer on offer.
    if (asked && (answer.pick !== 'id' || id !== asked)) { set({ sessionId: null }); await pin(null); }
  }

  return {
    get state() { return s; },
    resolved,
    syncedWords,
    /** Read storage (carrying the first version's envelope over once). */
    load: () => queued(async () => {
      const kept = await loadState(bridge, backup, today());
      const { migrated, ...state } = kept;
      set({ ...state, stored: state.slots.a || state.slots.b ? 'full' : 'none' });
      await mirror();
      return migrated;
    }),
    /**
     * One read of the feed for the trip now wanted.
     * @returns {Promise<{ ok: boolean, stale: boolean, again: boolean }>} stale when the link or the
     *   choice changed while reading (the answer was dropped: read again); again when the answer
     *   was taken but the trip now wanted is another one and is not stored (read once more)
     */
    async read() {
      const link = s.link;
      const asked = askedId();
      set({ lastReadAt: now() });
      const result = await fetchFeed(feedUrl(link, origin, asked), fetchImpl);
      return queued(async () => {
        if (s.link !== link || askedId() !== asked) return { ok: false, stale: true, again: false };
        if (result.ok) await apply(result.answer, asked);
        else set({ syncFailed: true });
        const want = resolved();
        return { ok: result.ok, stale: false, again: result.ok && Boolean(want.id) && !want.slot && askedId() !== asked };
      });
    },
    /** Forget a pin whose trip has ended or left the list. @returns {Promise<boolean>} whether one was forgotten */
    checkPin: () => queued(async () => {
      if (!s.choice.tripId || !s.list || pinHolds(s.choice, s.list, now(), deviceZone)) return false;
      await pin(null);
      return true;
    }),
    /** Choose a trip (null is automatic). @returns {Promise<object>} what to hand to `restore` to undo it */
    choose: (id) => queued(async () => {
      const before = { choice: s.choice, sessionId: s.sessionId };
      const kind = choiceKind({ id, list: s.list, slots: s.slots, now: now(), deviceZone });
      set({ sessionId: kind === 'session' ? id : null });
      await pin(kind === 'pin' ? id : null);
      return before;
    }),
    restore: (before) => queued(async () => {
      set({ sessionId: before.sessionId });
      await pin(before.choice.tripId);
    }),
    setSetting: (name, value) => queued(async () => {
      const settings = withSetting(s.settings, name, value);
      if (settings === s.settings) return false;
      set({ settings });
      await saveItem(bridge, backup, KEYS.settings, settings);
      return true;
    }),
    /** A new link: everything of the old one is forgotten first. */
    link: (token) => queued(async () => {
      await clearState(bridge, backup);
      set({ ...UNLINKED, link: token, lastReadAt: -Infinity });
      await saveItem(bridge, backup, KEYS.link, { v: 2, link: token, refused: false });
      await mirror();
    }),
    unlink: () => queued(async () => {
      set({ ...UNLINKED, lastReadAt: -Infinity });
      await clearState(bridge, backup);
      await mirror();
    }),
  };
}
