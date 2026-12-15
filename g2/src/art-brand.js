// The brand pictures of the header: the Trippy plane beside the page word, and the status picture
// beside the clock (the day pips, then the sync mark; the broken mark after a read that failed).
// Pure: plain drawing ops for canvas.js, as in art.js. A grid is painted by the op
//   { op: 'bits', x, y, rows, fill }   one pixel for every '#' of rows, the first row at y
import { BRAND_GRIDS } from './art-brand-grids.js';

export { BRAND_GRIDS };

const BRIGHT = 255;
const MID = 150;
const LOW = 90;

export const LOGO = Object.freeze({ w: 24, h: 24 });
// One picture: the pips, a gap, the sync mark. Without pips it is the sync mark alone.
export const STATUS = Object.freeze({ h: 20, sync: 20, gap: 6 });
// The pips narrow with the length of the trip, so the day number beside them keeps its room.
const PIP_FORMS = Object.freeze([{ upTo: 7, w: 12, gap: 4 }, { upTo: 9, w: 8, gap: 4 }, { upTo: 14, w: 4, gap: 3 }]);
const THIN = 4;

const pipForm = (count) => (count > 0 ? PIP_FORMS.find((form) => count <= form.upTo) ?? null : null);

/** Pixels the pips of a trip take; 0 for a trip too long for pips. */
export function pipsWidth(count) {
  const form = pipForm(count);
  return form ? count * (form.w + form.gap) + 2 : 0;
}

/** Pixels the status picture takes: the pips and their gap (when the trip has pips), then the sync mark. */
export function statusWidth(pips) {
  const w = pips ? pipsWidth(pips.count) : 0;
  return (w ? w + STATUS.gap : 0) + STATUS.sync;
}

// One mark a day. The day on screen is a filled block, today an outlined one, days before today a
// low filled bar, the others an outlined bar. `at` is where the first block starts (the header
// keeps 1 px before it and 2 px over it; the Menu draws the same pips in its brand picture).
const PIPS_AT = Object.freeze({ x: 1, y: 2 });
const BAR_DOWN = 4;
export function pipsOps({ count, shown, today }, at = PIPS_AT) {
  const form = pipForm(count);
  if (!form) return [];
  const { w } = form;
  const bar = at.y + BAR_DOWN;
  return Array.from({ length: count }, (unused, i) => {
    const x = at.x + i * (w + form.gap);
    if (i === shown) return { op: 'rect', x, y: at.y, w, h: 16, fill: BRIGHT };
    if (i === today) return { op: 'rect', x, y: at.y, w, h: 16, outline: BRIGHT, width: w > THIN ? 2 : 1 };
    return today >= 0 && i < today ? { op: 'rect', x, y: bar, w, h: 8, fill: LOW } : { op: 'rect', x, y: bar, w, h: 8, outline: MID, width: 1 };
  });
}

/** The plane mark, 24 by 24. */
export const logoOps = () => [{ op: 'bits', x: 0, y: 0, rows: BRAND_GRIDS.plane24, fill: BRIGHT }];

/**
 * The status picture, statusWidth(pips) by 20.
 * @param {{ pips?: { count: number, shown: number, today: number }|null, failed?: boolean }} given
 *   pips as the model gives them (null for none); failed: the last read of the feed failed
 */
export function statusOps({ pips = null, failed = false } = {}) {
  const x = statusWidth(pips) - STATUS.sync;
  return [...(pips ? pipsOps(pips) : []), { op: 'bits', x, y: 0, rows: failed ? BRAND_GRIDS.syncBroken : BRAND_GRIDS.sync, fill: BRIGHT }];
}
