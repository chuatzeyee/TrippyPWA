// The typical weather of a day and the distance to a stop, on the screens. Invented trips and
// invented positions only (test-winter.js). The pages with neither are pinned by the other screen
// tests, which draw the winter trip that has no weather and no place.
import { describe, it, expect } from 'vitest';
import { fakeMeasure, shapedMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { dayScreen, menuScreen, stopsScreen, daysScreen, tripsScreen, detailScreen } from './views.js';
import { WINTER_TRIPS, winterFortnight } from './test-winter.js';
import { ICON } from './words.js';
import { cardIconOps } from './art-card.js';
import { seasonAt, winterAt, fixNear, factsOf, LOOKS, DRAWN, DOTS, VIEW, box, lines, headParts, picture } from './test-models.js';

const MEASURES = [fakeMeasure, shapedMeasure];
const DAY2 = ['2027-02-09', '10:05'];
const day = (model, look = DRAWN, measure = shapedMeasure, view = VIEW) => dayScreen(model, view, measure, look);
const detail = (model, key, look = DRAWN, measure = shapedMeasure, page = 0) => detailScreen(model, { ...VIEW, facts: factsOf(model, key), page }, measure, look);
const days = (model, look = DRAWN, measure = shapedMeasure, view = VIEW) => daysScreen(model, view, measure, look);
const DATES14 = Array.from({ length: 14 }, (unused, i) => `2027-02-${String(8 + i).padStart(2, '0')}`);
const RANGE = /-?\d+°F?( to -?\d+°F?)?/;
// A range in a header stands whole at its end, or the header has no degree sign at all.
const wholeOrNone = (head, range) => (range && head.endsWith(`  ${range}`)) || !head.includes('°');

describe('the typical range in the header of a day', () => {
  it('a trip of fourteen days has no pips, and every day with an estimate says its range after the day number', () => {
    const home = day(seasonAt(...DAY2, { fortnight: true }));
    expect(headParts(home)).toEqual(['Home', 'Tue 9 Feb', 'Day 2 of 14', '-9° to -3°']);
    expect(box(home, 'head').content).toMatch(/Day 2 of 14 {2}-9° to -3°$/);
    const shown = DATES14.map((date) => headParts(day(seasonAt(...DAY2, { fortnight: true, date })))[3] ?? '');
    expect(shown).toEqual(['-6° to 1°', '-9° to -3°', '-8° to -4°', '-7° to -2°', '-5°', '', '-9° to -2°', '-8° to -1°', '-7° to 0°', '-6° to 1°', '-5° to 2°', '-4° to 3°', '-3° to 4°', '']);
  });

  it('a day with no estimate has the header it had', () => {
    const spec = day(seasonAt(...DAY2, { fortnight: true, date: '2027-02-21' }));
    expect(headParts(spec)).toEqual(['In 12 days', 'Sun 21 Feb', 'Day 14 of 14']);
    // The same trip with no estimate on any day: the same header, on a day that has one too.
    const bare = { itinerary_days: winterFortnight().itinerary_days.map(({ weather, ...rest }) => rest) };
    expect(box(spec, 'head')).toEqual(box(day(seasonAt(...DAY2, { fortnight: true, date: '2027-02-21', trip: bare })), 'head'));
    expect(headParts(day(seasonAt(...DAY2, { fortnight: true, trip: bare })))).toEqual(['Home', 'Tue 9 Feb', 'Day 2 of 14']);
  });

  it('the head box ends before the sync mark, the range whole inside it', () => {
    for (const date of DATES14) {
      const spec = day(seasonAt(...DAY2, { fortnight: true, date }));
      const head = box(spec, 'head');
      const status = spec.images.find((image) => image.name === 'status');
      expect(head.x + head.w).toBeLessThanOrEqual(status.x);
      expect(shapedMeasure.width(head.content)).toBeLessThanOrEqual(status.x - 8 - head.x);
      expect(specProblems(spec, shapedMeasure)).toEqual([]);
    }
  });

  it('a trip with pips has no room beside them: no day of it shows a range', () => {
    for (const date of DATES14.slice(0, 6)) {
      const spec = day(seasonAt(...DAY2, { date }));
      expect(spec.images.find((image) => image.name === 'status').w).toBeGreaterThan(40);
      expect(box(spec, 'head').content).not.toContain('°');
      // It is the header of the trip without any weather.
      expect(box(spec, 'head')).toEqual(box(day(winterAt(...DAY2, { date })), 'head'));
    }
  });

  it('never shows a cut range: in both fonts, both units, both looks, on every day', () => {
    let shown = 0;
    for (const measure of MEASURES) {
      for (const tempUnit of ['C', 'F']) {
        for (const look of LOOKS) {
          for (const fortnight of [true, false]) {
            for (const date of fortnight ? DATES14 : DATES14.slice(0, 6)) {
              const model = seasonAt(...DAY2, { fortnight, date, tempUnit });
              const spec = day(model, look, measure);
              const head = box(spec, 'head').content;
              const where = [measure === fakeMeasure ? 'fake' : 'shaped', tempUnit, look.rail, fortnight, date];
              expect([...where, wholeOrNone(head, model.day.weather?.range ?? '')]).toEqual([...where, true]);
              expect([...where, specProblems(spec, measure)]).toEqual([...where, []]);
              if (head.includes('°')) shown += 1;
            }
          }
        }
      }
    }
    expect(shown).toBeGreaterThan(20);
  });

  it('has no room in text mode, where the clock text starts earlier', () => {
    for (const date of DATES14) expect(box(day(seasonAt(...DAY2, { fortnight: true, date }), DOTS), 'head').content).not.toContain('°');
    expect(headParts(day(seasonAt(...DAY2, { fortnight: true }), DOTS))).toEqual(['Trippy', 'Home', 'Tue 9 Feb', 'Day 2 of 14']);
  });

  it('stands on the day pages alone: not on a stop, the stops, the menu, the days or the trips', () => {
    const model = seasonAt(...DAY2, { fortnight: true });
    const others = [detail(model, 'stop:b4'), stopsScreen(model, VIEW, shapedMeasure, DRAWN), menuScreen(model, VIEW, shapedMeasure, DRAWN), days(model), tripsScreen(model, { ...VIEW, trips: WINTER_TRIPS }, shapedMeasure, DRAWN)];
    for (const spec of others) expect([spec.name, box(spec, 'head').content.includes('°')]).toEqual([spec.name, false]);
  });
});

describe('one range too wide', () => {
  it('takes the range off every day of the trip, so it never comes and goes', () => {
    const base = seasonAt(...DAY2, { fortnight: true });
    expect(headParts(day(base))[3]).toBe('-9° to -3°');
    const cold = (date) => {
      const model = seasonAt(...DAY2, { fortnight: true, date });
      // One listed day turns very cold: its range is the widest of the trip.
      return { ...model, days: model.days.map((entry, i) => (i === 3 ? { ...entry, weather: '-29° to -13°' } : entry)) };
    };
    for (const date of DATES14) expect([date, box(day(cold(date)), 'head').content.includes('°')]).toEqual([date, false]);
  });

  it('Fahrenheit is wider and has no room in this font, on any day', () => {
    for (const date of DATES14) expect(box(day(seasonAt(...DAY2, { fortnight: true, date, tempUnit: 'F' })), 'head').content).not.toContain('°');
  });
});

describe('the typical range on the Days list', () => {
  const spec = days(seasonAt(...DAY2));

  it('stands in a column of its own between the date and the title, as wide as the widest range', () => {
    const columns = ['col0', 'col1', 'col2', 'col3'].map((name) => box(spec, name));
    expect(columns.map(({ x, w }) => [x, w])).toEqual([[29, 70], [103, 120], [226, 98], [328, 244]]);
    expect(columns.map((entry) => entry.id)).toEqual([4, 5, 6, 7]);
    expect(lines(spec, 'col2').slice(0, 6)).toEqual(['-6° to 1°', '-9° to -3°', '-8° to -4°', '-7° to -2°', '-5°', ' ']);
    expect(lines(spec, 'col3').slice(0, 6)).toEqual(['Arrive Nagano', 'Nagano to Matsumoto', 'Kamikōchi gateway', 'Snow monkeys and Shibu', 'Nozawa Onsen', 'Back to Tokyo']);
    expect(lines(spec, 'col1').slice(0, 3)).toEqual(['Mon 8 Feb', 'Tue 9 Feb', 'Wed 10 Feb']);
    expect(lines(spec, 'focus')[1]).toBe(`${ICON.focus} Today`);
  });

  it('is eight texts, the first column alone taking the input in a box of eight lines, and two pictures at most', () => {
    for (const measure of MEASURES) {
      for (const look of LOOKS) {
        for (const fortnight of [false, true]) {
          for (const focus of [0, 5, 7, 8, 13]) {
            const page = days(seasonAt(...DAY2, { fortnight }), look, measure, { ...VIEW, focus });
            expect(specProblems(page, measure)).toEqual([]);
            expect(page.containers).toHaveLength(8);
            expect(page.images.length).toBeLessThanOrEqual(2);
            const takers = page.containers.filter((entry) => entry.capture);
            expect(takers.map((entry) => [entry.name, entry.h, entry.content.split('\n').length])).toEqual([['col0', 216, 8]]);
          }
        }
      }
    }
  });

  it('never cuts a range, in either unit or font', () => {
    for (const measure of MEASURES) {
      for (const tempUnit of ['C', 'F']) {
        const model = seasonAt(...DAY2, { fortnight: true, tempUnit });
        for (const focus of [0, 8]) {
          const page = days(model, DRAWN, measure, { ...VIEW, focus });
          const shown = lines(page, 'col2').filter((line) => line.trim());
          expect(shown).toEqual(model.days.slice(focus, focus + 8).map((entry) => entry.weather).filter(Boolean));
          for (const line of shown) expect(measure.width(line)).toBeLessThanOrEqual(box(page, 'col2').w - 8);
          expect(box(page, 'col3').x + box(page, 'col3').w).toBe(572);
        }
      }
    }
    expect(lines(days(seasonAt(...DAY2, { tempUnit: 'F' })), 'col2')[1]).toBe('16°F to 27°F');
  });

  it('a trip with no estimate has exactly the three columns it had', () => {
    const plain = days(winterAt(...DAY2));
    expect(plain.containers.map((entry) => entry.name)).toEqual(['head', 'clock', 'focus', 'col0', 'col1', 'col2', 'foot']);
    expect(['col0', 'col1', 'col2'].map((name) => [box(plain, name).x, box(plain, name).w])).toEqual([[29, 75], [110, 124], [240, 332]]);
    // A condition alone is no estimate.
    const none = seasonAt(...DAY2);
    expect(days({ ...none, days: none.days.map((entry) => ({ ...entry, weather: '' })) }).containers.map((entry) => entry.name)).toEqual(plain.containers.map((entry) => entry.name));
  });

  it('a range wider than the column may be gets no column at all', () => {
    const model = seasonAt(...DAY2);
    const wide = { ...model, days: model.days.map((entry, i) => (i === 0 ? { ...entry, weather: '-100°F to -100°F' } : entry)) };
    expect(days(wide).containers.map((entry) => entry.name)).not.toContain('col3');
  });
});

describe('the typical range on the menu card', () => {
  it('says Typical right after the day, on every trip and in both looks', () => {
    for (const look of [DRAWN, DOTS]) {
      for (const fortnight of [false, true]) {
        const spec = menuScreen(seasonAt(...DAY2, { fortnight }), VIEW, shapedMeasure, look);
        // With pictures the thermometer stands for the word, on the third line of the first picture.
        if (look === DOTS) expect(lines(spec, 'cardLabels')).toEqual(['Trip', 'Day', 'Typical', 'Next', ' ', 'Ahead']);
        else expect(picture(spec, 'cardIconsA').ops).toEqual(cardIconOps(['Trip', 'Day', 'Typical']));
        expect(lines(spec, 'cardValues')[2]).toBe('-9° to -3°');
        expect(specProblems(spec, shapedMeasure)).toEqual([]);
        expect(spec.containers).toHaveLength(look === DOTS ? 8 : 7);
        expect(spec.images).toHaveLength(look === DOTS ? 0 : 4);
      }
    }
    expect(lines(menuScreen(seasonAt(...DAY2, { tempUnit: 'F' }), VIEW, fakeMeasure, DRAWN), 'cardValues')[2]).toBe('16°F to 27°F');
  });

  it('a day with no estimate has the card it had', () => {
    const spec = menuScreen(seasonAt(...DAY2, { date: '2027-02-13' }), VIEW, shapedMeasure, DRAWN);
    expect(picture(spec, 'cardIconsA').ops).toEqual(cardIconOps(['Trip', 'Day']));
    expect(lines(spec, 'cardValues')).toEqual(['Shinshū winter', '6 of 6   Sat 13 Feb']);
  });
});

describe('how far off the next stop is, on Home', () => {
  // 10:05 on day 2: the 10:40 train from Nagano station (b2) is next.
  const near = seasonAt(...DAY2, { position: fixNear('b2', -283, -283) });

  it('stands on the second line of the next row, right after the countdown', () => {
    const spec = day(near);
    expect(lines(spec, 'anames').slice(1, 3)).toEqual(['Nagano to Matsumoto   JR Central   About 50 min', 'In 35 min   About 400 m NE   Booked']);
    expect(lines(day(seasonAt(...DAY2, { position: fixNear('b2', 20, 0) })), 'anames')[2]).toBe('In 35 min   Here   Booked');
  });

  it('is said for the next row alone: no other line of the page changes', () => {
    const [plain, spec] = [day(seasonAt(...DAY2)), day(near)];
    expect(lines(plain, 'anames')[2]).toBe('In 35 min   Booked');
    const changed = spec.containers.filter((entry, i) => JSON.stringify(entry) !== JSON.stringify(plain.containers[i])).map((entry) => entry.name);
    expect(changed).toEqual(['anames']);
    expect(lines(spec, 'anames').filter((line, i) => line !== lines(plain, 'anames')[i])).toHaveLength(1);
    expect(spec.images).toEqual(plain.images);
    expect(JSON.stringify(spec)).not.toMatch(/36\.64|138\.18/);
  });

  it('a next stop with no place, a stale fix or no fix: the page is the page without Location', () => {
    const plain = day(seasonAt('2027-02-09', '11:30'));
    expect(lines(plain, 'anames').some((line) => line.startsWith('In 1h'))).toBe(true);
    // 11:30: the soba lunch (b3) is next, and the plan stores no place for it.
    expect(day(seasonAt('2027-02-09', '11:30', { position: fixNear('b2', 100, 0) }))).toEqual(plain);
    const still = day(seasonAt(...DAY2));
    for (const position of [null, fixNear('b2', 300, 0, { ageMs: 180001 }), fixNear('b2', 300, 0, { accuracy: 1500 }), { lat: 0, lng: 0, accuracy: 5, ageMs: 0 }]) {
      expect(day(seasonAt(...DAY2, { position }))).toEqual(still);
    }
  });

  it('keeps the limits of the display with the extra words, on the longest day, in every look and font', () => {
    let pages = 0;
    for (const measure of MEASURES) {
      for (const look of LOOKS) {
        for (const time of ['07:50', '09:00', '10:30', '13:40', '21:00']) {
          // Day 4, thirteen rows: the trains (d1) and the monkey park (d3) have a place.
          const model = seasonAt('2027-02-11', time, { position: fixNear('d3', 1400, -1400), fortnight: true });
          const count = day(model, look, measure).pages;
          for (let page = 0; page < count; page += 1) {
            pages += 1;
            const spec = day(model, look, measure, { ...VIEW, page });
            const where = [time, look.rail, page];
            expect([...where, specProblems(spec, measure)]).toEqual([...where, []]);
            const takers = spec.containers.filter((entry) => entry.capture);
            expect([...where, takers.length]).toEqual([...where, 1]);
            const shown = takers[0].content.split('\n');
            expect([...where, shown.length * 27, shown.length <= 8]).toEqual([...where, takers[0].h, true]);
            expect([...where, Math.max(...shown.map(measure.width)) <= takers[0].w - 8]).toEqual([...where, true]);
            expect(spec.containers.length).toBeLessThanOrEqual(8);
            expect(spec.images.length).toBeLessThanOrEqual(4);
          }
        }
      }
    }
    expect(pages).toBeGreaterThan(40);
    const morning = day(seasonAt('2027-02-11', '07:50', { position: fixNear('d1', 0, 3000) }));
    expect(lines(morning, 'anames').find((line) => line.startsWith('In 20 min'))).toBe('In 20 min   About 3 km W');
  });
});

describe('how far off a stop is, on the Stop screen', () => {
  const castle = (position, look = DRAWN, measure = shapedMeasure) => detail(seasonAt(...DAY2, { position }), 'stop:b4', look, measure);

  it('stands on the live line of the right column, the third, level with the countdown', () => {
    expect(lines(castle(fixNear('b4', -283, -283)), 'what')).toEqual([' ', 'Matsumoto Castle', 'About 400 m NE']);
    expect(lines(castle(fixNear('b4', 30, 10)), 'what')).toEqual([' ', 'Matsumoto Castle', 'Here']);
    expect(lines(castle(fixNear('b4', -2100, 0)), 'what')).toEqual([' ', 'Matsumoto Castle', 'About 2 km N']);
    expect(box(castle(fixNear('b4', -283, -283)), 'what').y + 54).toBe(box(castle(fixNear('b4', -283, -283)), 'count').y);
    const train = detail(seasonAt(...DAY2, { position: fixNear('b2', 0, 600) }), 'train:b2');
    expect(lines(train, 'what')).toEqual(['Nagano to Matsumoto', ' ', 'About 600 m W']);
    expect(box(train, 'place').content).toBe('JR Central');
    // In text alone it follows the title and the place.
    expect(lines(detail(seasonAt(...DAY2, { position: fixNear('b2', 0, 600) }), 'train:b2', DOTS), 'what')).toEqual(['Nagano to Matsumoto', 'JR Central', 'About 600 m W']);
  });

  it('under a title of two lines it keeps its line, and the place the title left no room for is a fact below', () => {
    const long = seasonAt(...DAY2, { position: fixNear('b2', 0, 600) });
    const facts = { ...factsOf(long, 'train:b2'), title: 'JR Shinano limited express from Nagano station to Matsumoto station' };
    const spec = detailScreen(long, { ...VIEW, facts, page: 0 }, shapedMeasure, DRAWN);
    expect(lines(spec, 'what')).toHaveLength(3);
    expect(lines(spec, 'what')[2]).toBe('About 600 m W');
    expect(box(spec, 'place').content).toBe(' ');
    const all = Array.from({ length: spec.pages }, (unused, page) => detailScreen(long, { ...VIEW, facts, page }, shapedMeasure, DRAWN));
    expect(all.flatMap((page) => lines(page, 'facts'))).toEqual(expect.arrayContaining(['JR Central']));
  });

  it('a passed stop and a stop of another day say it too', () => {
    const evening = detail(seasonAt('2027-02-09', '18:00', { position: fixNear('b4', 0, -900) }), 'stop:b4');
    expect(lines(evening, 'what')[2]).toBe('About 900 m E');
    const ahead = detail(seasonAt(...DAY2, { date: '2027-02-11', position: fixNear('b4', 0, 0) }), 'stop:d3');
    expect(lines(ahead, 'what')[2]).toMatch(/^About \d+ km [NSEW]{1,2}$/);
    const stay = detail(seasonAt(...DAY2, { position: fixNear('b4', 0, 0) }), 'checkin:1');
    expect(lines(stay, 'what')).toEqual(['Check in', ' ', 'About 200 m S']);
    expect(box(stay, 'place').content).toBe('Matsumoto Castle View Hotel');
  });

  it('a stop with no place, and any stop with no usable fix, is the screen without Location', () => {
    const position = fixNear('b4', 100, 100);
    const lunch = (given) => detail(seasonAt(...DAY2, given), 'stop:b3');
    expect(lunch({ position })).toEqual(lunch({}));
    expect(lines(lunch({ position }), 'what')).toEqual(['Soba lunch', ' ', ' ']);
    const plain = castle(null);
    expect(lines(plain, 'what')).toEqual([' ', 'Matsumoto Castle', ' ']);
    for (const bad of [undefined, fixNear('b4', 100, 0, { ageMs: 180001 }), fixNear('b4', 100, 0, { accuracy: 1001 }), fixNear('b4', 100, 0, { ageMs: -5 }), { lat: 95, lng: 10, accuracy: 5, ageMs: 0 }]) {
      expect(castle(bad)).toEqual(plain);
    }
    // Inside the error circle of a rough fix nothing honest can be said.
    expect(castle(fixNear('b4', 180, 0, { accuracy: 200 }))).toEqual(plain);
  });

  it('holds the limits of the display for every row of the day, on every page, with a fix', () => {
    let pages = 0;
    for (const measure of MEASURES) {
      for (const [date, time, id] of [['2027-02-09', '10:05', 'b4'], ['2027-02-11', '13:40', 'd3']]) {
        const model = seasonAt(date, time, { position: fixNear(id, -500, 700), fortnight: true });
        for (const row of model.rows) {
          for (const look of LOOKS) {
            const first = detail(model, row.key, look, measure);
            for (let page = 0; page < first.pages; page += 1) {
              pages += 1;
              const spec = detail(model, row.key, look, measure, page);
              expect([row.key, look.rail, page, specProblems(spec, measure)]).toEqual([row.key, look.rail, page, []]);
              expect(spec.containers.length).toBeLessThanOrEqual(8);
              expect(spec.images.length).toBe(look.rail === 'drawn' ? 4 : 0);
              const taker = spec.containers.filter((entry) => entry.capture);
              expect(taker.map((entry) => [entry.name, entry.h, entry.content.split('\n').length])).toEqual([[look.rail === 'drawn' ? 'facts' : 'values', 108, 4]]);
              expect(lines(spec, 'what').length).toBeLessThanOrEqual(3);
            }
          }
        }
      }
    }
    expect(pages).toBeGreaterThan(100);
  });

  it('no screen holds the position: only words', () => {
    const position = { ...fixNear('b4', -283, -283), accuracy: 23.4567, heading: 214.3456 };
    const model = seasonAt(...DAY2, { position });
    const specs = [day(model), castle(position), days(model), stopsScreen(model, VIEW, shapedMeasure, DRAWN), menuScreen(model, VIEW, shapedMeasure, DRAWN)];
    const text = JSON.stringify(specs);
    for (const secret of [String(position.lat), String(position.lng), '36.2360', '137.9657', '23.4567', '214.3456']) expect([secret, text.includes(secret)]).toEqual([secret, false]);
    expect(RANGE.test(text)).toBe(true);
  });

  it('the Stops list, the Days list and the menu show no distance', () => {
    const model = seasonAt(...DAY2, { position: fixNear('b4', -283, -283) });
    for (const spec of [stopsScreen(model, VIEW, shapedMeasure, DRAWN), days(model), menuScreen(model, VIEW, shapedMeasure, DRAWN)]) {
      expect(JSON.stringify(spec)).not.toMatch(/About \d+ (m|km)\b(?! min)|Here/);
    }
  });
});
