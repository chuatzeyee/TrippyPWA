import { describe, it, expect } from 'vitest';
import { phoneView, linkProblem, tripProblem, unlinkWords, PHONE_WORDS } from './phone-view.js';
import { DEFAULT_SETTINGS } from './settings.js';

const TRIPS = [
  { id: 'one', title: 'Kyushu in spring', start: '10 Mar', state: 'Day 2 of 5', phase: 'live', shown: true, stored: true, openable: true },
  { id: 'two', title: 'Seoul long weekend', start: '20 Mar', state: 'In 9 days', phase: 'upcoming', shown: false, stored: false, openable: true },
];
const status = (over = {}) => ({
  linked: true, refused: false, state: 'ready', syncing: false, syncFailed: false, tripTitle: 'Kyushu in spring', dayLine: 'Day 2 of 5', synced: '09:58',
  stored: 'full', trips: TRIPS, choice: 'auto', settings: DEFAULT_SETTINGS, trouble: '', probe: { running: false, rows: [] }, ...over,
});
const facts = (view) => Object.fromEntries(view.rows.map((row) => [row.label, row.value]));

describe('phoneView', () => {
  it('before the plugin has started', () => {
    expect(phoneView(null)).toEqual({ rows: [{ label: 'Glasses', value: 'Starting' }], canRefresh: false, canUnlink: false, canDemo: false, trips: [], settings: [], credit: '', probe: { running: false, rows: [] } });
  });

  it('linked with a trip', () => {
    const view = phoneView(status());
    expect(facts(view)).toEqual({ Glasses: 'Linked', Trip: 'Kyushu in spring', Day: 'Day 2 of 5', Shown: 'Automatic', Synced: '09:58', 'Offline copy': 'Saved' });
    expect([view.canRefresh, view.canUnlink, view.canDemo]).toEqual([true, true, false]);
    expect(facts(phoneView(status({ demo: true }))).Glasses).toBe('Linked, demo trip');
  });

  it('not linked: one row, nothing to press, no picker, the settings and the test still there', () => {
    const view = phoneView(status({ linked: false, state: 'not-linked', synced: '', trips: [] }));
    expect(view.rows).toEqual([{ label: 'Glasses', value: 'Not linked' }]);
    expect([view.canRefresh, view.canUnlink, view.trips]).toEqual([false, false, []]);
    // The one thing to press there: the demo trip.
    expect(view.canDemo).toBe(true);
    expect(view.settings.map((group) => group.name)).toEqual(['rail', 'tapGap', 'dim', 'location', 'directions']);
  });

  it('a link the server no longer knows, no trip, a trip not stored, a failed sync and a trimmed copy', () => {
    const refused = phoneView(status({ refused: true, state: 'not-linked', synced: '' }));
    expect(facts(refused)).toEqual({ Glasses: 'Link turned off or reset' });
    expect(refused.trips).toEqual([]);
    expect([refused.canUnlink, refused.canDemo]).toEqual([true, true]);
    expect(facts(phoneView(status({ state: 'no-trip' }))).Trip).toBe('None upcoming');
    expect(facts(phoneView(status({ state: 'not-stored', syncFailed: true })))).toMatchObject({ Trip: 'Not stored', Sync: 'Failed' });
    expect(facts(phoneView(status({ syncFailed: true }))).Sync).toBe('Failed');
    expect(facts(phoneView(status({ stored: 'trimmed' })))['Offline copy']).toBe('Saved, from today on');
    const syncing = phoneView(status({ syncing: true, state: 'waiting', synced: '', trips: [] }));
    expect(facts(syncing)).toEqual({ Glasses: 'Linked', Sync: 'Syncing' });
    expect(syncing.canRefresh).toBe(false);
  });

  it('the trip picker: Automatic first and checked by default, then each trip with its first day and state', () => {
    expect(phoneView(status()).trips).toEqual([
      { value: '', label: 'Automatic', detail: 'By date', checked: true, disabled: false },
      { value: 'one', label: 'Kyushu in spring', detail: '10 Mar   Day 2 of 5', checked: false, disabled: false },
      { value: 'two', label: 'Seoul long weekend', detail: '20 Mar   In 9 days', checked: false, disabled: false },
    ]);
  });

  it('a chosen trip is the checked one, and a trip that is not stored cannot be picked offline', () => {
    const trips = [{ ...TRIPS[1], shown: true }, { ...TRIPS[0], shown: false, state: 'Not stored', openable: false }];
    const view = phoneView(status({ trips, choice: 'pin', tripTitle: 'Seoul long weekend', syncFailed: true }));
    expect(view.trips.map((entry) => [entry.value, entry.checked, entry.disabled])).toEqual([['', false, false], ['two', true, false], ['one', false, true]]);
    expect(view.trips[2].detail).toBe('10 Mar   Not stored');
    expect(facts(view).Shown).toBe('Chosen');
    expect(facts(phoneView(status({ choice: 'session' }))).Shown).toBe('Chosen, until closed');
  });

  const LOCATION_HELP = 'Distance and direction to a stop, worked out on this phone. Never stored by Trippy. Sent only when Directions is on and you ask for a route, a start or a journey.';
  const DIRECTIONS_HELP = PHONE_WORDS.directionsHelp;

  it('the five settings, each a pair with the stored value checked; Location and Directions have Off first and one plain line', () => {
    expect(phoneView(status()).settings).toEqual([
      { name: 'rail', label: 'Rail', note: '', options: [{ value: 'drawn', label: 'Drawn', checked: true }, { value: 'dots', label: 'Dots', checked: false }] },
      { name: 'tapGap', label: 'Tap gap', note: '', options: [{ value: '250', label: '250 ms', checked: true }, { value: '400', label: '400 ms', checked: false }] },
      { name: 'dim', label: 'Dim passed rows', note: '', options: [{ value: 'true', label: 'On', checked: true }, { value: 'false', label: 'Off', checked: false }] },
      { name: 'location', label: 'Location', note: '', help: LOCATION_HELP, options: [{ value: 'false', label: 'Off', checked: true }, { value: 'true', label: 'On', checked: false }] },
      {
        name: 'directions', label: 'Directions', note: 'Needs Location', help: DIRECTIONS_HELP,
        options: [{ value: 'false', label: 'Off', checked: true, disabled: true }, { value: 'true', label: 'On', checked: false, disabled: true }],
      },
    ]);
    const changed = phoneView(status({ settings: { v: 1, rail: 'dots', tapGap: 400, dim: false, location: true, directions: true } })).settings;
    expect(changed.map((group) => group.options.find((entry) => entry.checked).label)).toEqual(['Dots', '400 ms', 'Off', 'On', 'On']);
    // A record of 0.3.1 has no such keys: Off is the checked one of both.
    const old = phoneView(status({ settings: { v: 1, rail: 'dots', tapGap: 400, dim: false } })).settings;
    expect([old[3], old[4]].map((group) => group.options.map((entry) => entry.checked))).toEqual([[true, false], [true, false]]);
    expect(changed.filter((group) => group.help).map((group) => group.name)).toEqual(['location', 'directions']);
  });

  it('Directions needs Location: with Location on its choices can be pressed and the note is gone', () => {
    const on = phoneView(status({ settings: { v: 1, rail: 'drawn', tapGap: 250, dim: true, location: true, directions: false } })).settings[4];
    expect(on).toEqual({ name: 'directions', label: 'Directions', note: '', help: DIRECTIONS_HELP, options: [{ value: 'false', label: 'Off', checked: true }, { value: 'true', label: 'On', checked: false }] });
    // A record of 0.4.1 with Location on: Directions is off, and can be switched.
    const old = phoneView(status({ settings: { v: 1, rail: 'drawn', tapGap: 250, dim: true, location: true } })).settings[4];
    expect(old.options.map((entry) => [entry.checked, entry.disabled])).toEqual([[true, undefined], [false, undefined]]);
    // Location switched off again with Directions stored on: the choice shows, inert, and says what it needs.
    const inert = phoneView(status({ settings: { v: 1, rail: 'drawn', tapGap: 250, dim: true, location: false, directions: true } })).settings[4];
    expect([inert.note, inert.options.map((entry) => [entry.checked, entry.disabled])]).toEqual(['Needs Location', [[false, true], [true, true]]]);
  });

  it('the two lines say truthfully what leaves the phone, and neither says never sent', () => {
    expect([PHONE_WORDS.locationHelp, PHONE_WORDS.directionsHelp]).toEqual([LOCATION_HELP, DIRECTIONS_HELP]);
    expect(`${LOCATION_HELP} ${DIRECTIONS_HELP}`).not.toMatch(/never sent/i);
    expect(DIRECTIONS_HELP).toMatch(/when you ask/);
    expect(DIRECTIONS_HELP).toMatch(/Geoapify/);
  });

  it('the credit of the routing service and of the map data is always there, as plain text', () => {
    const credit = `Powered by Geoapify (geoapify.com). Public transport by Google, Transitous (transitous.org) and community timetables. Map data ${String.fromCodePoint(0xa9)} OpenStreetMap contributors (openstreetmap.org/copyright).`;
    expect(phoneView(status()).credit).toBe(credit);
    expect(phoneView(status({ linked: false, state: 'not-linked', synced: '', trips: [] })).credit).toBe(credit);
    expect(phoneView(status({ settings: { v: 1, rail: 'drawn', tapGap: 250, dim: true, location: true, directions: true } })).credit).toBe(credit);
    expect(credit).not.toMatch(/<|http/);
  });

  it('a rail that fell back for the session says why, while the stored setting stays Drawn', () => {
    const failed = phoneView(status({ trouble: 'failed' }));
    expect(facts(failed).Rail).toBe('Dots, images failed');
    // The setting shows what the glasses draw now, and says why: Dots is the checked one, so a
    // press on Drawn is a change the page hears, and it tries pictures again.
    expect(failed.settings[0]).toEqual({
      name: 'rail', label: 'Rail', note: 'Dots, images failed',
      options: [{ value: 'drawn', label: 'Drawn', checked: false }, { value: 'dots', label: 'Dots', checked: true }],
    });
    expect(facts(phoneView(status({ trouble: 'slow' }))).Rail).toBe('Dots, images slow');
    expect(facts(phoneView(status())).Rail).toBeUndefined();
    expect(phoneView(status()).settings[0].note).toBe('');
  });

  it('the picker keeps the order it is given: the chosen trip is marked, not moved', () => {
    const trips = [{ ...TRIPS[0], shown: false }, { ...TRIPS[1], shown: true }];
    const view = phoneView(status({ trips, choice: 'pin' }));
    expect(view.trips.map((entry) => [entry.value, entry.checked])).toEqual([['', false], ['one', false], ['two', true]]);
  });

  it('Unlink asks twice: the words of the button before and after the first press', () => {
    expect(unlinkWords(false)).toBe('Unlink');
    expect(unlinkWords(true)).toBe('Confirm unlink');
  });

  it('the Display test: running or not, with what it has found', () => {
    expect(phoneView(status()).probe).toEqual({ running: false, rows: [] });
    const rows = [{ label: 'Display test', value: '3 of 5' }, { label: 'Image 1', value: '142 ms' }];
    expect(phoneView(status({ probe: { running: true, rows } })).probe).toEqual({ running: true, rows });
    expect(phoneView(status({ probe: { running: false, rows } })).probe).toEqual({ running: false, rows });
  });

  it('words a refused link and a trip that could not be shown', () => {
    expect(linkProblem('empty')).toBe('Paste the link first');
    expect(linkProblem('host')).toBe('Not a Trippy calendar link');
    expect(linkProblem('anything')).toBe('Not a Trippy calendar link');
    expect(tripProblem('offline')).toBe('Not stored');
    expect(tripProblem('unlinked')).toBe('Not linked');
  });
});
