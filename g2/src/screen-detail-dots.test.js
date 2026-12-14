// The Stop page in dots mode (text alone), its footers in both modes, and the stop that may be
// routed to. Invented trip.
import { describe, it, expect } from 'vitest';
import { fakeMeasure, shapedMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { detailScreen } from './views.js';
import { WORDS, SEP, ICON } from './words.js';
import { winterAt, midMorning, longDay, factsOf, DRAWN, DOTS, VIEW, box, lines, headParts } from './test-models.js';
import { detail, FIVE, RULE, STATES, state } from './test-stops.js';

describe('stop detail in dots mode', () => {
  const model = midMorning();
  const dots = detail(model, 'train:b2', DOTS);

  it('has no picture and the same eight boxes for every row, on one axis', () => {
    const boxes = (made) => made.containers.map((entry) => [entry.id, entry.name, entry.x, entry.y, entry.w, entry.h, entry.color, entry.capture]);
    for (const name of Object.keys(STATES)) {
      const made = state(name, DOTS);
      expect([name, made.images]).toEqual([name, []]);
      expect([name, boxes(made)]).toEqual([name, [
        [1, 'head', 4, 0, 482, 27, 4, false], [2, 'clock', 486, 0, 86, 27, 4, false],
        [4, 'when', 4, 38, 132, 54, 4, false], [5, 'what', 140, 38, 428, 81, 4, false], [6, 'rule', 4, 119, 568, 27, 2, false],
        [3, 'labels', 4, 146, 132, 108, 2, false], [7, 'values', 140, 146, 428, 108, 4, true], [9, 'foot', 4, 259, 568, 27, 1, false],
      ]]);
    }
  });

  it('reads the time and the countdown as two lines, and the day of a row without a time as one word', () => {
    expect(box(dots, 'when').content).toBe('10:40\nIn 35 min');
    expect(box(state('passed', DOTS), 'when').content).toBe('09:00\nEarlier');
    expect(box(state('no time, check in', DOTS), 'when').content).toBe('Today\n ');
    expect(box(state('no time, passed check out', DOTS), 'when').content).toBe('Earlier\n ');
    expect(box(state('another day', DOTS), 'when').content).toBe('20:30\nIn 2 days');
  });

  it('stacks the title, the place and the distance from the top', () => {
    expect(lines(dots, 'what')).toEqual(['Nagano to Matsumoto', 'JR Central']);
    expect(lines(detail(model, 'stop:b4', DOTS), 'what')).toEqual(['Matsumoto Castle']);
    expect(lines(state('title of two lines', DOTS), 'what')).toEqual(['Jigokudani Snow Monkey Park Visitor Centre', 'and the long forest path to the pools']);
  });

  it('labels the facts with words, one pair a line, under the rule', () => {
    expect(box(dots, 'rule').content).toBe(RULE);
    expect(lines(dots, 'labels')).toEqual(['Ride', 'State', 'Seats', ' ']);
    expect(lines(dots, 'values')[0]).toBe('About 50 min');
    expect(lines(dots, 'values')[1]).toBe('Booked');
    const stay = state('no time, check in', DOTS);
    expect(lines(stay, 'labels')).toEqual(['Address', 'Nights', 'Booking', ' ']);
    expect(lines(stay, 'values')).toEqual(['2-1 Ote, Matsumoto', '2', 'Booked', ' ']);
    const notes = detail(model, 'stop:b4', DOTS);
    expect(lines(notes, 'labels').slice(0, 3)).toEqual(['Time', 'Notes', ' ']);
    expect(lines(notes, 'values')[0]).toBe('About 1h 30m');
    const bare = state('no facts', DOTS);
    expect([box(bare, 'rule').content, box(bare, 'labels').content, box(bare, 'values').content]).toEqual([' ', ' \n \n \n ', ' \n \n \n ']);
  });

  it('pages four lines at a time', () => {
    const facts = { ...factsOf(model, 'train:b2'), length: '', pairs: FIVE };
    const paged = (page) => detailScreen(model, { ...VIEW, facts, page }, fakeMeasure, DOTS);
    expect(paged(0).pages).toBe(2);
    expect(lines(paged(0), 'labels')).toEqual(['Tips', 'Notes', 'Getting there', 'Fare']);
    expect(lines(paged(1), 'labels')).toEqual(['Carrier', ' ', ' ', ' ']);
    expect(lines(paged(1), 'values')).toEqual(['Value 5', ' ', ' ', ' ']);
    expect(box(paged(1), 'foot').content).toBe('\u25b2\u25bc Stops \u2502 \u25cf Next \u2502 \u25cf\u25cf Home \u2502 Page 2 of 2');
  });
});

describe('the header and the footer of a stop', () => {
  const model = midMorning();

  it('uses one form of the place for every stop of a day: the short one when any long form would pass its column', () => {
    const long = longDay();
    const places = (measure) => long.rows.map((row) => headParts(detailScreen(long, { ...VIEW, facts: factsOf(long, row.key) }, measure, DRAWN))[0]);
    // The column of the date starts 112 px in: "Stop 8 of 8" is 100 px on the glasses and fits with
    // two spaces after it; a day of ten stops or more ("Stop 10 of 13" is 112 px) reads "Stop 10".
    const narrow = { ...fakeMeasure, width: (words) => fakeMeasure.width(words) * (100 / 117) };
    expect(places(narrow)).toEqual(long.rows.map((row, i) => `Stop ${i + 1} of 13`));
    expect(places(fakeMeasure)).toEqual(long.rows.map((row, i) => `Stop ${i + 1}`));
    const eight = { ...fakeMeasure, width: (words) => fakeMeasure.width(words) * (100 / 99) };
    expect(model.rows.map((row) => headParts(detailScreen(model, { ...VIEW, facts: factsOf(model, row.key) }, eight, DRAWN))[0])).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((n) => `Stop ${n} of 8`));
    expect(headParts(detail(long, long.rows[8].key))).toEqual(['Stop 9', 'Thu 11 Feb', 'Day 4 of 6']);
    // A day of twenty rows is short throughout ("Stop 20 of 20" is 122 px on the glasses).
    const twenty = (n) => headParts(detailScreen(model, { ...VIEW, facts: { ...factsOf(model, 'train:b2'), position: { n, of: 20 } } }, fakeMeasure, DRAWN))[0];
    expect([1, 9, 20].map(twenty)).toEqual(['Stop 1', 'Stop 9', 'Stop 20']);
  });

  it('an end is the page, not the stop: the mark stands on the last page of the last stop only', () => {
    const ends = (key, page) => box(detailScreen(model, { ...VIEW, facts: { ...factsOf(model, key), pairs: FIVE }, page }, fakeMeasure, DRAWN), 'foot').content;
    expect(ends(model.rows.at(-1).key, 0)).toBe('\u25b2\u25bc Stops \u2502 \u25cf Next \u2502 \u25cf\u25cf Home \u2502 Page 1 of 2');
    expect(ends(model.rows.at(-1).key, 1)).toBe('\u25b2\u25bc Stops \u2502 \u25cf\u25cf Home \u2502 Last stop \u2502 Page 2 of 2');
    expect(ends(model.rows[0].key, 0)).toBe('\u25b2\u25bc Stops \u2502 \u25cf Next \u2502 \u25cf\u25cf Home \u2502 First stop \u2502 Page 1 of 2');
    expect(ends(model.rows[0].key, 1)).toBe('\u25b2\u25bc Stops \u2502 \u25cf Next \u2502 \u25cf\u25cf Home \u2502 Page 2 of 2');
  });

  it('the only stop of a day says One stop, with the tap hint while a later page of it exists', () => {
    // Another day than today: the double tap closes the stop to that day page, so it reads Back.
    const day5 = winterAt('2027-02-09', '10:05', { date: '2027-02-12' });
    expect(day5.rows).toHaveLength(1);
    const only = detail(day5, day5.rows[0].key);
    expect(headParts(only)[0]).toBe('Stop 1 of 1');
    expect(box(only, 'foot').content).toBe('One stop \u2502 \u25cf\u25cf Back');
    const paged = (page) => box(detailScreen(day5, { ...VIEW, facts: { ...factsOf(day5, day5.rows[0].key), pairs: FIVE }, page }, fakeMeasure, DRAWN), 'foot').content;
    expect(paged(0)).toBe('One stop \u2502 \u25cf Next \u2502 \u25cf\u25cf Back \u2502 Page 1 of 2');
    expect(paged(1)).toBe('One stop \u2502 \u25cf\u25cf Back \u2502 Page 2 of 2');
  });

  it('names where the double tap lands: Home over Home, Back over any other day page', () => {
    const hint = (given, view = {}) => box(detailScreen(given, { ...VIEW, facts: factsOf(given, given.rows[0].key), ...view }, fakeMeasure, DRAWN), 'foot').content.split(SEP).find((part) => part.startsWith(ICON.double));
    expect(hint(midMorning())).toBe(WORDS.toHome);
    expect(hint(winterAt('2027-02-09', '10:05', { date: '2027-02-10' }))).toBe(WORDS.back);
    // A later page of today is not Home either.
    expect(hint(longDay(), { under: 0 })).not.toBe(hint(longDay(), { under: 1 }));
  });
});

describe('a stop that may be routed to', () => {
  it('says Route where it said Next, on every page and on the last stop too; nothing else moves', () => {
    const model = midMorning();
    const key = model.rows[2].key;
    const plain = detail(model, key);
    const routable = detailScreen(model, { ...VIEW, facts: factsOf(model, key), page: 0, routable: true }, fakeMeasure, DRAWN);
    expect(box(plain, 'foot').content.split(SEP)).toContain(WORDS.tapNext);
    expect(box(routable, 'foot').content).toBe(box(plain, 'foot').content.replace(WORDS.tapNext, WORDS.tapRoute));
    expect(routable.containers.filter((entry) => entry.name !== 'foot')).toEqual(plain.containers.filter((entry) => entry.name !== 'foot'));
    const last = model.rows.at(-1).key;
    expect(box(detail(model, last), 'foot').content.split(SEP)).not.toContain(WORDS.tapNext);
    expect(box(detailScreen(model, { ...VIEW, facts: factsOf(model, last), page: 0, routable: true }, fakeMeasure, DRAWN), 'foot').content.split(SEP)).toContain(WORDS.tapRoute);
    expect(specProblems(routable, fakeMeasure)).toEqual([]);
  });

  it('the widest footer of a routable stop fits by letting the end mark go first, as before', () => {
    const model = longDay();
    const first = model.rows[0].key;
    const spec = detailScreen(model, { ...VIEW, facts: factsOf(model, first), page: 0, routable: true }, shapedMeasure, DRAWN);
    expect(shapedMeasure.width(box(spec, 'foot').content)).toBeLessThanOrEqual(560);
    expect(box(spec, 'foot').content.split(SEP).slice(0, 3)).toEqual([WORDS.swipeStops, WORDS.tapRoute, WORDS.toHome]);
  });
});
