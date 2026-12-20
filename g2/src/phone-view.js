// What the phone page says about the plugin. Pure: the labelled rows and the summary made of them,
// the trip picker, the six settings, the Display test and the buttons that make sense, and the
// words for a link or a trip that was not taken. Labelled facts first; the long texts are shown on
// a press, a sentence to a paragraph (sentencesOf).

export const PHONE_WORDS = Object.freeze({
  glasses: 'Glasses', linked: 'Linked', linkGlasses: 'Link glasses', replaceLink: 'Replace link', linkedDemo: 'Linked, demo trip', demoSaved: 'Demo trip linked', notLinked: 'Not linked', refused: 'Link turned off or reset',
  trip: 'Trip', noTrip: 'None upcoming', day: 'Day', sync: 'Sync', syncing: 'Syncing', failed: 'Failed', synced: 'Synced', lastSynced: 'Last synced',
  copy: 'Offline copy', starting: 'Starting', notStored: 'Not stored',
  shown: 'Shown', automatic: 'Automatic', chosen: 'Chosen', session: 'Chosen, until closed', byDate: 'By date',
  rail: 'Rail', drawn: 'Drawn', dots: 'Dots', tapGap: 'Tap gap', ms: 'ms', dim: 'Dim passed rows', on: 'On', off: 'Off',
  railFailed: 'Dots, images failed', railSlow: 'Dots, images slow',
  location: 'Location', locationHelp: 'Distance and direction to a stop, worked out on this phone. Never stored by Trippy. Sent only when Directions is on and you ask for a route, a start or a journey.',
  locationGist: 'Uses where this phone is to show how far a stop is, and which way.',
  directions: 'Directions', needsLocation: 'Needs Location',
  directionsGist: 'A route or a journey when you ask on the glasses. Asking sends where this phone is.',
  sent: 'What leaves the phone',
  directionsHelp: 'Route to a stop, or to where a planned ride begins (on foot or by car), or a journey to a stop by public transport, when you ask for one on the glasses. A route or a start sends the position of this phone and of the stop or the start, through Trippy to Geoapify. A journey by public transport sends them through Trippy to Google, and to Transitous when Google gives no route. With no position to read, a route or a journey starts from the last one read within the hour, else from the stop before in your plan. A start is looked up by its name near the stop before it in your plan, or near this phone when the plan has none (by the last position read within the hour when there is none to read). Not stored by Trippy.',
  diagnostics: 'Diagnostics', forTesters: 'For testers',
  diagnosticsGist: 'For testers. Sends Trippy how this phone answers when the glasses ask where it is.',
  diagnosticsHelp: 'For testers of a beta, to find out why the glasses cannot tell where this phone is. Sends to Trippy how this phone answers when asked where it is (which fields it gives, whether they are numbers, the accuracy in metres), how long each answer takes, which page was up and what it read, the app and system versions and the phone model, the time zone and language of this phone and the model of the glasses. Never the place you are at, a stop or a trip. Trippy keeps it with your account for 14 days, then deletes it. Keep the glasses page open for two minutes after switching it on. With Location on too, a reading that fails is asked for again in other ways, the browser of this page included, which may ask for its own permission. With Location on it also keeps asking this phone where it is, about every 15 seconds, once this page has been in front and for as long as the glasses page is open, to see whether the phone goes on answering in a pocket. Those readings are used like any other: never stored, and sent only when you ask for a route, a start or a journey. Switching it off drops what was not yet sent.',
  // The credit the routing service and the map data ask for, in the words Geoapify asks for. Plain
  // text with the host names: a link may not open in the Even app, or may open over the plugin page.
  credit: `Powered by Geoapify (geoapify.com). Public transport by Google, Transitous (transitous.org) and community timetables. Map data ${String.fromCodePoint(0xa9)} OpenStreetMap contributors (openstreetmap.org/copyright).`,
  card: 'Dashboard card', ready: 'Ready', notCleared: 'Not cleared',
  linkSaved: 'Link saved', unlink: 'Unlink', confirmUnlink: 'Confirm unlink', unlinked: 'Unlinked', tripShown: 'Trip shown', testStarted: 'Display test on the glasses', testEnded: 'Display test ended', test: 'Display test', endTest: 'End test',
});
const P = PHONE_WORDS;

const STORED = { full: 'Saved', trimmed: 'Saved, from today on', backup: 'Saved, this page only', none: 'Not saved' };
const REASONS = { empty: 'Paste the link first', host: 'Not a Trippy calendar link', unknown: 'Not a Trippy calendar link' };
const CHOICE = { auto: P.automatic, pin: P.chosen, session: P.session };
const TROUBLE = { failed: P.railFailed, slow: P.railSlow };

// The Dashboard card reads three values from the Even app's storage (card.js). `card` is whether
// they read back: null before the first write. With a link in use the row says so; without one it
// appears only when the code of the old link could not be taken away.
function cardWords(status, accepted) {
  if (typeof status.card !== 'boolean') return '';
  if (accepted) return status.card ? P.ready : STORED.none;
  return status.linked || status.card ? '' : P.notCleared;
}

/** The words for a link the page could not take. */
export const linkProblem = (reason) => REASONS[reason] ?? REASONS.unknown;
/** The words for a trip that could not be shown. */
export const tripProblem = (reason) => (reason === 'offline' ? P.notStored : P.notLinked);

/** The words of the link button: with a link in use, a new one takes its place. */
export const linkWords = (accepted) => (accepted ? P.replaceLink : P.linkGlasses);
/** The words of the Unlink button: it acts on the second press only. */
export const unlinkWords = (armed) => (armed ? P.confirmUnlink : P.unlink);

const option = (value, label, current, disabled = false) => ({ value: String(value), label, checked: value === current, ...(disabled ? { disabled } : {}) });

// The four settings, each a pair of choices. A rail that fell back to dots this session shows
// Dots as the choice in force and says why beside its name; a press on Drawn tries pictures again.
// Location is a consent, not a look: Off stands first and is the default, the one plain line
// under its name (`gist`) says what switching it on does, and the whole of it (`help`) opens on a
// press. Directions is a second consent, for
// what a request for a walking route sends: it needs Location, and says so, its choices inert,
// while Location is off (the stored choice still shows, and is not in force). Diagnostics is a
// third consent, for testers, with a line that says what it sends and what it never sends.
function settingsOf(settings, trouble) {
  if (!settings) return [];
  const note = TROUBLE[trouble] ?? '';
  const rail = note ? 'dots' : settings.rail;
  const locationOn = settings.location === true;
  const routesOn = settings.directions === true;
  return [
    { name: 'rail', label: P.rail, note, options: [option('drawn', P.drawn, rail), option('dots', P.dots, rail)] },
    { name: 'tapGap', label: P.tapGap, note: '', options: [option(250, `250 ${P.ms}`, settings.tapGap), option(400, `400 ${P.ms}`, settings.tapGap)] },
    { name: 'dim', label: P.dim, note: '', options: [option(true, P.on, settings.dim), option(false, P.off, settings.dim)] },
    { name: 'location', label: P.location, note: '', gist: P.locationGist, help: P.locationHelp, options: [option(false, P.off, locationOn), option(true, P.on, locationOn)] },
    { name: 'directions', label: P.directions, note: locationOn ? '' : P.needsLocation, gist: P.directionsGist, help: P.directionsHelp, options: [option(false, P.off, routesOn, !locationOn), option(true, P.on, routesOn, !locationOn)] },
    { name: 'diagnostics', label: P.diagnostics, note: P.forTesters, gist: P.diagnosticsGist, help: P.diagnosticsHelp, options: [option(false, P.off, settings.diagnostics === true), option(true, P.on, settings.diagnostics === true)] },
  ];
}

// Automatic first, then every trip in the order given (by date: under way, coming, ended): its
// title, its first day and where it stands. The chosen one is marked, never moved.
function pickerOf(status, accepted) {
  const trips = accepted ? status.trips ?? [] : [];
  if (!trips.length) return [];
  const chosen = status.choice !== 'auto';
  return [
    { value: '', label: P.automatic, detail: P.byDate, checked: !chosen, disabled: false },
    ...trips.map((trip) => ({ value: trip.id, label: trip.title, detail: `${trip.start}   ${trip.state}`, checked: chosen && trip.shown, disabled: !trip.openable })),
  ];
}

/** A long text as its sentences, in order and with every word: one paragraph each on the page. */
export const sentencesOf = (text) => text.split(/(?<=\.) (?=[A-Z])/);

// The calm reading of the rows: what the glasses are, the trip and its day, how the sync stands,
// and the lesser facts, which the page keeps behind a press.
function summaryOf(rows) {
  const value = (label) => rows.find((row) => row.label === label)?.value ?? '';
  const among = (labels) => rows.filter((row) => labels.includes(row.label));
  return {
    state: value(P.glasses), title: value(P.trip), day: value(P.day),
    // After a failed sync the time is that of the last good one, and says so.
    sync: among([P.sync, P.synced]).map((row) => (row.value === P.failed ? { ...row, failed: true } : row.label === P.synced && value(P.sync) === P.failed ? { ...row, label: P.lastSynced } : row)),
    more: among([P.shown, P.copy, P.card, P.rail]),
  };
}

/**
 * @param {object|null} status  what createApp reports (app.js); null before the plugin has started
 * @returns {{ rows: Array<{ label: string, value: string }>,
 *   summary: { state: string, title: string, day: string, sync: Array<{ label: string, value: string, failed?: boolean }>, more: Array<{ label: string, value: string }> },
 *   started: boolean, accepted: boolean, canRefresh: boolean, canUnlink: boolean, canDemo: boolean,
 *   trips: Array<{ value: string, label: string, detail: string, checked: boolean, disabled: boolean }>,
 *   settings: Array<{ name: string, label: string, note: string, gist?: string, help?: string, options: Array<{ value: string, label: string, checked: boolean, disabled?: boolean }> }>,
 *   credit: string,
 *   probe: { running: boolean, rows: Array<{ label: string, value: string }> } }}
 *   the rows of the Display test stay after it ended, until the next one starts
 */
export function phoneView(status) {
  if (!status) {
    const rows = [{ label: P.glasses, value: P.starting }];
    return { rows, summary: summaryOf(rows), started: false, accepted: false, canRefresh: false, canUnlink: false, canDemo: false, trips: [], settings: [], credit: '', probe: { running: false, rows: [] } };
  }
  const accepted = status.linked && !status.refused;
  const ready = status.state === 'ready';
  const rows = [
    [P.glasses, !status.linked ? P.notLinked : accepted ? (status.demo ? P.linkedDemo : P.linked) : P.refused],
    [P.trip, ready ? status.tripTitle : status.state === 'no-trip' ? P.noTrip : status.state === 'not-stored' && !status.syncing ? P.notStored : ''],
    [P.day, ready ? status.dayLine : ''],
    [P.shown, ready ? CHOICE[status.choice] ?? '' : ''],
    [P.sync, status.syncing ? P.syncing : status.syncFailed ? P.failed : ''],
    [P.synced, accepted ? status.synced : ''],
    [P.copy, ready && status.synced ? STORED[status.stored] ?? '' : ''],
    [P.card, cardWords(status, accepted)],
    [P.rail, TROUBLE[status.trouble] ?? ''],
  ].filter(([, value]) => value).map(([label, value]) => ({ label, value }));
  return {
    rows, summary: summaryOf(rows), started: true, accepted,
    canRefresh: status.linked && !status.syncing,
    canUnlink: status.linked,
    canDemo: !accepted,   // the demo trip is offered wherever the glasses read Not linked
    trips: pickerOf(status, accepted),
    settings: settingsOf(status.settings, status.trouble),
    credit: status.settings ? P.credit : '',
    probe: { running: status.probe?.running === true, rows: status.probe?.rows ?? [] },
  };
}
