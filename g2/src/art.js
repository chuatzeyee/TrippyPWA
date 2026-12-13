// What the plugin draws as pictures: the rail of the day and the large time or words of the detail
// and fixed screens (the logo and the status picture of the header are in art-brand.js). Pure: each
// function returns plain drawing ops, and canvas.js paints them at run time. The ops are data so an unchanged picture has the same
// text and is never sent twice (images.js).
//   { op: 'rect', x, y, w, h, fill?, outline?, width?, radius? }   the box covers x to x + w - 1
//   { op: 'ellipse', x, y, w, h, fill?, outline?, width? }
//   { op: 'line', xy: [x0, y0, x1, y1], fill, width }
//   { op: 'poly', xy: [x0, y0, x1, y1, x2, y2], fill }
//   { op: 'text', x, y, text, size, bold, font: 'narrow', fill, anchor: 'lm', fit? }
//   { op: 'bits', x, y, rows, fill }   a pixel grid, one pixel for every '#'
// Greys are 0 to 255; `fit` is the widest a text may be drawn (the painter lowers the size).
import { iconOps } from './art-icons.js';

const BRIGHT = 255;
const MID = 150;
const LOW = 90;

export const RAIL = Object.freeze({ x: 62, y: 30, w: 48, h: 222, half: 111, centre: 12, iconX: 26, pitch: 27, middle: 13, gap: 6 });
const MORE_TAIL = 20;

function nodeOps(y, state) {
  const x = RAIL.centre;
  if (state === 'passed') return [{ op: 'ellipse', x: x - 4, y: y - 4, w: 9, h: 9, fill: MID }];
  if (state === 'next') {
    return [
      { op: 'ellipse', x: x - 10, y: y - 10, w: 21, h: 21, outline: BRIGHT, width: 2 },
      { op: 'ellipse', x: x - 5, y: y - 5, w: 11, h: 11, fill: BRIGHT },
    ];
  }
  return [{ op: 'ellipse', x: x - 6, y: y - 6, w: 13, h: 13, fill: 0, outline: BRIGHT, width: 2 }];
}

/**
 * The rail column, 48 by 222: a line through the nodes, a node and a category mark for each row.
 * @param {Array<{ y: number, state: 'passed'|'next'|'later', mark: string }>} nodes  y is the
 *   middle of the row's text line, from the top of the column
 * @param {{ more?: boolean }} [given]  more: the day goes on with another page, drawn as a few dots
 */
export function railOps(nodes, { more = false } = {}) {
  const x = RAIL.centre;
  const links = nodes.slice(1).map((node, i) => ({
    op: 'line', xy: [x, nodes[i].y, x, node.y], width: 2,
    fill: node.state === 'passed' || nodes[i].state === 'passed' ? LOW : MID,
  }));
  const last = nodes.at(-1);
  const dots = [];
  // A short tail of dots under the last node (a page with few rows does not get a long dotted line).
  if (more && last) for (let y = last.y + 9; y < Math.min(RAIL.h, last.y + 9 + MORE_TAIL); y += 5) dots.push({ op: 'rect', x: x - 1, y, w: 2, h: 3, fill: MID });
  const marks = nodes.flatMap((node) => [
    ...nodeOps(node.y, node.state),
    ...iconOps(node.mark, RAIL.iconX, node.y - 10, node.state === 'passed' ? MID : BRIGHT),
  ]);
  return [...links, ...dots, ...marks];
}

const span = (op) => {
  if (op.xy) {
    const ys = op.xy.filter((unused, i) => i % 2 === 1);
    const pad = op.width ?? 1;
    return [Math.min(...ys) - pad, Math.max(...ys) + pad];
  }
  return [op.y, op.y + (op.h ?? 0)];
};
const moved = (op, dy) => (op.xy ? { ...op, xy: op.xy.map((value, i) => (i % 2 ? value - dy : value)) } : { ...op, y: op.y - dy });

/** The ops that touch the band from `top` for `height` pixels, moved so the band starts at 0. */
export function band(ops, top, height) {
  return ops.filter((op) => { const [from, to] = span(op); return to >= top && from < top + height; }).map((op) => moved(op, top));
}

/** Large bold words or digits, left aligned and centred in the height, shrunk to the width. */
export function bigOps(words, { w, h, size = 54 }) {
  return [{ op: 'text', x: 0, y: Math.round(h / 2) - 1, text: words, size, bold: true, font: 'narrow', fill: BRIGHT, anchor: 'lm', fit: w - 2 }];
}
