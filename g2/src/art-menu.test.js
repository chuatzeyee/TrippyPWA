// The brand picture of the Menu: the lockup at twice its size, a line in the display face, the pips.
import { describe, it, expect } from 'vitest';
import { BRAND, brandOps } from './art-menu.js';
import { BRAND_GRIDS, statusOps } from './art-brand.js';
import { textReach } from './art-hero.js';

const PIPS = { count: 6, shown: 3, today: 3 };
const LINE_WORDS = 'Day 4 of 6';

describe('the brand picture', () => {
  const ops = brandOps({ face: true, line: LINE_WORDS, pips: PIPS });

  it('starts with the lockup of the Dashboard card at twice its size: 200 by 48, every pixel a block of two by two', () => {
    const [grid] = ops;
    expect(grid).toMatchObject({ op: 'bits', x: 0, y: 0, fill: 255 });
    expect([grid.rows[0].length, grid.rows.length]).toEqual([200, 48]);
    const small = BRAND_GRIDS.lockup;
    for (let y = 0; y < 48; y += 1) for (let x = 0; x < 200; x += 1) expect(grid.rows[y][x]).toBe(small[y >> 1][x >> 1]);
  });

  it('says its line in the display face at 18 px, a clear gap under the wordmark', () => {
    expect(ops[1]).toEqual({ op: 'text', font: 'display', text: LINE_WORDS, x: 0, y: 82, anchor: 'ls', size: 18, fit: 226, fill: 255 });
    // The letters of the wordmark end on row 35 of the doubled grid; the line starts no nearer than 20 px.
    const lastLit = ops[0].rows.findLastIndex((row) => row.slice(60).includes('#'));
    expect(lastLit).toBe(35);
    expect(textReach(ops[1]).y0 - lastLit).toBeGreaterThanOrEqual(20);
  });

  it('draws the pips of the header directly under the line, from the left edge', () => {
    const pips = ops.slice(2);
    const header = statusOps({ pips: PIPS }).slice(0, PIPS.count);
    expect(pips).toEqual(header.map((op) => ({ ...op, x: op.x - 1, y: op.y + 90 })));
    expect(pips.map((op) => [op.x, op.y, op.w, op.h])).toEqual([[0, 96, 12, 8], [16, 96, 12, 8], [32, 96, 12, 8], [48, 92, 12, 16], [64, 96, 12, 8], [80, 96, 12, 8]]);
    expect(Math.min(...pips.map((op) => op.y)) - ops[1].y).toBe(10);
  });

  it('marks today with an outlined block when another day is on screen', () => {
    const other = brandOps({ face: true, line: 'Day 6 of 6', pips: { count: 6, shown: 5, today: 3 } }).slice(2);
    expect(other[5]).toMatchObject({ x: 80, y: 92, h: 16, fill: 255 });
    expect(other[3]).toMatchObject({ x: 48, y: 92, h: 16, outline: 255 });
  });

  it('has the line alone without pips, and the lockup alone without a line', () => {
    expect(brandOps({ face: true, line: 'In 31 days' }).map((op) => op.op)).toEqual(['bits', 'text']);
    expect(brandOps({ face: true, line: 'Day 2 of 15', pips: { count: 15, shown: 1, today: 1 } }).map((op) => op.op)).toEqual(['bits', 'text']);
    expect(brandOps({ face: true }).map((op) => op.op)).toEqual(['bits']);
  });

  it('names the display face only once it has loaded; until then the bold narrow face, in the same place and size', () => {
    const before = brandOps({ line: LINE_WORDS, pips: PIPS });
    expect([before[1].font, before[1].bold]).toEqual(['narrow', true]);
    const place = ({ font, bold, ...rest }) => rest;
    expect(before.map(place)).toEqual(ops.map(place));
  });

  it('keeps every part inside its frame of 230 by 112, a picture the glasses take', () => {
    expect([BRAND.x, BRAND.y, BRAND.w, BRAND.h]).toEqual([4, 34, 230, 112]);
    expect([BRAND.w <= 288, BRAND.h <= 144]).toEqual([true, true]);
    for (const count of [2, 6, 7, 9, 13]) {
      const all = brandOps({ face: true, line: `Day ${count} of ${count}`, pips: { count, shown: count - 1, today: 0 } });
      const reach = textReach(all[1]);
      expect([reach.x0 >= 0, reach.y1 <= BRAND.h]).toEqual([true, true]);
      for (const op of all.slice(2)) expect([op.x >= 0, op.x + op.w <= BRAND.w, op.y + op.h <= BRAND.h]).toEqual([true, true, true]);
    }
  });
});
