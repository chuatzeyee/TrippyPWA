import { describe, it, expect } from 'vitest';
import { fakeMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { detailScreen, fixedScreen } from './views.js';
import { buildHud } from '../../js/lib/hud-model.js';
import { tokyo, TOKYO } from './test-winter.js';
import { winterAt, midMorning, longDay, otherDay, factsOf, LOOKS, DRAWN, DOTS, VIEW, box, lines, picture, headParts } from './test-models.js';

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

  it('heads the page with the place of the stop in the order of the day, then the day', () => {
    expect(headParts(spec)).toEqual(['Stop 4 of 8', 'Tue 9 Feb', 'Day 2 of 6']);
    expect(spec.name).toBe('detail');
    expect(picture(spec, 'pips')).toMatchObject({ x: 382 });
    expect(model.rows.map((row) => headParts(detail(model, row.key))[0])).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((n) => `Stop ${n} of 8`));
  });

  it('uses one form of the place for every stop of a day: the short one when any long form would pass its column', () => {
    const long = longDay();
    const places = (measure) => long.rows.map((row) => headParts(detailScreen(long, { ...VIEW, facts: factsOf(long, row.key) }, measure, DRAWN))[0]);
    // "Stop 10 of 13" is 112 px on the glasses and fits; in the fixed-width test font it is 117 and does not.
    const real = { ...fakeMeasure, width: (words) => fakeMeasure.width(words) * (112 / 117) };
    expect(places(real)).toEqual(long.rows.map((row, i) => `Stop ${i + 1} of 13`));
    expect(places(fakeMeasure)).toEqual(long.rows.map((row, i) => `Stop ${i + 1}`));
    expect(headParts(detail(long, long.rows[8].key))).toEqual(['Stop 9', 'Thu 11 Feb', 'Day 4 of 6']);
    // A day of twenty rows is short throughout ("Stop 20 of 20" is 122 px on the glasses).
    const twenty = (n) => headParts(detailScreen(model, { ...VIEW, facts: { ...factsOf(model, 'train:b2'), position: { n, of: 20 } } }, fakeMeasure, DRAWN))[0];
    expect([1, 9, 20].map(twenty)).toEqual(['Stop 1', 'Stop 9', 'Stop 20']);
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
    expect(box(spec, 'foot').content).toBe('Swipe Stops   Tap Next   Double tap Back');
    // A fact the body had no room for stays a pair.
    const narrow = { ...fakeMeasure, width: (words) => fakeMeasure.width(words) * 2.4 };
    const tight = detailScreen(model, { ...VIEW, facts: factsOf(model, 'train:b2') }, narrow, DRAWN);
    expect(tight.containers.find((entry) => entry.name === 'labels').content.split('\n')).toContain('State');
  });

  it('pages the pairs four lines at a time', () => {
    const facts = { ...factsOf(model, 'train:b2'), pairs: ['One', 'Two', 'Three', 'Four', 'Five'].map((label) => ({ label, value: `Value ${label}` })) };
    const paged = (page) => detailScreen(model, { ...VIEW, facts, page }, fakeMeasure, DRAWN);
    expect(paged(0).pages).toBe(2);
    expect(box(paged(0), 'foot').content).toBe('Swipe Stops   Tap Next   Double tap Back   Page 1 of 2');
    expect(paged(1).containers.find((entry) => entry.name === 'labels').content).toBe('Five');
    expect(box(paged(1), 'foot').content).toBe('Swipe Stops   Tap Next   Double tap Back   Page 2 of 2');
    expect(paged(9).page).toBe(1);
    // A page below zero is the last one: where a swipe up from the stop after it lands.
    expect(paged(-1).page).toBe(1);
    for (const page of [0, 1]) expect(specProblems(paged(page), fakeMeasure)).toEqual([]);
    expect(box(paged(0), 'values')).toMatchObject({ h: 108, capture: true });
    expect(lines(paged(0), 'values')).toHaveLength(4);
  });

  it('a value that wraps leaves blanks under its label', () => {
    const notes = detail(model, 'stop:b4');
    expect(lines(notes, 'labels').slice(0, 3)).toEqual(['Time', 'Notes', ' ']);
    expect(lines(notes, 'values')[1].startsWith('The steep stairs')).toBe(true);
  });

  it('names the ends of the day: the first stop, and the last one, where a tap does nothing and has no hint', () => {
    const first = detail(model, model.rows[0].key);
    expect(box(first, 'foot').content).toBe('Swipe Stops   Tap Next   Double tap Back   First stop');
    const last = detail(model, model.rows.at(-1).key);
    expect(headParts(last)[0]).toBe('Stop 8 of 8');
    expect(box(last, 'foot').content).toBe('Swipe Stops   Double tap Back   Last stop');
    // A passed row keeps saying so in its pill; the header no longer counts among the earlier rows.
    const passed = detail(model, 'stop:b1');
    expect(headParts(passed)[0]).toBe('Stop 3 of 8');
    expect(box(passed, 'pill').content).toBe('Earlier');
    expect(box(passed, 'foot').content).toBe('Swipe Stops   Tap Next   Double tap Back');
  });

  it('an end is the page, not the stop: the mark stands on the last page of the last stop only', () => {
    const pairs = ['One', 'Two', 'Three', 'Four', 'Five'].map((label) => ({ label, value: `Value ${label}` }));
    const ends = (key, page) => box(detailScreen(model, { ...VIEW, facts: { ...factsOf(model, key), pairs }, page }, fakeMeasure, DRAWN), 'foot').content;
    expect(ends(model.rows.at(-1).key, 0)).toBe('Swipe Stops   Tap Next   Double tap Back   Page 1 of 2');
    expect(ends(model.rows.at(-1).key, 1)).toBe('Swipe Stops   Double tap Back   Last stop   Page 2 of 2');
    // Beside the page the mark has no room (the header says "Stop 1 of 8"); the swipe word stays.
    expect(ends(model.rows[0].key, 0)).toBe('Swipe Stops   Tap Next   Double tap Back   Page 1 of 2');
    expect(ends(model.rows[0].key, 1)).toBe('Swipe Stops   Tap Next   Double tap Back   Page 2 of 2');
  });

  it('the only stop of a day says One stop, with the tap hint while a later page of it exists', () => {
    const day5 = winterAt('2027-02-09', '10:05', { date: '2027-02-12' });
    expect(day5.rows).toHaveLength(1);
    const only = detail(day5, day5.rows[0].key);
    expect(headParts(only)[0]).toBe('Stop 1 of 1');
    expect(box(only, 'foot').content).toBe('One stop   Double tap Back');
    const pairs = ['One', 'Two', 'Three', 'Four', 'Five'].map((label) => ({ label, value: `Value ${label}` }));
    const paged = (page) => box(detailScreen(day5, { ...VIEW, facts: { ...factsOf(day5, day5.rows[0].key), pairs }, page }, fakeMeasure, DRAWN), 'foot').content;
    expect(paged(0)).toBe('One stop   Tap Next   Double tap Back   Page 1 of 2');
    expect(paged(1)).toBe('One stop   Double tap Back   Page 2 of 2');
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
    expect(headParts(detail(otherDay(), 'stop:d3'))).toEqual(['Stop 4', 'Thu 11 Feb', 'Day 4 of 6']);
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

  it('a row with nothing more to say leaves the lower half empty, and facts without a place still head the page', () => {
    const facts = { ...factsOf(model, 'stop:b5'), pairs: [], position: { n: 0, of: 20 } };
    const bare = detailScreen(model, { ...VIEW, facts }, fakeMeasure, DRAWN);
    expect([box(bare, 'labels').content, box(bare, 'values').content]).toEqual([' ', ' ']);
    expect(box(bare, 'values').capture).toBe(true);
    expect(headParts(bare)).toEqual(['Stop', 'Tue 9 Feb', 'Day 2 of 6']);
  });
});

describe('the fixed screens', () => {
  const draw = (model, look = DRAWN, view = { syncing: false }) => fixedScreen(model, view, fakeMeasure, look);

  it('Not linked: the state large in the frame, the steps as pairs under it', () => {
    const spec = draw(FIXED.notLinked);
    expect(box(spec, 'head').content).toBe('Home');
    expect(picture(spec, 'big')).toMatchObject({ id: 13, x: 14, y: 40, w: 280, h: 48, ops: [expect.objectContaining({ text: 'Not linked', size: 40 })] });
    expect(box(spec, 'under')).toMatchObject({ id: 4, x: 16, y: 96, color: 2, content: 'Glasses' });
    expect(lines(spec, 'labels')).toEqual(['Step 1', 'Step 2']);
    expect(lines(spec, 'values')).toEqual(['Trippy, Settings, Calendar, Copy link', 'Phone, this app, Paste link']);
    expect(box(spec, 'values').capture).toBe(true);
    // Not linked has nothing to read: no tap hint.
    expect(box(spec, 'foot').content).toBe('Double tap Exit');
  });

  it('in dots mode reads the first row as one labelled line', () => {
    const spec = draw(FIXED.notLinked, DOTS);
    expect(spec.images).toEqual([]);
    expect(box(spec, 'under')).toMatchObject({ y: 56, color: 4, content: 'Glasses   Not linked' });
  });

  it('Sync failed, No trip and Not stored use the words of the model and nothing more', () => {
    expect(picture(draw(FIXED.syncFailed), 'big').ops[0].text).toBe('Failed 10:05');
    expect(box(draw(FIXED.syncFailed), 'under').content).toBe('Sync');
    expect(box(draw(FIXED.syncFailed), 'foot').content).toBe('Tap Retry   Double tap Exit');
    expect(picture(draw(FIXED.noTrip), 'big').ops[0].text).toBe('None upcoming');
    expect(box(draw(FIXED.noTrip), 'foot').content).toBe('Tap Sync   Double tap Exit   Synced 10:02');
    expect(picture(draw(FIXED.notStored), 'big').ops[0].text).toBe('Not stored');
    expect(box(draw(FIXED.notStored), 'foot').content).toBe('Tap Retry   Double tap Exit   Sync failed   Synced 10:02');
    expect(picture(draw(FIXED.syncing), 'big').ops[0].text).toBe('Syncing');
    expect(box(draw(FIXED.syncing, DRAWN, { syncing: true }), 'foot').content).toBe('Tap Sync   Double tap Exit   Syncing');
    // While a retry runs after a failed read the footer says so in place of nothing.
    expect(box(draw(FIXED.syncFailed, DRAWN, { syncing: true }), 'foot').content).toBe('Tap Retry   Double tap Exit   Syncing');
  });

  it('every fixed screen is headed Home, where a double tap exits', () => {
    for (const fixed of Object.values(FIXED)) {
      const spec = draw(fixed);
      expect(box(spec, 'head').content).toBe('Home');
      expect(box(spec, 'foot').content).toMatch(fixed.state === 'not-linked' ? /^Double tap Exit$/ : fixed.syncFailed ? /^Tap Retry {3}Double tap Exit/ : /^Tap Sync {3}Double tap Exit/);
      expect(spec.images.map((image) => image.name)).not.toContain('pips');
    }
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
