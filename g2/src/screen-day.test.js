import { describe, it, expect } from 'vitest';
import { fakeMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { dayScreen } from './views.js';
import { MARKS } from './words.js';
import { winterAt, midMorning, longDay, otherDay, beforeTrip, LOOKS, DRAWN, DOTS, VIEW, box, lines, picture } from './test-models.js';

const draw = (model, look = DRAWN, view = VIEW) => dayScreen(model, view, fakeMeasure, look);
const MOMENTS = {
  midMorning, longDay, otherDay, beforeTrip,
  dawn: () => winterAt('2027-02-09', '06:00'),
  night: () => winterAt('2027-02-09', '23:30'),
  lastDay: () => winterAt('2027-02-13', '09:00'),
  ended: () => winterAt('2027-02-20', '09:00', { showEnded: true }),
  noRows: () => winterAt('2027-02-09', '10:05', { trip: { itinerary_days: [], extras: {} } }),
  longNames: () => winterAt('2027-02-09', '10:05', { trip: { title: 'A winter trip with a name much longer than the footer of the glasses has room for' } }),
};

describe('the limits of the display', () => {
  it('holds on every day, in both rail modes, dim on and off', () => {
    for (const [name, make] of Object.entries(MOMENTS)) {
      for (const look of LOOKS) expect([name, look.rail, look.dim, specProblems(draw(make(), look), fakeMeasure)]).toEqual([name, look.rail, look.dim, []]);
    }
  });

  it('has no image at all in dots mode, and three at most when drawn', () => {
    for (const make of Object.values(MOMENTS)) {
      expect(draw(make(), DOTS).images).toEqual([]);
      expect(draw(make(), DRAWN).images.length).toBeLessThanOrEqual(3);
    }
  });
});

describe('Now, the day view of today', () => {
  const spec = draw(midMorning());

  it('heads the page with the state word, the date and the day of the trip', () => {
    expect(box(spec, 'head').content).toBe('Today   Tue 9 Feb   Day 2 of 6');
    expect(box(spec, 'clock').content).toBe('10:05');
    expect(box(spec, 'foot').content).toBe('Tap Menu   Double tap Exit   Shinshū winter   Synced 10:02');
  });

  it('shows what has passed first and dim, though an open row stands before it in the day', () => {
    // The day reads check out, luggage, temple; at 10:05 the check out is still open.
    expect(lines(spec, 'ptimes')).toEqual(['09:00']);
    expect(lines(spec, 'pnames')).toEqual(['Zenkō-ji morning visit']);
    expect(box(spec, 'pnames')).toMatchObject({ id: 4, x: 116, y: 30, w: 456, h: 27, color: 1, capture: false });
    expect(lines(spec, 'anames')[0]).toBe('Check out   Nagano Station Inn');
  });

  it('gives the next stop two lines: its facts, then the countdown and the facts left over', () => {
    expect(lines(spec, 'atimes').slice(0, 3)).toEqual([' ', '10:40', ' ']);
    expect(lines(spec, 'anames').slice(1, 3)).toEqual(['Nagano to Matsumoto   JR Central   About 50 min', 'In 35 min   Booked']);
    expect(box(spec, 'anames')).toMatchObject({ id: 6, y: 63, h: 7 * 27, color: 4, capture: true });
  });

  it('boxes the next stop where its two lines stand', () => {
    expect(box(spec, 'box')).toMatchObject({ id: 7, x: 0, w: 576, y: 63 + 27 + 2, h: 55, border: 2, borderColor: 12, radius: 8, content: ' ' });
    const first = draw(winterAt('2027-02-09', '06:00', { trip: { extras: {} } }));
    expect(box(first, 'box')).toMatchObject({ y: 26, h: 61 });
    // An open row right above the next one: the edge runs in the clear band under its letters,
    // 2 px below the top of the next row's line, and the box ends where it always does.
    const tight = box(spec, 'box');
    expect(tight.y + tight.h).toBe(63 + 27 + 57);
    expect(box(first, 'ptimes')).toBeUndefined();
  });

  it('keeps eight lines: the earliest passed rows go first, one stays', () => {
    // Nine lines at 10:05 (two passed, seven open): the luggage row, passed first, gives way.
    expect(lines(spec, 'pnames')).toHaveLength(1);
    expect(lines(spec, 'pnames').length + lines(spec, 'anames').length).toBe(8);
    expect(box(spec, 'foot').content).not.toContain('More');
  });

  it('then drops rows from the end, never the next one, and counts them in the footer', () => {
    const long = draw(longDay());
    expect(lines(long, 'pnames')).toHaveLength(1);
    expect(lines(long, 'anames')).toHaveLength(7);
    expect(lines(long, 'anames')[1]).toBe('In 50 min');
    expect(lines(long, 'anames').at(-1)).toBe('Night walk in yukata');
    expect(box(long, 'foot').content).toBe('Tap Menu   Double tap Exit   More 2   Shinshū   Synced 10:02');
  });

  it('shows passed rows bright when dim is off', () => {
    expect(box(draw(midMorning(), { rail: 'drawn', dim: false }), 'pnames').color).toBe(4);
  });

  it('when everything has passed the passed group takes the input', () => {
    // Without a stay there is no check in left open at night.
    const night = draw(winterAt('2027-02-09', '23:30', { trip: { extras: {} } }));
    expect(box(night, 'pnames')).toMatchObject({ capture: true, color: 1 });
    expect(box(night, 'anames')).toBeUndefined();
    expect(box(night, 'box')).toBeUndefined();
    expect(night.containers.filter((entry) => entry.capture)).toHaveLength(1);
  });
});

describe('the rail', () => {
  const spec = draw(midMorning());
  const discs = (image, size) => image.ops.filter((op) => op.op === 'ellipse' && op.w === size);

  it('is two halves of one column beside the times, and the pips', () => {
    expect(spec.images.map((image) => [image.id, image.name, image.x, image.y, image.w, image.h])).toEqual([
      [10, 'pips', 4 + fakeMeasure.width('Today   Tue 9 Feb   Day 2 of 6') + 24, 4, 122, 20], [11, 'railA', 62, 30, 48, 111], [12, 'railB', 62, 141, 48, 111],
    ]);
  });

  it('has a node at the middle of each row line, 6 px lower under the passed group', () => {
    const a = picture(spec, 'railA');
    expect(discs(a, 9).map((op) => op.y + 4)).toEqual([13]);
    expect(discs(a, 13).map((op) => op.y + 6)).toEqual([27 + 13 + 6]);
    expect(discs(a, 21).map((op) => op.y + 10)).toEqual([2 * 27 + 13 + 6]);
  });

  it('has no node for the second line of the next row', () => {
    const nodes = [...discs(picture(spec, 'railA'), 13), ...discs(picture(spec, 'railB'), 13)].map((op) => op.y + 6);
    expect(nodes).toHaveLength(5);
    expect(discs(picture(spec, 'railA'), 13).map((op) => op.y + 6)).not.toContain(3 * 27 + 13 + 6);
  });

  it('is the same picture a minute later, so a tick sends nothing', () => {
    const later = draw(winterAt('2027-02-09', '10:06'));
    expect(later.images).toEqual(spec.images);
    expect(lines(later, 'anames')[2]).toBe('In 34 min   Booked');
  });

  it('dots the line on when rows were left out at the end', () => {
    const dotted = (image) => image.ops.filter((op) => op.op === 'rect' && op.w === 2 && op.h === 3).length;
    expect(dotted(picture(draw(longDay()), 'railB'))).toBeGreaterThan(0);
    expect(dotted(picture(spec, 'railB'))).toBe(0);
  });

  it('a short day sends one half only', () => {
    expect(draw(beforeTrip()).images.map((image) => image.name)).toEqual(['pips', 'railA']);
  });
});

describe('dots mode', () => {
  const spec = draw(midMorning(), DOTS);

  it('starts each line with the mark of its row, in a wider column', () => {
    expect(box(spec, 'anames')).toMatchObject({ x: 66, w: 506 });
    expect(lines(spec, 'pnames')).toEqual([`${MARKS.passed} Zenkō-ji morning visit`]);
    expect(lines(spec, 'anames')[0]).toBe(`${MARKS.later} Check out   Nagano Station Inn`);
    expect(lines(spec, 'anames')[1].startsWith(`${MARKS.next} Nagano to Matsumoto`)).toBe(true);
  });

  it('moves the second line of the next row in by the width of a mark', () => {
    const second = lines(spec, 'anames')[2];
    const indent = second.length - second.trimStart().length;
    expect(fakeMeasure.width(' '.repeat(indent))).toBe(fakeMeasure.width(`${MARKS.later} `));
    expect(second.trimStart().startsWith('In 35 min')).toBe(true);
    // The real font: a mark is 20 px and a space 5, so five spaces stand under mark and space.
    const real = { hasGlyph: fakeMeasure.hasGlyph, width: (words) => [...words].reduce((sum, char) => sum + (char === ' ' ? 5 : Object.values(MARKS).includes(char) ? 20 : 11), 0) };
    const line = dayScreen(midMorning(), VIEW, real, DOTS).containers.find((entry) => entry.name === 'anames').content.split('\n')[2];
    expect(line.startsWith('     In 35 min')).toBe(true);
  });

  it('uses the three marks the font has, and not the banned black circle', () => {
    expect(Object.values(MARKS).map((mark) => mark.codePointAt(0))).toEqual([0x25a0, 0x25c6, 0x25c7]);
  });
});

describe('a day that is not today', () => {
  it('is one plain group: nothing passed, nothing boxed, no countdown', () => {
    const spec = draw(otherDay());
    expect(box(spec, 'head').content).toBe('In 2 days   Thu 11 Feb   Day 4 of 6');
    expect(spec.containers.map((entry) => entry.name)).toEqual(['head', 'clock', 'atimes', 'anames', 'foot']);
    expect(box(spec, 'anames')).toMatchObject({ y: 30, color: 3, capture: true });
    expect(lines(spec, 'anames')).toHaveLength(8);
    expect(box(spec, 'anames').content).not.toContain('min   ');
    expect(box(spec, 'foot').content).toContain('Double tap Today');
    expect(lines(draw(otherDay(), DOTS), 'anames').every((line) => line.startsWith(MARKS.later))).toBe(true);
  });

  it('before the trip the root is day 1, and double tap leaves', () => {
    const spec = draw(beforeTrip());
    expect(box(spec, 'head').content).toBe('In 31 days   Mon 8 Feb   Day 1 of 6');
    expect(box(spec, 'foot').content).toContain('Double tap Exit');
    expect(box(spec, 'box')).toBeUndefined();
  });

  it('another day of a trip not yet started goes back with a double tap', () => {
    expect(box(draw(winterAt('2027-01-08', '10:05', { date: '2027-02-10' })), 'foot').content).toContain('Double tap Back');
  });

  it('a day with no row says so in one labelled line', () => {
    const spec = draw(MOMENTS.noRows());
    expect(box(spec, 'anames').content).toBe('Stops   None');
    expect(spec.images.map((image) => image.name)).toEqual(['pips']);
  });
});

describe('the footer of the day', () => {
  it('says Syncing while a read runs and Sync failed after one failed', () => {
    expect(box(draw(midMorning(), DRAWN, { syncing: true, synced: '10:02' }), 'foot').content).toContain('Syncing');
    expect(box(draw(winterAt('2027-02-09', '10:05', { syncFailed: true })), 'foot').content).toContain('Sync failed   Synced 10:02');
  });

  it('cuts a long trip name at a word before anything else gives way', () => {
    expect(box(draw(MOMENTS.longNames()), 'foot').content).toBe('Tap Menu   Double tap Exit   A winter trip   Synced 10:02');
  });
});
