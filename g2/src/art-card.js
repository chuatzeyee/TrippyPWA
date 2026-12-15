// The marks of the Menu's facts: one 20 by 20 mark for each fact, in one column picture beside the
// values, where the words Trip, Day, Typical, Next and Ahead would stand. Pure: drawing ops for
// canvas.js, as art.js.
//   Trip     a suitcase          Day    the calendar of the rail (bookby)
//   Typical  a thermometer       Next   the pin of the rail (place), as on the Dashboard card
//   Ahead    two stops to come on a piece of the rail
// A value that goes on from the line above (the name of the next stop) has no label and no mark.
import { HUD_WORDS as H } from '../../js/lib/hud-rows.js';
import { iconOps } from './art-icons.js';

const BRIGHT = 255;

// A mark stands 3 px under the top of its text line and 2 px in, as a mark of a Stop page does
// (art-hero.js MARK_COLUMN). Five lines is the most: a picture is at most 144 px high.
export const CARD_ICONS = Object.freeze({ w: 24, left: 2, pitch: 27, top: 3, lines: 5 });

// ponytail: the mark is found by the word of the label, since the summary of the model is pairs
// of words (hud-days.js summaryOf); give the pairs a key when a label may be worded two ways.
const MARKS = Object.freeze({ [H.trip]: 'trip', [H.day]: 'bookby', [H.typical]: 'typical', [H.next]: 'place', [H.ahead]: 'ahead' });

/**
 * The mark of a card label: '' for no label (a line that goes on from the one above), and the
 * plain dot ('fact') for a label with no mark of its own, so the card never falls back to a word.
 */
export function cardMark(label) {
  if (typeof label !== 'string' || !label.trim()) return '';
  return MARKS[label] ?? 'fact';
}

/**
 * The column of marks, 24 px wide: the mark of each label at its line, from the top of the first.
 * @param {string[]} labels  the labels of the facts, line by line
 */
export function cardIconOps(labels) {
  return labels.slice(0, CARD_ICONS.lines).flatMap((label, i) => {
    const mark = cardMark(label);
    return mark ? iconOps(mark, CARD_ICONS.left, i * CARD_ICONS.pitch + CARD_ICONS.top, BRIGHT) : [];
  });
}
