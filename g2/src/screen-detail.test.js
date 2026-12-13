import { describe, it, expect } from 'vitest';
import { fakeMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { detailScreen, fixedScreen } from './views.js';
import { buildHud } from '../../js/lib/hud-model.js';
import { tokyo, TOKYO } from './test-winter.js';
import { winterAt, midMorning, longDay, otherDay, factsOf, LOOKS, DRAWN, DOTS, VIEW, box, lines, picture } from './test-models.js';

const detail = (model, key, look = DRAWN, page = 0) => detailScreen(model, { ...VIEW, facts: factsOf(model, key), page }, fakeMeasure, look);
const at = { now: tokyo('2027-02-09', '10:05'), deviceZone: TOKYO };
const FIXED = {
  notLinked: buildHud({ feed: { linked: false }, ...at }),
  noTrip: buildHud({ feed: { linked: true, refs: false, trip: null }, ...at, syncedAt: tokyo('2027-02-09', '10:02') }),
  syncFailed: buildHud({ feed: null, syncFailed: true, ...at }),
  notStored: { state: 'not-stored', fixed: [{ label: 'Trip', value: 'Not stored' }], clock: '10:05', synced: '10:02', syncFailed: true },
  syncing: { state: 'not-stored', fixed: [{ label: 'Trip', value: 'Syncing' }], clock: '10:05', synced: '', syncFailed: false },
  nothing: { state: 'x', fixed: [], clock: '', synced: '', syncFailed: false },
};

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

  it('holds for every fixed screen', () => {
    for (const [name, model] of Object.entries(FIXED)) {
      for (const look of LOOKS) expect([name, look.rail, specProblems(fixedScreen(model, { syncing: false }, fakeMeasure, look), fakeMeasure)]).toEqual([name, look.rail, []]);
    }
  });
});

describe('stop detail', () => {
  const model = midMorning();
  const spec = detail(model, 'train:b2');

  it('heads the page with the day and the place of the stop among the rows ahead', () => {
    expect(box(spec, 'head').content).toBe('Today   Tue 9 Feb   Ahead 2 of 6');
    expect(spec.name).toBe('detail');
  });

  it('draws the time large, with the countdown in a pill of fixed width under it', () => {
    expect(box(spec, 'frame')).toMatchObject({ id: 3, x: 2, y: 30, w: 572, h: 110, border: 2, borderColor: 15, radius: 10, content: ' ' });
    expect(picture(spec, 'big')).toMatchObject({ id: 13, x: 14, y: 38, w: 180, h: 48, ops: [expect.objectContaining({ op: 'text', text: '10:40', bold: true })] });
    expect(box(spec, 'pill')).toMatchObject({ id: 4, x: 14, y: 93, w: 150, h: 40, border: 1, borderColor: 15, radius: 8, pad: 5, color: 4, content: 'In 35 min' });
  });

  it('puts the title and the facts in three lines at the right', () => {
    expect(box(spec, 'body')).toMatchObject({ id: 5, x: 206, y: 42, w: 362, h: 81, color: 4 });
    expect(lines(spec, 'body')).toEqual(['Nagano to Matsumoto', 'JR Central   About 50 min   Booked']);
    const narrow = { ...fakeMeasure, width: (words) => fakeMeasure.width(words) * 1.4 };
    const tight = detailScreen(model, { ...VIEW, facts: factsOf(model, 'train:b2') }, narrow, DRAWN);
    expect(tight.containers.find((entry) => entry.name === 'body').content.split('\n')).toEqual(['Nagano to Matsumoto', 'JR Central   About 50 min', 'Booked']);
    const long = detail(longDay(), 'stop:d3');
    expect(lines(long, 'body')).toHaveLength(2);
    expect(lines(long, 'body')[0]).toBe('Jigokudani Snow Monkey Park Visitor');
  });

  it('shows only the pairs the frame does not already say, the values taking the input', () => {
    // Time, State, Operator and Ride stand in the frame (10:40, Booked, JR Central, About 50 min).
    expect(factsOf(model, 'train:b2').pairs.map((pair) => pair.label)).toEqual(['Time', 'State', 'Operator', 'Ride', 'Seats']);
    expect(spec.pages).toBe(1);
    expect(lines(spec, 'labels')).toEqual(['Seats']);
    expect(box(spec, 'values')).toMatchObject({ id: 7, x: 206, y: 146, w: 362, h: 108, capture: true });
    expect(box(spec, 'foot').content).toBe('Tap Next stop      Double tap Back');
    // A fact the body had no room for stays a pair.
    const narrow = { ...fakeMeasure, width: (words) => fakeMeasure.width(words) * 2.4 };
    const tight = detailScreen(model, { ...VIEW, facts: factsOf(model, 'train:b2') }, narrow, DRAWN);
    expect(tight.containers.find((entry) => entry.name === 'labels').content.split('\n')).toContain('State');
  });

  it('pages the pairs four lines at a time', () => {
    const facts = { ...factsOf(model, 'train:b2'), pairs: ['One', 'Two', 'Three', 'Four', 'Five'].map((label) => ({ label, value: `Value ${label}` })) };
    const paged = (page) => detailScreen(model, { ...VIEW, facts, page }, fakeMeasure, DRAWN);
    expect(paged(0).pages).toBe(2);
    expect(box(paged(0), 'foot').content).toBe('Tap More      Double tap Back      Page 1 of 2');
    expect(paged(1).containers.find((entry) => entry.name === 'labels').content).toBe('Five');
    expect(box(paged(1), 'foot').content).toBe('Tap Next stop      Double tap Back      Page 2 of 2');
    expect(paged(9).page).toBe(1);
  });

  it('a value that wraps leaves blanks under its label', () => {
    const notes = detail(model, 'stop:b4');
    expect(lines(notes, 'labels').slice(0, 3)).toEqual(['Time', 'Notes', ' ']);
    expect(lines(notes, 'values')[1].startsWith('The steep stairs')).toBe(true);
  });

  it('the last stop of the list goes back with a tap', () => {
    const last = detail(model, 'stop:b1');
    expect(box(last, 'head').content).toBe('Today   Tue 9 Feb   Earlier 2 of 2');
    expect(box(last, 'foot').content).toBe('Tap Back      Double tap Back');
    expect(box(last, 'pill').content).toBe('Earlier');
  });

  it('a row without a time has no picture and its pill stands higher', () => {
    const noon = winterAt('2027-02-09', '12:10');
    const out = detail(noon, 'checkout:0');
    expect(picture(out, 'big')).toBeUndefined();
    expect(box(out, 'pill')).toMatchObject({ y: 46, content: 'Earlier' });
    const open = detail(model, 'checkin:1');
    expect(box(open, 'pill')).toBeUndefined();
    expect(box(open, 'body')).toMatchObject({ x: 16, w: 552 });
    expect(lines(open, 'body')).toEqual(['Check in', 'Matsumoto Castle View Hotel']);
  });

  it('on another day the pill says how far off the day is', () => {
    expect(box(detail(otherDay(), 'stop:d3'), 'pill').content).toBe('In 2 days');
    expect(box(detail(otherDay(), 'stop:d3'), 'head').content).toBe('In 2 days   Thu 11 Feb   Stop 4 of 13');
  });

  it('in dots mode the time and the pill are two lines of plain text, with no image', () => {
    const dots = detail(model, 'train:b2', DOTS);
    expect(dots.images).toEqual([]);
    expect(box(dots, 'when')).toMatchObject({ id: 4, x: 16, y: 42, w: 180, h: 54, color: 4, content: '10:40\nIn 35 min' });
    expect(box(dots, 'when').border).toBeUndefined();
    expect(box(dots, 'pill')).toBeUndefined();
  });

  it('a minute later only the clock and the pill differ, and the pictures are the same', () => {
    const later = detail(winterAt('2027-02-09', '10:06'), 'train:b2');
    const changed = later.containers.filter((entry, i) => JSON.stringify(entry) !== JSON.stringify(spec.containers[i]));
    expect(changed.map((entry) => entry.name)).toEqual(['clock', 'pill']);
    expect(changed.every((entry, i) => entry.w === spec.containers.find((other) => other.name === entry.name).w && i < 2)).toBe(true);
    expect(later.images).toEqual(spec.images);
  });

  it('a row with nothing more to say leaves the lower half empty, and a row the list dropped has no place', () => {
    const facts = { ...factsOf(model, 'stop:b5'), pairs: [], position: { n: 0, of: 20 } };
    const bare = detailScreen(model, { ...VIEW, facts }, fakeMeasure, DRAWN);
    expect([box(bare, 'labels').content, box(bare, 'values').content]).toEqual([' ', ' ']);
    expect(box(bare, 'values').capture).toBe(true);
    expect(box(bare, 'head').content).toBe('Today   Tue 9 Feb');
  });
});

describe('the fixed screens', () => {
  const draw = (model, look = DRAWN, view = { syncing: false }) => fixedScreen(model, view, fakeMeasure, look);

  it('Not linked: the state large in the frame, the steps as pairs under it', () => {
    const spec = draw(FIXED.notLinked);
    expect(box(spec, 'head').content).toBe('Trippy');
    expect(picture(spec, 'big')).toMatchObject({ id: 13, x: 14, y: 40, w: 280, h: 48, ops: [expect.objectContaining({ text: 'Not linked', size: 40 })] });
    expect(box(spec, 'under')).toMatchObject({ id: 4, x: 16, y: 96, color: 2, content: 'Glasses' });
    expect(lines(spec, 'labels')).toEqual(['Step 1', 'Step 2']);
    expect(lines(spec, 'values')).toEqual(['Trippy, Settings, Calendar, Copy link', 'Phone, this app, Paste link']);
    expect(box(spec, 'values').capture).toBe(true);
    expect(box(spec, 'foot').content).toBe('Tap Retry      Double tap Exit');
  });

  it('in dots mode reads the first row as one labelled line', () => {
    const spec = draw(FIXED.notLinked, DOTS);
    expect(spec.images).toEqual([]);
    expect(box(spec, 'under')).toMatchObject({ y: 56, color: 4, content: 'Glasses   Not linked' });
  });

  it('Sync failed, No trip and Not stored use the words of the model and nothing more', () => {
    expect(picture(draw(FIXED.syncFailed), 'big').ops[0].text).toBe('Failed 10:05');
    expect(box(draw(FIXED.syncFailed), 'under').content).toBe('Sync');
    expect(box(draw(FIXED.syncFailed), 'foot').content).toBe('Tap Retry      Double tap Exit      Sync failed');
    expect(picture(draw(FIXED.noTrip), 'big').ops[0].text).toBe('None upcoming');
    expect(box(draw(FIXED.noTrip), 'foot').content).toBe('Tap Retry      Double tap Exit      Synced 10:02');
    expect(picture(draw(FIXED.notStored), 'big').ops[0].text).toBe('Not stored');
    expect(box(draw(FIXED.notStored), 'foot').content).toBe('Tap Retry      Double tap Exit      Sync failed   Synced 10:02');
    expect(picture(draw(FIXED.syncing), 'big').ops[0].text).toBe('Syncing');
    expect(box(draw(FIXED.syncing, DRAWN, { syncing: true }), 'foot').content).toBe('Tap Retry      Double tap Exit      Syncing');
  });

  it('a model with no fixed row still gives a sound page', () => {
    const spec = draw(FIXED.nothing);
    expect(spec.images).toEqual([]);
    expect(spec.containers.filter((entry) => entry.capture)).toHaveLength(1);
  });

  it('every fixed screen has the same layout, so one replaces another in place', () => {
    const shape = (spec) => spec.containers.map(({ content, ...rest }) => rest);
    expect(shape(draw(FIXED.noTrip))).toEqual(shape(draw(FIXED.notStored)));
  });
});
