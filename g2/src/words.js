// Every fixed word of the plugin's own chrome on the glasses. Row words, state words and menu
// labels come from the model (HUD_WORDS in js/lib/hud-rows.js); these are the hints, the footer
// and the Display test. Labelled facts only: no sentence, and nothing here is trip data.
// A footer reads gesture first: the swipe word, the tap hint, the double tap hint, then facts.
// The double tap has three words with one meaning each: Exit (only where the header says Home),
// Home (from any other day page) and Back (closes a menu, list or stop to the day page under it).
import { HUD_WORDS } from '../../js/lib/hud-rows.js';

export const WORDS = Object.freeze({
  app: 'Trippy', none: 'None', stop: 'Stop', stops: 'Stops', days: 'Days', trips: 'Trips', menu: 'Menu',
  ahead: 'Ahead', earlier: 'Earlier', page: 'Page', of: 'of',
  swipeDays: 'Swipe Days', swipeStops: 'Swipe Stops', swipeMove: 'Swipe Move',
  firstDay: 'First day', lastDay: 'Last day', oneDay: 'One day', firstStop: 'First stop', lastStop: 'Last stop', oneStop: 'One stop',
  tapMenu: 'Tap Menu', tapOpen: 'Tap Open', tapNext: 'Tap Next', tapRetry: 'Tap Retry', tapSync: 'Tap Sync',
  back: 'Double tap Back', exit: 'Double tap Exit', toHome: `Double tap ${HUD_WORDS.home}`,
  synced: 'Synced', syncing: 'Syncing', syncFailed: 'Sync failed',
});

/** The words of the Display test (invented content, never a trip). */
export const PROBE_WORDS = Object.freeze({
  title: 'Display test', test: 'Test', brightness: 'Brightness', glyphs: 'Glyphs', rail: 'Rail', list: 'List', taps: 'Taps',
  level: 'Level', border: 'Border', image: 'Image', images: 'Images', waiting: 'Waiting', failed: 'Failed', ms: 'ms',
  row: 'Row', nextPage: 'Next page', tapped: 'Tapped', tapRow: 'Tap Row', endTest: 'Swipe down End test',
  macron: 'Macron', kana: 'Kana', kanji: 'Kanji', marks: 'Marks', shapes: 'Shapes', digits: 'Digits',
  tap: 'Tap', double: 'Double tap', up: 'Swipe up', down: 'Swipe down', first: 'First', events: 'Events',
});

/** The text marks of the rail in dots mode, by row state. All three are in the font and 20 px wide. */
export const MARKS = Object.freeze({ passed: '\u25a0', next: '\u25c6', later: '\u25c7' });
