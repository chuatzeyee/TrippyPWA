// How a proposed day differs from the day on screen (spec 003, US2, FR-013):
// stops are matched on their venue (or title when there is none; two stops at
// one venue by time, then title), so a preview can say what is added, moved,
// removed and kept, and which stops clash with a booking (diffDay), or show
// the day in place with each change in its slot (dayRows). Pure: no DOM, no
// network, inputs untouched.

/** A stop's match key: its venue (else title), lower case, no accents or punctuation. */
export function stopKey(activity) {
  const raw = String(activity?.venue_name || activity?.title || '');
  return raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Minutes after midnight of '09:30', '09:30:00' or '9:30 PM'; null when unreadable. */
export function timeMinutes(value) {
  const m = /^\s*(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?\s*$/i.exec(String(value ?? ''));
  if (!m) return null;
  const hour = Number(m[1]) % (m[3] ? 12 : 24);
  const pm = /pm/i.test(m[3] || '');
  return (pm ? hour + 12 : hour) * 60 + Number(m[2]);
}

const sameTime = (a, b) => {
  const x = timeMinutes(a?.start_time);
  const y = timeMinutes(b?.start_time);
  return x === null || y === null ? String(a?.start_time || '') === String(b?.start_time || '') : x === y;
};

const sameTitle = (a, b) => String(a?.title || '').trim().toLowerCase() === String(b?.title || '').trim().toLowerCase();

// Index of the unused current stop a proposed one goes on as, among those at its venue: the one at the
// same time, else the one with its title, else the first. byId: the proposal carries the stored stops
// (the concierge's does), so a stop goes on as the stop with its id and a stop without an id is new.
function matchIndex(current, used, proposed, byId) {
  const key = stopKey(proposed);
  if (!key) return -1;
  const open = current.map((a, i) => i).filter((i) => !used.has(i) && stopKey(current[i]) === key);
  if (byId) return open.find((i) => proposed.id != null && current[i].id === proposed.id) ?? -1;
  return open.find((i) => sameTime(current[i], proposed)) ?? open.find((i) => sameTitle(current[i], proposed)) ?? open[0] ?? -1;
}

/**
 * @param {object[]} currentActivities  the day's stops today
 * @param {object[]} proposedActivities the stops replan-days proposes
 * @returns {{ added: object[], removed: object[], moved: { activity: object, from: string, to: string }[], kept: object[], clashes: { activity: object, reason: string }[] }}
 */
// Each proposed stop with the index of the current stop it continues (-1: a new stop), and the indexes taken.
const pairUp = (current, proposed, byId = false) => proposed.reduce((acc, activity) => {
  const i = matchIndex(current, acc.used, activity, byId);
  return { used: i >= 0 ? new Set([...acc.used, i]) : acc.used, list: [...acc.list, { activity, i }] };
}, { used: new Set(), list: [] });

export function diffDay(currentActivities, proposedActivities) {
  const current = Array.isArray(currentActivities) ? currentActivities : [];
  const proposed = Array.isArray(proposedActivities) ? proposedActivities : [];
  const pairs = pairUp(current, proposed);

  const matched = pairs.list.filter((p) => p.i >= 0);
  return {
    added: pairs.list.filter((p) => p.i < 0).map((p) => p.activity),
    removed: current.filter((_, i) => !pairs.used.has(i)),
    moved: matched.filter((p) => !sameTime(current[p.i], p.activity))
      .map((p) => ({ activity: p.activity, from: String(current[p.i].start_time || ''), to: String(p.activity.start_time || '') })),
    kept: matched.filter((p) => sameTime(current[p.i], p.activity)).map((p) => p.activity),
    clashes: proposed.filter((a) => a?.clash)
      .map((activity) => ({ activity, reason: String(activity.clashReason || '').trim() || 'Clashes with a booking' })),
  };
}

// ponytail: only the figure is compared, so the same figure in another currency is not a change.
// Ceiling: a proposal that reprices a stop in a second currency; compare the codes then.
const costOf = (a) => Math.round(Number(a?.cost_amount) || 0);

// Stable time order. A stop without a clock time stays behind the stop it follows in its own list.
function inTimeOrder(...lists) {
  const keyed = lists.flatMap((rows) => {
    let at = -1;
    return rows.map((row) => { at = timeMinutes(row.activity?.start_time) ?? at; return { row, at }; });
  });
  return keyed.sort((a, b) => a.at - b.at).map((k) => k.row);
}

/**
 * The proposed day in place (the same matching as diffDay): every stop once, in time order. A removed
 * stop keeps its slot, ahead of a stop added at the same time; a stop that goes on at another time or
 * cost is 'changed' and names the stop it was.
 * @param {{ byId?: boolean }} [opts]  byId: pair stops by their id, not by venue (see matchIndex)
 * @returns {({ state: 'kept'|'added'|'removed', activity: object }
 *   | { state: 'changed', activity: object, was: object, retimed: boolean, repriced: boolean })[]}
 */
export function dayRows(currentActivities, proposedActivities, { byId = false } = {}) {
  const current = Array.isArray(currentActivities) ? currentActivities : [];
  const proposed = Array.isArray(proposedActivities) ? proposedActivities : [];
  const pairs = pairUp(current, proposed, byId);
  const gone = current.filter((_, i) => !pairs.used.has(i)).map((activity) => ({ state: 'removed', activity }));
  const here = pairs.list.map(({ activity, i }) => {
    if (i < 0) return { state: 'added', activity };
    const was = current[i];
    const retimed = !sameTime(was, activity);
    const repriced = costOf(was) !== costOf(activity);
    return retimed || repriced ? { state: 'changed', activity, was, retimed, repriced } : { state: 'kept', activity };
  });
  return inTimeOrder(gone, here);
}

/** How many changes a day's rows hold: what diffDay lists as added, removed and moved, and stops at another cost. */
export const changeCount = (rows) => rows.filter((row) => row.state !== 'kept').length;
