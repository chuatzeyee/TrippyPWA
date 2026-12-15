// The icons of the menu card: one mark for every label the card can show. Invented trips.
import { describe, it, expect } from 'vitest';
import { summaryOf } from '../../js/lib/hud-days.js';
import { HUD_WORDS as H } from '../../js/lib/hud-rows.js';
import { CARD_ICONS, cardMark, cardIconOps } from './art-card.js';
import { iconOps } from './art-icons.js';
import { winterAt, seasonAt, midMorning, longDay, otherDay, beforeTrip } from './test-models.js';

const FULL = summaryOf({
  title: 'Shinshū winter', countdown: 'In 35 min', ahead: 6, next: { time: '10:40', title: 'Nagano to Matsumoto' },
  day: { dayNumber: 2, dayCount: 6, dateLine: 'Tue 9 Feb', isToday: true, weather: { range: '-9° to -3°' } },
});
const labelsOf = (pairs) => pairs.map(([label]) => label);
const edges = (op) => {
  const xs = op.xy ? op.xy.filter((unused, i) => i % 2 === 0) : [op.x, op.x + op.w];
  const ys = op.xy ? op.xy.filter((unused, i) => i % 2 === 1) : [op.y, op.y + op.h];
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
};

describe('the mark of a card label', () => {
  it('every label the summary can give has a mark of its own, and the second line of Next has none', () => {
    expect(labelsOf(FULL)).toEqual([H.trip, H.day, H.typical, H.next, '', H.ahead]);
    expect(labelsOf(FULL).map(cardMark)).toEqual(['trip', 'bookby', 'typical', 'place', '', 'ahead']);
  });

  it('holds for every state of the invented trips: no label is left to the plain dot', () => {
    const models = [
      midMorning(), longDay(), otherDay(), beforeTrip(), winterAt('2027-02-09', '23:30'), winterAt('2027-02-13', '09:00'),
      seasonAt('2027-02-09', '10:05'), seasonAt('2027-02-09', '10:05', { tempUnit: 'F' }), seasonAt('2027-02-09', '10:05', { date: '2027-02-13' }),
    ];
    for (const model of models) {
      expect(model.summary.length).toBeGreaterThan(0);
      for (const [label] of model.summary) expect([label, ['', 'trip', 'bookby', 'typical', 'place', 'ahead'].includes(cardMark(label))]).toEqual([label, true]);
    }
  });

  it('a label with no mark of its own gets the plain dot, never a word and never the pin', () => {
    expect(cardMark('Synced')).toBe('fact');
    expect(cardMark(undefined)).toBe('');
    expect(cardIconOps(['Synced'])).not.toEqual(cardIconOps([H.next]));
    expect(cardIconOps(['Synced']).length).toBeGreaterThan(0);
  });
});

describe('the column of card icons', () => {
  it('draws each mark at its line, 3 px under the line top and 2 px in, as the marks of a Stop page', () => {
    expect(CARD_ICONS).toMatchObject({ w: 24, left: 2, pitch: 27, top: 3, lines: 5 });
    expect(cardIconOps([H.day])).toEqual(iconOps('bookby', 2, 3, 255));
    expect(cardIconOps([H.trip, H.day])).toEqual([...cardIconOps([H.trip]), ...iconOps('bookby', 2, 30, 255)]);
    expect(cardIconOps([H.next])).toEqual(iconOps('place', 2, 3, 255));
  });

  it('is one picture of five lines at most: 135 px, under the 144 a picture may be high', () => {
    expect(CARD_ICONS.lines * CARD_ICONS.pitch).toBe(135);
    const six = [H.trip, H.day, H.typical, H.ahead, H.next, H.trip];
    expect(cardIconOps(six)).toEqual(cardIconOps(six.slice(0, 5)));
    for (const op of cardIconOps(six)) expect(edges(op).bottom).toBeLessThanOrEqual(135);
  });

  it('leaves the line of a value that goes on from the line above empty', () => {
    expect(cardIconOps([H.next, ''])).toEqual(cardIconOps([H.next]));
    expect(cardIconOps(['', ''])).toEqual([]);
    expect(cardIconOps([])).toEqual([]);
  });

  it('keeps every mark inside its 20 by 20 cell, with no box or ring around it', () => {
    const labels = labelsOf(FULL).filter(Boolean);
    labels.forEach((label, i) => {
      const ops = cardIconOps(labels.map((entry, at) => (at === i ? entry : '')));
      const top = i * CARD_ICONS.pitch + CARD_ICONS.top;
      for (const op of ops) {
        const box = edges(op);
        expect([label, box.left >= 2, box.right <= 22, box.top >= top, box.bottom <= top + 20]).toEqual([label, true, true, true, true]);
      }
    });
  });

  it('no mark stands taller than the others: each keeps 1 px clear at the top and the bottom of its cell', () => {
    for (const mark of ['trip', 'bookby', 'typical', 'place', 'ahead', 'fact']) {
      const boxes = iconOps(mark, 0, 0, 255).map(edges);
      const top = Math.min(...boxes.map((box) => box.top));
      const bottom = Math.max(...boxes.map((box) => box.bottom));
      expect([mark, top >= 1, bottom <= 19]).toEqual([mark, true, true]);
    }
  });

  it('the stops ahead are drawn as stops to come on the rail: open rings on a line, not a list of bars alone', () => {
    const ops = iconOps('ahead', 0, 0, 255);
    const rings = ops.filter((op) => op.op === 'ellipse' && op.outline === 255 && op.fill === 0);
    expect(rings.length).toBe(2);
    expect(rings[0].x).toBe(rings[1].x);
    // No box and no ring around the whole mark: a ring is a node, under half the cell.
    for (const ring of rings) expect(Math.max(ring.w, ring.h)).toBeLessThan(10);
  });

  it('the new marks are not the marks of the rail', () => {
    const drawn = ['trip', 'typical', 'ahead', 'fact'].map((mark) => JSON.stringify(iconOps(mark, 0, 0, 255)));
    expect(new Set(drawn).size).toBe(4);
    for (const ops of drawn) expect(ops).not.toBe(JSON.stringify(iconOps('place', 0, 0, 255)));
  });
});
