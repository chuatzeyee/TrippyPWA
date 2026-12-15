import { describe, it, expect } from 'vitest';
import { probeStart, probeStep, probeResults, imageRows, eventRows, locationRows, PROBE_PAGES, PROBE_LIST_ROWS } from './probe.js';

const tap = { type: 'tap', source: 'sys', index: 0 };
const listTap = (index) => ({ type: 'tap', source: 'list', index });
const walk = (inputs, from = probeStart()) => inputs.reduce((state, [input, at]) => probeStep(state, input, at), from);
const onTaps = () => walk([[tap, 0], [tap, 1000], [tap, 2000], [tap, 2500], [listTap(0), 3000]]);
const onLocation = () => walk([[tap, 0], [tap, 1000], [tap, 2000]]);
const located = (stats, from = onLocation()) => probeStep(from, { location: stats }, 5000);

describe('the Display test', () => {
  it('has six pages, Location after the rail, and starts on the first', () => {
    expect(PROBE_PAGES).toEqual(['brightness', 'glyphs', 'rail', 'location', 'list', 'taps']);
    expect(probeStart()).toEqual({ page: 0, images: [], tapped: '', events: [], lastAt: null, done: false, location: null });
  });

  it('a tap moves on from pages 1 to 4, a double tap goes back a page', () => {
    expect(PROBE_PAGES[walk([[tap, 0], [tap, 500], [tap, 900], [tap, 1300]]).page]).toBe('list');
    expect(PROBE_PAGES[onLocation().page]).toBe('location');
    expect(walk([[tap, 0]]).page).toBe(1);
    expect(walk([[tap, 0], [tap, 500], [tap, 900]]).page).toBe(3);
    expect(walk([[tap, 0], [tap, 500], [{ type: 'double', source: 'sys', index: 0 }, 900]]).page).toBe(1);
    expect(walk([[{ type: 'double', source: 'sys', index: 0 }, 0]]).page).toBe(0);
    expect(walk([[{ type: 'up', source: 'text', index: 0 }, 0], [{ type: 'enter', source: 'sys', index: 0 }, 1]]).page).toBe(0);
  });

  it('on the list page only the list counts: the first item, Next page, moves on, and a row is noted', () => {
    const list = walk([[tap, 0], [tap, 1], [tap, 2], [tap, 3]]);
    expect(probeStep(list, tap, 10).page).toBe(4);
    expect(probeStep(list, listTap(0), 10).page).toBe(5);
    expect(probeStep(list, listTap(1), 10)).toMatchObject({ page: 4, tapped: 'Row 1' });
    expect(probeStep(list, listTap(3), 10).tapped).toBe('Row 3');
    expect(probeStep(list, listTap(PROBE_LIST_ROWS), 10)).toMatchObject({ page: 4, tapped: 'Row 6' });
  });

  it('times the pictures of the rail page, afresh on each visit', () => {
    const rail = walk([[tap, 0], [tap, 1], [{ image: { id: 11, name: 'railA', ok: true, ms: 141.6 } }, 2], [{ image: { id: 10, name: 'pips', ok: true, ms: 112 } }, 3], [{ image: { id: 12, name: 'railB', ok: false, ms: 0 } }, 4]]);
    expect(imageRows(rail)).toEqual([{ label: 'Image 1', value: '112 ms' }, { label: 'Image 2', value: '142 ms' }, { label: 'Image 3', value: 'Failed' }]);
    expect(imageRows(probeStep(rail, { image: { id: 11, ok: true, ms: 90 } }, 5))[1].value).toBe('90 ms');
    const back = walk([[tap, 6], [{ type: 'double', source: 'sys', index: 0 }, 7]], rail);
    expect(back).toMatchObject({ page: 2, images: [] });
  });

  it('on the taps page keeps the last six gestures with the gap since the one before, unfiltered', () => {
    const state = walk([[tap, 5000], [tap, 5352], [{ type: 'double', source: 'sys', index: 0 }, 5352], [{ type: 'up', source: 'text', index: 0 }, 7000]], onTaps());
    expect(eventRows(state)).toEqual([{ label: 'Tap', value: 'First' }, { label: 'Tap', value: '352 ms' }, { label: 'Double tap', value: '0 ms' }, { label: 'Swipe up', value: '1648 ms' }]);
    expect(state).toMatchObject({ page: 5, done: false });
    const many = walk(Array.from({ length: 9 }, (unused, n) => [tap, 8000 + n * 100]), state);
    expect(eventRows(many)).toHaveLength(6);
  });

  it('a long press and its release are rows of the taps page too, and move no other page', () => {
    const hold = { type: 'hold', source: 'sys', index: 0 };
    const release = { type: 'release', source: 'sys', index: 0 };
    const state = walk([[hold, 5000], [tap, 5040], [release, 5900]], onTaps());
    expect(eventRows(state)).toEqual([{ label: 'Long press', value: 'First' }, { label: 'Tap', value: '40 ms' }, { label: 'Release', value: '860 ms' }]);
    expect(state).toMatchObject({ page: 5, done: false });
    expect(walk([[hold, 100], [release, 900]]).page).toBe(0);
  });

  it('a swipe down on the last page ends the test, and nothing moves it after', () => {
    const done = probeStep(onTaps(), { type: 'down', source: 'text', index: 0 }, 9000);
    expect(done.done).toBe(true);
    expect(probeStep(done, tap, 9500)).toBe(done);
    expect(walk([[{ type: 'down', source: 'text', index: 0 }, 0]]).done).toBe(false);
  });

  it('never changes the state it was given, and ignores what is no input', () => {
    const start = Object.freeze({ ...probeStart(), images: Object.freeze([]), events: Object.freeze([]) });
    expect(() => walk([[tap, 0], [{ image: { id: 10, ok: true, ms: 1 } }, 1]], start)).not.toThrow();
    expect(probeStep(start, null, 0)).toBe(start);
    expect(probeStep(start, { type: 'closed', source: 'sys', index: 0 }, 0)).toBe(start);
  });

  it('gives the phone page labelled rows of what was found', () => {
    const state = walk([[{ image: { id: 10, ok: true, ms: 120 } }, 0], [tap, 1], [tap, 2], [tap, 3], [tap, 3], [listTap(2), 4], [listTap(0), 5], [tap, 6]]);
    expect(probeResults(state)).toEqual([
      { label: 'Display test', value: '6 of 6' }, { label: 'List', value: 'Row 2' }, { label: 'Tap', value: 'First' },
    ]);
    expect(probeResults(walk([[tap, 1], [tap, 2], [{ image: { id: 10, ok: true, ms: 120 } }, 3]]))).toEqual([{ label: 'Display test', value: '3 of 6' }, { label: 'Image 1', value: '120 ms' }]);
  });
});

describe('the Location page of the Display test', () => {
  const OFF = { state: 'off', firstFixMs: null, accuracy: null, heading: null, ageMs: null };
  const FIX = { state: 'fix', firstFixMs: 3240, accuracy: 18.4, heading: 214.4, ageMs: 12300 };
  const rows = (state) => locationRows(state).map((row) => `${row.label} ${row.value}`);

  it('has no row before the page was visited', () => {
    expect(locationRows(probeStart())).toEqual([]);
    expect(locationRows(onLocation())).toEqual([]);
  });

  it('Location off: one row, and nothing else', () => {
    expect(locationRows(located(OFF))).toEqual([{ label: 'Location', value: 'Off' }]);
  });

  it('on and waiting, then a fix with its first fix time, accuracy, heading and age', () => {
    expect(rows(located({ ...OFF, state: 'waiting' }))).toEqual(['Location On', 'Fix Waiting']);
    expect(rows(located(FIX))).toEqual(['Location On', 'Fix Yes', 'First fix 3.2 s', 'Accuracy 18 m', 'Heading 214°', 'Age 12 s']);
  });

  it('a fix with no heading says None, and one with no accuracy leaves that row out', () => {
    expect(rows(located({ ...FIX, heading: null, accuracy: null }))).toEqual(['Location On', 'Fix Yes', 'First fix 3.2 s', 'Heading None', 'Age 12 s']);
  });

  it('no reading (refused, switched off in the phone, or no fix): Fix None', () => {
    expect(rows(located({ ...OFF, state: 'none' }))).toEqual(['Location On', 'Fix None']);
  });

  it('keeps five facts and never a coordinate, whatever it is handed', () => {
    const state = located({ ...FIX, lat: 43.123456, lng: 141.987654, latitude: 43.123456, longitude: 141.987654 });
    expect(Object.keys(state.location).sort()).toEqual(['accuracy', 'ageMs', 'firstFixMs', 'heading', 'state']);
    expect(JSON.stringify([state, probeResults(state)])).not.toMatch(/43\.12|141\.98/);
    for (const bad of [{ state: 'somewhere' }, {}, 'fix']) expect(located(bad).location).toBeNull();
  });

  it('the same stats again are no news, and the state handed in is never changed', () => {
    const first = located(FIX);
    expect(probeStep(first, { location: { ...FIX } }, 6000)).toBe(first);
    expect(probeStep(first, { location: { ...FIX, ageMs: 27000 } }, 6000)).not.toBe(first);
    const frozen = Object.freeze({ ...onLocation(), location: Object.freeze({ ...OFF }) });
    expect(() => probeStep(frozen, { location: FIX }, 0)).not.toThrow();
  });

  it('its rows stand in what the phone page is given, after the pictures and before the list', () => {
    const state = walk([[tap, 9000], [listTap(2), 9500]], located(FIX));
    expect(probeResults(state).map((row) => row.label)).toEqual(['Display test', 'Location', 'Fix', 'First fix', 'Accuracy', 'Heading', 'Age', 'List']);
  });
});
