// Fitting text to the glasses by pixels. Pure: the font metrics come in as
// measure = { width(text) -> px, hasGlyph(codePoint) -> boolean }, so tests need no font.
// The font is proportional, so nothing here pads with spaces, and nothing adds an ellipsis.
import { hudSafe, clipBytes } from '../../js/lib/hud-text.js';

// A cut may step back this many characters to end at a whole word.
const LOOK_BACK = 14;
const JOINERS = new Set(['a', 'an', 'and', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'the', 'to', 'with']);

/**
 * The start `cut` of `whole`, ended at a whole word when a space lies near its end, and without a
 * joining word left hanging (nothing may mark a cut, so a cut must not read as a slip of the pen).
 */
export function wordEnd(cut, whole) {
  if (cut === whole || !cut) return cut;
  const midWord = whole.startsWith(cut) && ![' ', undefined].includes(whole[cut.length]) && !cut.endsWith(' ');
  const space = cut.lastIndexOf(' ');
  let words = (midWord && space > 0 && space >= cut.length - LOOK_BACK ? cut.slice(0, space) : cut).trimEnd().split(' ');
  while (words.length > 1 && (JOINERS.has(words.at(-1).toLowerCase()) || words.at(-1) === '')) words = words.slice(0, -1);
  return words.join(' ').replace(/[,;:&]+$/, '').trimEnd();
}

/**
 * @param {{ width: (text: string) => number, hasGlyph: (codePoint: number) => boolean }} measure
 */
export function fitter(measure) {
  const width = (text) => measure.width(text);

  /** One drawable line: glyphs checked, white space collapsed. */
  const one = (text) => hudSafe(text, measure.hasGlyph).replace(/\s+/g, ' ').trim();

  /** The longest start of a line within `px`, cut at a space when that keeps more than half. */
  function fit(text, px) {
    if (width(text) <= px) return text;
    const chars = [...text];
    let low = 0;
    let high = chars.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (width(chars.slice(0, mid).join('')) <= px) low = mid;
      else high = mid - 1;
    }
    const cut = chars.slice(0, low).join('');
    if (chars[low] === ' ') return cut.trimEnd();
    const space = cut.lastIndexOf(' ');
    return (space * 2 > cut.length ? cut.slice(0, space) : cut).trimEnd();
  }

  /** A line broken into lines within `px`, at spaces where it can. Always at least one line. */
  function wrap(text, px) {
    const lines = [];
    let line = '';
    for (const word of text.split(' ')) {
      let rest = word;
      const joined = line ? `${line} ${rest}` : rest;
      if (width(joined) <= px) { line = joined; continue; }
      if (line) lines.push(line);
      // A word wider than the column is cut by glyphs.
      while (width(rest) > px) {
        const head = fit(rest, px) || [...rest][0];
        lines.push(head);
        rest = rest.slice(head.length);
      }
      line = rest;
    }
    return [...lines, line].filter((entry, i, all) => entry || all.length === 1);
  }

  /**
   * A native list item the firmware shows whole: within `px` and `bytes` (it writes three dots after
   * anything longer). `cut` is the part that gives way first, between `before` and `after`.
   */
  function item({ before = [], cut = '', after = [], px, bytes, join = '  ' }) {
    const whole = (middle) => [...before, middle, ...after].filter(Boolean).join(join);
    const fits = (line) => width(line) <= px && clipBytes(line, bytes) === line;
    const chars = [...cut];
    let keep = chars.length;
    while (keep > 0 && !fits(whole(chars.slice(0, keep).join('').trimEnd()))) keep -= 1;
    const line = whole(wordEnd(chars.slice(0, keep).join('').trimEnd(), cut));
    return fits(line) ? line : clipBytes(fit(line, px), bytes);
  }

  /** The longest start of a line within `px` that ends at a whole word (see wordEnd). */
  const words = (text, px) => wordEnd(fit(text, px), text);

  return { width, one, fit, wrap, item, words };
}
