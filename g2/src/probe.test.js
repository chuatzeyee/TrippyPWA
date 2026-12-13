import { describe, it, expect } from 'vitest';
import { probeStart, probeStep, probeResults, imageRows, eventRows, PROBE_PAGES, PROBE_LIST_ROWS } from './probe.js';

const tap = { type: 'tap', source: 'sys', index: 0 };
const listTap = (index) => ({ type: 'tap', source: 'list', index });
const walk = (inputs, from = probeStart()) => inputs.reduce((state, [input, at]) => probeStep(state, input, at), from);
const onTaps = () => walk([[tap, 0], [tap, 1000], [tap, 2000], [listTap(0), 3000]]);

describe('the Display test', () => {
  it('has five pages and starts on the first', () => {
    expect(PROBE_PAGES).toEqual(['brightness', 'glyphs', 'rail', 'list', 'taps']);
    expect(probeStart()).toEqual({ page: 0, images: [], tapped: '', events: [], lastAt: null, done: false });
  });

  it('a tap moves on from pages 1 to 3, a double tap goes back a page', () => {
    expect(walk([[tap, 0]]).page).toBe(1);
    expect(walk([[tap, 0], [tap, 500], [tap, 900]]).page).toBe(3);
    expect(walk([[tap, 0], [tap, 500], [{ type: 'double', source: 'sys', index: 0 }, 900]]).page).toBe(1);
    expect(walk([[{ type: 'double', source: 'sys', index: 0 }, 0]]).page).toBe(0);
    expect(walk([[{ type: 'up', source: 'text', index: 0 }, 0], [{ type: 'enter', source: 'sys', index: 0 }, 1]]).page).toBe(0);
  });

  it('on the list page only the list counts: the first item, Next page, moves on, and a row is noted', () => {
    const list = walk([[tap, 0], [tap, 1], [tap, 2]]);
    expect(probeStep(list, tap, 10).page).toBe(3);
    expect(probeStep(list, listTap(0), 10).page).toBe(4);
    expect(probeStep(list, listTap(1), 10)).toMatchObject({ page: 3, tapped: 'Row 1' });
    expect(probeStep(list, listTap(3), 10).tapped).toBe('Row 3');
    expect(probeStep(list, listTap(PROBE_LIST_ROWS), 10)).toMatchObject({ page: 3, tapped: 'Row 6' });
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
    expect(state).toMatchObject({ page: 4, done: false });
    const many = walk(Array.from({ length: 9 }, (unused, n) => [tap, 8000 + n * 100]), state);
    expect(eventRows(many)).toHaveLength(6);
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
    const state = walk([[{ image: { id: 10, ok: true, ms: 120 } }, 0], [tap, 1], [tap, 2], [tap, 3], [listTap(2), 4], [listTap(0), 5], [tap, 6]]);
    expect(probeResults(state)).toEqual([
      { label: 'Display test', value: '5 of 5' }, { label: 'List', value: 'Row 2' }, { label: 'Tap', value: 'First' },
    ]);
    expect(probeResults(walk([[tap, 1], [tap, 2], [{ image: { id: 10, ok: true, ms: 120 } }, 3]]))).toEqual([{ label: 'Display test', value: '3 of 5' }, { label: 'Image 1', value: '120 ms' }]);
  });
});
