import { describe, it, expect } from 'vitest';
import { plainDashes, BANNED_GLYPH } from './plain-text.js';
import { plainNode } from './plain-screen.js';

describe('plainDashes', () => {
  it('reads ranges, separators and stray dashes by the copy rule', () => {
    expect(plainDashes('OMO7, La Vista (21–23 Jan)')).toBe('OMO7, La Vista (21 to 23 Jan)');
    expect(plainDashes('Hotel Sosei Sapporo – MGallery')).toBe('Hotel Sosei Sapporo, MGallery');
    expect(plainDashes('Fly to Sapporo · Jingisukan night')).toBe('Fly to Sapporo, Jingisukan night');
    expect(plainDashes('Sapporo—Otaru')).toBe('Sapporo-Otaru');
    expect(plainDashes('10:00-18:00')).toBe('10:00-18:00');
    expect(plainDashes(null)).toBe('');
  });
  it('reads a time range after AM or PM, drops list bullets and keeps a name that needs its dot', () => {
    expect(plainDashes('Taipei transit 11:00 AM\u201412:15: stay airside')).toBe('Taipei transit 11:00 AM to 12:15: stay airside');
    expect(plainDashes('Scoot SIN \u2013 CTS, TPE\u2014CTS')).toBe('Scoot SIN to CTS, TPE to CTS');
    expect(plainDashes('\u2022 Pack gloves')).toBe('Pack gloves');
    expect(plainDashes('Ramen \u2022 Sushi')).toBe('Ramen, Sushi');
    expect(plainDashes('Tram \u2015 line 1, 9\u201211 Jan')).toBe('Tram, line 1, 9 to 11 Jan');
    expect(plainDashes('Metro Paral\u00b7lel')).toBe('Metro Paral\u00b7lel');
    expect(plainDashes('\u30ab\u30b7\u30e7\u30fb\u30ae\u30e7\u30a8\u30f3, -2\u00b0')).toBe('\u30ab\u30b7\u30e7\u30fb\u30ae\u30e7\u30a8\u30f3, -2\u00b0');
  });
  it('leaves no stray comma where a dot opens or ends a text or comes twice, and reads a chain of ranges', () => {
    expect(plainDashes('\u00b7 Gelida stop')).toBe('Gelida stop');
    expect(plainDashes('ends with a dot \u00b7')).toBe('ends with a dot');
    expect(plainDashes('word \u00b7\u00b7 word')).toBe('word, word');
    expect(plainDashes('1\u20132\u20133')).toBe('1 to 2 to 3');
    expect(plainDashes('SIN\u2013TPE\u2013CTS')).toBe('SIN to TPE to CTS');
  });
  it('leaves no banned glyph in anything it has read', () => {
    for (const text of ['A \u2014 B', 'A\u2013B', '1\u20132', 'A \u00b7 B', 'A\u00b7B', '\u2022 A', ' \u00b7 ', 'x \u2014', '\u2014 x']) expect(BANNED_GLYPH.test(plainDashes(text)), text).toBe(false);
  });
});

describe('plainNode, the rule applied to text drawn on the screen', () => {
  const textNode = (value, parent = null) => {
    const node = { nodeType: 3, writes: 0, parentElement: parent };
    let held = value;
    Object.defineProperty(node, 'nodeValue', { get: () => held, set: (next) => { held = next; node.writes += 1; } });
    return node;
  };
  it('rewrites a text node that holds a dash or a dot, and writes nothing otherwise', () => {
    const dirty = textNode('Fly to Sapporo \u00b7 Jingisukan night');
    plainNode(dirty);
    expect(dirty.nodeValue).toBe('Fly to Sapporo, Jingisukan night');
    expect(dirty.writes).toBe(1);
    // A separator that stands alone between two elements becomes the comma between them.
    const between = textNode(' \u00b7 ');
    plainNode(between);
    expect(between.nodeValue).toBe(', ');
    for (const value of ['Plain text', 'Metro Paral\u00b7lel']) {
      const clean = textNode(value);
      plainNode(clean);
      expect(clean.writes, value).toBe(0);
    }
  });
  it('leaves alone what a person is typing, and code', () => {
    for (const kind of ['contenteditable', 'textarea', 'script']) {
      const typing = textNode('a \u2014 b', { closest: (selector) => (selector.includes(kind) ? {} : null) });
      plainNode(typing);
      expect(typing.writes, kind).toBe(0);
    }
  });
});
