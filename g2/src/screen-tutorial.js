// The slides of the tutorial, as the owner approved them (specs/004-g2-glasses/mockups/tutorial):
// a header of its own (Welcome, the slide number, the clock), one rounded box, in it a title and
// rows of a label and what it means, and the footer. The first slide has the logo for its title
// and the four gestures for its rows, each by the mark the footers use. Pure; no trip data.
// The words say what the plugin does, so they change with it (tutorial.js says when it plays).
import { HUD_WORDS as H } from '../../js/lib/hud-rows.js';
import { fitter } from './text-fit.js';
import { WORDS, ICON } from './words.js';
import { brandOps } from './art-menu.js';
import { COLOR, LINE, RANK, SLACK, FOOT, column, text, image, page, foot, isDrawn } from './layout.js';
import { SLIDE_COUNT } from './tutorial.js';

const AT = Object.freeze({
  head: { x: 4, y: 0, w: 200, h: LINE }, count: { x: 262, y: 0, w: 80, h: LINE }, clock: { x: 512, y: 0, w: 60, h: LINE },
  box: { x: 4, y: 34, w: 568, h: 218, border: 1, borderColor: 8, radius: 10 },
  brand: { x: 24, y: 52, w: 230, h: 56 }, title: { x: 24, y: 58, w: 520, h: LINE },
  keys: { x: 24, w: 146 }, values: { x: 170, w: 390 }, first: 130, rows: 96,
});

const SLIDES = Object.freeze([
  { title: WORDS.app, rows: [[ICON.swipe, 'Swipe to move'], [ICON.tap, 'Press to open'], [ICON.double, 'Double press to go back'], [ICON.hold, 'Long press for Menu']] },
  { title: H.today, rows: [[H.stops, 'The day in order, with times'], [H.next, 'Countdown to the next stop'], ['Weather', 'Typical range of the day'], ['Bookings', 'Booked times on each stop']] },
  { title: H.gettingThere, rows: [[WORDS.options, 'Bus, train, taxi or walk, as planned'], ['Pick', 'One press on the way you take'], ['Start', 'Where a ride is boarded, how far'], ['Walk', 'Arrows, map and distance left'], ['Transit', 'From here by bus or train, step by step']] },
  { title: WORDS.menu, rows: [[H.home, 'Back to today'], [H.allDays, 'Any day of the trip'], [H.trips, 'Your other trips'], [WORDS.tutorial, 'These pages again'], ['Phone', 'Location and Directions switches']] },
]);

/**
 * One slide of the tutorial.
 * @param {number} slide  0 to 3
 * @param {{ clock?: string }} model  any HudModel: the clock alone is read
 * @param {object} measure
 * @param {{ rail: 'drawn'|'dots', face?: boolean }} look
 * @param {boolean} [exits]  the slides play by themselves at a launch: the double tap asks to exit, not Skip
 */
export function tutorialScreen(slide, model, measure, look, exits = false) {
  const t = fitter(measure);
  const at = Math.min(Math.max(slide, 0), SLIDE_COUNT - 1);
  const { title, rows } = SLIDES[at];
  // The first slide has the logo where the others have their title (the word Trippy without pictures).
  const logo = at === 0 && isDrawn(look);
  const y = at === 0 ? AT.first : AT.rows;
  const h = rows.length * LINE;
  const last = at === SLIDE_COUNT - 1;
  const containers = [
    text(1, 'head', AT.head, 'Welcome', { color: COLOR.bright, capture: true }),
    text(2, 'clock', AT.clock, t.one(model.clock ?? ''), { color: COLOR.bright }),
    text(7, 'count', AT.count, `${at + 1} ${WORDS.of} ${SLIDE_COUNT}`, { color: COLOR.label }),
    text(6, 'box', { x: AT.box.x, y: AT.box.y, w: AT.box.w, h: AT.box.h }, ' ', { color: COLOR.label, border: AT.box.border, borderColor: AT.box.borderColor, radius: AT.box.radius }),
    ...(logo ? [] : [text(3, 'title', AT.title, title, { color: COLOR.bright })]),
    text(4, 'keys', { ...AT.keys, y, h }, column(rows.map(([key]) => key)), { color: COLOR.label }),
    text(5, 'vals', { ...AT.values, y, h }, column(rows.map(([, value]) => t.fit(value, AT.values.w - SLACK))), { color: COLOR.bright }),
    { ...foot(t, last ? [[WORDS.tapStart, RANK.keep]] : [[WORDS.tapNext, RANK.keep], [exits ? WORDS.exit : WORDS.skip, RANK.keep]]), x: FOOT.x },
  ];
  return page('tutorial', containers, logo ? [image(13, 'brand', AT.brand, brandOps({ face: look?.face === true, line: '', pips: null }))] : []);
}
