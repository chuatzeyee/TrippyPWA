// The Menu page, as the owner approved it: its own header, the brand at the left, the items in a
// rounded box at the bottom left, the facts at the right, the hints ending at the right edge. Invented trips.
import { describe, it, expect } from 'vitest';
import { fakeMeasure, shapedMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { ICON, SEP } from './words.js';
import { menuScreen, dayScreen } from './views.js';
import { cardIconOps } from './art-card.js';
import { brandOps } from './art-menu.js';
import { winterAt, seasonAt, midMorning, longDay, otherDay, beforeTrip, LOOKS, DRAWN, DOTS, VIEW, box, lines, rowsOf, picture } from './test-models.js';

const HINTS = `${ICON.swipe} Move${SEP}${ICON.tap} Open${SEP}${ICON.double} Back`;
const FACE = { ...DRAWN, face: true };
const menu = (model, look = DRAWN, view = VIEW, measure = fakeMeasure) => menuScreen(model, view, measure, look);
const names = (spec) => spec.containers.map((entry) => entry.name);
const ended = () => winterAt('2027-02-20', '09:00', { showEnded: true });
const MODELS = {
  midMorning, longDay, otherDay, beforeTrip, ended, night: () => winterAt('2027-02-09', '23:30'), lastDay: () => winterAt('2027-02-13', '09:00'),
  weather: () => seasonAt('2027-02-09', '10:05'), fahrenheit: () => seasonAt('2027-02-09', '10:05', { tempUnit: 'F' }),
  longName: () => winterAt('2027-02-09', '10:05', { trip: { title: 'A winter trip with a name much longer than the card of the glasses has room for' } }),
  japanese: () => winterAt('2027-02-09', '10:05', { trip: { title: '信州 冬の旅 2027' } }),
  longJapanese: () => winterAt('2027-02-09', '10:05', { trip: { title: '信州の冬をめぐる旅 長野から松本そして白馬へ 二〇二七年' } }),
  noRows: () => winterAt('2027-02-09', '10:05', { trip: { itinerary_days: [], extras: {} } }),
  oneDay: () => winterAt('2027-02-08', '10:05', { trip: { end_date: '2027-02-08' } }),
  fortnight: () => seasonAt('2027-02-09', '10:05', { fortnight: true }),
  beforeOtherDay: () => winterAt('2027-01-08', '10:05', { date: '2027-02-10' }),
};
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
// The widths the firmware font gives the words the approved picture is made of (measure.js).
const REAL = { [HINTS]: 312, 'Mon 14 Dec': 100, 'Tue 9 Feb': 87 };
const realMeasure = Object.freeze({ width: (words) => REAL[words] ?? shapedMeasure.width(words), hasGlyph: shapedMeasure.hasGlyph });
const MEASURES = [fakeMeasure, shapedMeasure, realMeasure];

describe('the limits of the display', () => {
  it('holds in every state, in both rail modes, at every focus, in every font', () => {
    for (const [name, make] of Object.entries(MODELS)) {
      for (const look of [...LOOKS, FACE]) {
        for (const focus of [undefined, 0, 1, 2, 7]) {
          for (const measure of MEASURES) expect([name, look.rail, focus, specProblems(menu(make(), look, { ...VIEW, focus }, measure), measure)]).toEqual([name, look.rail, focus, []]);
        }
      }
    }
  });

  it('is eight texts and three pictures drawn (no plane in the header), eight texts and no picture in dots mode', () => {
    for (const make of Object.values(MODELS)) {
      const drawn = menu(make());
      expect(names(drawn)).toEqual(['head', 'clock', 'focus', 'col0', 'itemsBox', 'date', 'cardValues', 'foot']);
      expect(drawn.images.map((entry) => entry.name)).toEqual(['brand', 'marks', 'status']);
      const plain = menu(make(), DOTS);
      expect(names(plain)).toEqual(['head', 'clock', 'focus', 'col0', 'itemsBox', 'brandWords', 'cardValues', 'foot']);
      expect(plain.images).toEqual([]);
    }
  });

  it('no text box lies over a picture; the one border is the box of the items; no rule and no frame around the facts', () => {
    for (const make of Object.values(MODELS)) {
      const spec = menu(make());
      for (const text of spec.containers) for (const image of spec.images) expect([text.name, image.name, overlaps(text, image)]).toEqual([text.name, image.name, false]);
      for (const look of [DRAWN, DOTS]) {
        const made = menu(make(), look);
        expect(made.containers.filter((entry) => entry.border).map((entry) => entry.name)).toEqual(['itemsBox']);
        expect(made.containers.some((entry) => entry.name === 'rule' || entry.name === 'card' || entry.content.includes(ICON.rule))).toBe(false);
      }
    }
  });

  it('takes the input in the items alone, which hold exactly their lines', () => {
    for (const look of [DRAWN, DOTS]) {
      for (const [make, count] of [[otherDay, 4], [midMorning, 3]]) {
        const spec = menu(make(), look);
        expect(spec.containers.filter((entry) => entry.capture).map((entry) => entry.name)).toEqual(['col0']);
        for (const name of ['focus', 'col0']) expect([lines(spec, name).length, box(spec, name).h]).toEqual([count, count * 27]);
      }
    }
  });
});

describe('the header of the Menu', () => {
  it('is the page word at the far left with no plane, the date centred, the sync mark and the clock', () => {
    const spec = menu(seasonAt('2027-02-09', '10:05'), FACE, VIEW, realMeasure);
    expect(box(spec, 'head')).toMatchObject({ id: 1, x: 4, y: 0, w: 120, h: 27, content: 'Menu', color: 4 });
    expect(picture(spec, 'logo')).toBeUndefined();
    // 87 px of words in a line of 576: from 245 (244.5) to 332.
    expect(box(spec, 'date')).toMatchObject({ id: 7, x: 245, y: 0, w: 120, h: 27, content: 'Tue 9 Feb', color: 4 });
    expect(box(spec, 'clock')).toMatchObject({ x: 512, y: 0, w: 60, content: '10:05' });
  });

  it('centres the date by its measured width, whatever the date', () => {
    for (const measure of MEASURES) {
      for (const make of Object.values(MODELS)) {
        const at = box(menu(make(), DRAWN, VIEW, measure), 'date');
        const w = measure.width(at.content);
        expect(Math.abs(at.x + w / 2 - 288)).toBeLessThanOrEqual(0.5);
        expect(at.w).toBeGreaterThanOrEqual(w + 8);
        expect(at.x).toBeGreaterThan(box(menu(make()), 'head').x + 120);
      }
    }
  });

  it('has no day count and no pips: the status picture is the sync mark alone', () => {
    for (const make of Object.values(MODELS)) {
      const model = make();
      const spec = menu(model, FACE);
      expect(box(spec, 'head').content).toBe('Menu');
      expect(picture(spec, 'status')).toMatchObject({ x: 486, y: 4, w: 20, h: 20 });
      expect(picture(spec, 'status').ops.map((op) => op.op)).toEqual(['bits']);
    }
  });

  it('every other page keeps the plane before its page word', () => {
    expect(picture(dayScreen(midMorning(), VIEW, fakeMeasure, DRAWN), 'logo')).toMatchObject({ x: 2, y: 2 });
  });
});

describe('the items', () => {
  const spec = menu(midMorning());

  it('are All days and Trips on Home: the stops are selected on the day page', () => {
    expect(spec.picks).toEqual(['days', 'trips', 'tutorial']);
    expect(rowsOf(spec)).toEqual(['All days', 'Trips', 'Tutorial']);
    expect([spec.name, spec.focus]).toEqual(['menu', 0]);
    expect(lines(spec, 'focus')).toEqual([`${ICON.focus} All days`, ' ', ' ']);
    expect(lines(spec, 'col0')).toEqual([' ', 'Trips', 'Tutorial']);
    expect(menu(beforeTrip()).picks).toEqual(['days', 'trips', 'tutorial']);
    expect(menu(MODELS.noRows()).picks).toEqual(['days', 'trips', 'tutorial']);
  });

  it('start with Home on every page that is not Home', () => {
    const other = menu(otherDay());
    expect(other.picks).toEqual(['home', 'days', 'trips', 'tutorial']);
    expect(rowsOf(other)).toEqual(['Home', 'All days', 'Trips', 'Tutorial']);
    const at = (page) => menuScreen(longDay(), { ...VIEW, page }, fakeMeasure, DRAWN).picks;
    expect([0, 2].map(at)).toEqual([['home', 'days', 'trips', 'tutorial'], ['home', 'days', 'trips', 'tutorial']]);
    expect([at(1), at(null)]).toEqual([['days', 'trips', 'tutorial'], ['days', 'trips', 'tutorial']]);
    for (const make of Object.values(MODELS)) expect(JSON.stringify(menu(make()).picks)).not.toMatch(/next|stops/);
  });

  it('the Menu a launch opens on lists Home over Home too, the focus on it, in both rail modes', () => {
    for (const look of [DRAWN, DOTS]) {
      const first = menu(midMorning(), look, { ...VIEW, launch: true });
      expect(first.picks).toEqual(['home', 'days', 'trips', 'tutorial']);
      expect(first.focus).toBe(0);
      expect(lines(first, 'focus')[0]).toBe(`${ICON.focus} Home`);
      expect(specProblems(first, fakeMeasure)).toEqual([]);
    }
    expect(menu(beforeTrip(), DRAWN, { ...VIEW, launch: true }).picks).toEqual(['home', 'days', 'trips', 'tutorial']);
  });

  it('stand in a rounded box 170 px wide at the bottom left, whose bottom edge is that of the footer line', () => {
    expect(box(spec, 'itemsBox')).toMatchObject({ id: 6, x: 4, y: 189, w: 170, h: 97, content: ' ', border: 1, borderColor: 8, radius: 10, capture: false });
    expect(box(spec, 'focus')).toMatchObject({ id: 3, x: 14, y: 197, w: 140, h: 81, color: 4, capture: false });
    expect(box(spec, 'col0')).toMatchObject({ id: 4, x: 39, y: 197, w: 140, h: 81, color: 2, capture: true });
    expect(box(spec, 'itemsBox').y + box(spec, 'itemsBox').h).toBe(box(spec, 'foot').y + box(spec, 'foot').h);
  });

  it('the box grows upward by one line for a fourth item, and stays clear of the brand', () => {
    const three = menu(otherDay());
    expect(box(three, 'itemsBox')).toMatchObject({ x: 4, y: 162, w: 170, h: 124 });
    expect(box(three, 'focus')).toMatchObject({ x: 14, y: 170, h: 108 });
    expect(box(three, 'col0')).toMatchObject({ x: 39, y: 170, h: 108 });
    const brand = picture(three, 'brand');
    expect(box(three, 'itemsBox').y - (brand.y + brand.h)).toBeGreaterThanOrEqual(16);
  });

  it('a move of the focus changes the focus text and the items alone, in the same boxes, and no picture', () => {
    const base = menu(otherDay());
    const moved = menu(otherDay(), DRAWN, { ...VIEW, focus: 2 });
    const changed = moved.containers.filter((entry, i) => JSON.stringify(entry) !== JSON.stringify(base.containers[i])).map((entry) => entry.name);
    expect(changed).toEqual(['focus', 'col0']);
    expect(lines(moved, 'focus')).toEqual([' ', ' ', `${ICON.focus} Trips`, ' ']);
    expect(lines(moved, 'col0')).toEqual(['Home', 'All days', ' ', 'Tutorial']);
    const frames = (made) => made.containers.map(({ content, ...frame }) => frame);
    expect(frames(moved)).toEqual(frames(base));
    expect(moved.images).toEqual(base.images);
    expect(moved.focus).toBe(2);
    // A focus past the end stays on the last item.
    expect(menu(midMorning(), DRAWN, { ...VIEW, focus: 7 }).focus).toBe(2);
  });
});

describe('the footer of the Menu', () => {
  it('ends at the right edge: its box starts where the measured hints need it to', () => {
    const foot = box(menu(midMorning(), DRAWN, VIEW, realMeasure), 'foot');
    expect(foot).toMatchObject({ id: 9, x: 256, y: 259, w: 316, h: 27, content: HINTS, color: 1 });
    for (const measure of MEASURES) {
      const made = box(menu(midMorning(), DRAWN, VIEW, measure), 'foot');
      expect(made.x + made.w).toBe(572);
      expect(made.w - measure.width(made.content)).toBe(4);
    }
  });

  it('the marks of the facts align with the left edge of the hints', () => {
    const spec = menu(midMorning(), DRAWN, VIEW, realMeasure);
    // A mark stands 2 px inside its picture.
    expect(picture(spec, 'marks').x + 2).toBe(box(spec, 'foot').x);
    expect(box(menu(midMorning(), DOTS, VIEW, realMeasure), 'cardValues').x).toBe(256);
  });

  it('never collides with the box of the items: hints too wide are cut before it', () => {
    const wide = Object.freeze({ width: (words) => 2 * shapedMeasure.width(words), hasGlyph: shapedMeasure.hasGlyph });
    for (const measure of [...MEASURES, wide]) {
      for (const make of [midMorning, otherDay]) {
        const spec = menu(make(), DRAWN, VIEW, measure);
        const [foot, items] = [box(spec, 'foot'), box(spec, 'itemsBox')];
        expect(foot.x).toBeGreaterThanOrEqual(items.x + items.w + 8);
        expect(foot.x + foot.w).toBe(572);
        expect(measure.width(foot.content)).toBeLessThanOrEqual(foot.w);
      }
    }
  });

  it('other pages keep their footers, from the left edge', () => {
    expect(box(dayScreen(midMorning(), VIEW, fakeMeasure, DRAWN), 'foot')).toMatchObject({ x: 4, w: 568 });
  });
});

describe('the brand', () => {
  it('is one picture at the left: the lockup at twice its size, the day count in the display face and the pips', () => {
    const model = midMorning();
    const spec = menu(model, FACE);
    expect(picture(spec, 'brand')).toMatchObject({ id: 13, x: 4, y: 34, w: 230, h: 112 });
    expect(picture(spec, 'brand').ops).toEqual(brandOps({ face: true, line: 'Day 2 of 6', pips: { count: 6, shown: 1, today: 1 } }));
    expect(picture(spec, 'brand').ops.filter((op) => op.op === 'text').map((op) => [op.text, op.font, op.size])).toEqual([['Day 2 of 6', 'display', 18]]);
  });

  it('on another day of a trip under way says that day, with today marked among the pips', () => {
    expect(picture(menu(otherDay(), FACE), 'brand').ops).toEqual(brandOps({ face: true, line: 'Day 4 of 6', pips: { count: 6, shown: 3, today: 1 } }));
  });

  it('before a trip and after it says the word of the model for the trip, and draws no pips', () => {
    expect(picture(menu(beforeTrip(), FACE), 'brand').ops).toEqual(brandOps({ face: true, line: 'In 31 days' }));
    expect(picture(menu(MODELS.beforeOtherDay(), FACE), 'brand').ops).toEqual(brandOps({ face: true, line: 'In 31 days' }));
    expect(picture(menu(ended(), FACE), 'brand').ops).toEqual(brandOps({ face: true, line: 'Past plan' }));
  });

  it('a trip of one day, or of more days than have pips, has the day count alone', () => {
    expect(picture(menu(MODELS.oneDay(), FACE), 'brand').ops).toEqual(brandOps({ face: true, line: 'Day 1 of 1' }));
    expect(picture(menu(MODELS.fortnight(), FACE), 'brand').ops).toEqual(brandOps({ face: true, line: 'Day 2 of 14' }));
  });

  it('names the display face only when it has loaded', () => {
    expect(picture(menu(midMorning()), 'brand').ops.filter((op) => op.op === 'text').map((op) => [op.font, op.bold])).toEqual([['narrow', true]]);
  });

  it('holds nothing that changes with the minute: a minute later only the clock and the values differ', () => {
    const spec = menu(midMorning(), FACE);
    const later = menu(winterAt('2027-02-09', '10:06'), FACE);
    const changed = later.containers.filter((entry, i) => JSON.stringify(entry) !== JSON.stringify(spec.containers[i])).map((entry) => entry.name);
    expect(changed).toEqual(['clock', 'cardValues']);
    expect(later.images).toEqual(spec.images);
    expect(JSON.stringify(spec.images)).not.toMatch(/10:05|In 35 min|10:40/);
  });

  it('a trip name is never drawn in the display face: it stays firmware text, in any script', () => {
    for (const name of ['japanese', 'longName', 'midMorning']) {
      const spec = menu(MODELS[name](), FACE);
      const title = MODELS[name]().trip.title;
      expect(JSON.stringify(spec.images)).not.toContain(title.split(' ')[0]);
    }
    expect(lines(menu(MODELS.japanese(), FACE), 'cardValues')[0]).toBe('信州 冬の旅 2027');
  });
});

describe('the facts', () => {
  const spec = menu(seasonAt('2027-02-09', '10:05'));

  it('stand at the right with a mark each: trip, day, typical, ahead, then the next stop with its name under it', () => {
    expect(box(spec, 'cardValues')).toMatchObject({ id: 8, x: 284, y: 38, w: 288, h: 162, color: 4 });
    expect(lines(spec, 'cardValues')).toEqual(['Shinshū winter', 'Tue 9 Feb', '-9° to -3°', 'Ahead 6', '10:40   In 35 min', 'Nagano to Matsumoto']);
    expect(picture(spec, 'marks')).toMatchObject({ id: 12, x: 254, y: 38, w: 24, h: 135 });
    expect(picture(spec, 'marks').ops).toEqual(cardIconOps(['Trip', 'Day', 'Typical', 'Ahead', 'Next']));
  });

  it('a fact with no value is left out and the lines close up, the marks with them', () => {
    const plain = menu(midMorning());
    expect(lines(plain, 'cardValues')).toEqual(['Shinshū winter', 'Tue 9 Feb', 'Ahead 6', '10:40   In 35 min', 'Nagano to Matsumoto', ' ']);
    expect(picture(plain, 'marks').ops).toEqual(cardIconOps(['Trip', 'Day', 'Ahead', 'Next']));
    const night = menu(winterAt('2027-02-09', '23:30'));
    expect(lines(night, 'cardValues').filter((line) => line !== ' ')).toEqual(['Shinshū winter', 'Tue 9 Feb', 'Ahead 1']);
    expect(picture(night, 'marks').ops).toEqual(cardIconOps(['Trip', 'Day', 'Ahead']));
  });

  it('a day that is not today says how far off it is beside its date, unless the left says so already', () => {
    expect(lines(menu(otherDay()), 'cardValues').filter((line) => line !== ' ')).toEqual(['Shinshū winter', 'Thu 11 Feb   In 2 days']);
    expect(lines(menu(beforeTrip()), 'cardValues').filter((line) => line !== ' ')).toEqual(['Shinshū winter', 'Mon 8 Feb']);
    expect(lines(menu(MODELS.beforeOtherDay()), 'cardValues').filter((line) => line !== ' ')).toEqual(['Shinshū winter', 'Wed 10 Feb   In 33 days']);
    expect(lines(menu(ended()), 'cardValues').filter((line) => line !== ' ')).toEqual(['Shinshū winter', 'Sat 13 Feb   7 days ago']);
    expect(picture(menu(otherDay()), 'marks').ops).toEqual(cardIconOps(['Trip', 'Day']));
  });

  it('says Fahrenheit as the model does', () => {
    expect(lines(menu(MODELS.fahrenheit()), 'cardValues')[2]).toBe('16°F to 27°F');
  });

  it('a trip name fits the room to the right edge or is cut at a whole word, in any script', () => {
    const long = lines(menu(MODELS.longName(), DRAWN, VIEW, shapedMeasure), 'cardValues')[0];
    expect(long).toBe('A winter trip with a name much');
    expect(shapedMeasure.width(long)).toBeLessThanOrEqual(288 - 8);
    const kana = lines(menu(MODELS.longJapanese(), DRAWN, VIEW, shapedMeasure), 'cardValues')[0];
    expect(kana).toBe('信州の冬をめぐる旅');
    expect(shapedMeasure.width(kana)).toBeLessThanOrEqual(288 - 8);
  });

  it('every mark stays inside the one picture of 135 px', () => {
    for (const make of Object.values(MODELS)) {
      const marks = picture(menu(make()), 'marks');
      expect(marks.ops.length).toBeGreaterThan(0);
      for (const op of marks.ops) {
        const ys = op.xy ? op.xy.filter((unused, i) => i % 2 === 1) : [op.y, op.y + (op.h ?? 0)];
        expect(Math.max(...ys)).toBeLessThanOrEqual(marks.h);
      }
    }
  });
});

describe('without pictures', () => {
  const plain = menu(seasonAt('2027-02-09', '10:05'), DOTS, VIEW, realMeasure);

  it('the header is one text: the page word at the far left and the date set to the middle by spaces', () => {
    const head = box(plain, 'head');
    expect(head.x).toBe(4);
    expect(head.content.split(/ {2,}/)).toEqual(['Menu', 'Tue 9 Feb']);
    const before = head.content.slice(0, head.content.indexOf('Tue'));
    expect(Math.abs(4 + realMeasure.width(before) + 87 / 2 - 288)).toBeLessThanOrEqual(3);
    expect(box(plain, 'clock').content).toBe(`${ICON.sync} 10:05`);
    expect(box(plain, 'date')).toBeUndefined();
  });

  it('the word Trippy and the day count stand where the picture stood, the facts with no marks from the left edge of the hints', () => {
    expect(box(plain, 'brandWords')).toMatchObject({ id: 7, x: 4, y: 38, w: 230, h: 81, color: 4 });
    expect(lines(plain, 'brandWords')).toEqual(['Trippy', ' ', 'Day 2 of 6']);
    expect(box(plain, 'cardValues')).toMatchObject({ id: 8, x: 256, y: 38, w: 316, h: 162, color: 4 });
    expect(lines(plain, 'cardValues')).toEqual(['Shinshū winter', 'Tue 9 Feb', '-9° to -3°', 'Ahead 6', '10:40   In 35 min', 'Nagano to Matsumoto']);
    expect(box(plain, 'foot').x).toBe(box(plain, 'cardValues').x);
  });

  it('the items and their box stand as they do drawn, and the left says the word of the model before a trip', () => {
    const drawn = menu(seasonAt('2027-02-09', '10:05'), DRAWN, VIEW, realMeasure);
    for (const name of ['focus', 'col0', 'itemsBox', 'foot']) expect(box(plain, name)).toEqual(box(drawn, name));
    expect(lines(menu(beforeTrip(), DOTS), 'brandWords')).toEqual(['Trippy', ' ', 'In 31 days']);
    expect(lines(menu(ended(), DOTS), 'brandWords')).toEqual(['Trippy', ' ', 'Past plan']);
  });
});
