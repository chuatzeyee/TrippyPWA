// The select mode of a day page: one row bright, the others low, in fixed boxes. Invented trips.
import { describe, it, expect } from 'vitest';
import { fakeMeasure, shapedMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { selectScreen, dayScreen } from './views.js';
import { SELECT } from './screen-select.js';
import { MENU_KEY, selectOrder } from './select-rows.js';
import { MARKS, WORDS, ICON, SEP } from './words.js';
import { winterAt, midMorning, longDay, otherDay, beforeTrip, LOOKS, DRAWN, DOTS, VIEW, box, lines, picture, headParts, footParts } from './test-models.js';

const draw = (model, key, look = DRAWN, measure = fakeMeasure, overlap, cursor) => selectScreen(model, { ...VIEW, key }, measure, look, overlap, cursor);
const HINTS = [WORDS.swipeMove, WORDS.tapOpen, WORDS.back, WORDS.holdMenu];
const BLANK = ' ';
const oneRow = () => winterAt('2027-02-12', '08:00', { trip: { extras: {} } });
const noRows = () => winterAt('2027-02-09', '10:05', { trip: { itinerary_days: [], extras: {} } });
const MOMENTS = {
  midMorning, longDay, otherDay, beforeTrip, oneRow, noRows,
  dawn: () => winterAt('2027-02-11', '06:00'), evening: () => winterAt('2027-02-11', '19:00'), night: () => winterAt('2027-02-09', '23:30'),
  ended: () => winterAt('2027-02-20', '09:00', { showEnded: true }),
};
// Everything of a box but its words: what a rebuild is decided by (render.js).
const frames = (spec) => spec.containers.map(({ content, ...frame }) => frame);
const lit = (spec, name) => lines(spec, name).map((line, i) => (line === BLANK ? -1 : i)).filter((i) => i >= 0);

describe('the limits of the display', () => {
  it('holds for every key of every day, in both rail modes, dim on and off, in both fonts', () => {
    let seen = 0;
    for (const [name, make] of Object.entries(MOMENTS)) {
      const model = make();
      for (const key of selectOrder(model)) {
        for (const look of LOOKS) {
          for (const measure of [fakeMeasure, shapedMeasure]) {
            seen += 1;
            const spec = draw(model, key, look, measure);
            expect([name, key, look.rail, specProblems(spec, measure)]).toEqual([name, key, look.rail, []]);
          }
        }
      }
    }
    expect(seen).toBeGreaterThan(400);
  });

  it('is seven texts in every state, the four columns always eight lines in a box of eight', () => {
    for (const make of Object.values(MOMENTS)) {
      const model = make();
      for (const key of selectOrder(model)) {
        const spec = draw(model, key);
        expect(spec.containers.map((entry) => [entry.id, entry.name])).toEqual([[1, 'head'], [2, 'clock'], [3, 'dtimes'], [4, 'dnames'], [5, 'stimes'], [6, 'snames'], [9, 'foot']]);
        for (const name of ['dtimes', 'dnames', 'stimes', 'snames']) expect([key, name, lines(spec, name).length, box(spec, name).h]).toEqual([key, name, 8, 216]);
        expect(spec.containers.filter((entry) => entry.capture).map((entry) => entry.name)).toEqual(['dnames']);
      }
    }
  });

  it('has the pictures of the plain page and no more (four at most), and none in dots mode', () => {
    for (const make of Object.values(MOMENTS)) {
      const model = make();
      const plain = dayScreen(model, VIEW, fakeMeasure, DRAWN).images.map((entry) => entry.name);
      const spec = draw(model, selectOrder(model)[0]);
      expect(spec.images.length).toBeLessThanOrEqual(4);
      expect(spec.images.map((entry) => entry.name).slice(0, 2)).toEqual(['logo', 'status']);
      if (spec.page === dayScreen(model, VIEW, fakeMeasure, DRAWN).page) expect(spec.images.map((entry) => entry.name)).toEqual(plain);
      expect(draw(model, selectOrder(model)[0], DOTS).images).toEqual([]);
    }
  });
});

describe('the selected row', () => {
  const model = midMorning();
  const spec = draw(model, 'stop:b3');

  it('stands alone in the bright pair, and is blank at its line in the low pair', () => {
    expect(lines(spec, 'stimes')).toEqual([BLANK, BLANK, BLANK, BLANK, '12:30', BLANK, BLANK, BLANK]);
    expect(lines(spec, 'snames')).toEqual([BLANK, BLANK, BLANK, BLANK, 'Soba lunch   Booked 12:30 for 2', BLANK, BLANK, BLANK]);
    expect(lines(spec, 'dtimes')).toEqual(['09:00', BLANK, '10:40', BLANK, BLANK, '14:00', '16:00', BLANK]);
    expect(lines(spec, 'dnames')[4]).toBe(BLANK);
    expect(lines(spec, 'dnames')[0]).toBe('Zenkō-ji morning visit');
  });

  it('no line is lit in both pairs, for any key of any day: nothing is drawn twice', () => {
    for (const make of Object.values(MOMENTS)) {
      const day = make();
      for (const key of selectOrder(day)) {
        for (const look of [DRAWN, DOTS]) {
          const made = draw(day, key, look);
          for (const [low, bright] of [['dtimes', 'stimes'], ['dnames', 'snames']]) expect(lit(made, low).filter((i) => lit(made, bright).includes(i))).toEqual([]);
          expect([key, lit(made, 'snames').length + lit(made, 'stimes').length > 0]).toEqual([key, true]);
        }
      }
    }
  });

  it('is bright (level 4) and every other row low: level 1, or 2 with Dim passed rows off', () => {
    expect(['dtimes', 'dnames', 'stimes', 'snames'].map((name) => box(spec, name).color)).toEqual([1, 1, 4, 4]);
    const plain = draw(model, 'stop:b3', { rail: 'drawn', dim: false });
    expect(['dtimes', 'dnames', 'stimes', 'snames'].map((name) => box(plain, name).color)).toEqual([2, 2, 4, 4]);
  });

  it('the next stop is selected as one row of two lines, both bright, and has no box', () => {
    const next = draw(model, 'train:b2');
    expect(lines(next, 'snames').slice(2, 4)).toEqual(['Nagano to Matsumoto   JR Central   About 50 min', 'In 35 min   Booked']);
    expect(lines(next, 'stimes').slice(2, 4)).toEqual(['10:40', BLANK]);
    expect(lines(next, 'dnames').slice(2, 4)).toEqual([BLANK, BLANK]);
    for (const made of [next, spec]) expect(made.containers.some((entry) => entry.name === 'box' || entry.border)).toBe(false);
    // Selected or not, the countdown line is on the page.
    expect(lines(spec, 'dnames')[3]).toBe('In 35 min   Booked');
  });

  it('a row with no time is selected by its words alone', () => {
    const untimed = draw(model, 'checkout:0');
    expect(lit(untimed, 'stimes')).toEqual([]);
    expect(lines(untimed, 'snames')[1]).toBe('Check out   Nagano Station Inn');
  });

  it('shows the rows in the order of the plain page, on the same lines', () => {
    const plain = dayScreen(model, VIEW, fakeMeasure, DRAWN);
    const both = (made, low, bright) => lines(made, low).map((line, i) => (line === BLANK ? lines(made, bright)[i] : line));
    expect(both(spec, 'dnames', 'snames')).toEqual([...lines(plain, 'pnames'), ...lines(plain, 'anames')]);
    expect(both(spec, 'dtimes', 'stimes')).toEqual([...lines(plain, 'ptimes'), ...lines(plain, 'atimes')]);
  });
});

describe('where the rows stand', () => {
  it('30 px down, or 36 on a page with passed and open rows, so the open rows stand where the plain page has them', () => {
    expect(box(draw(midMorning(), 'stop:b3'), 'dnames')).toMatchObject({ x: 116, y: 36, w: 456, h: 216 });
    expect(box(draw(midMorning(), 'stop:b3'), 'dtimes')).toMatchObject({ x: 4, y: 36, w: 56, h: 216 });
    expect(box(draw(otherDay(), 'stop:d2'), 'dnames').y).toBe(30);
    expect(box(draw(longDay(), 'stop:d2'), 'dnames').y).toBe(30);
    expect(box(draw(longDay(), 'stop:d6'), 'dnames').y).toBe(36);
    const plain = dayScreen(midMorning(), VIEW, fakeMeasure, DRAWN);
    expect(box(plain, 'anames').y).toBe(36 + 27);
  });

  it('the same boxes for every key of a page: a move changes words only', () => {
    for (const make of Object.values(MOMENTS)) {
      const model = make();
      const byPage = new Map();
      for (const key of selectOrder(model)) {
        for (const look of [DRAWN, DOTS]) {
          const spec = draw(model, key, look);
          const at = `${look.rail}${spec.page}`;
          if (!byPage.has(at)) byPage.set(at, spec);
          expect([key, frames(spec)]).toEqual([key, frames(byPage.get(at))]);
          expect(spec.images.map(({ ops, ...frame }) => frame)).toEqual(byPage.get(at).images.map(({ ops, ...frame }) => frame));
        }
      }
    }
  });

  it('in dots mode the mark of a row rides with it, low or bright, and the second line of the next stop is moved in', () => {
    const spec = draw(midMorning(), 'stop:b3', DOTS);
    expect(box(spec, 'dnames')).toMatchObject({ x: 66, w: 506 });
    expect(lines(spec, 'snames')[4]).toBe(`${MARKS.later} Soba lunch   Booked 12:30 for 2`);
    expect(lines(spec, 'dnames')[0]).toBe(`${MARKS.passed} Zenkō-ji morning visit`);
    expect(lines(spec, 'dnames')[2].startsWith(`${MARKS.next} Nagano to Matsumoto`)).toBe(true);
    expect(lines(spec, 'dnames')[3]).toMatch(/^ {2,}In 35 min/);
    expect(headParts(spec).slice(0, 2)).toEqual(['Trippy', 'Select']);
  });
});

describe('the Menu row', () => {
  it('reads Menu in the time column, one blank line after the last row when there is room', () => {
    const before = draw(beforeTrip(), 'stop:a2');
    expect(lines(before, 'dtimes')).toEqual(['15:30', BLANK, BLANK, BLANK, 'Menu', BLANK, BLANK, BLANK]);
    expect(lines(before, 'dnames')[4]).toBe(BLANK);
    const on = draw(beforeTrip(), MENU_KEY);
    expect(lines(on, 'stimes')).toEqual([BLANK, BLANK, BLANK, BLANK, 'Menu', BLANK, BLANK, BLANK]);
    expect(lit(on, 'snames')).toEqual([]);
    expect(lines(on, 'dtimes')[4]).toBe(BLANK);
  });

  it('stands right under the last row when seven lines are taken, and on the last line of a full page only while selected', () => {
    const dawn = winterAt('2027-02-11', '06:00');
    expect(lines(draw(dawn, 'checkin:2'), 'dtimes')[7]).toBe('Menu');
    const full = midMorning();
    expect(lines(draw(full, 'checkin:1'), 'dtimes')).not.toContain('Menu');
    const on = draw(full, MENU_KEY);
    expect(lines(on, 'stimes')[7]).toBe('Menu');
    // The first row gave way; the others moved up one line, in the same boxes.
    expect(lines(on, 'dnames').slice(0, 2)).toEqual(['Check out   Nagano Station Inn', 'Nagano to Matsumoto   JR Central   About 50 min']);
    expect(frames(on)).toEqual(frames(draw(full, 'checkin:1')));
    expect(on.images.map((entry) => entry.name)).toEqual(['logo', 'status', 'railA', 'railB']);
  });

  it('is not on an earlier page of a long day', () => {
    for (const key of ['checkout:1', 'stop:d3', 'stop:d6']) expect(JSON.stringify(draw(longDay(), key).containers.filter((entry) => entry.name !== 'foot'))).not.toContain('Menu');
  });

  it('a day of no rows that is still in select mode shows the Menu row alone', () => {
    const spec = draw(noRows(), MENU_KEY);
    expect(lines(spec, 'stimes')[0]).toBe('Menu');
    expect(spec.images.map((entry) => entry.name)).toEqual(['logo', 'status']);
    expect(spec.picks).toEqual([MENU_KEY]);
  });
});

describe('the header and the footer', () => {
  it('heads the page Select, then the day as the day page does', () => {
    expect(headParts(draw(midMorning(), 'stop:b3'))).toEqual(['Select', 'Tue 9 Feb', 'Day 2 of 6']);
    expect(headParts(draw(otherDay(), 'stop:d2'))).toEqual(['Select', 'Thu 11 Feb', 'Day 4 of 6']);
  });

  it('reads Move, Open, Back, then which end of the day the stop is, then the page', () => {
    const model = longDay();
    expect(footParts(draw(model, 'checkout:1'))).toEqual([...HINTS, 'First stop', 'Page 1 of 3']);
    expect(footParts(draw(model, 'stop:d6'))).toEqual([...HINTS, 'Page 2 of 3']);
    expect(footParts(draw(model, 'checkin:2'))).toEqual([...HINTS, 'Last stop', 'Page 3 of 3']);
    expect(lines(draw(model, 'checkin:2'), 'dtimes')).toContain('Menu');
    expect(footParts(draw(model, MENU_KEY))).toEqual([...HINTS, 'Page 3 of 3']);
    expect(footParts(draw(midMorning(), 'stop:b1'))).toEqual([...HINTS, 'First stop']);
    expect(box(draw(midMorning(), 'stop:b3'), 'foot').content).toBe(`${ICON.swipe} Move${SEP}${ICON.tap} Open${SEP}${ICON.double} Back${SEP}${ICON.hold} Menu`);
  });

  it('on the last stop of a full page, where the Menu row is not in view, it says Menu below', () => {
    const full = midMorning();
    const spec = draw(full, 'checkin:1');
    expect(lines(spec, 'dtimes')).not.toContain('Menu');
    expect(footParts(spec)).toEqual([...HINTS, 'Menu below']);
    // One row up it says nothing, and on the Menu row nothing either.
    expect(footParts(draw(full, 'stop:b4'))).toEqual(HINTS);
    expect(footParts(draw(full, MENU_KEY))).toEqual(HINTS);
    // With the page words it still fits, in both fonts (the limits test walks every key).
    for (const make of Object.values(MOMENTS)) {
      const model = make();
      const last = selectOrder(model).at(-2);
      if (!last) continue;
      const made = draw(model, last);
      const shown = lines(made, 'dtimes').includes('Menu');
      expect([last, footParts(made).includes('Menu below')]).toEqual([last, !shown]);
    }
  });

  it('Menu below outlasts the page words when the footer has no room for both: it is the one way a full page tells of its Menu', () => {
    const wide = { ...shapedMeasure, width: (words) => shapedMeasure.width(words) * 1.12 };
    const model = winterAt('2027-02-11', '18:49');
    const last = selectOrder(model).at(-2);
    expect(footParts(draw(model, last))).toEqual([...HINTS, 'Menu below', 'Page 2 of 2']);
    // The long press hint is the first to give way.
    expect(footParts(draw(model, last, DRAWN, wide))).toEqual([...HINTS.slice(0, 3), 'Menu below']);
  });

  it('a day of one row says One stop', () => {
    const model = oneRow();
    expect(selectOrder(model)).toEqual(['stop:e1', MENU_KEY]);
    expect(footParts(draw(model, 'stop:e1'))).toEqual([...HINTS, 'One stop']);
    expect(footParts(draw(model, MENU_KEY))).toEqual(HINTS);
    // The one row is the next stop, on two lines; a blank line, then the Menu.
    expect(lines(draw(model, 'stop:e1'), 'dtimes')).toEqual([BLANK, BLANK, BLANK, 'Menu', BLANK, BLANK, BLANK, BLANK]);
  });

  it('says the key it stands on, the keys it walks, its page and whether the day page under it is Home', () => {
    const spec = selectScreen(longDay(), { ...VIEW, key: 'stop:d2', page: null }, fakeMeasure, DRAWN);
    expect([spec.name, spec.key, spec.page, spec.pages, spec.home]).toEqual(['select', 'stop:d2', 0, 3, true]);
    expect(spec.picks).toEqual(selectOrder(longDay()));
    expect(selectScreen(longDay(), { ...VIEW, key: 'stop:d2', page: 0 }, fakeMeasure, DRAWN).home).toBe(false);
    // A key no page shows stands on the next row one does.
    expect(draw(midMorning(), 'send:0').key).toBe('stop:b1');
  });
});

describe('the rail in select mode', () => {
  const greys = (spec) => new Set(spec.images.filter((entry) => entry.name.startsWith('rail')).flatMap((entry) => entry.ops.flatMap((op) => [op.fill, op.outline])).filter((grey) => grey !== undefined));

  it('never changes with the selection: the same pictures for every key of a window', () => {
    const model = midMorning();
    const rails = (key) => draw(model, key).images.filter((entry) => entry.name.startsWith('rail'));
    for (const key of ['stop:b1', 'checkout:0', 'train:b2', 'stop:b4', 'checkin:1']) expect(rails(key)).toEqual(rails('stop:b3'));
    // The Menu row of a full page shows other rows: the rail follows the rows, in the same frames.
    expect(rails(MENU_KEY)).not.toEqual(rails('stop:b3'));
    expect(rails(MENU_KEY).map(({ ops, ...frame }) => frame)).toEqual(rails('stop:b3').map(({ ops, ...frame }) => frame));
  });

  it('is quiet: no grey of it is as bright as the selected row, and the plain page keeps its own', () => {
    expect([...greys(draw(midMorning(), 'stop:b3'))].sort((a, b) => a - b)).toEqual([0, 90, 150]);
    expect(greys(dayScreen(midMorning(), VIEW, fakeMeasure, DRAWN)).has(255)).toBe(true);
  });

  it('has the nodes of the plain page, moved down with the rows', () => {
    // The nodes stand on the line of the rail, at the left of the picture; the marks of the rows beside them.
    const rings = (spec) => spec.images.filter((entry) => entry.name.startsWith('rail')).flatMap((entry) => entry.ops.filter((op) => op.op === 'ellipse' && op.x < 24).map((op) => [entry.y + op.y, op.w]));
    const plain = rings(dayScreen(midMorning(), VIEW, fakeMeasure, DRAWN));
    const select = rings(draw(midMorning(), 'stop:b3'));
    expect(select).toHaveLength(plain.length);
    // One passed row on this page: its node sits 6 px lower, the open ones where they were.
    expect(select.map(([y], i) => y - plain[i][0])).toEqual([6, ...Array(plain.length - 1).fill(0)]);
    expect(select.map(([, w]) => w)).toEqual(plain.map(([, w]) => w));
    expect(picture(draw(midMorning(), 'stop:b3'), 'railA')).toMatchObject({ id: 11, x: 62, y: 30, w: 48, h: 111 });
  });
});

describe('the fallback without overlap', () => {
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  it('is on by default, and off gives at most seven boxes of which no two overlap', () => {
    expect(SELECT.overlap).toBe(true);
    for (const make of Object.values(MOMENTS)) {
      const model = make();
      for (const key of selectOrder(model)) {
        for (const look of [DRAWN, DOTS]) {
          const spec = draw(model, key, look, fakeMeasure, false);
          expect([key, specProblems(spec, fakeMeasure)]).toEqual([key, []]);
          expect(spec.containers.length).toBeLessThanOrEqual(7);
          const boxes = spec.containers;
          boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect([key, a.name, b.name, overlaps(a, b)]).toEqual([key, a.name, b.name, false])));
          expect(spec.containers.filter((entry) => entry.capture).map((entry) => entry.name)).toEqual(['snames']);
        }
      }
    }
  });

  it('keeps the selected row bright in a box of its own, its time low, and the Menu in the names column', () => {
    const spec = draw(midMorning(), 'train:b2', DRAWN, fakeMeasure, false);
    expect(box(spec, 'snames')).toMatchObject({ y: 36 + 2 * 27, h: 54, color: 4 });
    expect(lines(spec, 'snames')).toEqual(['Nagano to Matsumoto   JR Central   About 50 min', 'In 35 min   Booked']);
    expect(box(spec, 'dtimes').color).toBe(1);
    expect(lines(spec, 'dtimes')[2]).toBe('10:40');
    expect([box(spec, 'dnames').h, box(spec, 'anames').h]).toEqual([54, 108]);
    const menu = draw(beforeTrip(), MENU_KEY, DRAWN, fakeMeasure, false);
    expect(box(menu, 'snames').content).toBe('Menu');
    expect(lines(menu, 'dtimes')).not.toContain('Menu');
  });
});

describe('the mark of the selected row, behind SELECT.cursor', () => {
  const marked = (model, key, look = DRAWN, overlap = true) => draw(model, key, look, fakeMeasure, overlap, true);
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  it('is off by default: brightness alone, as asked, and the names at their whole width', () => {
    expect(SELECT.cursor).toBe(false);
    expect(box(draw(midMorning(), 'stop:b3'), 'cursor')).toBeUndefined();
  });

  it('on, it is an eighth text: the focus mark on the first line of the selected row, at the right edge, the names 28 px narrower', () => {
    const spec = marked(midMorning(), 'train:b2');
    expect(spec.containers.map((entry) => entry.name)).toEqual(['head', 'clock', 'dtimes', 'dnames', 'stimes', 'snames', 'cursor', 'foot']);
    expect(box(spec, 'cursor')).toMatchObject({ id: 7, x: 548, y: 36, w: 24, h: 216, color: 4 });
    expect(lines(spec, 'cursor')).toEqual([BLANK, BLANK, ICON.focus, BLANK, BLANK, BLANK, BLANK, BLANK]);
    expect(box(spec, 'dnames')).toMatchObject({ x: 116, w: 428 });
    expect(lines(marked(midMorning(), MENU_KEY), 'cursor')[7]).toBe(ICON.focus);
    expect(box(marked(midMorning(), 'stop:b3', DOTS), 'dnames')).toMatchObject({ x: 66, w: 478 });
  });

  it('holds the limits for every key of every day, the same boxes for every key of a page, and overlaps no names', () => {
    for (const make of Object.values(MOMENTS)) {
      const model = make();
      for (const key of selectOrder(model)) {
        for (const look of [DRAWN, DOTS]) {
          for (const overlap of [true, false]) {
            const spec = marked(model, key, look, overlap);
            expect([key, specProblems(spec, fakeMeasure), specProblems(draw(model, key, look, shapedMeasure, overlap, true), shapedMeasure)]).toEqual([key, [], []]);
            expect(spec.containers.length).toBeLessThanOrEqual(8);
            for (const other of spec.containers.filter((entry) => entry.name !== 'cursor')) expect([key, other.name, overlaps(box(spec, 'cursor'), other)]).toEqual([key, other.name, false]);
          }
          if (model.rows.length) expect(frames(marked(model, key, look))).toEqual(frames(marked(model, selectOrder(model).find((other) => marked(model, other, look).page === marked(model, key, look).page), look)));
        }
      }
    }
  });
});
