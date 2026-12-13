// The only file that imports the font metrics of the glasses. Tests pass their own measure.
import { getAdvW, getTextWidth } from '@evenrealities/pretext';

/** Pixels a text takes on the glasses, and whether the font has a glyph for a code point. */
export const measure = Object.freeze({
  width: (text) => getTextWidth(text),
  hasGlyph: (codePoint) => getAdvW(codePoint) > 0,
});
