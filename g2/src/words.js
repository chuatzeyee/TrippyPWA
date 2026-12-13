// Every fixed word of the plugin's own chrome on the glasses. Row words, state words and menu
// labels come from the model (HUD_WORDS in js/lib/hud-rows.js); these are the hints, the footer
// and the Display test. Labelled facts only: no sentence, and nothing here is trip data.
export const WORDS = Object.freeze({
  app: 'Trippy', none: 'None', details: 'Details', stop: 'Stop', stops: 'Stops', days: 'Days', trips: 'Trips',
  ahead: 'Ahead', earlier: 'Earlier', more: 'More', page: 'Page', of: 'of',
  tapMenu: 'Tap Menu', tapOpen: 'Tap Open', tapMore: 'Tap More', tapNextStop: 'Tap Next stop', tapBack: 'Tap Back',
  tapRetry: 'Tap Retry', tapOpenDay: 'Tap Open day', tapShowTrip: 'Tap Show trip', tapNext: 'Tap Next',
  back: 'Double tap Back', exit: 'Double tap Exit', toToday: 'Double tap Today',
  synced: 'Synced', syncing: 'Syncing', syncFailed: 'Sync failed',
});

/** The words of the Display test (invented content, never a trip). */
export const PROBE_WORDS = Object.freeze({
  title: 'Display test', brightness: 'Brightness', glyphs: 'Glyphs', rail: 'Rail', list: 'List', taps: 'Taps',
  level: 'Level', border: 'Border', image: 'Image', images: 'Images', waiting: 'Waiting', failed: 'Failed', ms: 'ms',
  row: 'Row', nextPage: 'Next page', tapped: 'Tapped', tapRow: 'Tap Row', endTest: 'Swipe down End test',
  macron: 'Macron', kana: 'Kana', kanji: 'Kanji', marks: 'Marks', shapes: 'Shapes', digits: 'Digits',
  tap: 'Tap', double: 'Double tap', up: 'Swipe up', down: 'Swipe down', first: 'First', events: 'Events',
});

/** The text marks of the rail in dots mode, by row state. All three are in the font and 20 px wide. */
export const MARKS = Object.freeze({ passed: '\u25a0', next: '\u25c6', later: '\u25c7' });
