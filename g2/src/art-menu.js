// The brand picture of the Menu, at the left of the page: the Trippy plane and the wordmark of the
// Dashboard card (the lockup grid of art-brand-grids.js, plain block letters) at twice its size,
// a clear gap, then one line in the display face ("Day 4 of 6") and the day pips of the header
// close under it. Plain letters on black: no outline and no box. Pure: drawing ops for canvas.js.
// The line is the model's own words in plain English, so the bundled face (U+0020 to U+007E,
// face.js) always holds it; until it has loaded it is drawn bold in the narrow face, in the same
// place and size. Nothing of the minute is in this picture: it changes with the day alone.
import { BRAND_GRIDS } from './art-brand-grids.js';
import { pipsOps } from './art-brand.js';

const BRIGHT = 255;
const TWICE = 2;

// The frame on the page, and where its parts stand inside it. The lockup is 100 by 24, so 200 by
// 48 here; the line has its baseline 34 px under the wordmark and the pips stand 10 px under that.
export const BRAND = Object.freeze({
  x: 4, y: 34, w: 230, h: 112,
  lockup: { x: 0, y: 0 },
  line: { x: 0, base: 82, size: 18, fit: 226 },
  pips: { x: 0, y: 92 },
});

// Every pixel of a grid as a block of two by two: the grid stays crisp, never smoothed.
const twice = (rows) => rows.flatMap((row) => {
  const wide = [...row].map((cell) => cell.repeat(TWICE)).join('');
  return Array.from({ length: TWICE }, () => wide);
});
const LOCKUP = Object.freeze(twice(BRAND_GRIDS.lockup));

/**
 * The ops of the brand picture.
 * @param {{ face?: boolean, line?: string, pips?: { count: number, shown: number, today: number }|null }} given
 *   face: the display face has loaded; line: the words under the wordmark ('' for none);
 *   pips: as the model gives them (null for none)
 * @returns {object[]}
 */
export function brandOps({ face = false, line = '', pips = null } = {}) {
  const font = face === true ? { font: 'display' } : { font: 'narrow', bold: true };
  const at = BRAND.line;
  return [
    { op: 'bits', x: BRAND.lockup.x, y: BRAND.lockup.y, rows: [...LOCKUP], fill: BRIGHT },
    ...(line ? [{ op: 'text', ...font, text: line, x: at.x, y: at.base, anchor: 'ls', size: at.size, fit: at.fit, fill: BRIGHT }] : []),
    ...(pips ? pipsOps(pips, BRAND.pips) : []),
  ];
}
