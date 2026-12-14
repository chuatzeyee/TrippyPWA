// The large word of a page and the column of marks beside its facts, as drawing ops.
import { describe, it, expect } from 'vitest';
import { heroOps, marksOps, markOps, opsBox, textReach, HERO, MARK_COLUMN, BLANK } from './art-hero.js';
import { iconOps } from './art-icons.js';
import { BRAND_GRIDS } from './art-brand-grids.js';

const textOf = (ops) => ops.find((op) => op.op === 'text');
const shapes = (ops) => ops.filter((op) => op.op !== 'text');

describe('the hero', () => {
  it('draws a time at 60 px on the baseline of the second line, in the display face once it has loaded', () => {
    expect(HERO).toMatchObject({ x: 2, y: 37, w: 234, h: 58, wide: 288 });
    const ops = heroOps({ text: '20:30', form: 'time', mark: 'place', line: 1, face: true });
    expect(textOf(ops)).toEqual({ op: 'text', font: 'display', text: '20:30', x: 28, y: 50, anchor: 'ls', size: 60, fit: 176, fill: 255 });
    expect(shapes(ops)).toEqual(iconOps('place', 212, 4, 255));
  });

  it('draws a word at 34 px, 168 wide beside a title and 252 wide on a page without one', () => {
    expect(textOf(heroOps({ text: 'Today', form: 'word', face: true }))).toMatchObject({ font: 'display', size: 34, fit: 168, x: 28, y: 50, anchor: 'ls' });
    expect(textOf(heroOps({ text: 'None upcoming', form: 'wide', face: true }))).toMatchObject({ font: 'display', size: 34, fit: 252 });
    expect(textOf(heroOps({ text: 'Ready', face: true }))).toMatchObject({ size: 34, fit: 168 });
  });

  it('falls back to the bold narrow face, in the same place and size, until the display face has loaded', () => {
    for (const face of [false, undefined]) {
      expect(textOf(heroOps({ text: '20:30', form: 'time', face }))).toEqual({ op: 'text', font: 'narrow', bold: true, text: '20:30', x: 28, y: 50, anchor: 'ls', size: 60, fit: 176, fill: 255 });
    }
    // The file holds the letters of plain English alone: anything else is drawn in the old face.
    expect(textOf(heroOps({ text: 'Shūbun', face: true }))).toMatchObject({ font: 'narrow', bold: true });
    expect(textOf(heroOps({ text: 'In 2 days', face: true })).font).toBe('display');
    expect(JSON.stringify(heroOps({ text: '20:30', form: 'time', face: true }))).not.toBe(JSON.stringify(heroOps({ text: '20:30', form: 'time', face: false })));
  });

  it('greys the words of a row that has passed, and never its kind mark', () => {
    const ops = heroOps({ text: '18:30', form: 'time', mark: 'food', line: 2, dim: true, face: true });
    expect(textOf(ops).fill).toBe(90);
    expect(shapes(ops)).toEqual(iconOps('food', 212, 31, 255));
    expect(textOf(heroOps({ text: '18:30', form: 'time', dim: false })).fill).toBe(255);
  });

  it('puts the kind mark on the line the title starts on', () => {
    expect(shapes(heroOps({ text: 'x', mark: 'ride', line: 1 }))).toEqual(iconOps('ride', 212, 4, 255));
    expect(shapes(heroOps({ text: 'x', mark: 'ride', line: 2 }))).toEqual(iconOps('ride', 212, 31, 255));
    expect(shapes(heroOps({ text: 'x' }))).toEqual([]);
  });

  it('leads a fixed page with a grid of the brand in the gutter: 24 px grids at 0, 25, the sync marks at 2, 27', () => {
    expect(shapes(heroOps({ text: 'Not linked', form: 'wide', lead: 'glasses' }))).toEqual([{ op: 'bits', x: 0, y: 25, rows: BRAND_GRIDS.glasses, fill: 255 }]);
    expect(shapes(heroOps({ text: 'None upcoming', form: 'wide', lead: 'suitcase' }))[0]).toMatchObject({ x: 0, y: 25, rows: BRAND_GRIDS.suitcase });
    expect(shapes(heroOps({ text: 'Failed 10:05', form: 'wide', lead: 'syncBroken' }))).toEqual([{ op: 'bits', x: 2, y: 27, rows: BRAND_GRIDS.syncBroken, fill: 255 }]);
    expect(shapes(heroOps({ text: 'Syncing', form: 'wide', lead: 'sync' }))[0]).toMatchObject({ x: 2, y: 27, rows: BRAND_GRIDS.sync });
  });

  it('stays inside its frame, the words with their fit and the marks whole', () => {
    for (const given of [
      { text: '20:30', form: 'time', mark: 'place', line: 1 }, { text: 'Earlier', form: 'word', mark: 'stay', line: 2 },
      { text: 'No position', form: 'word', mark: 'luggage', line: 2 },
    ]) {
      const ops = heroOps(given);
      const box = opsBox(shapes(ops));
      expect([box.x0 >= 0, box.y0 >= 0, box.x1 <= HERO.w, box.y1 <= HERO.h]).toEqual([true, true, true, true]);
      // The words end well before the kind mark starts: the longest word must not run into it.
      expect(textOf(ops).x + textOf(ops).fit).toBeLessThanOrEqual(HERO.kindX - (given.form === 'time' ? 8 : 16));
    }
    for (const lead of ['glasses', 'suitcase', 'sync', 'syncBroken']) {
      const ops = heroOps({ text: 'None upcoming', form: 'wide', lead });
      const box = opsBox(shapes(ops));
      expect([lead, box.x0 >= 0, box.y1 <= HERO.h, box.x1 <= textOf(ops).x]).toEqual([lead, true, true, true]);
      expect(textOf(ops).x + textOf(ops).fit).toBeLessThanOrEqual(HERO.wide);
    }
  });

  it('holds every word whole: the tail of a g or a y is inside the picture, and so is the top of a time', () => {
    // The reach of the display face (Google Sans Flex 5.000 Regular, 2000 units an em): digits rise
    // 1465 units and letters fall 464 (the g), digits 33.
    expect(textReach({ op: 'text', text: 'Asking', x: 28, y: 50, size: 34, fit: 168 })).toEqual({ x0: 28, x1: 196, y0: 50 - 34 * 0.733, y1: 50 + 34 * 0.233 });
    expect(textReach({ op: 'text', text: '20:30', x: 28, y: 50, size: 60, fit: 176 })).toMatchObject({ y0: 50 - 60 * 0.733, y1: 50 + 60 * 0.017 });
    for (const given of [
      { text: 'None upcoming', form: 'wide', lead: 'suitcase' }, { text: 'Syncing', form: 'wide', lead: 'sync' }, { text: 'Asking', form: 'word', mark: 'place', line: 1 },
      { text: 'Today', form: 'word', mark: 'stay', line: 2 }, { text: 'In 12 days', form: 'word' }, { text: 'Not set up', form: 'word' }, { text: '23:59', form: 'time', mark: 'ride', line: 1 },
    ]) {
      const reach = textReach(textOf(heroOps(given)));
      expect([given.text, reach.y0 >= 0, reach.y1 <= HERO.h]).toEqual([given.text, true, true]);
      const box = opsBox(heroOps(given));
      expect([given.text, box.x0 >= 0, box.y0 >= 0, box.x1 <= (given.form === 'wide' ? HERO.wide : HERO.w), box.y1 <= HERO.h]).toEqual([given.text, true, true, true, true]);
    }
    // A word drawn 2 px lower would lose its tail, and the box says so.
    expect(opsBox([{ op: 'text', text: 'Ready', x: 28, y: 52, size: 34, fit: 168 }]).y1).toBeGreaterThan(HERO.h);
  });

  it('stands on the firmware lines beside it: the baseline of the second line, a time from the capital top of the first', () => {
    // Firmware text: a line is 27 px, capitals stand on its rows 6 to 21. The lines of the top
    // block start at page y 38 and 65, so capitals top out at row 44 and end on row 86.
    const base = HERO.y + HERO.base;
    expect(base).toBe(65 + 21 + 1);
    // Flat digits are 0.716 em high: at 60 px, 43 rows, 44 to 86.
    expect(Math.round(base - 60 * 0.716)).toBe(38 + 6);
    // The kind mark keeps its place on the page, 3 rows over the capital top of its line.
    expect(HERO.kindY.map((y) => HERO.y + y)).toEqual([41, 68]);
  });

  it('with nothing to say is one dark pixel, so the picture is still a picture', () => {
    expect(heroOps({ text: '' })).toEqual([BLANK]);
    expect(heroOps({ text: ' ', mark: '' })).toEqual([BLANK]);
    expect(BLANK).toEqual({ op: 'rect', x: 0, y: 0, w: 1, h: 1, fill: 0 });
  });
});

describe('the column of marks', () => {
  it('is 24 px wide under the plane, one mark for each line that starts a fact', () => {
    expect(MARK_COLUMN).toMatchObject({ x: 2, y: 146, w: 24, h: 108, pitch: 27 });
    const ops = marksOps([{ mark: 'clock', head: true }, { mark: 'note', head: true }, { mark: 'note', head: false }, { mark: 'tip', head: true }]);
    expect(ops).toEqual([...iconOps('clock', 2, 3, 255), ...iconOps('note', 2, 30, 255), ...iconOps('tip', 2, 84, 255)]);
  });

  it('draws the circled digits of the brand as 24 px grids, two pixels out on each side', () => {
    expect(marksOps([{ mark: 'one', head: true }, { mark: 'two', head: true }])).toEqual([
      { op: 'bits', x: 0, y: 1, rows: BRAND_GRIDS.one, fill: 255 }, { op: 'bits', x: 0, y: 28, rows: BRAND_GRIDS.two, fill: 255 },
    ]);
    expect(markOps('two', 2, 30, 150)).toEqual([{ op: 'bits', x: 0, y: 28, rows: BRAND_GRIDS.two, fill: 150 }]);
  });

  it('stays inside the column on a full page, and is one dark pixel with no fact', () => {
    for (const mark of ['clock', 'ticket', 'note', 'tip', 'way', 'money', 'night', 'from', 'place', 'ride', 'stay', 'luggage', 'bookby', 'ahead', 'fact', 'food', 'one', 'two']) {
      const box = opsBox(marksOps(Array.from({ length: 4 }, () => ({ mark, head: true }))));
      expect([mark, box.x0 >= 0, box.y0 >= 0, box.x1 <= MARK_COLUMN.w, box.y1 <= MARK_COLUMN.h]).toEqual([mark, true, true, true, true]);
    }
    expect(marksOps([])).toEqual([BLANK]);
    expect(marksOps([{ mark: 'note', head: false }])).toEqual([BLANK]);
  });
});
