// The arrow and the map of the route page, as drawing ops. Invented places.
import { describe, it, expect } from 'vitest';
import { arrowOps, mapOps, mapMark, scaleWords, ARROW, MAP } from './art-route.js';
import { buildRoute, ROUTE_KINDS } from '../../js/lib/hud-route.js';
import { progress } from '../../js/lib/hud-route-progress.js';
import { defaultHasGlyph } from '../../js/lib/hud-text.js';
import { CORNER, offset, ellRoute, wireRoute } from '../../js/lib/hud-route-test-kit.js';

const built = (wire) => buildRoute(wire, { hasGlyph: defaultHasGlyph });
const fixAt = (north, east) => ({ ...offset(CORNER, north, east), accuracy: 8 });
// The box an op covers, whatever its kind.
function boxOf(op) {
  if (op.xy) {
    const xs = op.xy.filter((unused, i) => i % 2 === 0);
    const ys = op.xy.filter((unused, i) => i % 2 === 1);
    const pad = op.op === 'line' ? (op.width ?? 1) / 2 : 0;
    return { x0: Math.min(...xs) - pad, x1: Math.max(...xs) + pad, y0: Math.min(...ys) - pad, y1: Math.max(...ys) + pad };
  }
  return { x0: op.x, x1: op.x + (op.w ?? 0), y0: op.y, y1: op.y + (op.h ?? 0) };
}
const inside = (ops, size) => ops.filter((op) => op.op !== 'text').every((op) => { const b = boxOf(op); return b.x0 >= 0 && b.y0 >= 0 && b.x1 <= size.w && b.y1 <= size.h; });
const part = (ops, name) => ops.filter((op) => op.part === name);
// A straight walk east of `metres`, in ten stretches.
const longRoute = (metres) => built(wireRoute(Array.from({ length: 11 }, (unused, i) => [i % 2 ? 40 : 0, (metres / 10) * i]), [
  { kind: 'start', at: 0, metres, name: 'Long Road' }, { kind: 'arrive', at: 10, metres: 0, name: '' },
]));

describe('the arrow of a manoeuvre', () => {
  const KINDS = [...ROUTE_KINDS, 'off'];

  it('has one drawing for every kind, inside 132 by 132, in whole pixels', () => {
    for (const kind of KINDS) {
      const ops = arrowOps(kind);
      expect(ops.length, kind).toBeGreaterThan(1);
      expect(inside(ops, ARROW), kind).toBe(true);
      expect(ops.flatMap((op) => op.xy ?? [op.x, op.y, op.w, op.h]).every(Number.isInteger), kind).toBe(true);
    }
  });

  it('the eleven drawings differ; start and Continue go straight on, as an unknown kind does', () => {
    const drawings = new Set(KINDS.map((kind) => JSON.stringify(arrowOps(kind))));
    expect(drawings.size).toBe(11);
    expect(arrowOps('start')).toEqual(arrowOps('straight'));
    expect(arrowOps('other')).toEqual(arrowOps('straight'));
    expect(arrowOps('teleport')).toEqual(arrowOps('straight'));
  });

  it('a left is the mirror of a right: its head points to the left half', () => {
    const tipOf = (kind) => arrowOps(kind).find((op) => op.op === 'poly').xy[0];
    for (const [left, right] of [['left', 'right'], ['slight-left', 'slight-right'], ['sharp-left', 'sharp-right']]) {
      expect(tipOf(right)).toBeGreaterThan(ARROW.w / 2);
      expect(tipOf(left)).toBe(ARROW.w - tipOf(right));
    }
    expect(tipOf('straight')).toBe(ARROW.w / 2);
  });

  it('the same kind is the same picture, so it is never sent twice', () => {
    expect(JSON.stringify(arrowOps('right'))).toBe(JSON.stringify(arrowOps('right')));
  });
});

describe('the map outline', () => {
  const route = built(ellRoute());

  it.each([['a walk of 500 m', route, fixAt(10, -15)], ['a walk of 5 km', longRoute(5000), fixAt(-30, 900)], ['a walk of 30 m', longRoute(30), fixAt(5, 5)]])('%s: the line, the wearer and the stop stay inside 288 by 144', (name, walk, fix) => {
    const ops = mapOps(walk, progress(walk, fix, null), fix);
    expect(inside(ops, MAP)).toBe(true);
    expect(part(ops, 'ahead')).toHaveLength(1);
    expect(part(ops, 'end')).toHaveLength(1);
    expect(part(ops, 'wearer')).toHaveLength(2);
  });

  it('north is up and east is right, at one scale for both axes', () => {
    const fix = fixAt(0, 0);
    const [x0, y0, , , x2, y2, , , x4, y4] = part(mapOps(route, progress(route, fix, null), fix), 'ahead')[0].xy;
    expect(y2).toBeLessThan(y0);
    expect(x2).toBe(x0);
    expect(x4).toBeGreaterThan(x2);
    expect(y4).toBe(y2);
    // 300 m north and 200 m east: three to two.
    expect((y0 - y2) / (x4 - x2)).toBeCloseTo(1.5, 1);
  });

  it('the stop is a square of 10 px on the end of the line', () => {
    const ops = mapOps(route, null, null);
    const end = part(ops, 'end')[0];
    const xy = part(ops, 'ahead')[0].xy;
    expect([end.w, end.h]).toEqual([10, 10]);
    expect([end.x + 5, end.y + 5]).toEqual(xy.slice(-2));
  });

  it('the wearer is a ring of 12 px with a centre dot, on a 4 px grid', () => {
    for (const fix of [fixAt(0, 0), fixAt(133, 7), fixAt(301, 77)]) {
      const mark = mapMark(route, progress(route, fix, null), fix);
      expect([mark.x % 4, mark.y % 4]).toEqual([0, 0]);
      const [ring, dot] = part(mapOps(route, progress(route, fix, null), fix), 'wearer');
      expect([ring.w, ring.h, ring.x + 6, ring.y + 6]).toEqual([12, 12, mark.x, mark.y]);
      expect([dot.x + 2, dot.y + 2]).toEqual([mark.x, mark.y]);
    }
  });

  it('a few metres do not move the mark; a walk does, and upward when it goes north', () => {
    const at = (north) => mapMark(route, progress(route, fixAt(north, 0), null), fixAt(north, 0));
    expect(at(101)).toEqual(at(100));
    expect(at(200).y).toBeLessThan(at(100).y);
  });

  it('the part walked is grey and the part ahead bright; at the start nothing is walked', () => {
    const fix = fixAt(150, 0);
    const ops = mapOps(route, progress(route, fix, null), fix);
    expect(part(ops, 'walked')[0].fill).toBeLessThan(part(ops, 'ahead')[0].fill);
    expect(part(ops, 'walked')[0].xy.slice(-2)).toEqual(part(ops, 'ahead')[0].xy.slice(0, 2));
    expect(part(mapOps(route, progress(route, fixAt(0, 0), null), fixAt(0, 0)), 'walked')).toEqual([]);
  });

  it('a reading far from the route is marked at the edge, and the route keeps its size', () => {
    const far = fixAt(300, 9000);
    expect(inside(mapOps(route, progress(route, far, null), far), MAP)).toBe(true);
    const ops = mapOps(route, null, far);
    const xy = part(ops, 'ahead')[0].xy;
    expect(Math.max(...xy.filter((unused, i) => i % 2 === 1)) - Math.min(...xy.filter((unused, i) => i % 2 === 1))).toBeGreaterThan(20);
    expect(mapMark(route, null, far).x).toBeGreaterThan(200);
  });

  it('the scale bar has a round length and says it', () => {
    for (const east of [5000, 1500, 400, 30]) {
      const walk = longRoute(east);
      const ops = mapOps(walk, null, null);
      const label = part(ops, 'scale').find((op) => op.op === 'text');
      const bar = part(ops, 'scale').find((op) => op.h === 2);
      expect([20, 50, 100, 200, 500, 1000, 2000, 5000]).toContain(label.metres);
      expect(label.text).toBe(scaleWords(label.metres));
      expect(bar.w).toBeLessThanOrEqual(80);
      // The bar is as long as its label says, at the scale of the line (which ends `east` metres east of its start).
      const xy = part(ops, 'ahead')[0].xy;
      if (east >= 400) expect(bar.w / label.metres).toBeCloseTo((xy.at(-2) - xy[0]) / east, 2);
    }
    expect([scaleWords(20), scaleWords(500), scaleWords(1000), scaleWords(5000)]).toEqual(['20 m', '500 m', '1 km', '5 km']);
  });

  it('carries the credit and the north mark', () => {
    const ops = mapOps(route, null, null);
    expect(part(ops, 'credit')[0]).toMatchObject({ op: 'text', text: `${String.fromCodePoint(0xa9)} OpenStreetMap`, size: 14 });
    expect(part(ops, 'north').map((op) => op.op)).toEqual(['poly', 'text']);
    expect(part(ops, 'north')[1].text).toBe('N');
  });

  it('changes nothing it is given', () => {
    const fix = fixAt(100, 0);
    const prog = progress(route, fix, null);
    const before = JSON.stringify([route, prog, fix]);
    mapOps(route, prog, fix);
    expect(JSON.stringify([route, prog, fix])).toBe(before);
  });
});
