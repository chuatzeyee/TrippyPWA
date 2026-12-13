import { describe, it, expect } from 'vitest';
import { fakeMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { probeScreen } from './views.js';
import { probeStart, probeStep, PROBE_LIST_ROWS } from './probe.js';
import { MARKS } from './words.js';
import { LOOKS, DRAWN, DOTS, box, lines } from './test-models.js';

const tap = { type: 'tap', source: 'sys', index: 0 };
const onPage = (n) => Array.from({ length: n }, (unused, i) => i).reduce((state, i) => probeStep(state, i === 3 ? { type: 'tap', source: 'list', index: PROBE_LIST_ROWS } : tap, i * 1000), probeStart());
const draw = (state, look = DRAWN) => probeScreen(state, fakeMeasure, look);

describe('the Display test pages', () => {
  it('keep the limits of the display on every page and in every look', () => {
    for (let page = 0; page < 5; page += 1) {
      for (const look of LOOKS) {
        const spec = draw(onPage(page), look);
        expect([page, look.rail, specProblems(spec, fakeMeasure)]).toEqual([page, look.rail, []]);
        expect(spec.name).toBe('probe');
      }
    }
  });

  it('1: five lines at the five text levels and two bordered boxes, in eight containers', () => {
    const spec = draw(onPage(0));
    expect(box(spec, 'head').content).toBe('Display test   1 of 5   Brightness   Tap Next');
    expect([0, 1, 2, 3, 4].map((level) => [box(spec, `level${level}`).content, box(spec, `level${level}`).color])).toEqual([['Level 0', 0], ['Level 1', 1], ['Level 2', 2], ['Level 3', 3], ['Level 4', 4]]);
    expect([box(spec, 'border6'), box(spec, 'border15')].map((entry) => [entry.content, entry.borderColor, entry.border])).toEqual([['Border 6', 6, 2], ['Border 15', 15, 2]]);
    expect(spec.containers).toHaveLength(8);
    expect(spec.images).toEqual([]);
  });

  it('2: macron vowels, kana, kanji, the three text marks and other shapes, each with its name', () => {
    const spec = draw(onPage(1));
    expect(lines(spec, 'labels')).toEqual(['Macron', 'Kana', 'Kanji', 'Marks', 'Shapes', 'Digits']);
    const values = lines(spec, 'values');
    expect(values[0]).toContain('ō');
    expect(values[3]).toBe(Object.values(MARKS).join(' '));
    expect(/[\u3041-\u3096]/.test(values[1]) && /[\u30a1-\u30fa]/.test(values[1]) && /[\u4e00-\u9fff]/.test(values[2])).toBe(true);
    expect(box(spec, 'foot').content).toBe('Tap Next');
  });

  it('3: the drawn rail of an invented day, drawn whatever the rail setting', () => {
    for (const look of [DRAWN, DOTS]) {
      const spec = draw(onPage(2), look);
      expect(spec.images.map((image) => image.name)).toEqual(['pips', 'railA', 'railB']);
      expect(box(spec, 'box')).toBeDefined();
      expect(box(spec, 'foot').content).toBe('Tap Next      3 of 5      Images   Waiting');
    }
    expect(box(draw(onPage(2), { rail: 'dots', dim: false }), 'pnames').color).toBe(4);
  });

  it('3: reads what each picture took once it landed, or that it failed', () => {
    const state = [{ id: 10, ok: true, ms: 112 }, { id: 11, ok: true, ms: 142 }, { id: 12, ok: false, ms: 0 }].reduce((now, image) => probeStep(now, { image }, 0), onPage(2));
    const spec = draw(state);
    expect(box(spec, 'foot').content).toBe('Tap Next      3 of 5      Images   112 ms   142 ms   Failed');
    const before = draw(onPage(2));
    expect(spec.images).toEqual(before.images);
    expect(spec.containers.filter((entry, i) => JSON.stringify(entry) !== JSON.stringify(before.containers[i])).map((entry) => entry.name)).toEqual(['foot']);
  });

  it('4: a native list of six rows and Next page, and the row that was tapped', () => {
    const spec = draw(onPage(3));
    expect(box(spec, 'list')).toMatchObject({ kind: 'list', capture: true, items: ['Row 1', 'Row 2', 'Row 3', 'Row 4', 'Row 5', 'Row 6', 'Next page'] });
    expect(spec.picks).toHaveLength(7);
    expect(box(spec, 'foot').content).toBe('Tap Row');
    expect(box(draw(probeStep(onPage(3), { type: 'tap', source: 'list', index: 2 }, 9000)), 'foot').content).toBe('Tapped   Row 3');
  });

  it('5: the gestures as they came, with their gaps', () => {
    const empty = draw(onPage(4));
    expect([box(empty, 'labels').content, box(empty, 'values').content]).toEqual(['Events', 'None']);
    expect(box(empty, 'foot').content).toBe('Swipe down End test');
    const state = [[tap, 9000], [tap, 9352], [{ type: 'double', source: 'sys', index: 0 }, 9352]].reduce((now, [input, at]) => probeStep(now, input, at), onPage(4));
    const spec = draw(state);
    expect(lines(spec, 'labels')).toEqual(['Tap', 'Tap', 'Double tap']);
    expect(lines(spec, 'values')).toEqual(['First', '352 ms', '0 ms']);
  });

  it('a state it cannot place is drawn as the first page', () => {
    expect(box(draw({ ...probeStart(), page: 9 }), 'head').content).toContain('1 of 5');
  });
});
