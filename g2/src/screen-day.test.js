import { describe, it, expect } from 'vitest';
import { fakeMeasure, shapedMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { dayScreen } from './views.js';
import { MARKS, WORDS, ICON, SEP } from './words.js';
import { winterAt, midMorning, longDay, otherDay, beforeTrip, LOOKS, DRAWN, DOTS, VIEW, box, lines, picture, headParts, footParts } from './test-models.js';

const draw = (model, look = DRAWN, view = VIEW) => dayScreen(model, view, fakeMeasure, look);
const drawPage = (model, page, look = DRAWN, measure = fakeMeasure) => dayScreen(model, { ...VIEW, page }, measure, look);
const [SWIPE, MENU, EXIT, HOME, HOLD] = [WORDS.swipeDays, WORDS.tapSelect, WORDS.holdMenu, WORDS.toHome, WORDS.holdMenu];
const DATES = ['2027-02-08', '2027-02-09', '2027-02-10', '2027-02-11', '2027-02-12', '2027-02-13'];
const ended = () => winterAt('2027-02-20', '09:00', { showEnded: true });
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

  it('the container that takes the input never overflows: every page of every day, at four hours, in both fonts and both rail modes', () => {
    let pages = 0;
    for (const measure of [fakeMeasure, shapedMeasure]) {
      for (const now of ['06:00', '10:05', '13:40', '23:30']) {
        for (const date of DATES) {
          const model = winterAt('2027-02-11', now, { date });
          for (const look of [DRAWN, DOTS]) {
            const count = drawPage(model, null, look, measure).pages;
            for (let page = 0; page < count; page += 1) {
              pages += 1;
              const spec = drawPage(model, page, look, measure);
              const where = [date, now, look.rail, page];
              expect([...where, specProblems(spec, measure)]).toEqual([...where, []]);
              const takers = spec.containers.filter((entry) => entry.capture);
              expect([...where, takers.length]).toEqual([...where, 1]);
              const taker = takers[0];
              const shown = taker.content.split('\n');
              expect([...where, shown.length * 27]).toEqual([...where, taker.h]);
              expect([...where, shown.length <= 8, Math.max(...shown.map(measure.width)) <= taker.w - 8]).toEqual([...where, true, true]);
              expect(['anames', 'pnames']).toContain(taker.name);
            }
          }
        }
      }
    }
    expect(pages).toBeGreaterThan(100);
  });

  it('has no image at all in dots mode, and four at most when drawn: the logo, the status picture and the rail', () => {
    for (const make of Object.values(MOMENTS)) {
      expect(draw(make(), DOTS).images).toEqual([]);
      const drawn = draw(make(), DRAWN);
      expect(drawn.images.length).toBeLessThanOrEqual(4);
      expect(drawn.images.slice(0, 2).map((image) => image.name)).toEqual(['logo', 'status']);
      expect(drawn.containers.length).toBeLessThanOrEqual(8);
    }
  });

  it('starts the header with Trippy in dots mode, with the sync mark before the time', () => {
    const spec = draw(midMorning(), DOTS);
    expect(headParts(spec)).toEqual(['Trippy', 'Home', 'Tue 9 Feb', 'Day 2 of 6']);
    expect(box(spec, 'clock')).toMatchObject({ x: 486, content: `${ICON.sync} 10:05` });
    expect(box(draw(winterAt('2027-02-09', '10:05', { syncFailed: true }), DOTS), 'clock').content).toBe(`${ICON.syncBroken} 10:05`);
  });
});

describe('Now, the day view of today', () => {
  const spec = draw(midMorning());

  it('heads the page with Home, the date and the day of the trip', () => {
    expect(headParts(spec)).toEqual(['Home', 'Tue 9 Feb', 'Day 2 of 6']);
    expect(box(spec, 'clock').content).toBe('10:05');
    expect(box(spec, 'foot').content).toBe(`${ICON.swipe} Days${SEP}${ICON.tap} Select${SEP}${ICON.hold} Menu${SEP}Shinshū winter`);
    expect(spec).toMatchObject({ pages: 1, page: 0, home: true });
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

  it('keeps eight lines: the earliest passed rows give way, one stays; one row left over is no page of its own', () => {
    // Nine lines at 10:05 (two passed, seven open): the luggage row, passed first, has no room.
    expect(lines(spec, 'pnames')).toHaveLength(1);
    expect(lines(spec, 'pnames').length + lines(spec, 'anames').length).toBe(8);
    expect(box(spec, 'foot').content).not.toContain('Page');
    expect(drawPage(midMorning(), 0)).toEqual(spec);
  });

  it('a long today is three pages in the order of the day, Home in the middle', () => {
    const long = draw(longDay());
    expect(long).toMatchObject({ pages: 3, page: 1, home: true });
    expect(lines(long, 'pnames')).toHaveLength(1);
    expect(lines(long, 'anames')).toHaveLength(7);
    expect(lines(long, 'anames')[1]).toBe('In 50 min');
    expect(lines(long, 'anames').at(-1)).toBe('Night walk in yukata');
    expect(headParts(long)).toEqual(['Home', 'Thu 11 Feb', 'Day 4 of 6']);
    expect(footParts(long).slice(0, 4)).toEqual([SWIPE, MENU, EXIT, 'Page 2 of 3']);
    const before = drawPage(longDay(), 0);
    expect(headParts(before)).toEqual(['Today', 'Thu 11 Feb', 'Day 4 of 6']);
    expect(lines(before, 'ptimes')).toEqual([' ', '08:10', '09:30', '11:00']);
    expect(before.containers.some((entry) => entry.name === 'box' || entry.name === 'anames')).toBe(false);
    expect(footParts(before).slice(0, 4)).toEqual([SWIPE, MENU, HOME, 'Page 1 of 3']);
    const after = drawPage(longDay(), 2);
    expect(headParts(after)).toEqual(['Today', 'Thu 11 Feb', 'Day 4 of 6']);
    expect(lines(after, 'anames')).toEqual(['Late bath', 'Check in   Ryokan Yukimidō']);
    expect(box(after, 'anames')).toMatchObject({ y: 30, color: 4, capture: true });
    expect(footParts(after).slice(0, 4)).toEqual([SWIPE, MENU, HOME, 'Page 3 of 3']);
    expect(box(long, 'foot').content).not.toContain('More');
  });

  it('a page asked for below zero is the last one, and one past the end too', () => {
    expect(drawPage(longDay(), -1).page).toBe(2);
    expect(drawPage(longDay(), 9).page).toBe(2);
    expect(drawPage(otherDay(), -1)).toMatchObject({ page: 1, pages: 2, home: false });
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

  it('is two halves of one column beside the times, after the logo and the status picture', () => {
    expect(spec.images.map((image) => [image.id, image.name, image.x, image.y, image.w, image.h])).toEqual([
      [14, 'logo', 2, 2, 24, 24], [10, 'status', 382, 4, 124, 20], [11, 'railA', 62, 30, 48, 111], [12, 'railB', 62, 141, 48, 111],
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

  it('dots the line on when the day goes on with another page', () => {
    const dotted = (image) => image.ops.filter((op) => op.op === 'rect' && op.w === 2 && op.h === 3).length;
    expect(dotted(picture(draw(longDay()), 'railB'))).toBeGreaterThan(0);
    expect(dotted(picture(drawPage(otherDay(), 0), 'railB'))).toBeGreaterThan(0);
    expect(dotted(picture(spec, 'railB'))).toBe(0);
    expect(drawPage(otherDay(), 1).images.filter((image) => image.name.startsWith('rail')).reduce((sum, image) => sum + dotted(image), 0)).toBe(0);
  });

  it('a short day sends one half only', () => {
    expect(draw(beforeTrip()).images.map((image) => image.name)).toEqual(['logo', 'status', 'railA']);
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
    expect(headParts(spec)).toEqual(['In 2 days', 'Thu 11 Feb', 'Day 4 of 6']);
    expect(spec.containers.map((entry) => entry.name)).toEqual(['head', 'clock', 'atimes', 'anames', 'foot']);
    expect(box(spec, 'anames')).toMatchObject({ y: 30, color: 3, capture: true });
    expect(lines(spec, 'anames')).toHaveLength(8);
    expect(box(spec, 'anames').content).not.toContain('min   ');
    expect(footParts(spec).slice(0, 4)).toEqual([SWIPE, MENU, HOME, 'Page 1 of 2']);
    expect(lines(draw(otherDay(), DOTS), 'anames').every((line) => line.startsWith(MARKS.later))).toBe(true);
  });

  it('its second page holds the rest of the day', () => {
    const spec = drawPage(otherDay(), 1);
    expect(lines(spec, 'atimes')).toEqual(['17:00', '18:30', '20:30', '21:30', ' ']);
    expect(footParts(spec).slice(0, 4)).toEqual([SWIPE, MENU, HOME, 'Page 2 of 2']);
  });

  it('a day with no row says so in one labelled line that takes the input', () => {
    const spec = draw(MOMENTS.noRows());
    expect(box(spec, 'anames')).toMatchObject({ content: 'Stops   None', capture: true, h: 27 });
    // Nothing to select there: the tap opens the Menu, and the footer says so.
    expect(footParts(spec)[1]).toBe(WORDS.tapMenu);
    expect(spec.images.map((image) => image.name)).toEqual(['logo', 'status']);
    expect(spec).toMatchObject({ pages: 1, page: 0 });
  });
});

describe('the header says which page this is', () => {
  it('starts Home only on the home page of the home day: live, before and ended trips alike', () => {
    for (const [name, make] of Object.entries({ midMorning, longDay, beforeTrip, ended, dawn: MOMENTS.dawn, night: MOMENTS.night })) {
      const model = make();
      const count = draw(model).pages;
      const words = Array.from({ length: count }, (unused, page) => headParts(drawPage(model, page))[0]);
      const home = draw(model).page;
      expect([name, words.filter((word) => word === 'Home').length, words[home], headParts(draw(model))[0]]).toEqual([name, 1, 'Home', 'Home']);
      expect([name, words.filter((word, page) => page !== home).every((word) => word === model.day.stateWord)]).toEqual([name, true]);
    }
  });

  it('another day starts with its relative word, on every page of it', () => {
    const live = (date) => winterAt('2027-02-11', '13:40', { date });
    const words = DATES.map((date) => headParts(draw(live(date)))[0]);
    expect(words).toEqual(['3 days ago', '2 days ago', 'Yesterday', 'Home', 'Tomorrow', 'In 2 days']);
    expect(headParts(drawPage(otherDay(), 1))[0]).toBe('In 2 days');
    expect(headParts(draw(winterAt('2027-01-08', '10:05', { date: '2027-02-10' })))).toEqual(['In 33 days', 'Wed 10 Feb', 'Day 3 of 6']);
    expect(headParts(draw(winterAt('2027-02-20', '09:00', { showEnded: true, date: '2027-02-09' })))[0]).toBe('11 days ago');
  });

  it('today off its home page starts Today', () => {
    expect([0, 2].map((page) => headParts(drawPage(longDay(), page))[0])).toEqual(['Today', 'Today']);
  });

  it('keeps the date and the day number in their columns whatever the page word', () => {
    const startOf = (spec, part) => 32 + shapedMeasure.width(box(spec, 'head').content.slice(0, box(spec, 'head').content.indexOf(part)));
    for (const date of DATES) {
      const model = winterAt('2027-02-11', '13:40', { date });
      const spec = dayScreen(model, VIEW, shapedMeasure, DRAWN);
      expect([date, Math.abs(startOf(spec, model.day.dateLine) - 144) <= 3, Math.abs(startOf(spec, model.day.dayOf) - 265) <= 3]).toEqual([date, true, true]);
      expect(picture(spec, 'status')).toMatchObject({ x: 382, w: 124 });
    }
  });
});

describe('the footer of the day', () => {
  const live = (date, more = {}) => winterAt('2027-02-11', '13:40', { date, ...more });

  it('reads Double tap Exit exactly when the header starts Home, else Double tap Home', () => {
    for (const make of [midMorning, longDay, otherDay, beforeTrip, ended, () => winterAt('2027-01-08', '10:05', { date: '2027-02-10' })]) {
      const model = make();
      for (let page = 0; page < draw(model).pages; page += 1) {
        const spec = drawPage(model, page);
        const home = headParts(spec)[0] === 'Home';
        expect(footParts(spec)[2] === EXIT).toBe(home);
        expect(footParts(spec).includes(HOME)).toBe(!home);
        expect(footParts(spec)).toContain(MENU);
        expect(box(spec, 'foot').content).not.toMatch(/Today|Back|Sync|More|Swipe|Tap/);
      }
    }
  });

  it('says Swipe Days first on every page a swipe can move, and names an end as a fact on the page that is one', () => {
    expect(footParts(draw(live('2027-02-10')))).toEqual([SWIPE, MENU, HOME, HOLD, 'Shinshū winter']);
    expect(footParts(draw(live('2027-02-08')))).toEqual([SWIPE, MENU, HOME, 'First day', 'Shinshū winter']);
    expect(footParts(draw(live('2027-02-13')))).toEqual([SWIPE, MENU, HOME, 'Last day', 'Shinshū winter']);
    for (const make of [midMorning, longDay, otherDay, beforeTrip, ended]) expect(footParts(draw(make()))[0]).toBe(SWIPE);
    // An end is the page, not the day: a first day of two pages ends at its first page only.
    const long = { itinerary_days: [{ id: 'x', day_number: 1, date: '2027-02-08', title: 'Long', activities: Array.from({ length: 11 }, (unused, i) => ({ id: `x${i}`, sort_order: i, start_time: `${String(8 + i).padStart(2, '0')}:00`, title: `Stop ${i}` })) }], extras: {} };
    const first = winterAt('2027-02-11', '13:40', { date: '2027-02-08', trip: { ...long, title: '' } });
    const shaped = (model, page) => footParts(dayScreen(model, { ...VIEW, page }, shapedMeasure, DRAWN));
    expect([0, 1].map((page) => shaped(first, page).slice(0, 5))).toEqual([
      [SWIPE, MENU, HOME, 'First day', 'Page 1 of 2'], [SWIPE, MENU, HOME, HOLD, 'Page 2 of 2']]);
    const one = winterAt('2027-02-08', '07:00', { trip: { ...long, end_date: '2027-02-08' } });
    expect(draw(one).pages).toBe(2);
    // With the page and the trip name the mark has no room: the header says "Day 1 of 1".
    expect([0, 1].map((page) => shaped(one, page))).toEqual([
      [SWIPE, MENU, EXIT, 'Page 1 of 2', 'Shinshū'], [SWIPE, MENU, HOME, 'Page 2 of 2', 'Shinshū']]);
    const unnamed = winterAt('2027-02-08', '07:00', { trip: { ...long, end_date: '2027-02-08', title: '' } });
    expect([0, 1].map((page) => shaped(unnamed, page))).toEqual([
      [SWIPE, MENU, EXIT, 'First day', 'Page 1 of 2'], [SWIPE, MENU, HOME, 'Last day', 'Page 2 of 2']]);
  });

  it('a trip of one day with one page says One day', () => {
    const one = winterAt('2027-02-08', '10:05', { trip: { end_date: '2027-02-08' } });
    expect(footParts(draw(one))).toEqual(['One day', MENU, EXIT, 'Shinshū winter']);
    // A trip of one day has no pips: the status picture is the sync mark alone.
    expect(picture(draw(one), 'status')).toMatchObject({ x: 486, w: 20 });
  });

  it('shows Page only when the day has more than one', () => {
    expect(box(draw(live('2027-02-10')), 'foot').content).not.toContain('Page');
    expect(footParts(draw(live('2027-02-11')))).toContain('Page 2 of 3');
  });

  it('before the trip Home carries how far off it is as a fact, and the header does not', () => {
    const spec = draw(beforeTrip());
    expect(headParts(spec)).toEqual(['Home', 'Mon 8 Feb', 'Day 1 of 6']);
    const narrow = { ...fakeMeasure, width: (words) => fakeMeasure.width(words) * 0.9 };
    expect(footParts(dayScreen(beforeTrip(), VIEW, narrow, DRAWN))).toEqual([SWIPE, MENU, EXIT, 'First day', 'In 31 days', 'Shinshū winter']);
    // In a wider font the end mark gives way to the first word of the trip name: the header says "Day 1 of 6".
    expect(footParts(spec)).toEqual([SWIPE, MENU, EXIT, 'First day', 'In 31 days', 'Shinshū']);
    expect(footParts(dayScreen(beforeTrip(), VIEW, shapedMeasure, DRAWN))).toEqual([SWIPE, MENU, EXIT, 'In 31 days', 'Shinshū']);
    const unnamed = winterAt('2027-01-08', '10:05', { trip: { title: '' } });
    expect(footParts(dayScreen(unnamed, VIEW, shapedMeasure, DRAWN))).toEqual([SWIPE, MENU, EXIT, 'First day', 'In 31 days']);
    expect(box(spec, 'box')).toBeUndefined();
    expect(footParts(draw(ended()))).toEqual([SWIPE, MENU, EXIT, 'Last day', '7 days ago', 'Shinshū']);
    expect(box(draw(midMorning()), 'foot').content).not.toContain('Today');
    expect(box(draw(winterAt('2027-01-08', '10:05', { date: '2027-02-10' })), 'foot').content).not.toContain('In 33 days');
  });

  it('says nothing of sync in words, running or failed: the mark beside the clock does', () => {
    const running = draw(live('2027-02-10'), DRAWN, { syncing: true });
    expect(footParts(running)).toEqual([SWIPE, MENU, HOME, HOLD, 'Shinshū winter']);
    const failed = draw(live('2027-02-10', { syncFailed: true }));
    expect(footParts(failed)).toEqual([SWIPE, MENU, HOME, HOLD, 'Shinshū winter']);
    expect(box(failed, 'foot').content).not.toMatch(/Sync/);
    expect(picture(failed, 'status').ops.at(-1).rows).not.toBe(picture(running, 'status').ops.at(-1).rows);
  });

  it('gives way in order when the line is too wide: the trip name to its first word, the end mark, that word, Page, the relative word', () => {
    // Home of an ended trip whose last day has two pages: every part of the footer at once.
    const stops = Array.from({ length: 11 }, (unused, i) => ({ id: `x${i}`, sort_order: i, start_time: `${String(8 + i).padStart(2, '0')}:00`, title: `Stop ${i}` }));
    const model = winterAt('2027-02-20', '09:00', { showEnded: true, trip: { extras: {}, itinerary_days: [{ id: 'x', day_number: 6, date: '2027-02-13', title: 'Long', activities: stops }] } });
    const scaled = (scale) => ({ ...fakeMeasure, width: (words) => fakeMeasure.width(words) * scale });
    const whole = box(dayScreen(model, {}, scaled(0.5), DOTS), 'foot').content;
    expect(whole.split(SEP)).toEqual([SWIPE, MENU, EXIT, 'Page 1 of 2', '7 days ago', 'Shinshū winter']);
    const parts = ['Shinshū winter', 'Shinshū', 'Page 1 of 2', '7 days ago', SWIPE, MENU, EXIT];
    const gone = [];
    // Up to the scale at which the three hints alone still fit.
    for (let scale = 0.5; scale <= 2.2; scale += 0.01) {
      const line = box(dayScreen(model, {}, scaled(scale), DOTS), 'foot').content;
      for (const words of parts) if (!line.includes(words) && !gone.includes(words)) gone.push(words);
    }
    expect(gone).toEqual(['Shinshū winter', 'Shinshū', 'Page 1 of 2', '7 days ago']);
    // The end mark goes before the first word of the name, and the page after it.
    const end = (scale) => footParts(dayScreen(model, { page: 1 }, scaled(scale), DOTS));
    expect(end(0.8)).toEqual([SWIPE, MENU, HOME, 'Last day', 'Page 2 of 2', 'Shinshū winter']);
    expect(end(1.1)).toEqual([SWIPE, MENU, HOME, 'Page 2 of 2', 'Shinshū']);
    expect(end(1.4)).toEqual([SWIPE, MENU, HOME, 'Page 2 of 2']);
  });

  it('never gives up the swipe hint, the tap hint or the double tap hint', () => {
    const measure = { ...fakeMeasure, width: (words) => fakeMeasure.width(words) * 2.2 };
    const last = winterAt('2027-02-11', '13:40', { date: '2027-02-13', syncFailed: true, trip: { title: 'A winter trip with a name much longer than the footer of the glasses has room for' } });
    expect(footParts(dayScreen(last, VIEW, measure, DRAWN))).toEqual([SWIPE, MENU, HOME]);
  });

  it('cuts a long trip name at a word before anything else gives way', () => {
    expect(footParts(draw(winterAt('2027-02-11', '13:40', { date: '2027-02-10', trip: { title: 'A winter trip with a name much longer than the footer of the glasses has room for' } })))).toEqual([SWIPE, MENU, HOME, 'A winter trip with a name much']);
  });
});
