import { describe, it, expect } from 'vitest';
import { byteLength } from '../../js/lib/hud-text.js';
import { fitter } from './text-fit.js';
import { fakeMeasure } from './test-kit.js';
import { GAP, RANK, head, clock, foot, pips, item, listHeight, spaced, text, column, pageWords } from './layout.js';

const t = fitter(fakeMeasure);
const QUIET = { clock: '10:05', synced: '10:02', syncFailed: false };

describe('the header and the clock', () => {
  it('joins the parts by three spaces in a box just wide enough', () => {
    const box = head(t, ['Today', 'Tue 9 Feb', '', 'Day 2 of 6']);
    expect(box.content).toBe('Today   Tue 9 Feb   Day 2 of 6');
    expect(box).toMatchObject({ id: 1, name: 'head', x: 4, y: 0, h: 27, color: 4, w: fakeMeasure.width(box.content) + 12 });
  });

  it('cuts a header that would reach the clock', () => {
    const box = head(t, ['Days', 'A very long trip name that goes on and on past the room the header has before the clock']);
    expect(box.x + box.w).toBeLessThanOrEqual(512);
  });

  it('a missing clock is a blank, never an empty text', () => {
    expect(clock(t, { clock: '' }).content).toBe(' ');
    expect(clock(t, QUIET)).toMatchObject({ id: 2, x: 512, w: 60, content: '10:05' });
  });
});

describe('the footer', () => {
  const parts = [['Tap Menu', RANK.hint], ['Double tap Exit', RANK.double], ['Shinano', RANK.trip]];

  it('stands six spaces apart when that fits, three when not', () => {
    expect(foot(t, {}, QUIET, [['Tap Menu', RANK.hint]]).content).toBe('Tap Menu      Synced 10:02');
    const tight = foot(t, {}, QUIET, [...parts, ['More 2', RANK.extra]]).content;
    expect(tight).toBe('Tap Menu   Double tap Exit   Shinano   More 2   Synced 10:02');
  });

  it('drops the trip name first, then the double tap hint, never the sync part', () => {
    const long = [...parts.slice(0, 2), ['A trip name far too long for the footer line of the glasses', RANK.trip]];
    expect(foot(t, {}, QUIET, long).content).toBe('Tap Menu      Double tap Exit      Synced 10:02');
    expect(foot(t, {}, QUIET, [...parts.slice(0, 2), ['Winter', RANK.trip, true]]).content).toBe('Tap Menu      Double tap Exit      Winter      Synced 10:02');
    const narrow = fitter({ ...fakeMeasure, width: (words) => fakeMeasure.width(words) * 2.2 });
    expect(foot(narrow, {}, QUIET, parts).content).toBe('Tap Menu      Synced 10:02');
  });

  it('cuts a part that may be cut at a word before dropping it, and drops it when too little would stay', () => {
    const title = ['Shinshu winter with Obachan and the Otsuka cousins', RANK.trip, true];
    expect(foot(t, {}, QUIET, [...parts.slice(0, 2), title]).content).toBe('Tap Menu   Double tap Exit   Shinshu winter   Synced 10:02');
    expect(foot(t, {}, { ...QUIET, syncFailed: true }, [...parts.slice(0, 2), title]).content).toBe('Tap Menu      Double tap Exit      Sync failed   Synced 10:02');
    expect(foot(t, {}, QUIET, [...parts.slice(0, 2), ['More 2', RANK.extra], title]).content).toBe('Tap Menu   Double tap Exit   More 2   Shinshu   Synced 10:02');
  });

  it('says Syncing, or Sync failed before the time of the last read', () => {
    expect(foot(t, { syncing: true }, QUIET, []).content).toBe('Syncing');
    expect(foot(t, {}, { ...QUIET, syncFailed: true }, []).content).toBe('Sync failed   Synced 10:02');
    expect(foot(t, { synced: 'Mon 8 Feb 22:10' }, QUIET, []).content).toBe('Synced Mon 8 Feb 22:10');
    expect(foot(t, {}, QUIET, [['Tap Open', 1]], { sync: false }).content).toBe('Tap Open');
    expect(foot(t, {}, { ...QUIET, synced: '' }, []).content).toBe(' ');
  });

  it('is one dim line at the bottom', () => {
    expect(foot(t, {}, QUIET, parts)).toMatchObject({ id: 9, name: 'foot', x: 4, y: 259, w: 568, h: 27, color: 1, capture: false });
  });
});

describe('the pips', () => {
  const headBox = head(t, ['Today']);
  const model = { pips: { count: 6, shown: 1, today: 1 } };

  it('stand 24 px right of the header words', () => {
    const [image] = pips(headBox, model, { rail: 'drawn' });
    expect(image).toMatchObject({ id: 10, name: 'pips', x: 4 + fakeMeasure.width('Today') + 24, y: 4, h: 20, w: 6 * 20 + 2 });
    expect(image.ops).toHaveLength(6);
  });

  it('are left out in dots mode, without pips in the model, and when they would reach the clock', () => {
    expect(pips(headBox, model, { rail: 'dots' })).toEqual([]);
    expect(pips(headBox, { pips: null }, { rail: 'drawn' })).toEqual([]);
    expect(pips(head(t, ['In 12 days', 'Wed 30 Dec', 'Day 10 of 12', 'Stops 12']), model, { rail: 'drawn' })).toEqual([]);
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
