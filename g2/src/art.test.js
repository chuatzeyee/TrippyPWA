import { describe, it, expect } from 'vitest';
import { RAIL, pipsOps, pipsWidth, railOps, band, bigOps } from './art.js';
import { iconOps } from './art-icons.js';

describe('the pips', () => {
  it('marks the day on screen, today, the days before today and the others', () => {
    const ops = pipsOps({ count: 6, shown: 3, today: 1 });
    expect(ops).toHaveLength(6);
    expect(ops[3]).toMatchObject({ h: 16, fill: 255 });
    expect(ops[1]).toMatchObject({ h: 16, outline: 255 });
    expect(ops[0]).toMatchObject({ h: 8, fill: 90 });
    expect(ops[5]).toMatchObject({ h: 8, outline: 150 });
  });

  it('the day on screen wins when it is today, and no day is before today without one', () => {
    expect(pipsOps({ count: 3, shown: 1, today: 1 })[1].fill).toBe(255);
    expect(pipsOps({ count: 3, shown: 2, today: -1 })[0]).toMatchObject({ outline: 150 });
  });

  it('is 16 px a day up to seven days and 7 px above', () => {
    expect([2, 7, 8, 13].map(pipsWidth)).toEqual([42, 142, 90, 145]);
    expect(pipsOps({ count: 7, shown: 0, today: -1 })[1].w).toBe(16);
    expect(pipsOps({ count: 8, shown: 0, today: -1 })[1].w).toBe(7);
  });
});

describe('the rail', () => {
  const nodes = [{ y: 13, state: 'passed', mark: 'luggage' }, { y: 46, state: 'next', mark: 'ride' }, { y: 100, state: 'later', mark: 'food' }];

  it('links the nodes, dim next to a passed one', () => {
    const lines = railOps(nodes).filter((op) => op.op === 'line' && op.xy[0] === RAIL.centre && op.xy[2] === RAIL.centre);
    expect(lines.map((op) => [op.xy[1], op.xy[3], op.fill])).toEqual([[13, 46, 90], [46, 100, 150]]);
  });

  it('draws a disc for a passed row, a ring with a disc for the next, a ring for a later one', () => {
    const at = (y, size) => railOps(nodes).filter((op) => op.op === 'ellipse' && op.w === size && op.y === y - (size - 1) / 2);
    expect(at(13, 9)).toEqual([expect.objectContaining({ fill: 150 })]);
    expect(at(46, 21)).toEqual([expect.objectContaining({ outline: 255 })]);
    expect(at(46, 11)).toEqual([expect.objectContaining({ fill: 255 })]);
    expect(at(100, 13)).toEqual([expect.objectContaining({ outline: 255, fill: 0 })]);
  });

  it('puts the mark of the row beside its node, dim when passed', () => {
    expect(railOps([nodes[0]])).toEqual(expect.arrayContaining(iconOps('luggage', 26, 3, 150)));
    expect(railOps([nodes[1]])).toEqual(expect.arrayContaining(iconOps('ride', 26, 36, 255)));
  });

  it('dots the line on below the last node only when the day goes on with another page', () => {
    const dots = (more) => railOps([{ y: 202, state: 'later', mark: 'place' }], { more }).filter((op) => op.op === 'rect' && op.w === 2 && op.h === 3);
    expect(dots(false)).toEqual([]);
    expect(dots(true).length).toBeGreaterThanOrEqual(2);
    expect(railOps([], { more: true })).toEqual([]);
    // A page with one row gets a short tail of dots, not a dotted line to the bottom of the screen.
    const short = railOps([{ y: 13, state: 'passed', mark: 'stay' }], { more: true }).filter((op) => op.op === 'rect' && op.w === 2 && op.h === 3);
    expect(short).toHaveLength(4);
    expect(Math.max(...short.map((op) => op.y + op.h))).toBeLessThanOrEqual(13 + 9 + 20);
  });

  it('an unknown mark is drawn as a place', () => {
    expect(iconOps('nonsense', 0, 0, 255)).toEqual(iconOps('place', 0, 0, 255));
    for (const mark of ['ride', 'stay', 'luggage', 'food', 'bookby', 'place']) {
      const ops = iconOps(mark, 26, 0, 255);
      expect(ops.length).toBeGreaterThan(1);
      const xs = ops.flatMap((op) => (op.xy ? op.xy.filter((unused, i) => i % 2 === 0) : [op.x, op.x + op.w - 1]));
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(26);
      expect(Math.max(...xs)).toBeLessThan(RAIL.w);
    }
  });
});

describe('bands and large words', () => {
  it('cuts a column into a band and moves it to the top', () => {
    const ops = [{ op: 'rect', x: 0, y: 10, w: 4, h: 4 }, { op: 'rect', x: 0, y: 150, w: 4, h: 4 }, { op: 'line', xy: [12, 100, 12, 130], width: 2 }];
    expect(band(ops, 0, 111)).toEqual([ops[0], ops[2]]);
    expect(band(ops, 111, 111)).toEqual([{ op: 'rect', x: 0, y: 39, w: 4, h: 4 }, { op: 'line', xy: [12, -11, 12, 19], width: 2 }]);
    expect(ops[1].y).toBe(150);
  });

  it('large words are one bold text told to stay within the picture', () => {
    expect(bigOps('10:40', { w: 180, h: 48 })).toEqual([{ op: 'text', x: 0, y: 23, text: '10:40', size: 54, bold: true, font: 'narrow', fill: 255, anchor: 'lm', fit: 178 }]);
    expect(bigOps('Not linked', { w: 280, h: 48, size: 40 })[0]).toMatchObject({ size: 40, fit: 278 });
  });
});
