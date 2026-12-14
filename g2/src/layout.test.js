import { describe, it, expect } from 'vitest';
import { byteLength } from '../../js/lib/hud-text.js';
import { fitter } from './text-fit.js';
import { fakeMeasure, shapedMeasure } from './test-kit.js';
import { ICON, SEP, WORDS } from './words.js';
import { BRAND_GRIDS } from './art-brand.js';
import { GAP, RANK, header, foot, item, listHeight, spaced, text, column, pageWords } from './layout.js';

const HEAD_X = 32;
const DRAWN = { rail: 'drawn' };
const DOTS = { rail: 'dots' };

const t = fitter(fakeMeasure);
const fit = fitter(shapedMeasure);
const QUIET = { state: 'ready', clock: '10:05', synced: '10:02', syncFailed: false, pips: null };
const withPips = (count, more = {}) => ({ ...QUIET, pips: { count, shown: 1, today: 1 }, ...more });
const boxOf = (made, name) => made.boxes.find((entry) => entry.name === name);
const picture = (made, name) => made.images.find((entry) => entry.name === name);
const head = (fitted, parts, model = QUIET, look = DRAWN, more = {}) => boxOf(header(fitted, model, look, parts, more), 'head');

describe('the header in drawn mode', () => {
  const startOf = (measure, line, part) => HEAD_X + measure.width(line.slice(0, line.indexOf(part)));

  it('starts with the logo picture at x 2: the plane mark, 24 by 24, on every page', () => {
    for (const model of [QUIET, withPips(6), { ...QUIET, state: 'not-linked' }, { ...QUIET, syncFailed: true }]) {
      expect(header(fit, model, DRAWN, ['Home']).images[0]).toEqual({ id: 14, name: 'logo', x: 2, y: 2, w: 24, h: 24, ops: [{ op: 'bits', x: 0, y: 0, rows: BRAND_GRIDS.plane24, fill: 255 }] });
    }
  });

  it('is one text from x 32 with the page word first, the date 112 px in and the day number 233 px in', () => {
    for (const word of ['Home', 'Menu', 'Tomorrow', 'Stops 8', 'In 30 days', 'Stop 8 of 8']) {
      const box = head(fit, [word, 'Tue 9 Feb', 'Day 2 of 6']);
      expect(box.x).toBe(32);
      expect(box.content.startsWith(`${word}  `)).toBe(true);
      expect([word, Math.abs(startOf(shapedMeasure, box.content, 'Tue 9 Feb') - 144) <= 3]).toEqual([word, true]);
      expect([word, Math.abs(startOf(shapedMeasure, box.content, 'Day 2 of 6') - 265) <= 3]).toEqual([word, true]);
      expect(box.content).toMatch(/^\S.*\S {2,}Tue 9 Feb {2,}Day 2 of 6$/);
    }
  });

  it('keeps at least two spaces before a column whose place is already taken', () => {
    expect(head(t, ['A wide page word', 'Tue 9 Feb', 'Day 2 of 6']).content).toBe('A wide page word  Tue 9 Feb  Day 2 of 6');
  });

  it('a part that is missing leaves its column empty, and the columns after it stay put', () => {
    const box = head(fit, ['Test 1 of 5', '', 'Tap Next']);
    expect(Math.abs(startOf(shapedMeasure, box.content, 'Tap Next') - 265)).toBeLessThanOrEqual(3);
    expect(head(fit, ['Home']).content).toBe('Home');
    expect(head(fit, ['Days 6', 'Shinano']).content).toMatch(/^Days 6 {2,}Shinano$/);
    expect(head(fit, []).content).toBe(' ');
  });

  it('is a box of one width whatever its words: up to the status picture, or the clock without one', () => {
    // The width of a box is layout: a box that followed its words would make the page be built
    // anew whenever a digit of the page word changed ("Stop 4 of 9" to "Stop 5 of 9").
    const status = picture(header(t, QUIET, DRAWN, ['Home']), 'status');
    for (const parts of [['Home', 'Tue 9 Feb', 'Day 2 of 6'], ['Stop 1 of 9', 'Tue 9 Feb', 'Day 2 of 6'], ['Stop 7 of 9', 'Tue 9 Feb', 'Day 2 of 6'], ['Home'], []]) {
      expect(head(t, parts)).toMatchObject({ id: 1, name: 'head', x: 32, y: 0, h: 27, color: 4, w: status.x - 32 });
    }
    expect(head(t, ['Home'], { ...QUIET, state: 'not-linked' }).w).toBe(512 - 32);
    // Text mode: from x 4 to the clock text, with or without the sync mark before the time.
    expect(head(t, ['Home'], QUIET, DOTS).w).toBe(486 - 4);
    expect(head(t, ['Stops 8', 'Winter'], QUIET, DOTS).w).toBe(486 - 4);
    expect(head(t, ['Home'], { ...QUIET, state: 'not-linked' }, DOTS).w).toBe(512 - 4);
  });

  it('cuts a title at a whole word before it reaches the status picture', () => {
    const long = 'A very long trip name that goes on and on past the room the header has before the clock';
    const made = header(t, QUIET, DRAWN, ['Days 6', long], { withPips: false });
    const box = boxOf(made, 'head');
    expect(box.x + box.w).toBeLessThanOrEqual(486);
    expect(box.x + fakeMeasure.width(box.content)).toBeLessThanOrEqual(486 - 8);
    expect(long.startsWith(box.content.replace(/^Days 6 +/, ''))).toBe(true);
    expect(box.content.endsWith(' ')).toBe(false);
    const beside = header(t, withPips(6), DRAWN, ['Stops 8', long]);
    expect(boxOf(beside, 'head').x + boxOf(beside, 'head').w).toBeLessThanOrEqual(picture(beside, 'status').x);
  });

  it('has the clock at x 512: a missing time is a blank, never an empty text', () => {
    expect(boxOf(header(t, { ...QUIET, clock: '' }, DRAWN, ['Home']), 'clock').content).toBe(' ');
    expect(boxOf(header(t, QUIET, DRAWN, ['Home']), 'clock')).toMatchObject({ id: 2, x: 512, y: 0, w: 60, h: 27, content: '10:05', color: 4 });
  });
});

describe('the status picture', () => {
  it('always ends at x 506, with or without pips, and is 20 px high at y 4', () => {
    for (let count = 0; count <= 20; count += 1) {
      const status = picture(header(fit, count ? withPips(count) : QUIET, DRAWN, ['Home', 'Tue 9 Feb', `Day 1 of ${count}`]), 'status');
      expect([count, status.x + status.w]).toEqual([count, 506]);
      expect(status).toMatchObject({ id: 10, name: 'status', y: 4, h: 20 });
    }
  });

  it('is the sync mark alone, 20 by 20 at x 486, on a page without pips', () => {
    const status = picture(header(fit, withPips(6), DRAWN, ['Trips 4', 'Winter'], { withPips: false }), 'status');
    expect(status).toMatchObject({ x: 486, w: 20, ops: [{ op: 'bits', x: 0, y: 0, rows: BRAND_GRIDS.sync, fill: 255 }] });
    expect(picture(header(fit, QUIET, DRAWN, ['Home']), 'status')).toMatchObject({ x: 486, w: 20 });
  });

  it('holds the pips before the sync mark: 114, 110 and 100 px for 7, 9 and 14 days', () => {
    const at = (count) => picture(header(fit, withPips(count), DRAWN, ['Home', 'Tue 9 Feb', 'Day 2 of 6']), 'status');
    expect([7, 9, 14].map((count) => at(count).w)).toEqual([114 + 26, 110 + 26, 100 + 26]);
    expect(at(7).x).toBe(366);
    expect(at(14).x).toBe(380);
    expect(at(6).ops).toHaveLength(7);
    expect(at(6).ops.at(-1)).toMatchObject({ op: 'bits', rows: BRAND_GRIDS.sync });
  });

  it('leaves at least 8 px after the widest day number of the trip, or has no pips on any page of it', () => {
    for (let count = 2; count <= 14; count += 1) {
      const status = picture(header(fit, withPips(count), DRAWN, ['Home', 'Tue 9 Feb', 'Day 1 of 2']), 'status');
      const widest = HEAD_X + 233 + shapedMeasure.width(`Day ${count} of ${count}`);
      expect([count, status.w > 20, status.x - widest >= 8]).toEqual([count, true, true]);
    }
    expect(picture(header(fit, withPips(15), DRAWN, ['Home']), 'status').w).toBe(20);
    const wide = fitter({ ...shapedMeasure, width: (words) => shapedMeasure.width(words) * 1.2 });
    expect(picture(header(wide, withPips(14), DRAWN, ['Home']), 'status').w).toBe(20);
    expect(picture(header(wide, withPips(6), DRAWN, ['Home']), 'status').w).toBe(98 + 26);
  });

  it('is the broken mark after a read that failed, the same size in the same place', () => {
    const ok = picture(header(fit, withPips(6), DRAWN, ['Home']), 'status');
    const failed = picture(header(fit, withPips(6, { syncFailed: true }), DRAWN, ['Home']), 'status');
    expect(failed.ops.at(-1).rows).toBe(BRAND_GRIDS.syncBroken);
    expect([failed.x, failed.w]).toEqual([ok.x, ok.w]);
    expect(failed.ops.slice(0, -1)).toEqual(ok.ops.slice(0, -1));
  });

  it('is not there at all without a link', () => {
    const made = header(fit, { ...QUIET, state: 'not-linked' }, DRAWN, ['Home']);
    expect(made.images.map((entry) => entry.name)).toEqual(['logo']);
    expect(boxOf(made, 'clock')).toMatchObject({ x: 512, content: '10:05' });
  });
});

describe('the header in text mode', () => {
  const startOf = (line, part) => 4 + shapedMeasure.width(line.slice(0, line.indexOf(part)));

  it('has no picture: the line starts at x 4 with the word Trippy, the columns 69 px further in', () => {
    const made = header(fit, withPips(6), DOTS, ['Home', 'Tue 9 Feb', 'Day 2 of 6']);
    expect(made.images).toEqual([]);
    const box = boxOf(made, 'head');
    expect(box).toMatchObject({ id: 1, x: 4, y: 0, h: 27 });
    expect(box.content).toMatch(/^Trippy {2,}Home {2,}Tue 9 Feb {2,}Day 2 of 6$/);
    expect(Math.abs(startOf(box.content, 'Home') - 73)).toBeLessThanOrEqual(3);
    expect(Math.abs(startOf(box.content, 'Tue 9 Feb') - (73 + 112))).toBeLessThanOrEqual(3);
    expect(Math.abs(startOf(box.content, 'Day 2 of 6') - (73 + 233))).toBeLessThanOrEqual(3);
  });

  it('reads the sync mark, then the time, in a clock text from x 486', () => {
    expect(boxOf(header(fit, QUIET, DOTS, ['Home']), 'clock')).toMatchObject({ id: 2, x: 486, w: 86, content: `${ICON.sync} 10:05` });
    expect(boxOf(header(fit, { ...QUIET, syncFailed: true }, DOTS, ['Home']), 'clock').content).toBe(`${ICON.syncBroken} 10:05`);
    expect(ICON.sync).toBe('\u21d4');
    expect(ICON.syncBroken).toBe('\u2573');
  });

  it('has no mark without a link, and the time stays where it stands in drawn mode', () => {
    expect(boxOf(header(fit, { ...QUIET, state: 'not-linked' }, DOTS, ['Home']), 'clock')).toMatchObject({ x: 512, w: 60, content: '10:05' });
  });

  it('keeps the words clear of the clock text', () => {
    const long = 'A very long trip name that goes on and on past the room the header has before the clock';
    const box = boxOf(header(fit, QUIET, DOTS, ['Days 6', long]), 'head');
    expect(box.x + box.w).toBeLessThanOrEqual(486);
    expect(box.content.startsWith('Trippy')).toBe(true);
  });
});

describe('the bare header of the Display test', () => {
  it('has the logo and the words, and no clock and no sync mark', () => {
    const made = header(fit, QUIET, DRAWN, ['Test 1 of 5', 'Brightness'], { bare: true });
    expect(made.boxes.map((entry) => entry.name)).toEqual(['head']);
    expect(made.images.map((entry) => entry.name)).toEqual(['logo']);
    const plain = header(fit, QUIET, DOTS, ['Test 1 of 5', 'Brightness'], { bare: true });
    expect(plain.boxes.map((entry) => entry.name)).toEqual(['head']);
    expect(plain.boxes[0].content.startsWith('Trippy')).toBe(true);
    expect(plain.images).toEqual([]);
  });
});

describe('the footer', () => {
  const hints = [[WORDS.swipeDays, RANK.keep], [WORDS.tapMenu, RANK.keep], [WORDS.exit, RANK.keep]];
  const HINTS = `${ICON.swipe} Days${SEP}${ICON.tap} Menu${SEP}${ICON.tap}${ICON.tap} Exit`;

  it('writes a hint as an icon, one space and one word: one dot a tap, two dots that touch a double tap, an arrow pair a swipe', () => {
    expect([ICON.tap, ICON.double, ICON.swipe, ICON.bar]).toEqual(['\u25cf', '\u25cf\u25cf', '\u25b2\u25bc', '\u2502']);
    expect([WORDS.tapMenu, WORDS.exit, WORDS.swipeDays, WORDS.back, WORDS.toHome]).toEqual(['\u25cf Menu', '\u25cf\u25cf Exit', '\u25b2\u25bc Days', '\u25cf\u25cf Back', '\u25cf\u25cf Home']);
    expect(Object.values(WORDS).join(' ')).not.toMatch(/Swipe|Tap|Double tap|Synced|Sync failed/);
  });

  it('parts every hint and fact from the next with a bar between two spaces, never with spaces alone', () => {
    expect(SEP).toBe(' \u2502 ');
    expect(foot(t, [[WORDS.tapMenu, RANK.keep]]).content).toBe(`${ICON.tap} Menu`);
    expect(foot(t, hints).content).toBe(HINTS);
    expect(foot(t, [...hints, ['Page 2 of 3', RANK.page], ['Winter', RANK.trip, true]]).content).toBe(`${HINTS}${SEP}Page 2 of 3${SEP}Winter`);
    expect(foot(t, [...hints, ['', RANK.page], ['Winter', RANK.trip, true]]).content).not.toMatch(/ {2}/);
  });

  it('drops the part with the highest rank first, and never an icon hint of a day page', () => {
    const scaled = (scale) => fitter({ ...fakeMeasure, width: (words) => fakeMeasure.width(words) * scale });
    const parts = [...hints, ['First day', RANK.end], ['Page 2 of 3', RANK.page], ['In 31 days', RANK.relative], ['Ahead 2', RANK.extra], ['Shinano', RANK.trip]];
    const drops = [];
    for (let scale = 0.6; scale <= 2.2; scale += 0.01) {
      const line = foot(scaled(scale), parts).content;
      drops.push(...parts.map(([words]) => words).filter((words) => !line.includes(words) && !drops.includes(words)));
    }
    expect(drops.map((words) => words.split(' ')[0])).toEqual(['Shinano', 'Ahead', 'First', 'Page', 'In']);
    // On a list the three hints stay too: the counts go first, then the page.
    const list = [[WORDS.swipeMove, RANK.keep], [WORDS.tapOpen, RANK.keep], [WORDS.back, RANK.keep], ['Page 2 of 3', RANK.page], ['Ahead 2', RANK.extra], ['Earlier 9', RANK.extra]];
    const hintsOfList = `${ICON.swipe} Move${SEP}${ICON.tap} Open${SEP}${ICON.double} Back`;
    expect(foot(scaled(1.1), list).content).toBe(`${hintsOfList}${SEP}Page 2 of 3${SEP}Ahead 2`);
    expect(foot(scaled(1.5), list).content).toBe(`${hintsOfList}${SEP}Page 2 of 3`);
    expect(foot(scaled(2), list).content).toBe(hintsOfList);
    expect(RANK.swipe).toBeUndefined();
  });

  it('cuts a part that may be cut at a whole word; its first word outlasts the end mark, not the page', () => {
    const wide = fitter({ ...fakeMeasure, width: (words) => fakeMeasure.width(words) * 1.2 });
    const title = ['Shinshu winter with Obachan and the Otsuka cousins and their friends', RANK.trip, true];
    expect(foot(wide, [...hints, title]).content).toBe(`${HINTS}${SEP}Shinshu winter`);
    expect(foot(wide, [...hints, ['Page 2 of 3', RANK.page], ['Last day', RANK.end], title]).content).toBe(`${HINTS}${SEP}Page 2 of 3${SEP}Shinshu`);
    // A first word of under four glyphs is not worth keeping, and a name is never cut inside a word.
    expect(foot(wide, [...hints, ['Page 2 of 3', RANK.page], ['Last day', RANK.end], ['Up north again and again', RANK.trip, true]]).content).toBe(`${HINTS}${SEP}Page 2 of 3${SEP}Last day`);
    expect(foot(wide, [...hints, ['Page 2 of 3', RANK.page], ['Hokkaidowinter', RANK.trip, true]]).content).toBe(`${HINTS}${SEP}Page 2 of 3`);
  });

  it('a line that still is too wide with only the parts that must stay is cut, never wrapped', () => {
    const wide = fitter({ ...fakeMeasure, width: (words) => fakeMeasure.width(words) * 4 });
    const box = foot(wide, hints);
    expect(wide.width(box.content)).toBeLessThanOrEqual(560);
    expect(box.content.startsWith(WORDS.swipeDays)).toBe(true);
  });

  it('is one dim line at the bottom, and never an empty text', () => {
    expect(foot(t, hints)).toMatchObject({ id: 9, name: 'foot', x: 4, y: 259, w: 568, h: 27, color: 1, capture: false });
    expect(foot(t, [['', RANK.keep]]).content).toBe(' ');
  });
});

describe('the items of a native list (the Display test)', () => {
  it('cuts the part that may give way, and keeps what stands around it', () => {
    const line = item(t, { before: ['Day 3', 'Wed 10 Feb'], cut: 'Kamikōchi gateway and Azumino and a very long title of the day that cannot fit' });
    expect(line.startsWith('Day 3  Wed 10 Feb  Kamik')).toBe(true);
    expect(fakeMeasure.width(line)).toBeLessThanOrEqual(520);
    expect(byteLength(line)).toBeLessThanOrEqual(63);
    expect(item(t, { cut: 'A title that is far too long for the list of the glasses to show', after: ['8 Feb', 'Day 2 of 6'] }).endsWith('  8 Feb  Day 2 of 6')).toBe(true);
  });

  it('ends a cut at a whole word, without a joining word left hanging', () => {
    expect(item(t, { cut: '11:00  Jigokudani Snow Monkey Park Visitor Centre and the long walk' })).toBe('11:00  Jigokudani Snow Monkey Park Visitor Centre');
    expect(item(t, { cut: 'Kyushu and Setouchi spring with Grandmother', after: ['2 Jan', 'In 20 days'] })).toBe('Kyushu and Setouchi spring  2 Jan  In 20 days');
    // A word longer than the look back is cut where the room ends, as before.
    expect(item(t, { cut: `Stay ${'x'.repeat(80)}` })).toBe(`Stay ${'x'.repeat(52)}`);
  });

  it('counts bytes, not letters: kana and kanji are three bytes each', () => {
    const line = item(t, { before: ['Day 4'], cut: '渋温泉九湯めぐりと地獄谷野猿公苑と湯田中温泉の足湯' });
    expect(byteLength(line)).toBeLessThanOrEqual(63);
    expect(line.startsWith('Day 4  渋温泉')).toBe(true);
    expect(byteLength(item(t, { cut: 'ō'.repeat(60) }))).toBeLessThanOrEqual(63);
  });

  it('never returns an empty item', () => {
    expect(item(t, { cut: '' })).toBe('Stop');
  });

  it('a list is as high as its rows, five at most', () => {
    expect([1, 3, 5, 12].map(listHeight)).toEqual([44, 124, 204, 204]);
  });
});

describe('small parts', () => {
  it('keeps the gap between facts when a line is made drawable', () => {
    expect(spaced(t, `10:40${GAP}In 35 min`)).toBe(`10:40${GAP}In 35 min`);
    expect(spaced(t, '10:40  Soba   lunch', '  ')).toBe('10:40  Soba  lunch');
    expect(spaced(t, null)).toBe('');
  });

  it('a blank line is one space, and a text is never empty', () => {
    expect(column(['a', '', 'b'])).toBe('a\n \nb');
    expect(text(3, 'x', { x: 0, y: 0, w: 10, h: 27 }, '').content).toBe(' ');
    expect(pageWords(0, 1)).toBe('');
    expect(pageWords(1, 3)).toBe('Page 2 of 3');
  });
});
