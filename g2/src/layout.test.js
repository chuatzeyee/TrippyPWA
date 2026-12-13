import { describe, it, expect } from 'vitest';
import { byteLength } from '../../js/lib/hud-text.js';
import { fitter } from './text-fit.js';
import { fakeMeasure, shapedMeasure } from './test-kit.js';
import { GAP, RANK, head, header, clock, foot, pips, syncNews, syncedWords, item, listHeight, spaced, text, column, pageWords } from './layout.js';

const HEAD_X = 4;

const t = fitter(fakeMeasure);
const QUIET = { clock: '10:05', synced: '10:02', syncFailed: false };

describe('the header and the clock', () => {
  const startOf = (measure, line, part) => HEAD_X + measure.width(line.slice(0, line.indexOf(part)));

  it('is one text with the page word first, the date at x 124 and the day number at x 244', () => {
    const fit = fitter(shapedMeasure);
    for (const word of ['Home', 'Menu', 'Tomorrow', 'Stops 8', '20 days ago', 'In 300 days']) {
      const box = head(fit, [word, 'Tue 9 Feb', 'Day 2 of 6']);
      expect(box.content.startsWith(`${word}  `)).toBe(true);
      expect([word, Math.abs(startOf(shapedMeasure, box.content, 'Tue 9 Feb') - 124) <= 3]).toEqual([word, true]);
      expect([word, Math.abs(startOf(shapedMeasure, box.content, 'Day 2 of 6') - 244) <= 3]).toEqual([word, true]);
      expect(box.content).toMatch(/^\S.*\S {2,}Tue 9 Feb {2,}Day 2 of 6$/);
    }
  });

  it('keeps at least two spaces before a column whose place is already taken', () => {
    const box = head(t, ['A wide page word', 'Tue 9 Feb', 'Day 2 of 6']);
    expect(box.content).toBe('A wide page word  Tue 9 Feb  Day 2 of 6');
  });

  it('a part that is missing leaves its column empty, and the columns after it stay put', () => {
    const fit = fitter(shapedMeasure);
    const box = head(fit, ['Test 1 of 5', '', 'Tap Next']);
    expect(Math.abs(startOf(shapedMeasure, box.content, 'Tap Next') - 244)).toBeLessThanOrEqual(3);
    expect(head(fit, ['Home']).content).toBe('Home');
    expect(head(fit, ['Days 6', 'Shinano']).content).toMatch(/^Days 6 {2,}Shinano$/);
    expect(head(fit, []).content).toBe(' ');
  });

  it('is a box just wide enough for its words', () => {
    const box = head(t, ['Home', 'Tue 9 Feb', 'Day 2 of 6']);
    expect(box).toMatchObject({ id: 1, name: 'head', x: 4, y: 0, h: 27, color: 4, w: fakeMeasure.width(box.content) + 12 });
  });

  it('cuts a title at a whole word before it reaches the clock, or the pips when the page has them', () => {
    const long = 'A very long trip name that goes on and on past the room the header has before the clock';
    const box = head(t, ['Days 6', long]);
    expect(box.x + box.w).toBeLessThanOrEqual(512);
    expect(long.startsWith(box.content.replace(/^Days 6 +/, ''))).toBe(true);
    expect(box.content.endsWith(' ')).toBe(false);
    const beside = head(t, ['Days 6', long], 382);
    expect(beside.x + beside.w).toBeLessThanOrEqual(382);
    expect(beside.x + fakeMeasure.width(beside.content)).toBeLessThanOrEqual(382 - 8);
  });

  it('a missing clock is a blank, never an empty text', () => {
    expect(clock(t, { clock: '' }).content).toBe(' ');
    expect(clock(t, QUIET)).toMatchObject({ id: 2, x: 512, w: 60, content: '10:05' });
  });
});

describe('the footer', () => {
  const hints = [['Swipe Days', RANK.keep], ['Tap Menu', RANK.keep], ['Double tap Exit', RANK.keep]];

  it('stands one gap of three spaces apart, always, so a hint keeps its place from screen to screen', () => {
    expect(foot(t, [['Tap Menu', RANK.keep]]).content).toBe('Tap Menu');
    expect(foot(t, hints).content).toBe('Swipe Days   Tap Menu   Double tap Exit');
    expect(foot(t, [...hints, ['Page 2 of 3', RANK.page], ['Winter', RANK.trip, true]]).content).toBe('Swipe Days   Tap Menu   Double tap Exit   Page 2 of 3   Winter');
    for (const parts of [hints, hints.slice(1), [...hints, ['Sync failed', RANK.keep]]]) expect(foot(t, parts).content).not.toMatch(/ {4}/);
  });

  it('drops the part with the highest rank first, and never a part that must stay', () => {
    const scaled = (scale) => fitter({ ...fakeMeasure, width: (words) => fakeMeasure.width(words) * scale });
    const parts = [...hints, ['First day', RANK.end], ['Page 2 of 3', RANK.page], ['In 31 days', RANK.relative], ['Syncing', RANK.syncing], ['Shinano', RANK.trip]];
    const drops = [];
    // Up to the scale at which the three hints alone still fit.
    for (let scale = 0.6; scale <= 1.55; scale += 0.01) {
      const line = foot(scaled(scale), parts).content;
      drops.push(...parts.map(([words]) => words).filter((words) => !line.includes(words) && !drops.includes(words)));
    }
    expect(drops.map((words) => words.split(' ')[0])).toEqual(['Shinano', 'Syncing', 'First', 'Page', 'In']);
    // The swipe word of a day page never goes; on a list it is the first to go.
    expect(foot(scaled(1.15), [...hints, ['Page 2 of 3', RANK.page], ['Sync failed', RANK.keep]]).content).toBe('Swipe Days   Tap Menu   Double tap Exit   Sync failed');
    expect(foot(scaled(1.3), [['Swipe Move', RANK.swipe], ['Tap Open', RANK.keep], ['Double tap Back', RANK.keep], ['Sync failed', RANK.keep], ['Synced Tue 9 Feb 10:05', RANK.extra]]).content)
      .toBe('Tap Open   Double tap Back   Sync failed');
  });

  it('cuts a part that may be cut at a whole word; its first word outlasts the end mark, not the page', () => {
    const title = ['Shinshu winter with Obachan and the Otsuka cousins and their friends', RANK.trip, true];
    expect(foot(t, [...hints, title]).content).toBe('Swipe Days   Tap Menu   Double tap Exit   Shinshu winter');
    // Room for six glyphs after the page: the first word (seven) has none, and the page stays.
    expect(foot(t, [...hints, ['Page 2 of 3', RANK.page], title]).content).toBe('Swipe Days   Tap Menu   Double tap Exit   Page 2 of 3');
    // With the end mark and the relative word there is no room for a name; the mark gives way to its first word.
    const before = [...hints, ['First day', RANK.end], ['In 31 days', RANK.relative]];
    const small = fitter({ ...fakeMeasure, width: (words) => fakeMeasure.width(words) * 0.9 });
    expect(foot(small, before).content).toBe('Swipe Days   Tap Menu   Double tap Exit   First day   In 31 days');
    expect(foot(small, [...before, ['Kyushu in spring', RANK.trip, true]]).content).toBe('Swipe Days   Tap Menu   Double tap Exit   In 31 days   Kyushu');
    // A first word of under four glyphs is not worth keeping, and a name is never cut inside a word.
    expect(foot(small, [...before, ['Up north again', RANK.trip, true]]).content).toBe('Swipe Days   Tap Menu   Double tap Exit   First day   In 31 days');
    expect(foot(t, [...hints, ['Page 2 of 3', RANK.page], ['Hokkaidowinter', RANK.trip, true]]).content).toBe('Swipe Days   Tap Menu   Double tap Exit   Page 2 of 3');
  });

  it('a line that still is too wide with only the parts that must stay is cut, never wrapped', () => {
    const wide = fitter({ ...fakeMeasure, width: (words) => fakeMeasure.width(words) * 4 });
    const box = foot(wide, hints);
    expect(wide.width(box.content)).toBeLessThanOrEqual(560);
    expect(box.content.startsWith('Swipe Days')).toBe(true);
  });

  it('is one dim line at the bottom, and never an empty text', () => {
    expect(foot(t, hints)).toMatchObject({ id: 9, name: 'foot', x: 4, y: 259, w: 568, h: 27, color: 1, capture: false });
    expect(foot(t, [['', RANK.keep]]).content).toBe(' ');
  });
});

describe('the sync words', () => {
  it('the news alone for the day footer: Syncing, else Sync failed, else nothing', () => {
    expect(syncNews({ syncing: true }, { ...QUIET, syncFailed: true })).toBe('Syncing');
    expect(syncNews({}, { ...QUIET, syncFailed: true })).toBe('Sync failed');
    expect(syncNews({}, QUIET)).toBe('');
  });

  it('when the trip was last read, for the Trips footer and the fixed screens: a part of its own, nothing while a read runs', () => {
    expect(syncedWords({ syncing: true }, QUIET)).toBe('');
    expect(syncedWords({}, { ...QUIET, syncFailed: true })).toBe('Synced 10:02');
    expect(syncedWords({ synced: 'Mon 8 Feb 22:10' }, QUIET)).toBe('Synced Mon 8 Feb 22:10');
    expect(syncedWords({}, { ...QUIET, synced: '' })).toBe('');
  });
});

describe('the pips', () => {
  const fit = fitter(shapedMeasure);
  const modelOf = (count) => ({ pips: { count, shown: 1, today: 1 } });

  it('end at x 504 for every trip of 2 to 13 days, whatever the page', () => {
    for (let count = 2; count <= 13; count += 1) {
      const [image] = pips(fit, modelOf(count), { rail: 'drawn' });
      expect([count, image.x + image.w]).toEqual([count, 504]);
      expect(image).toMatchObject({ id: 10, name: 'pips', y: 4, h: 20 });
      expect(image.ops).toHaveLength(count);
    }
    expect(pips(fit, modelOf(6), { rail: 'drawn' })[0]).toMatchObject({ x: 382, w: 122 });
    expect(pips(fit, modelOf(7), { rail: 'drawn' })[0].w).toBe(142);
    expect(pips(fit, modelOf(13), { rail: 'drawn' })[0]).toMatchObject({ x: 359, w: 145 });
  });

  it('leave at least 8 px after the widest day number of the trip', () => {
    for (let count = 2; count <= 13; count += 1) {
      const [image] = pips(fit, modelOf(count), { rail: 'drawn' });
      const widest = HEAD_X + 240 + shapedMeasure.width(`Day ${count} of ${count}`);
      expect([count, image.x - widest >= 8]).toEqual([count, true]);
    }
  });

  it('are left out in dots mode, without pips in the model, and for the whole trip when the day number would come too near', () => {
    expect(pips(fit, modelOf(6), { rail: 'dots' })).toEqual([]);
    expect(pips(fit, { pips: null }, { rail: 'drawn' })).toEqual([]);
    const wide = fitter({ ...shapedMeasure, width: (words) => shapedMeasure.width(words) * 1.2 });
    expect(pips(wide, modelOf(13), { rail: 'drawn' })).toEqual([]);
    expect(pips(wide, modelOf(6), { rail: 'drawn' })).toHaveLength(1);
  });

  it('header gives the box and the pips of one page together, the words kept clear of the pips', () => {
    const made = header(fit, modelOf(6), { rail: 'drawn' }, ['Days 6', 'A trip with a name much longer than the header has room for beside the pips']);
    expect(made.images).toHaveLength(1);
    expect(made.box.x + made.box.w).toBeLessThanOrEqual(made.images[0].x);
    expect(header(fit, modelOf(6), { rail: 'drawn' }, ['Trips 4', 'Winter'], { withPips: false }).images).toEqual([]);
  });
});

describe('list items', () => {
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
