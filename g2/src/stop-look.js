// The look the Stop page, the fixed pages and the Route state page share: two columns over one
// hairline. At the left the "when" (a time or a word in the display face, a picture), at the right
// the "what" (title, place, distance), and under the rule the facts. Pure builders of page parts.
// The grid comes from the header: marks hang in the gutter under the plane (x 4), the text of the
// left side starts under the page word (x 32), the right column at the axis (x 240). In dots mode
// (no picture on the page) the same blocks stand on one axis, x 4 and x 140.
import { ICON } from './words.js';
import { LINE, SLACK, COLOR, column, text, image } from './layout.js';
import { HERO, MARK_COLUMN, heroOps, marksOps } from './art-hero.js';

export const GRID = Object.freeze({ gutter: 4, edge: 32, axis: 240, right: 568, top: 38, rule: 119, facts: 146, lines: 4 });
export const DOTS_GRID = Object.freeze({ edge: 4, axis: 140 });
// The hairline. Set `on` to false and every page still holds, with a gap where the rule was.
// ponytail: 28 glyphs of the firmware font, 20 px each; whether the real glasses leave gaps
// between them is not known (the simulator joins them). One constant takes it away.
export const RULE = Object.freeze({ on: true, glyphs: 28 });

const HEIGHT = GRID.lines * LINE;
const axisOf = (drawn) => (drawn ? GRID.axis : DOTS_GRID.axis);
const padded = (lines, count) => column(Array.from({ length: count }, (unused, i) => lines[i] ?? ''));

/** The room of a line of the right column, in pixels. */
export const whatRoom = (drawn) => GRID.right - axisOf(drawn) - SLACK;
/** The room of a line of the facts in drawn mode, and of a value and a label in dots mode. */
export const FACT_ROOM = GRID.right - GRID.edge - SLACK;
export const VALUE_ROOM = GRID.right - DOTS_GRID.axis - SLACK;
export const LABEL_ROOM = DOTS_GRID.axis - DOTS_GRID.edge - 4 - SLACK;
/** The room of the line under the time. */
export const COUNT_ROOM = GRID.axis - 6 - GRID.edge - SLACK;

/**
 * The right column in drawn mode, three lines that stand on the live line (the distance, line 3):
 * a title of two lines over it; a title of one line with its place under it (the place is a box of
 * its own, dim, in the blank second line); or a title alone on line 2, so nothing gapes.
 * @returns {{ boxes: object[], line: 1|2 }} line: where the title starts (the kind mark stands there)
 */
export function whatStack(title, said, where, { withPlace = true } = {}) {
  const high = title.length === 2 || Boolean(said);
  const stack = title.length === 2 ? title : said ? [title[0], ''] : ['', title[0]];
  const frame = { x: GRID.axis, w: GRID.right - GRID.axis };
  return {
    line: high ? 1 : 2,
    boxes: [
      text(5, 'what', { ...frame, y: GRID.top, h: 3 * LINE }, padded([...stack, where], 3), { color: COLOR.bright }),
      ...(withPlace ? [text(8, 'place', { ...frame, y: GRID.top + LINE, h: LINE }, said || ' ', { color: COLOR.label })] : []),
    ],
  };
}

/** The two blocks of the top in dots mode: `when` of two lines, `what` of up to three from the top. */
export function topWords(when, what, { whenColor = COLOR.bright, fill = false } = {}) {
  const edge = DOTS_GRID.edge;
  return [
    text(4, 'when', { x: edge, y: GRID.top, w: DOTS_GRID.axis - edge - 4, h: 2 * LINE }, padded(when, 2), { color: whenColor }),
    text(5, 'what', { x: DOTS_GRID.axis, y: GRID.top, w: GRID.right - DOTS_GRID.axis, h: 3 * LINE }, fill ? padded(what, 3) : column(what.filter(Boolean).slice(0, 3)), { color: COLOR.bright }),
  ];
}

/** The line under the time: how far off the row is. */
export const countBox = (words) => text(4, 'count', { x: GRID.edge, y: GRID.top + 2 * LINE, w: GRID.axis - 6 - GRID.edge, h: LINE }, words || ' ', { color: COLOR.bright });

/** The hairline, drawn only over facts. */
export const ruleBox = (on) => text(6, 'rule', { x: GRID.gutter, y: GRID.rule, w: GRID.right - GRID.gutter + 4, h: LINE }, on && RULE.on ? ICON.rule.repeat(RULE.glyphs) : ' ', { color: COLOR.label });

/** The facts of drawn mode: four fitted lines in a box that takes the input, so it never scrolls. */
export const factsBox = (shown) => text(7, 'facts', { x: GRID.edge, y: GRID.facts, w: GRID.right - GRID.edge, h: HEIGHT }, padded(shown.map((line) => line.words), GRID.lines), { color: COLOR.bright, capture: true });

/**
 * Labelled rows in two columns of words, four lines; the values take the input.
 * @param {Array<{ label: string, words: string }>} rows
 * @param {number} edge  where the labels start: the text edge beside pictures, x 4 in dots mode
 */
export function tableBoxes(rows, edge) {
  return [
    text(3, 'labels', { x: edge, y: GRID.facts, w: DOTS_GRID.axis - edge - 4, h: HEIGHT }, padded(rows.map((row) => row.label), GRID.lines), { color: COLOR.label }),
    text(7, 'values', { x: DOTS_GRID.axis, y: GRID.facts, w: GRID.right - DOTS_GRID.axis, h: HEIGHT }, padded(rows.map((row) => row.words), GRID.lines), { color: COLOR.bright, capture: true }),
  ];
}

/** The hero picture; `wide` on a page with no title beside it. See heroOps for `given`. */
export const heroImage = (given, wide = false) => image(13, 'hero', { x: HERO.x, y: HERO.y, w: wide ? HERO.wide : HERO.w, h: HERO.h }, heroOps({ ...given, ...(wide ? { form: 'wide' } : {}) }));

/** The column of marks beside a page of facts. */
export const marksImage = (shown) => image(12, 'marks', { x: MARK_COLUMN.x, y: MARK_COLUMN.y, w: MARK_COLUMN.w, h: MARK_COLUMN.h }, marksOps(shown));
