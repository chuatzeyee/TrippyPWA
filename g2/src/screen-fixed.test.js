// The fixed pages (Not linked, no trip, sync failed, not stored, syncing) in the Stop look.
import { describe, it, expect } from 'vitest';
import { fakeMeasure, shapedMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { fixedScreen } from './views.js';
import { buildHud } from '../../js/lib/hud-model.js';
import { tokyo, TOKYO } from './test-winter.js';
import { WORDS, SEP, ICON } from './words.js';
import { BRAND_GRIDS } from './art-brand.js';
import { iconOps } from './art-icons.js';
import { LOOKS, DRAWN, DOTS, box, lines, picture } from './test-models.js';

const at = { now: tokyo('2027-02-09', '10:05'), deviceZone: TOKYO };
const FIXED = {
  notLinked: buildHud({ feed: { linked: false }, ...at }),
  noTrip: buildHud({ feed: { linked: true, refs: false, trip: null }, ...at, syncedAt: tokyo('2027-02-09', '10:02') }),
  syncFailed: buildHud({ feed: null, syncFailed: true, ...at }),
  notStored: { state: 'not-stored', fixed: [{ key: 'trip', label: 'Trip', value: 'Not stored' }], clock: '10:05', synced: '10:02', syncFailed: true },
  syncing: { state: 'not-stored', fixed: [{ key: 'trip', label: 'Trip', value: 'Syncing' }], clock: '10:05', synced: '', syncFailed: false },
  waiting: { state: 'waiting', fixed: [{ key: 'sync', label: 'Sync', value: 'Syncing' }], clock: '10:05', synced: '', syncFailed: false },
  nothing: { state: 'x', fixed: [], clock: '', synced: '', syncFailed: false },
};

describe('the limits of the display', () => {
  it('holds for every fixed screen, in every look and both fonts', () => {
    for (const [name, model] of Object.entries(FIXED)) {
      for (const look of [...LOOKS, { ...DRAWN, face: true }]) for (const measure of [fakeMeasure, shapedMeasure]) {
        const spec = fixedScreen(model, { syncing: false }, measure, look);
        expect([name, look.rail, specProblems(spec, measure)]).toEqual([name, look.rail, []]);
        expect(spec.containers.length).toBeLessThanOrEqual(8);
        expect(spec.images.length).toBeLessThanOrEqual(look.rail === 'drawn' ? 3 : 0);
        expect(spec.containers.find((entry) => entry.capture).content.split('\n')).toHaveLength(4);
      }
    }
  });
});

describe('the fixed screens', () => {
  const draw = (model, look = DRAWN, view = { syncing: false }) => fixedScreen(model, view, fakeMeasure, look);
  const heroText = (spec) => picture(spec, 'hero').ops.find((op) => op.op === 'text');
  const lead = (spec) => picture(spec, 'hero').ops.filter((op) => op.op !== 'text');
  const frames = (spec) => spec.containers.map((entry) => [entry.id, entry.name, entry.x, entry.y, entry.w, entry.h, entry.color, entry.capture]);

  it('Not linked: the state in large words beside the glasses, the two steps under the rule by their circled digits, then the demo trip by a suitcase', () => {
    const spec = draw(FIXED.notLinked);
    expect(box(spec, 'head').content).toBe('Home');
    expect(frames(spec)).toEqual([
      [1, 'head', 32, 0, 480, 27, 4, false], [2, 'clock', 512, 0, 60, 27, 4, false],
      [6, 'rule', 4, 119, 568, 27, 2, false], [7, 'facts', 32, 146, 536, 108, 4, true], [9, 'foot', 4, 259, 568, 27, 1, false],
    ]);
    expect(spec.images.map((image) => [image.id, image.name, image.x, image.y, image.w, image.h])).toEqual([[13, 'hero', 2, 37, 288, 58], [12, 'marks', 2, 146, 24, 108], [14, 'logo', 2, 2, 24, 24]]);
    expect(lead(spec)).toEqual([{ op: 'bits', x: 0, y: 25, rows: BRAND_GRIDS.glasses, fill: 255 }]);
    expect(heroText(spec)).toMatchObject({ text: 'Not linked', size: 34, fit: 252, x: 28, y: 50, anchor: 'ls', fill: 255, font: 'narrow', bold: true });
    expect(heroText(draw(FIXED.notLinked, { ...DRAWN, face: true })).font).toBe('display');
    expect(box(spec, 'rule').content).toBe(ICON.rule.repeat(28));
    expect(lines(spec, 'facts')).toEqual(['Trippy, Settings, Calendar, Copy link', 'Phone, this app, Paste link', 'Demo trip', ' ']);
    expect(picture(spec, 'marks').ops).toEqual([{ op: 'bits', x: 0, y: 1, rows: BRAND_GRIDS.one, fill: 255 }, { op: 'bits', x: 0, y: 28, rows: BRAND_GRIDS.two, fill: 255 }, ...iconOps('luggage', 2, 57, 255)]);
    // The label words are said by the marks: no Glasses, no Step 1.
    expect(spec.containers.map((entry) => entry.content).join('\n')).not.toMatch(/Glasses|Step/);
    // Not linked has nothing to read: the tap takes the demo trip.
    expect(box(spec, 'foot').content).toBe('\u25cf Demo \u2502 \u25cf\u25cf Exit');
  });

  it('in dots mode is eight boxes of text on one axis, the labels in words', () => {
    const spec = draw(FIXED.notLinked, DOTS);
    expect(spec.images).toEqual([]);
    expect(frames(spec).slice(2)).toEqual([
      [4, 'when', 4, 38, 132, 54, 2, false], [5, 'what', 140, 38, 428, 81, 4, false], [6, 'rule', 4, 119, 568, 27, 2, false],
      [3, 'labels', 4, 146, 132, 108, 2, false], [7, 'values', 140, 146, 428, 108, 4, true], [9, 'foot', 4, 259, 568, 27, 1, false],
    ]);
    expect(lines(spec, 'when')).toEqual([' ', 'Glasses']);
    expect(lines(spec, 'what')).toEqual([' ', 'Not linked', ' ']);
    expect(lines(spec, 'labels')).toEqual(['Step 1', 'Step 2', 'Trip', ' ']);
    expect(lines(spec, 'values')).toEqual(['Trippy, Settings, Calendar, Copy link', 'Phone, this app, Paste link', 'Demo trip', ' ']);
    const failed = draw(FIXED.syncFailed, DOTS);
    expect(failed.containers).toHaveLength(8);
    expect([lines(failed, 'when')[1], lines(failed, 'what')[1], box(failed, 'rule').content]).toEqual(['Sync', 'Failed 10:05', ' ']);
  });

  it('Sync failed, No trip and Not stored use the words of the model, each beside its mark, and nothing more', () => {
    // The clock of the model's value stays out of the picture: the header says it, as text.
    expect(heroText(draw(FIXED.syncFailed)).text).toBe('Failed');
    expect(lead(draw(FIXED.syncFailed))).toEqual([{ op: 'bits', x: 2, y: 27, rows: BRAND_GRIDS.syncBroken, fill: 255 }]);
    expect(box(draw(FIXED.syncFailed), 'foot').content).toBe('\u25cf Retry \u2502 \u25cf\u25cf Exit');
    expect(heroText(draw(FIXED.noTrip)).text).toBe('None upcoming');
    expect(lead(draw(FIXED.noTrip))).toEqual([{ op: 'bits', x: 0, y: 25, rows: BRAND_GRIDS.suitcase, fill: 255 }]);
    expect(box(draw(FIXED.noTrip), 'foot').content).toBe('\u25cf Sync \u2502 \u25cf\u25cf Exit');
    expect(heroText(draw(FIXED.notStored)).text).toBe('Not stored');
    expect(box(draw(FIXED.notStored), 'foot').content).toBe('\u25cf Retry \u2502 \u25cf\u25cf Exit');
    expect(heroText(draw(FIXED.syncing)).text).toBe('Syncing');
    expect(lead(draw(FIXED.waiting))).toEqual([{ op: 'bits', x: 2, y: 27, rows: BRAND_GRIDS.sync, fill: 255 }]);
    expect(box(draw(FIXED.syncing, DRAWN, { syncing: true }), 'foot').content).toBe('\u25cf Sync \u2502 \u25cf\u25cf Exit \u2502 Syncing');
    // While a retry runs after a failed read the footer says so: the tap needs a visible answer.
    expect(box(draw(FIXED.syncFailed, DRAWN, { syncing: true }), 'foot').content).toBe('\u25cf Retry \u2502 \u25cf\u25cf Exit \u2502 Syncing');
    // No row follows: no rule, no marks picture, and the box of the facts still takes the input.
    for (const fixed of [FIXED.syncFailed, FIXED.noTrip, FIXED.notStored, FIXED.syncing]) {
      const spec = draw(fixed);
      expect(picture(spec, 'marks')).toBeUndefined();
      expect([box(spec, 'rule').content, lines(spec, 'facts'), box(spec, 'facts').capture]).toEqual([' ', [' ', ' ', ' ', ' '], true]);
      expect(spec.containers).toHaveLength(5);
      expect(spec.containers.some((entry) => entry.border || entry.radius)).toBe(false);
    }
  });

  it('no picture of the sync failed page changes with the minute: the clock is text, in the header', () => {
    const minute = (time) => buildHud({ feed: null, syncFailed: true, deviceZone: at.deviceZone, now: tokyo('2027-02-09', time) });
    const [first, next] = [draw(minute('10:05'), { ...DRAWN, face: true }), draw(minute('10:06'), { ...DRAWN, face: true })];
    expect([box(first, 'clock').content, box(next, 'clock').content]).toEqual(['10:05', '10:06']);
    expect(JSON.stringify(next.images)).toBe(JSON.stringify(first.images));
    expect(heroText(first)).toMatchObject({ text: 'Failed', font: 'display' });
    // In text alone the value is the model's own, clock and all: text costs nothing to change.
    expect(lines(draw(minute('10:06'), DOTS), 'what')[1]).toBe('Failed 10:06');
    // Only the clock of this minute is left out, and only on the sync row: other words stay whole.
    expect(heroText(draw({ ...FIXED.syncFailed, fixed: [{ key: 'sync', label: 'Sync', value: 'Failed 09:00' }] })).text).toBe('Failed 09:00');
    expect(heroText(draw({ ...FIXED.notStored, fixed: [{ key: 'trip', label: 'Trip', value: 'Kyoto 10:05' }] })).text).toBe('Kyoto 10:05');
  });

  it('every fixed screen is headed Home, where a double tap exits', () => {
    for (const fixed of Object.values(FIXED)) {
      const spec = draw(fixed);
      expect(box(spec, 'head').content).toBe('Home');
      expect(box(spec, 'foot').content).toBe(`${fixed.state === 'not-linked' ? WORDS.tapDemo : fixed.syncFailed ? WORDS.tapRetry : WORDS.tapSync}${SEP}${WORDS.exit}`);
      expect(box(spec, 'foot').content).not.toMatch(/Synced|Sync failed/);
      // The logo always; the sync mark alone (never pips) whenever there is a link, broken after a failed read.
      expect(Boolean(picture(spec, 'logo'))).toBe(true);
      const status = picture(spec, 'status');
      expect(Boolean(status)).toBe(fixed.state !== 'not-linked');
      if (status) expect(status).toMatchObject({ x: 486, w: 20, ops: [{ rows: fixed.syncFailed ? BRAND_GRIDS.syncBroken : BRAND_GRIDS.sync }] });
      expect(spec.images.length).toBeLessThanOrEqual(3);
      // The large words are the first picture to land.
      if (fixed.fixed.length) expect(spec.images[0].name).toBe('hero');
    }
  });

  it('a model with no fixed row still gives a sound page', () => {
    const spec = draw(FIXED.nothing);
    expect(spec.images.map((image) => image.name)).not.toContain('hero');
    expect(spec.containers.filter((entry) => entry.capture)).toHaveLength(1);
    expect(specProblems(draw(FIXED.nothing, DOTS), fakeMeasure)).toEqual([]);
  });

  it('every fixed screen has the same layout, so one replaces another in place', () => {
    const shape = (spec) => spec.containers.map(({ content, ...rest }) => rest);
    expect(shape(draw(FIXED.noTrip))).toEqual(shape(draw(FIXED.notStored)));
    expect(shape(draw(FIXED.noTrip, DOTS))).toEqual(shape(draw(FIXED.notStored, DOTS)));
    expect(draw(FIXED.noTrip).images.map(({ ops, ...rest }) => rest)).toEqual(draw(FIXED.syncing).images.map(({ ops, ...rest }) => rest));
  });
});
