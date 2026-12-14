// The two pictures of a page in the Stop look: the hero (the large time or word of the page, with
// the kind mark of the row or a grid of the brand) and the column of marks beside the facts.
// Pure: drawing ops for canvas.js, as art.js. The large words of every page are drawn here, so
// the plugin has one display face: the bundled one (face.js) once it has loaded, and until then,
// or for a word it has no letters for, the bold narrow face in the same place and size. The font
// is named in the ops, so a picture painted in the fallback is never taken for the real one
// (images.js keeps pictures by their ops).
import { iconOps } from './art-icons.js';
import { BRAND_GRIDS } from './art-brand-grids.js';

const BRIGHT = 255;
const LOW = 90;

/** One dark pixel: what a picture holds when it has nothing to show (a picture needs an op). */
export const BLANK = Object.freeze({ op: 'rect', x: 0, y: 0, w: 1, h: 1, fill: 0 });

// The hero stands at the left under the header. Its words start under the page word of the
// header (x 32 on the page, less the side bearing of the first letter) and stand on the firmware
// line beside them: the baseline is page y 87, so a flat letter ends on row 86 as the second text
// line does, and a time is as high as two lines, from the capital top of the first (row 44). The
// picture reaches 8 rows under the baseline, which holds the tail of a g at 34 px; its last three
// rows lie over the blank top of the line under it. `kind` is where the mark of the row stands,
// before the title, on its first line.
export const HERO = Object.freeze({ x: 2, y: 37, w: 234, h: 58, wide: 288, textX: 28, base: 50, kindX: 212, kindY: Object.freeze([4, 31]), leadX: 2, leadY: 27 });
// A word beside a title stops 18 px before the kind mark: the widest ones step down a size.
const FORMS = Object.freeze({ time: { size: 60, fit: 176 }, word: { size: 34, fit: 168 }, wide: { size: 34, fit: 252 } });
// How far the display face reaches from its baseline, in ems (Google Sans Flex 5.000 Regular):
// digits and tall letters rise 0.733, the g falls 0.232, a digit 0.017.
const REACH = Object.freeze({ rise: 0.733, fall: 0.233, digitFall: 0.017 });
const DIGITS = /^[\d: ]*$/;

// The column of marks: under the plane of the header, one text line a mark.
export const MARK_COLUMN = Object.freeze({ x: 2, y: 146, w: 24, h: 108, pitch: 27, left: 2, top: 3 });

// The grids of the brand that serve as marks, by their size: a 24 px grid stands 2 px out on
// each side of the 20 px box of a mark.
const GRID_SIZE = Object.freeze({ one: 24, two: 24, glasses: 24, suitcase: 24, sync: 20, syncBroken: 20 });
const MARK_BOX = 20;

// The bundled file holds the letters, digits and signs of plain English alone.
const IN_FACE = /^[\x20-\x7e]+$/;

/** A mark with its 20 px box at x, y: a mark of art-icons.js, or a grid of the brand. */
export function markOps(name, x, y, fill = BRIGHT) {
  if (!GRID_SIZE[name]) return iconOps(name, x, y, fill);
  const out = (GRID_SIZE[name] - MARK_BOX) / 2;
  return [{ op: 'bits', x: x - out, y: y - out, rows: BRAND_GRIDS[name], fill }];
}

/**
 * The ops of a hero picture.
 * @param {object} given
 * @param {string} given.text     the time or the word
 * @param {'time'|'word'|'wide'} [given.form]  a time (60 px), a word beside a title (34 px), or a
 *   word on a page with no title beside it (34 px, wider)
 * @param {string} [given.mark]   the kind mark of the row, drawn before the title
 * @param {1|2} [given.line]      the text line the title starts on
 * @param {string} [given.lead]   a mark in the gutter before the words (a fixed page)
 * @param {boolean} [given.dim]   the row has passed: the words are grey
 * @param {boolean} [given.face]  the display face has loaded
 */
export function heroOps({ text = '', form = 'word', mark = '', line = 2, lead = '', dim = false, face = false } = {}) {
  const words = String(text ?? '').trim();
  const fill = dim ? LOW : BRIGHT;
  const font = face === true && IN_FACE.test(words) ? { font: 'display' } : { font: 'narrow', bold: true };
  const ops = [
    ...(mark ? markOps(mark, HERO.kindX, HERO.kindY[line === 1 ? 0 : 1]) : []),
    ...(lead ? markOps(lead, HERO.leadX, HERO.leadY) : []),
    ...(words ? [{ op: 'text', ...font, text: words, x: HERO.textX, y: HERO.base, anchor: 'ls', ...(FORMS[form] ?? FORMS.word), fill }] : []),
  ];
  return words ? ops : [BLANK];
}

/**
 * The marks of a page of facts, line by line.
 * @param {Array<{ mark: string, head: boolean }>} lines  from pagesOf (stop-rows.js)
 */
export function marksOps(lines) {
  const ops = lines.flatMap((line, i) => (line.head && line.mark ? markOps(line.mark, MARK_COLUMN.left, i * MARK_COLUMN.pitch + MARK_COLUMN.top) : []));
  return ops.length ? ops : [BLANK];
}

/** The box the words of a text op may take: as wide as its fit, as high as the face reaches. */
export function textReach(op) {
  const fall = DIGITS.test(op.text) ? REACH.digitFall : REACH.fall;
  return { x0: op.x, x1: op.x + (op.fit ?? 0), y0: op.y - op.size * REACH.rise, y1: op.y + op.size * fall };
}

/** The box some ops take, words counted by textReach (the painter fits them to their width). For tests. */
export function opsBox(ops) {
  const boxes = ops.map((op) => {
    if (op.op === 'text') return textReach(op);
    if (op.xy) {
      const xs = op.xy.filter((unused, i) => i % 2 === 0);
      const ys = op.xy.filter((unused, i) => i % 2 === 1);
      return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    }
    if (op.rows) return { x0: op.x, y0: op.y, x1: op.x + Math.max(...op.rows.map((row) => row.length)), y1: op.y + op.rows.length };
    return { x0: op.x, y0: op.y, x1: op.x + op.w, y1: op.y + op.h };
  });
  return {
    x0: Math.min(...boxes.map((box) => box.x0)), y0: Math.min(...boxes.map((box) => box.y0)),
    x1: Math.max(...boxes.map((box) => box.x1)), y1: Math.max(...boxes.map((box) => box.y1)),
  };
}
