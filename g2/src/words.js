// Every fixed word of the plugin's own chrome on the glasses. Row words, state words and menu
// labels come from the model (HUD_WORDS in js/lib/hud-rows.js); these are the hints, the footer
// and the Display test. Labelled facts only: no sentence, and nothing here is trip data.
// A footer reads gesture first: the swipe hint, the tap hint, the double tap hint, then facts, with
// a bar between each. A hint is an icon, one space and one word: one dot is one tap, two dots that
// touch are a double tap (the owner's own idea, and the one place the house rule against dot glyphs
// gives way), the pair of triangles, one up and one down, is a swipe (as heavy as the dots; the thin
// arrow pair of the font read as a speck beside them). The words Swipe, Tap and Double tap are not written.
// A long press is one heavy bar (the font has no long dot: U+25AC and its like are not in it, and
// the heavy line of the box set reads as a dot held down beside the one dot and the two). It is
// hinted on day pages alone, where it opens the Menu; on Home it stands where Exit stood (the
// double tap there still asks to exit, and is no longer advertised).
// The double tap has three words with one meaning each: Exit (only where the header says Home),
// Home (from any other day page) and Back (closes a menu, list or stop to the day page under it).
// Sync is said by the mark beside the clock, not by words: a picture in drawn mode, one of two
// glyphs in text mode. The one sync word left is Syncing, on a fixed screen after a tap.
import { HUD_WORDS } from '../../js/lib/hud-rows.js';

/**
 * The glyphs of the chrome, all in the firmware font (proven with its metrics; the Display test
 * shows them on the real glasses). No plane and no sync glyph exists there, so the logo and the
 * sync mark are pictures, and in text mode the word Trippy and these two marks stand in: a double
 * arrow, and a cross as wide as it after a read that failed.
 */
export const ICON = Object.freeze({
  tap: '\u25cf', double: '\u25cf\u25cf', swipe: '\u25b2\u25bc', bar: '\u2502', focus: '\u25b6', sync: '\u21d4', syncBroken: '\u2573',
  // One piece of a hairline: a row of them is the rule between the top of a Stop page and its facts.
  rule: '\u2500', hold: '\u2501',
});
/** What stands between two parts of a footer. */
export const SEP = ` ${ICON.bar} `;
const swipe = (word) => `${ICON.swipe} ${word}`;
const tap = (word) => `${ICON.tap} ${word}`;
const double = (word) => `${ICON.double} ${word}`;
const hold = (word) => `${ICON.hold} ${word}`;

export const WORDS = Object.freeze({
  app: 'Trippy', none: 'None', stop: 'Stop', stops: 'Stops', days: 'Days', trips: 'Trips', menu: 'Menu', select: 'Select',
  page: 'Page', of: 'of',
  swipeDays: swipe('Days'), swipeStops: swipe('Stops'), swipeMove: swipe('Move'),
  firstDay: 'First day', lastDay: 'Last day', oneDay: 'One day', firstStop: 'First stop', lastStop: 'Last stop', oneStop: 'One stop', menuBelow: 'Menu below',
  tapMenu: tap('Menu'), tapSelect: tap('Select'), tapOpen: tap('Open'), tapNext: tap('Next'), tapRetry: tap('Retry'), tapSync: tap('Sync'),
  // The walking route (screen-route.js): its page words and labels are the model's (ROUTE_WORDS in js/lib/hud-route.js).
  tapRoute: tap('Route'), tapFind: tap('Find'), tapAsk: tap('Ask'), swipeSteps: swipe('Steps'),
  back: double('Back'), exit: double('Exit'), toHome: double(HUD_WORDS.home),
  holdMenu: hold('Menu'),
  syncing: 'Syncing',
  // The demo trip, offered on the Not linked page: its fact row and the press that links it (link.js).
  demoTrip: 'Demo trip', tapDemo: tap('Demo'),
  // The planned ways to a stop (screen-options.js): the list, one way, and why it has no route.
  options: 'Options', option: 'Option', tapOptions: tap('Options'), routeLabel: 'Route', switchLabel: 'Switch',
  locationOff: 'Location off', directionsOff: 'Directions off', noBoarding: 'No boarding point', noPlace: 'No place', pickUp: 'Pick up',
  switchLocation: 'Phone, this app, Location', switchDirections: 'Phone, this app, Directions',
  // The Start page (screen-start.js): what the tap on a way sends. Its other words are the model's (START_WORDS in js/lib/hud-start.js).
  sendsPosition: 'Sends position', sendsLast: 'Sends last position',
  // A page with no reading while the phone page is out of sight (1.1.9): the host gives a position only to a page in front. One labelled fact.
  phone: 'Phone', openEven: 'Open Even app',
  // The journey by public transport (screen-transit.js): its page words and labels are the model's (TRANSIT_WORDS in js/lib/hud-transit.js).
  tapTransit: tap('Transit'), tapStep: tap('Step'), tapJourney: tap('Journey'), swipePages: swipe('Pages'),
  // The rides of a theme park (screen-rides.js): its other words are the model's (PARK_WORDS in js/lib/hud-park.js).
  tapRides: tap('Rides'),
  // The tutorial (screen-tutorial.js) and its Menu item.
  tutorial: 'Tutorial', tapStart: tap('Start'), skip: double('Skip'),
});

/** The words of the Display test (invented content, never a trip). */
export const PROBE_WORDS = Object.freeze({
  title: 'Display test', test: 'Test', brightness: 'Brightness', glyphs: 'Glyphs', rail: 'Rail', list: 'List', taps: 'Taps',
  level: 'Level', border: 'Border', image: 'Image', images: 'Images', waiting: 'Waiting', failed: 'Failed', ms: 'ms',
  row: 'Row', nextPage: 'Next page', tapped: 'Tapped', tapRow: tap('Row'), endTest: swipe('End test'), icons: 'Icons',
  macron: 'Macron', kana: 'Kana', kanji: 'Kanji', marks: 'Marks', shapes: 'Shapes', digits: 'Digits',
  tap: 'Tap', double: 'Double tap', up: 'Swipe up', down: 'Swipe down', hold: 'Long press', release: 'Release', first: 'First', events: 'Events',
  // The Location page: how the reading of the phone's position stands. Never the position itself.
  location: 'Location', on: 'On', off: 'Off', fix: 'Fix', yes: 'Yes', firstFix: 'First fix', accuracy: 'Accuracy', heading: 'Heading',
  age: 'Age', seconds: 's', metres: 'm',
});

/** The text marks of the rail in dots mode, by row state. All three are in the font and 20 px wide. */
export const MARKS = Object.freeze({ passed: '\u25a0', next: '\u25c6', later: '\u25c7' });
