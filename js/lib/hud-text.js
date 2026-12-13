// Text for the glasses (Even Realities G2): what the firmware can draw and how much of it fits.
// Pure: no DOM, no clock, no storage. The font is one proportional face with no glyph for many
// scripts, and every limit of the display is counted in UTF-8 bytes, not characters.
import { plainDashes } from './plain-text.js';

/** Limits measured in the simulator (0.9.5): bytes for a text container, a list item and an upgrade. */
export const HUD_LIMITS = Object.freeze({
  textBytes: 999, upgradeBytes: 2000, listItems: 20, listItemBytes: 63, nameChars: 16,
  bodyLines: 8, lineHeight: 27, width: 576, height: 288,
});

// ponytail: a frozen copy of what the font covers (pretext 0.1.4 metrics), by range. The plugin
// passes the real glyph test; this one is for tests and for callers without the font metrics.
const RANGES = [[0x20, 0x7e], [0xa0, 0x17f], [0x3041, 0x30ff], [0x4e00, 0x9fff], [0xff01, 0xff5e]];
const HOLES = new Set([0xa8, 0xaf, 0xb4, 0xb5, 0xb8, 0x108, 0x109, 0x16c, 0x16d, 0x17f]);
const SINGLES = new Set([0x2018, 0x2019, 0x201c, 0x201d, 0x20ac]);

/** Whether the glasses font is taken to have a glyph for a code point. */
export function defaultHasGlyph(cp) {
  return SINGLES.has(cp) || (!HOLES.has(cp) && RANGES.some(([from, to]) => cp >= from && cp <= to));
}

const ARROWS = /[ \t]*[\u2192\u2794\u279c\u27a1\u27f6\u21d2\u21e8][ \t]*/g;
const ELLIPSIS = /\u2026/g;
// Every control character but the line feed; a carriage return next to a line feed goes with it.
const CONTROLS = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g;

function drawable(hasGlyph, cp) {
  try {
    return Boolean(hasGlyph(cp));
  } catch {
    return false;
  }
}

/**
 * A text the glasses can draw: the copy rule applied (plainDashes), an arrow read as "to", no
 * ellipsis, control characters as spaces, and "?" for every code point the font has no glyph for.
 * Line feeds are kept. Never throws.
 * @param {unknown} text
 * @param {(codePoint: number) => boolean} [hasGlyph]
 * @returns {string}
 */
export function hudSafe(text, hasGlyph = defaultHasGlyph) {
  const test = typeof hasGlyph === 'function' ? hasGlyph : defaultHasGlyph;
  let clean;
  try {
    clean = plainDashes(text).replace(ARROWS, ' to ').replace(ELLIPSIS, '').replace(/\r\n?/g, '\n').replace(CONTROLS, ' ').normalize('NFC');
  } catch {
    return '';
  }
  let out = '';
  for (const char of clean) out += char === '\n' || drawable(test, char.codePointAt(0)) ? char : '?';
  return out;
}

const encoder = new TextEncoder();

/** UTF-8 bytes of a text. */
export function byteLength(text) {
  return encoder.encode(String(text ?? '')).length;
}

const bytesOf = (cp) => (cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4);

/**
 * The longest start of a text within `maxBytes`. A code point is never split; a cut inside a word
 * goes back to the last space when that keeps more than half of the room. Nothing is added.
 * @param {unknown} text
 * @param {number} maxBytes
 * @returns {string}
 */
export function clipBytes(text, maxBytes) {
  const whole = String(text ?? '');
  if (!(maxBytes > 0)) return '';
  if (byteLength(whole) <= maxBytes) return whole;
  let used = 0;
  let end = 0;
  for (const char of whole) {
    const size = bytesOf(char.codePointAt(0));
    if (used + size > maxBytes) break;
    used += size;
    end += char.length;
  }
  const cut = whole.slice(0, end);
  if (/\s/.test(whole[end] ?? '')) return cut.trimEnd();
  const space = cut.lastIndexOf(' ');
  const back = space > 0 ? cut.slice(0, space).trimEnd() : '';
  return byteLength(back) * 2 > maxBytes ? back : cut.trimEnd();
}

/** 'HH:MM' on the 24-hour clock for minutes after midnight; '' for anything else. */
export function clock(minutes) {
  if (!Number.isInteger(minutes) || minutes < 0 || minutes >= 1440) return '';
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
