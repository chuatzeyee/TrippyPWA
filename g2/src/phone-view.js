// What the phone page says about the plugin. Pure: the labelled rows, the buttons that make
// sense, and the words for a link that was not taken.

export const PHONE_WORDS = Object.freeze({
  glasses: 'Glasses', linked: 'Linked', notLinked: 'Not linked', refused: 'Link turned off or reset',
  trip: 'Trip', noTrip: 'None upcoming', day: 'Day', sync: 'Sync', syncing: 'Syncing', failed: 'Failed', synced: 'Synced',
  copy: 'Offline copy', starting: 'Starting',
});
const P = PHONE_WORDS;

const STORED = { full: 'Saved', trimmed: 'Saved, from today on', backup: 'Saved, this page only', none: 'Not saved' };
const REASONS = { empty: 'Paste the link first', host: 'Not a Trippy calendar link', unknown: 'Not a Trippy calendar link' };

/** The words for a link the page could not take. */
export const linkProblem = (reason) => REASONS[reason] ?? REASONS.unknown;

/**
 * @param {{ linked: boolean, state: string, syncing: boolean, syncFailed: boolean, tripTitle: string,
 *   dayLine: string, synced: string, stored: string }|null} status  null before the plugin has started
 * @returns {{ rows: Array<{ label: string, value: string }>, canRefresh: boolean, canUnlink: boolean }}
 */
export function phoneView(status) {
  if (!status) return { rows: [{ label: P.glasses, value: P.starting }], canRefresh: false, canUnlink: false };
  const accepted = status.linked && status.state !== 'not-linked';
  const link = !status.linked ? P.notLinked : accepted || status.syncing ? P.linked : P.refused;
  const rows = [
    [P.glasses, link],
    [P.trip, status.state === 'ready' ? status.tripTitle : status.state === 'no-trip' ? P.noTrip : ''],
    [P.day, status.state === 'ready' ? status.dayLine : ''],
    [P.sync, status.syncing ? P.syncing : status.syncFailed ? P.failed : ''],
    [P.synced, status.linked ? status.synced : ''],
    [P.copy, accepted && status.synced ? STORED[status.stored] ?? '' : ''],
  ];
  return {
    rows: rows.filter(([, value]) => value).map(([label, value]) => ({ label, value })),
    canRefresh: status.linked && !status.syncing,
    canUnlink: status.linked,
  };
}
