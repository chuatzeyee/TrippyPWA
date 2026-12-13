import { describe, it, expect } from 'vitest';
import { BRAND_GRIDS, STATUS, logoOps, pipsWidth, statusWidth, statusOps } from './art-brand.js';

const sizeOf = (grid) => [grid[0].length, grid.length];
const LINE_ICONS = ['calendar', 'ticket', 'clock', 'warning', 'bed', 'flight', 'sun', 'pin', 'sunrise', 'hourglass', 'flag', 'suitcase', 'glasses', 'one', 'two', 'plus', 'blank'];

describe('the brand grids', () => {
  it('are rectangles of lit and dark pixels only', () => {
    for (const [name, grid] of Object.entries(BRAND_GRIDS)) {
      expect(grid.every((row) => row.length === grid[0].length && /^[#.]+$/.test(row)), name).toBe(true);
    }
  });

  it('have the sizes their containers take', () => {
    expect(sizeOf(BRAND_GRIDS.plane24)).toEqual([24, 24]);
    expect(sizeOf(BRAND_GRIDS.lockup)).toEqual([100, 24]);
    expect(sizeOf(BRAND_GRIDS.sync)).toEqual([20, 20]);
    expect(sizeOf(BRAND_GRIDS.syncBroken)).toEqual([20, 20]);
    for (const name of LINE_ICONS) expect(sizeOf(BRAND_GRIDS[name]), name).toEqual([24, 24]);
  });

  it('the lockup starts with the plane mark, and the blank picture is dark', () => {
    expect(BRAND_GRIDS.lockup.map((row) => row.slice(0, 24))).toEqual([...BRAND_GRIDS.plane24]);
    expect(BRAND_GRIDS.blank.join('')).not.toContain('#');
    expect(BRAND_GRIDS.syncBroken).not.toEqual(BRAND_GRIDS.sync);
  });
});

describe('the logo', () => {
  it('is the plane mark painted pixel by pixel', () => {
    expect(logoOps()).toEqual([{ op: 'bits', x: 0, y: 0, rows: BRAND_GRIDS.plane24, fill: 255 }]);
  });
});

describe('the status picture', () => {
  it('is 114, 110 and 100 px of pips for 7, 9 and 14 days and none for 15', () => {
    expect([7, 9, 14, 15, 0].map(pipsWidth)).toEqual([114, 110, 100, 0, 0]);
  });

  it('is the sync mark alone without pips', () => {
    expect(statusWidth(null)).toBe(STATUS.sync);
    expect(statusOps({})).toEqual([{ op: 'bits', x: 0, y: 0, rows: BRAND_GRIDS.sync, fill: 255 }]);
  });

  it('puts the sync mark at the right end, 6 px after the pips', () => {
    const pips = { count: 7, shown: 2, today: 1 };
    expect(statusWidth(pips)).toBe(114 + 6 + 20);
    const ops = statusOps({ pips });
    expect(ops.at(-1)).toEqual({ op: 'bits', x: 120, y: 0, rows: BRAND_GRIDS.sync, fill: 255 });
    expect(ops).toHaveLength(8);
  });

  it('is the broken mark after a read that failed', () => {
    expect(statusOps({ failed: true }).at(-1).rows).toBe(BRAND_GRIDS.syncBroken);
    expect(statusOps({ pips: { count: 3, shown: 0, today: 0 }, failed: true }).at(-1).rows).toBe(BRAND_GRIDS.syncBroken);
  });

  it('marks the day on screen, today, the days before today and the others', () => {
    const ops = statusOps({ pips: { count: 6, shown: 3, today: 1 } });
    expect(ops[3]).toMatchObject({ x: 49, w: 12, h: 16, fill: 255 });
    expect(ops[1]).toMatchObject({ h: 16, outline: 255, width: 2 });
    expect(ops[0]).toMatchObject({ h: 8, fill: 90 });
    expect(ops[5]).toMatchObject({ h: 8, outline: 150 });
  });

  it('narrows the pips with the length of the trip', () => {
    expect(statusOps({ pips: { count: 9, shown: 0, today: -1 } })[1]).toMatchObject({ x: 13, w: 8 });
    const long = statusOps({ pips: { count: 14, shown: 0, today: 5 } });
    expect(long[1]).toMatchObject({ x: 8, w: 4 });
    // An outline of 2 px would fill a pip 4 px wide.
    expect(long[5]).toMatchObject({ outline: 255, width: 1 });
  });

  it('has no pips for a trip too long for them', () => {
    expect(statusOps({ pips: { count: 15, shown: 0, today: 0 } })).toHaveLength(1);
    expect(statusWidth({ count: 15, shown: 0, today: 0 })).toBe(20);
  });
});
