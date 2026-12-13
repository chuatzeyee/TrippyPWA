// Fitting text to the glasses by pixels. Pure: the font metrics come in as
// measure = { width(text) -> px, hasGlyph(codePoint) -> boolean }, so tests need no font.
// The font is proportional, so nothing here pads with spaces, and nothing adds an ellipsis.
import { hudSafe } from '../../js/lib/hud-text.js';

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

  return { width, one, fit, wrap };
}
