// The words, dates, clocks and clean text of the Dashboard card. Invented text only.
import { describe, it, expect } from 'vitest';
import { BLANK, FIELD_BYTES, WIDGET_WORDS, asOfLine, capBytes, dateLine, daysBetween, field, hasGlyph, plural, shortDate, startWords, wallIn, widgetText } from './trip-widget-text.mjs';
import { BANNED, at, bytes } from './trip-widget.test-kit.mjs';

describe('widgetText', () => {
  it('cleans a stored text to one line the glasses can draw', () => {
    expect(widgetText('  Old   Brewery\nMuseum\t ')).toBe('Old Brewery Museum');
    expect(widgetText('Hotel Sosei \u2013 Annex')).toBe('Hotel Sosei, Annex');
    expect(widgetText('21\u201323 Jan')).toBe('21 to 23 Jan');
    expect(widgetText('Lake \u00b7 Town')).toBe('Lake, Town');
    expect(widgetText('AAA \u2192 BBB')).toBe('AAA to BBB');
    expect(widgetText('Wait\u2026 here')).toBe('Wait here');
    expect(widgetText('a\u0007b\u009fc')).toBe('a b c');
    expect(widgetText(42)).toBe('42');
  });

  it('gives nothing for a value that is no text', () => {
    for (const value of [null, undefined, {}, [], true, NaN, () => 'x']) expect(widgetText(value)).toBe('');
  });

  it('keeps the scripts the font has and writes ? for the rest', () => {
    expect(widgetText('\u672d\u5e4c\u96ea\u307e\u3064\u308a')).toBe('\u672d\u5e4c\u96ea\u307e\u3064\u308a');
    expect(widgetText('Caf\u00e9 \u00c5lesund')).toBe('Caf\u00e9 \u00c5lesund');
    expect(widgetText('Cafe\u0301')).toBe('Caf\u00e9');
    expect(widgetText('Seoul \uc11c\uc6b8')).toBe('Seoul ??');
    expect(widgetText('Ski \ud83c\udfbf day')).toBe('Ski ? day');
  });

  it('never leaves a banned glyph', () => {
    const dirty = 'a \u2014 b \u2022 c \u2026 d \u2192 e \u00b7 f \u2013 g \u25cf h \u2190 i';
    expect(widgetText(dirty)).not.toMatch(BANNED);
  });

  it('knows which code points the font draws', () => {
    for (const cp of [0x20, 0x41, 0x7e, 0xe9, 0x3042, 0x30ab, 0x4e00, 0x9fff, 0x2019, 0x20ac]) expect(hasGlyph(cp), cp.toString(16)).toBe(true);
    for (const cp of [0x1f, 0x7f, 0xa8, 0xb5, 0x17f, 0x180, 0xac00, 0x1f3bf, 0x2014, 0x2026]) expect(hasGlyph(cp), cp.toString(16)).toBe(false);
  });
});

describe('capBytes and field', () => {
  it('cuts at a code point, never through one, and adds nothing', () => {
    expect(capBytes('abcdef', 4)).toBe('abcd');
    expect(capBytes('abc def', 4)).toBe('abc');
    expect(capBytes('\u672d\u5e4c\u96ea', 7)).toBe('\u672d\u5e4c');
    expect(capBytes('\u672d\u5e4c\u96ea', 2)).toBe('');
    expect(capBytes('short', 120)).toBe('short');
    expect(capBytes('abc', 0)).toBe('');
  });

  it('holds every field to 120 bytes of whole characters', () => {
    expect(FIELD_BYTES).toBe(120);
    const long = field('\u96ea'.repeat(100));
    expect(bytes(long)).toBe(120);
    expect(long).toBe('\u96ea'.repeat(40));
    expect(bytes(field('x'.repeat(500)))).toBe(120);
    expect(field('\u00e9'.repeat(61))).toBe('\u00e9'.repeat(60));
  });

  it('answers one space for a field with nothing in it', () => {
    expect(BLANK).toBe(' ');
    for (const value of ['', '   ', null, undefined, '\n']) expect(field(value)).toBe(' ');
  });
});

describe('dates and counts', () => {
  it('writes a day with and without its weekday', () => {
    expect(dateLine('2027-01-13')).toBe('Wed 13 Jan');
    expect(dateLine('2026-12-13')).toBe('Sun 13 Dec');
    expect(shortDate('2026-12-15')).toBe('15 Dec');
    expect(shortDate('2027-02-08T10:00:00Z')).toBe('8 Feb');
    for (const value of ['', null, 'soon', '2027-02-30']) {
      expect(dateLine(value)).toBe('');
      expect(shortDate(value)).toBe('');
    }
  });

  it('counts whole days between two dates', () => {
    expect(daysBetween('2026-12-13', '2027-01-13')).toBe(31);
    expect(daysBetween('2027-01-13', '2027-01-13')).toBe(0);
    expect(daysBetween('2027-01-14', '2027-01-13')).toBe(-1);
  });

  it('says how far the start is in the words of the app', () => {
    expect(startWords(31)).toBe('In 31 days');
    expect(startWords(2)).toBe('In 2 days');
    expect(startWords(1)).toBe('Tomorrow');
    expect(startWords(0)).toBe('Starts today');
    expect(startWords(-1)).toBe('Starts today');
  });

  it('counts one thing without an s', () => {
    expect(plural(1, WIDGET_WORDS.stop)).toBe('1 stop');
    expect(plural(3, WIDGET_WORDS.stop)).toBe('3 stops');
    expect(plural(1, WIDGET_WORDS.day)).toBe('1 day');
    expect(plural(6, WIDGET_WORDS.day)).toBe('6 days');
  });
});

describe('wallIn and asOfLine', () => {
  it('reads the date and the minute a zone shows at an instant', () => {
    expect(wallIn(Date.parse('2027-01-19T15:30:00Z'), 'Asia/Tokyo')).toEqual({ date: '2027-01-20', minutes: 30 });
    expect(wallIn(Date.parse('2027-01-19T23:30:00Z'), 'Asia/Tokyo')).toEqual({ date: '2027-01-20', minutes: 510 });
    expect(wallIn(Date.parse('2027-01-19T23:30:00Z'), 'UTC')).toEqual({ date: '2027-01-19', minutes: 1410 });
    expect(wallIn(Date.parse('2027-01-20T00:00:00Z'), 'America/Los_Angeles')).toEqual({ date: '2027-01-19', minutes: 960 });
  });

  it('reads UTC for a zone that is none', () => {
    for (const zone of ['', null, 'Mars/Olympus', 42]) expect(wallIn(Date.parse('2027-01-19T23:30:00Z'), zone)).toEqual({ date: '2027-01-19', minutes: 1410 });
  });

  it('writes the as of line in a zone, and says UTC when it had to use it', () => {
    expect(asOfLine(at('2026-12-13', '14:05', 'Asia/Singapore'), 'Asia/Singapore')).toBe('As of 14:05 Sun 13 Dec');
    expect(asOfLine(at('2027-01-20', '13:02'), 'Asia/Tokyo')).toBe('As of 13:02 Wed 20 Jan');
    expect(asOfLine(Date.parse('2026-12-13T06:05:00Z'), '')).toBe('As of 06:05 UTC Sun 13 Dec');
    expect(asOfLine(Date.parse('2026-12-13T06:05:00Z'), 'Nowhere/None')).toBe('As of 06:05 UTC Sun 13 Dec');
    expect(asOfLine(Date.parse('2026-12-13T06:05:00Z'), 'UTC')).toBe('As of 06:05 UTC Sun 13 Dec');
  });

  it('keeps the fixed words short and clean, and the labels inside the label column', () => {
    for (const word of Object.values(WIDGET_WORDS)) {
      expect(bytes(word), word).toBeLessThanOrEqual(40);
      expect(word).not.toMatch(BANNED);
    }
    for (const key of ['starts', 'toBook', 'bookBy', 'overdue', 'stays', 'flights', 'dayLabel', 'next', 'tomorrow', 'left', 'ended', 'days', 'trip', 'glasses', 'step1', 'step2']) {
      expect(Array.from(WIDGET_WORDS[key]).length, key).toBeLessThanOrEqual(8);
    }
  });
});
