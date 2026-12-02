// How a proposed day differs from the day on screen (spec 003, US2, FR-013):
// stops are matched on their venue (or title when there is none), so the
// re-plan preview can say what is added, moved, removed and kept, and which
// stops clash with a booking. Pure: no DOM, no network, inputs untouched.

/** A stop's match key: its venue (else title), lower case, no accents or punctuation. */
export function stopKey(activity) {
  const raw = String(activity?.venue_name || activity?.title || '');
  return raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Minutes after midnight of '09:30' or '9:30 PM'; null when unreadable. */
export function timeMinutes(value) {
  const m = /^\s*(\d{1,2}):(\d{2})\s*(AM|PM)?\s*$/i.exec(String(value ?? ''));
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

// Index of the best unused current stop for a proposed one: same key, same time first.
function matchIndex(current, used, proposed) {
  const key = stopKey(proposed);
  if (!key) return -1;
  const candidates = current.map((a, i) => i).filter((i) => !used.has(i) && stopKey(current[i]) === key);
  return candidates.find((i) => sameTime(current[i], proposed)) ?? candidates[0] ?? -1;
}

/**
 * @param {object[]} currentActivities  the day's stops today
 * @param {object[]} proposedActivities the stops replan-days proposes
 * @returns {{ added: object[], removed: object[], moved: { activity: object, from: string, to: string }[], kept: object[], clashes: { activity: object, reason: string }[] }}
 */
export function diffDay(currentActivities, proposedActivities) {
  const current = Array.isArray(currentActivities) ? currentActivities : [];
  const proposed = Array.isArray(proposedActivities) ? proposedActivities : [];
  const pairs = proposed.reduce((acc, activity) => {
    const i = matchIndex(current, acc.used, activity);
    return { used: i >= 0 ? new Set([...acc.used, i]) : acc.used, list: [...acc.list, { activity, i }] };
  }, { used: new Set(), list: [] });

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
