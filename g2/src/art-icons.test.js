// The 20 by 20 marks: every one stays inside its box, and the marks of the Stop page exist.
import { describe, it, expect } from 'vitest';
import { iconOps, ICON_MARKS } from './art-icons.js';
import { opsBox } from './art-hero.js';

const FACT_MARKS = ['clock', 'ticket', 'note', 'tip', 'way', 'money', 'night', 'from'];

describe('the marks', () => {
  it('each stays inside 20 by 20 pixels, wherever it is put', () => {
    expect(ICON_MARKS.length).toBeGreaterThanOrEqual(18);
    for (const name of ICON_MARKS) {
      const box = opsBox(iconOps(name, 0, 0, 255));
      expect([name, box.x0 >= 0, box.y0 >= 0, box.x1 <= 20, box.y1 <= 20]).toEqual([name, true, true, true, true]);
      const moved = opsBox(iconOps(name, 7, 31, 255));
      expect([name, moved.x0 - box.x0, moved.y0 - box.y0, moved.x1 - box.x1, moved.y1 - box.y1]).toEqual([name, 7, 31, 7, 31]);
    }
  });

  it('the facts of a stop have marks of their own, none of them the pin an unknown mark falls back to', () => {
    const pin = JSON.stringify(iconOps('no such mark', 0, 0, 255));
    expect(JSON.stringify(iconOps('place', 0, 0, 255))).toBe(pin);
    for (const name of FACT_MARKS) {
      expect(ICON_MARKS, name).toContain(name);
      expect([name, JSON.stringify(iconOps(name, 0, 0, 255)) === pin]).toEqual([name, false]);
    }
    const drawn = new Set(ICON_MARKS.map((name) => JSON.stringify(iconOps(name, 0, 0, 255))));
    expect(drawn.size).toBe(ICON_MARKS.length);
  });

  it('where something leaves from is a ring of the weight of the other marks, not a small bullet', () => {
    const ring = iconOps('from', 0, 0, 255);
    expect(ring).toEqual([{ op: 'ellipse', x: 3, y: 3, w: 13, h: 13, fill: 0, outline: 255, width: 2 }]);
    // As wide as the head of the pin that stands for where it goes, or wider.
    const pin = opsBox(iconOps('place', 0, 0, 255));
    expect(ring[0].w).toBeGreaterThanOrEqual(pin.x1 - pin.x0);
  });

  it('a mark is drawn in the grey it is given, and what it cuts out is black', () => {
    for (const name of ICON_MARKS) {
      const greys = iconOps(name, 0, 0, 90).flatMap((op) => [op.fill, op.outline].filter((value) => value !== undefined));
      expect([name, greys.every((value) => value === 90 || value === 0)]).toEqual([name, true]);
    }
    expect(iconOps('ticket', 3, 5, 255)[0]).toMatchObject({ op: 'bits', x: 3, y: 9, fill: 255 });
    expect(iconOps('ticket', 0, 0, 255)[0].rows).toHaveLength(12);
  });
});
