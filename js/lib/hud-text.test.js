import { describe, it, expect } from 'vitest';
import { hudSafe, byteLength, clipBytes, clock, defaultHasGlyph, HUD_LIMITS } from './hud-text.js';

const MACRON_O = '\u014d';
const KANJI = '\u672d\u5e4c';                 // two kanji, three bytes each
const KANA = '\u3059\u3059\u304d\u306e';     // four hiragana
const CHECK = '\u2713';                       // no glyph in the glasses font
const THAI = '\u0e01';
const HANGUL = '\ud55c';
const ROCKET = '\u{1f680}';                   // one code point, two UTF-16 units, four bytes

describe('hudSafe', () => {
  it('keeps plain text, macron vowels and Japanese as they are', () => {
    expect(hudSafe('Sapporo Station 09:40')).toBe('Sapporo Station 09:40');
    expect(hudSafe(`${MACRON_O}dori K\u014dbe T\u016bky\u016b`)).toBe(`${MACRON_O}dori K\u014dbe T\u016bky\u016b`);
    expect(hudSafe(`${KANJI} ${KANA}`)).toBe(`${KANJI} ${KANA}`);
    expect(hudSafe('Caf\u00e9 \u00a5500 \u20ac4')).toBe('Caf\u00e9 \u00a5500 \u20ac4');
  });

  it('turns a glyph the font lacks into a question mark, one for each code point', () => {
    expect(hudSafe(`Done ${CHECK}`)).toBe('Done ?');
    expect(hudSafe(`${THAI}${HANGUL}`)).toBe('??');
    expect(hudSafe(`Go ${ROCKET}!`)).toBe('Go ?!');
  });

  it('applies the copy rule first: dashes, middle dots and bullets never reach the glasses', () => {
    expect(hudSafe('21\u201323 Jan')).toBe('21 to 23 Jan');
    expect(hudSafe('Ramen \u00b7 Beer')).toBe('Ramen, Beer');
    expect(hudSafe('Hotel \u2014 Annex')).toBe('Hotel, Annex');
    expect(hudSafe('\u2022 Bring cash')).toBe('Bring cash');
  });

  it('reads an arrow as "to" and drops an ellipsis', () => {
    expect(hudSafe('Sapporo \u2192 Otaru')).toBe('Sapporo to Otaru');
    expect(hudSafe('Sapporo\u2192Otaru')).toBe('Sapporo to Otaru');
    expect(hudSafe('Hakodate \u2794 Noboribetsu')).toBe('Hakodate to Noboribetsu');
    expect(hudSafe('More\u2026')).toBe('More');
  });

  it('turns tabs and control characters into a space and keeps line breaks', () => {
    expect(hudSafe('a\tb')).toBe('a b');
    expect(hudSafe('a\u0007b\r\nc')).toBe('a b\nc');
    expect(hudSafe('one\ntwo')).toBe('one\ntwo');
  });

  it('composes a letter and its combining mark before looking for the glyph', () => {
    expect(hudSafe('o\u0304dori')).toBe(`${MACRON_O}dori`);
    expect(hudSafe('e\u0301')).toBe('\u00e9');
  });

  it('never throws, whatever it is handed', () => {
    expect(hudSafe(null)).toBe('');
    expect(hudSafe(undefined)).toBe('');
    expect(hudSafe(42)).toBe('42');
    expect(hudSafe('\ud83d')).toBe('?');                       // a lone surrogate
    expect(hudSafe('ok', () => { throw new Error('no font'); })).toBe('??');
  });

  it('takes the glyph test of the real font when one is passed', () => {
    const onlyAscii = (cp) => cp >= 0x20 && cp <= 0x7e;
    expect(hudSafe(`${MACRON_O}dori ${KANJI}`, onlyAscii)).toBe('?dori ??');
    expect(hudSafe(`Done ${CHECK}`, () => true)).toBe(`Done ${CHECK}`);
  });
});

describe('defaultHasGlyph', () => {
  it('follows the frozen ranges', () => {
    for (const cp of [0x20, 0x7e, 0xa0, 0xe9, 0x14c, 0x14d, 0x16b, 0x3042, 0x30a2, 0x4e00, 0x9fff, 0xff01, 0x2019, 0x20ac]) expect(defaultHasGlyph(cp), cp.toString(16)).toBe(true);
    for (const cp of [0x09, 0x0a, 0x7f, 0xa8, 0xb5, 0x108, 0x16c, 0x17f, 0x180, 0x2713, 0xe01, 0xd55c, 0x1f680, 0x2026]) expect(defaultHasGlyph(cp), cp.toString(16)).toBe(false);
  });
});

describe('byteLength', () => {
  it('counts UTF-8 bytes, not characters', () => {
    expect(byteLength('abc')).toBe(3);
    expect(byteLength(MACRON_O)).toBe(2);
    expect(byteLength(KANJI)).toBe(6);
    expect(byteLength(ROCKET)).toBe(4);
    expect(byteLength('')).toBe(0);
    expect(byteLength(null)).toBe(0);
  });
});

describe('clipBytes', () => {
  it('returns a text that fits unchanged', () => {
    expect(clipBytes('Sapporo', 63)).toBe('Sapporo');
    expect(clipBytes(KANJI, 6)).toBe(KANJI);
  });

  it('never cuts a multi-byte character in half', () => {
    const kanji = KANJI.repeat(4);                       // 8 kanji, 24 bytes
    expect(clipBytes(kanji, 10)).toBe(KANJI + KANJI[0]); // 9 bytes: the fourth kanji does not fit
    expect(byteLength(clipBytes(kanji, 10))).toBe(9);
    expect(clipBytes(`${MACRON_O}${MACRON_O}${MACRON_O}`, 5)).toBe(`${MACRON_O}${MACRON_O}`);
    expect(clipBytes(`ab${ROCKET}`, 5)).toBe('ab');      // the pair stays whole or goes
    expect(clipBytes(`ab${ROCKET}`, 6)).toBe(`ab${ROCKET}`);
  });

  it('cuts back to the last space when that keeps more than half', () => {
    expect(clipBytes('Sapporo Beer Museum', 15)).toBe('Sapporo Beer');
    expect(clipBytes('Sapporo Beer Museum', 12)).toBe('Sapporo Beer');
    expect(clipBytes('A Sapporobeermuseum', 12)).toBe('A Sapporobee');
  });

  it('adds no ellipsis and leaves no space at the end', () => {
    const cut = clipBytes('one two three four five six', 14);
    expect(cut).toBe('one two three');
    expect(cut).not.toMatch(/\.\.\.|\u2026|\s$/);
  });

  it('stays within the limit for every length of a mixed text', () => {
    const mixed = `K${MACRON_O}be ${KANJI} ${KANA} caf\u00e9 ${ROCKET} end`;
    for (let max = 0; max <= byteLength(mixed) + 2; max += 1) {
      const cut = clipBytes(mixed, max);
      expect(byteLength(cut)).toBeLessThanOrEqual(max);
      expect(mixed.startsWith(cut)).toBe(true);
      expect(cut.isWellFormed ? cut.isWellFormed() : true).toBe(true);
    }
  });

  it('gives nothing for no room or a bad limit', () => {
    expect(clipBytes('abc', 0)).toBe('');
    expect(clipBytes('abc', -1)).toBe('');
    expect(clipBytes('abc', NaN)).toBe('');
    expect(clipBytes(null, 10)).toBe('');
  });
});

describe('clock', () => {
  it('writes 24-hour, zero-padded time', () => {
    expect(clock(0)).toBe('00:00');
    expect(clock(9 * 60 + 5)).toBe('09:05');
    expect(clock(23 * 60 + 59)).toBe('23:59');
  });
  it('gives nothing for a value that is no minute of a day', () => {
    for (const bad of [null, undefined, NaN, -1, 1440, '9', 12.5]) expect(clock(bad)).toBe('');
  });
});

describe('HUD_LIMITS', () => {
  it('holds the measured limits and cannot be changed', () => {
    expect(HUD_LIMITS).toEqual({ textBytes: 999, upgradeBytes: 2000, listItems: 20, listItemBytes: 63, nameChars: 16, bodyLines: 8, lineHeight: 27, width: 576, height: 288 });
    expect(Object.isFrozen(HUD_LIMITS)).toBe(true);
  });
});
