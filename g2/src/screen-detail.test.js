// The Stop page in drawn mode: one frame of eight boxes and four pictures for every state, the
// stack of the right column, the hero, the facts under their marks. Invented trip.
import { describe, it, expect } from 'vitest';
import { fakeMeasure, shapedMeasure, digitMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { detailScreen } from './views.js';
import { iconOps } from './art-icons.js';
import { BLANK } from './art-hero.js';
import { SLACK, GAP } from './layout.js';
import { winterAt, midMorning, longDay, otherDay, factsOf, LOOKS, DRAWN, VIEW, box, lines, picture, headParts } from './test-models.js';
import { detail, FIVE, FACE, RULE, STATES, state, heroText, heroMark, withRefs } from './test-stops.js';

describe('the limits of the display', () => {
  it('holds for every row of a day, on every page, in both rail modes', () => {
    let pages = 0;
    for (const model of [midMorning(), longDay(), otherDay(), winterAt('2027-02-09', '10:05', { feed: undefined })]) {
      for (const row of model.rows) {
        for (const look of LOOKS) {
          const first = detail(model, row.key, look);
          for (let page = 0; page < first.pages; page += 1) {
            pages += 1;
            expect([row.key, look.rail, page, specProblems(detail(model, row.key, look, page), fakeMeasure)]).toEqual([row.key, look.rail, page, []]);
          }
        }
      }
    }
    expect(pages).toBeGreaterThan(100);
  });
});

describe('stop detail', () => {
  const model = midMorning();
  const spec = detail(model, 'train:b2');

  it('heads the page with the place of the stop in the order of the day, then the day', () => {
    expect(headParts(spec)).toEqual(['Stop 4 of 8', 'Tue 9 Feb', 'Day 2 of 6']);
    expect(spec.name).toBe('detail');
    expect(picture(spec, 'status')).toMatchObject({ x: 382, w: 124 });
    expect(model.rows.map((row) => headParts(detail(model, row.key))[0])).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((n) => `Stop ${n} of 8`));
  });

  it('has the same eight boxes and the same four pictures in every state, so one stop replaces another in place', () => {
    const boxes = (made) => made.containers.map((entry) => [entry.id, entry.name, entry.x, entry.y, entry.w, entry.h, entry.color, entry.capture]);
    const frames = (made) => made.images.map((entry) => [entry.id, entry.name, entry.x, entry.y, entry.w, entry.h]);
    for (const name of Object.keys(STATES)) {
      const made = state(name);
      expect([name, boxes(made)]).toEqual([name, [
        [1, 'head', 32, 0, 350, 27, 4, false], [2, 'clock', 512, 0, 60, 27, 4, false],
        [5, 'what', 240, 38, 328, 81, 4, false], [8, 'place', 240, 65, 328, 27, 2, false], [4, 'count', 32, 92, 202, 27, 4, false],
        [6, 'rule', 4, 119, 568, 27, 2, false], [7, 'facts', 32, 146, 536, 108, 4, true], [9, 'foot', 4, 259, 568, 27, 1, false],
      ]]);
      // The hero first, so the time is the first picture to land; then the marks, then the header.
      expect([name, frames(made)]).toEqual([name, [[13, 'hero', 2, 37, 234, 58], [12, 'marks', 2, 146, 24, 108], [14, 'logo', 2, 2, 24, 24], [10, 'status', 382, 4, 124, 20]]]);
      expect([name, made.containers.some((entry) => entry.border || entry.radius || entry.pad)]).toEqual([name, false]);
    }
  });

  it('is one layout for every stop of a day in the digits of the glasses, where a 1 is narrower than a 7', () => {
    // Everything render.js counts as layout: a second layout would be a rebuild between two stops.
    const layout = (made) => JSON.stringify([...made.containers, ...made.images].map((entry) => [entry.id, entry.name, entry.x, entry.y, entry.w, entry.h, entry.color, entry.capture]));
    for (const look of [DRAWN, LOOKS[2]]) {
      for (const model of [midMorning(), longDay()]) {
        const made = model.rows.map((row) => detailScreen(model, { ...VIEW, facts: factsOf(model, row.key) }, digitMeasure, look));
        expect(new Set(made.map((spec) => box(spec, 'head').content.length)).size).toBeGreaterThan(1);
        expect([look.rail, new Set(made.map(layout)).size]).toEqual([look.rail, 1]);
      }
    }
  });

  it('keeps the budget of the display in every state and both looks: 8 boxes, 4 pictures or none, one capture of four lines, nothing wider than its room', () => {
    for (const name of Object.keys(STATES)) {
      for (const look of [...LOOKS, FACE]) {
        const first = state(name, look);
        for (let page = 0; page < first.pages; page += 1) {
          const [hud, key, view = {}] = STATES[name];
          for (const measure of [fakeMeasure, shapedMeasure]) {
            const made = detailScreen(hud, { ...VIEW, facts: factsOf(hud, key), ...view, page }, measure, look);
            expect([name, look.rail, page, specProblems(made, measure)]).toEqual([name, look.rail, page, []]);
            expect([made.containers.length, made.images.length]).toEqual(look.rail === 'drawn' ? [8, 4] : [8, 0]);
            const captured = made.containers.filter((entry) => entry.capture);
            expect(captured.map((entry) => [entry.name, entry.h, entry.content.split('\n').length])).toEqual([[look.rail === 'drawn' ? 'facts' : 'values', 108, 4]]);
            for (const entry of made.containers.filter((other) => !['head', 'foot', 'clock'].includes(other.name))) {
              for (const line of entry.content.split('\n')) expect([name, entry.name, line, measure.width(line) <= entry.w - SLACK]).toEqual([name, entry.name, line, true]);
            }
            for (const entry of [...made.containers, ...made.images]) expect(entry.name.length).toBeLessThanOrEqual(16);
          }
        }
      }
    }
  });

  it('stacks the right column on the live line: a title of two lines, a title over its place, or a title alone on line 2', () => {
    // Two lines: no place line.
    const two = state('title of two lines');
    expect(lines(two, 'what')).toEqual(['Jigokudani Snow Monkey Park Visitor', 'Centre and the long forest path', ' ']);
    expect(box(two, 'place').content).toBe(' ');
    // One line and a place that fits: the place stands dim in the blank second line.
    expect(lines(spec, 'what')).toEqual(['Nagano to Matsumoto', ' ', ' ']);
    expect(box(spec, 'place')).toMatchObject({ content: 'JR Central', color: 2 });
    expect(lines(state('no time, check in'), 'what')).toEqual(['Check in', ' ', ' ']);
    expect(box(state('no time, check in'), 'place').content).toBe('Matsumoto Castle View Hotel');
    expect(box(state('luggage arrives'), 'place').content).toBe('Matsumoto Castle View Hotel');
    // One line and no place: the title drops to line 2, so nothing gapes over the live line.
    const alone = detail(model, 'stop:b4');
    expect(lines(alone, 'what')).toEqual([' ', 'Matsumoto Castle', ' ']);
    expect(box(alone, 'place').content).toBe(' ');
    expect(lines(state('luggage to send'), 'what')).toEqual([' ', 'Luggage', ' ']);
    // A row with no title at all still has a word there.
    expect(lines(detailScreen(model, { ...VIEW, facts: { ...factsOf(model, 'stop:b4'), title: '' } }, fakeMeasure, DRAWN), 'what')[1]).toBe('Stop');
  });

  it('draws the time at 60 px, and for a row without a time its day as a word at 34 px', () => {
    expect(heroText(spec)).toMatchObject({ text: '10:40', size: 60, fit: 176, x: 28, y: 50, anchor: 'ls', fill: 255 });
    expect(heroText(state('no time, check in'))).toMatchObject({ text: 'Today', size: 34, fit: 168 });
    expect(heroText(state('no time, passed check out'))).toMatchObject({ text: 'Earlier', size: 34 });
    expect(heroText(state('luggage arrives'))).toMatchObject({ text: 'Today', size: 34 });
    expect(heroText(state('another day'))).toMatchObject({ text: '20:30', size: 60 });
    const tomorrow = winterAt('2027-02-09', '10:05', { date: '2027-02-10' });
    expect(heroText(detail(tomorrow, 'arrive:0'))).toMatchObject({ text: 'Tomorrow', size: 34 });
  });

  it('says how far off under the time: the countdown, Earlier, or the day; nothing under a word', () => {
    expect(box(spec, 'count').content).toBe('In 35 min');
    expect(box(state('passed'), 'count').content).toBe('Earlier');
    expect(box(state('another day'), 'count').content).toBe('In 2 days');
    expect(box(state('the only stop of a day'), 'count').content).toBe('In 3 days');
    for (const name of ['no time, check in', 'no time, passed check out', 'luggage arrives']) expect([name, box(state(name), 'count').content]).toEqual([name, ' ']);
  });

  it('puts the kind mark before the title, on the line the title starts on', () => {
    expect(heroMark(spec)).toEqual(iconOps('ride', 212, 4, 255));
    expect(heroMark(detail(model, 'stop:b4'))).toEqual(iconOps('place', 212, 31, 255));
    expect(heroMark(state('title of two lines'))).toEqual(iconOps('place', 212, 4, 255));
    expect(heroMark(state('no time, check in'))).toEqual(iconOps('stay', 212, 4, 255));
    expect(heroMark(state('luggage to send'))).toEqual(iconOps('luggage', 212, 31, 255));
    expect(heroMark(detail(model, 'stop:b3'))).toEqual(iconOps('food', 212, 4, 255));
  });

  it('greys the time of a row that has passed while Dim is on, on today and on a day gone by', () => {
    expect(heroText(state('passed')).fill).toBe(90);
    expect(heroText(state('passed', LOOKS[1])).fill).toBe(255);
    expect(heroText(state('no time, passed check out')).fill).toBe(90);
    expect(heroText(spec).fill).toBe(255);
    expect(heroText(state('another day')).fill).toBe(255);
    const gone = winterAt('2027-02-11', '13:40', { date: '2027-02-09' });
    expect(heroText(detail(gone, 'stop:b5'))).toMatchObject({ text: '16:00', fill: 90 });
    expect(box(detail(gone, 'stop:b5'), 'count').content).toBe('2 days ago');
  });

  it('draws the large words in the display face once it has loaded, and in the bold narrow face until then', () => {
    expect(heroText(spec)).toMatchObject({ font: 'narrow', bold: true });
    const loaded = state('timed, counting down', FACE);
    expect(heroText(loaded).font).toBe('display');
    expect(heroText(loaded).bold).toBeUndefined();
    expect(heroText(state('no time, check in', FACE)).font).toBe('display');
    // Nothing else of the page moves with the face.
    expect(loaded.containers).toEqual(spec.containers);
    expect(loaded.images.slice(1)).toEqual(spec.images.slice(1));
    expect({ ...heroText(loaded), font: '', bold: undefined }).toEqual({ ...heroText(spec), font: '', bold: undefined });
  });

  it('lists the facts under a rule, a mark for each where its label word stood', () => {
    expect(box(spec, 'rule').content).toBe(RULE);
    expect(lines(spec, 'facts')[0]).toBe('About 50 min');
    expect(lines(spec, 'facts')[1].startsWith(`Booked${GAP}`)).toBe(true);
    expect(lines(spec, 'facts').slice(2)).toEqual([' ', ' ']);
    expect(picture(spec, 'marks').ops).toEqual([...iconOps('clock', 2, 3, 255), ...iconOps('ticket', 2, 30, 255)]);
    // The large time and the place line are not said twice.
    expect(spec.containers.find((entry) => entry.name === 'facts').content).not.toMatch(/10:40|JR Central|Time|State/);
    // The seat fact alone keeps its word under the ticket: beside "Booked" a bare "No reservation" would deny it.
    expect(lines(spec, 'facts')[1]).toBe(`Booked${GAP}Seats No reservation`);
    const stay = state('no time, check in');
    expect(lines(stay, 'facts')).toEqual(['2-1 Ote, Matsumoto', '2 nights', 'Booked', ' ']);
    expect(picture(stay, 'marks').ops).toEqual([...iconOps('place', 2, 3, 255), ...iconOps('night', 2, 30, 255), ...iconOps('ticket', 2, 57, 255)]);
    const send = state('luggage to send');
    expect(lines(send, 'facts')).toEqual([`Send by Tue 9 Feb, 08:30${GAP}Arrives Wed 10 Feb`, 'Nagano Station Inn', 'Matsumoto Castle View Hotel', 'Yamato']);
    expect(picture(send, 'marks').ops).toEqual([...iconOps('bookby', 2, 3, 255), ...iconOps('from', 2, 30, 255), ...iconOps('place', 2, 57, 255), ...iconOps('luggage', 2, 84, 255)]);
  });

  it('a reference joins its booking line when the feed shows references', () => {
    const refs = withRefs();
    expect(lines(detail(refs, 'stop:b3'), 'facts')).toEqual([`Booked 12:30 for 2${GAP}SB-19`, ' ', ' ', ' ']);
    expect(lines(detail(model, 'stop:b3'), 'facts')).toEqual(['Booked 12:30 for 2', ' ', ' ', ' ']);
    expect(box(detail(model, 'stop:b3'), 'place').content).toBe('Kobayashi Soba');
    expect(lines(detail(refs, 'train:b2'), 'facts')[1].endsWith(`${GAP}SN-0412`)).toBe(true);
  });

  it('a row with no fact has no rule and no mark, and its box still takes the input', () => {
    const bare = state('no facts');
    expect(box(bare, 'rule').content).toBe(' ');
    expect(picture(bare, 'marks').ops).toEqual([BLANK]);
    expect(lines(bare, 'facts')).toEqual([' ', ' ', ' ', ' ']);
    expect(box(bare, 'facts').capture).toBe(true);
    const facts = { ...factsOf(model, 'stop:b5'), pairs: [], position: { n: 0, of: 20 } };
    expect(headParts(detailScreen(model, { ...VIEW, facts }, fakeMeasure, DRAWN))).toEqual(['Stop', 'Tue 9 Feb', 'Day 2 of 6']);
  });

  it('a title cut after two lines stands whole as the first fact, under its kind mark', () => {
    const long = state('title of two lines');
    expect(lines(long, 'facts').slice(0, 2)).toEqual(['Jigokudani Snow Monkey Park Visitor Centre and the long', 'forest path to the pools']);
    expect(picture(long, 'marks').ops).toEqual(iconOps('place', 2, 3, 255));
  });

  it('pages the facts four lines at a time, the first line of a page under its mark', () => {
    const facts = { ...factsOf(model, 'train:b2'), length: '', pairs: FIVE };
    const paged = (page) => detailScreen(model, { ...VIEW, facts, page }, fakeMeasure, DRAWN);
    expect(paged(0).pages).toBe(2);
    expect(lines(paged(0), 'facts')).toEqual(['Value 1', 'Value 2', 'Value 3', 'Value 4']);
    expect(box(paged(0), 'foot').content).toBe('\u25b2\u25bc Stops \u2502 \u25cf Next \u2502 \u25cf\u25cf Home \u2502 Page 1 of 2');
    expect(lines(paged(1), 'facts')).toEqual(['Value 5', ' ', ' ', ' ']);
    expect(picture(paged(1), 'marks').ops).toEqual(iconOps('luggage', 2, 3, 255));
    expect(box(paged(1), 'foot').content).toBe('\u25b2\u25bc Stops \u2502 \u25cf Next \u2502 \u25cf\u25cf Home \u2502 Page 2 of 2');
    expect(paged(9).page).toBe(1);
    // A page below zero is the last one: where a swipe up from the stop after it lands.
    expect(paged(-1).page).toBe(1);
    for (const page of [0, 1]) expect(specProblems(paged(page), fakeMeasure)).toEqual([]);
    // A long note goes on without a mark, and a fact that would be split moves whole to the next page.
    const notes = detail(model, 'stop:b4');
    expect(notes.pages).toBe(1);
    expect(lines(notes, 'facts')[0]).toBe('About 1h 30m');
    expect(lines(notes, 'facts')[1].startsWith('The steep stairs')).toBe(true);
    expect(picture(notes, 'marks').ops).toEqual([...iconOps('clock', 2, 3, 255), ...iconOps('note', 2, 30, 255)]);
    const turned = detailScreen(model, { ...VIEW, facts: factsOf(model, 'stop:b4'), page: 0 }, { ...fakeMeasure, width: (words) => fakeMeasure.width(words) * 2 }, DRAWN);
    expect(turned.pages).toBeGreaterThan(1);
  });

  it('names the ends of the day: the first stop, and the last one, where a tap does nothing and has no hint', () => {
    const first = detail(model, model.rows[0].key);
    expect(box(first, 'foot').content).toBe('\u25b2\u25bc Stops \u2502 \u25cf Next \u2502 \u25cf\u25cf Home \u2502 First stop');
    const last = detail(model, model.rows.at(-1).key);
    expect(headParts(last)[0]).toBe('Stop 8 of 8');
    expect(box(last, 'foot').content).toBe('\u25b2\u25bc Stops \u2502 \u25cf\u25cf Home \u2502 Last stop');
    const passed = detail(model, 'stop:b1');
    expect(headParts(passed)[0]).toBe('Stop 3 of 8');
    expect(box(passed, 'foot').content).toBe('\u25b2\u25bc Stops \u2502 \u25cf Next \u2502 \u25cf\u25cf Home');
  });

  it('on another day the day stands under the time', () => {
    expect(box(detail(otherDay(), 'stop:d3'), 'count').content).toBe('In 2 days');
    expect(headParts(detail(otherDay(), 'stop:d3'))).toEqual(['Stop 4', 'Thu 11 Feb', 'Day 4 of 6']);
  });

  it('a minute later only the clock and the countdown differ, and the pictures are the same', () => {
    const later = detail(winterAt('2027-02-09', '10:06'), 'train:b2');
    const changed = later.containers.filter((entry, i) => JSON.stringify(entry) !== JSON.stringify(spec.containers[i]));
    expect(changed.map((entry) => entry.name)).toEqual(['clock', 'count']);
    expect(box(later, 'count').content).toBe('In 34 min');
    expect(later.images).toEqual(spec.images);
  });
});
