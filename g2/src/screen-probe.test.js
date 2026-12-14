import { describe, it, expect } from 'vitest';
import { fakeMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { probeScreen } from './views.js';
import { probeStart, probeStep, PROBE_LIST_ROWS } from './probe.js';
import { MARKS } from './words.js';
import { LOOKS, DRAWN, DOTS, box, lines, headParts } from './test-models.js';

const tap = { type: 'tap', source: 'sys', index: 0 };
const onPage = (n) => Array.from({ length: n }, (unused, i) => i).reduce((state, i) => probeStep(state, i === 4 ? { type: 'tap', source: 'list', index: 0 } : tap, i * 1000), probeStart());
const FIX = { state: 'fix', firstFixMs: 3240, accuracy: 18.4, heading: 214.4, ageMs: 12300 };
const draw = (state, look = DRAWN) => probeScreen(state, fakeMeasure, look);

describe('the Display test pages', () => {
  it('keep the limits of the display on every page and in every look', () => {
    for (let page = 0; page < 6; page += 1) {
      for (const look of LOOKS) {
        const spec = draw(onPage(page), look);
        expect([page, look.rail, specProblems(spec, fakeMeasure, { chrome: ['head', 'values'] })]).toEqual([page, look.rail, []]);
        expect(spec.name).toBe('probe');
      }
    }
  });

  it('every page is headed Test n of 6 and its name, the page word first as on every screen', () => {
    const names = ['Brightness', 'Glyphs', 'Rail', 'Location', 'List', 'Taps'];
    for (let page = 0; page < 6; page += 1) {
      expect(headParts(draw(onPage(page), DRAWN)).slice(0, 2)).toEqual([`Test ${page + 1} of 6`, names[page]]);
      // In text mode the word Trippy stands for the logo (the rail page is drawn whatever the setting).
      expect(headParts(draw(onPage(page), DOTS)).slice(0, 3)).toEqual(page === 2 ? [`Test ${page + 1} of 6`, names[page]] : ['Trippy', `Test ${page + 1} of 6`, names[page]]);
      expect(draw(onPage(page), DRAWN).images[0]).toMatchObject({ id: 14, name: 'logo', x: 2, y: 2 });
      expect(draw(onPage(page), DRAWN).images.length).toBeLessThanOrEqual(4);
      expect(draw(onPage(page), DRAWN).containers.length).toBeLessThanOrEqual(8);
      expect(draw(onPage(page), DOTS).images.length).toBe(page === 2 ? 3 : 0);
    }
    expect(PROBE_LIST_ROWS).toBe(6);
  });

  it('1: five lines at the five text levels and two bordered boxes, in eight containers', () => {
    const spec = draw(onPage(0));
    expect(headParts(spec)).toEqual(['Test 1 of 6', 'Brightness', '\u25cf Next']);
    expect([0, 1, 2, 3, 4].map((level) => [box(spec, `level${level}`).content, box(spec, `level${level}`).color])).toEqual([['Level 0', 0], ['Level 1', 1], ['Level 2', 2], ['Level 3', 3], ['Level 4', 4]]);
    expect([box(spec, 'border6'), box(spec, 'border15')].map((entry) => [entry.content, entry.borderColor, entry.border])).toEqual([['Border 6', 6, 2], ['Border 15', 15, 2]]);
    expect(spec.containers).toHaveLength(8);
    expect(spec.images.map((image) => image.name)).toEqual(['logo']);
  });

  it('2: macron vowels, kana, kanji, the three text marks and other shapes, each with its name', () => {
    const spec = draw(onPage(1));
    expect(lines(spec, 'labels')).toEqual(['Macron', 'Kana', 'Kanji', 'Marks', 'Shapes', 'Digits', 'Icons']);
    const values = lines(spec, 'values');
    expect(values[0]).toContain('ō');
    expect(values[3]).toBe(Object.values(MARKS).join(' '));
    // The seven glyphs of the footer, the focus and the sync mark of text mode, unproven on the real glasses.
    expect(values[6]).toBe('\u25cf \u25cf\u25cf \u25b2\u25bc \u2502 \u25b6 \u21d4 \u2573');
    expect(/[\u3041-\u3096]/.test(values[1]) && /[\u30a1-\u30fa]/.test(values[1]) && /[\u4e00-\u9fff]/.test(values[2])).toBe(true);
    expect(box(spec, 'foot').content).toBe('\u25cf Next');
  });

  it('3: the drawn rail of an invented day, drawn whatever the rail setting', () => {
    for (const look of [DRAWN, DOTS]) {
      const spec = draw(onPage(2), look);
      // Its own header, not the borrowed one of a day: the logo, and no pips and no sync mark.
      expect(spec.images.map((image) => image.name)).toEqual(['logo', 'railA', 'railB']);
      expect(spec.containers.map((entry) => entry.name)).not.toContain('clock');
      expect(headParts(spec)).toEqual(['Test 3 of 6', 'Rail']);
      expect(box(spec, 'box')).toBeDefined();
      expect(box(spec, 'foot').content).toBe('\u25cf Next \u2502 Images   Waiting');
    }
    expect(box(draw(onPage(2), { rail: 'dots', dim: false }), 'pnames').color).toBe(4);
  });

  it('3: reads what each picture took once it landed, or that it failed', () => {
    const state = [{ id: 11, ok: true, ms: 112 }, { id: 12, ok: true, ms: 142 }, { id: 14, ok: false, ms: 0 }].reduce((now, image) => probeStep(now, { image }, 0), onPage(2));
    const spec = draw(state);
    expect(box(spec, 'foot').content).toBe('\u25cf Next \u2502 Images   112 ms   142 ms   Failed');
    const before = draw(onPage(2));
    expect(spec.images).toEqual(before.images);
    expect(spec.containers.filter((entry, i) => JSON.stringify(entry) !== JSON.stringify(before.containers[i])).map((entry) => entry.name)).toEqual(['foot']);
  });

  it('4: Location off says so in one row, and waits for nothing', () => {
    const spec = draw(probeStep(onPage(3), { location: { state: 'off' } }, 0));
    expect(headParts(spec)).toEqual(['Test 4 of 6', 'Location']);
    expect([lines(spec, 'labels'), lines(spec, 'values')]).toEqual([['Location'], ['Off']]);
    expect(box(spec, 'foot').content).toBe('\u25cf Next');
    // Before the plugin has said how the reading stands.
    expect([lines(draw(onPage(3)), 'labels'), lines(draw(onPage(3)), 'values')]).toEqual([['Location'], ['Waiting']]);
  });

  it('4: a fix shows how fast and how good it was, and no place', () => {
    const spec = draw(probeStep(onPage(3), { location: { ...FIX, lat: 43.123456, lng: 141.987654 } }, 0));
    expect(lines(spec, 'labels')).toEqual(['Location', 'Fix', 'First fix', 'Accuracy', 'Heading', 'Age']);
    expect(lines(spec, 'values')).toEqual(['On', 'Yes', '3.2 s', '18 m', '214°', '12 s']);
    expect(JSON.stringify(spec)).not.toMatch(/43\.12|141\.98/);
    for (const look of LOOKS) {
      const page = draw(probeStep(onPage(3), { location: FIX }, 0), look);
      expect(specProblems(page, fakeMeasure, { chrome: ['head', 'values'] })).toEqual([]);
      const taker = page.containers.filter((entry) => entry.capture);
      expect(taker.map((entry) => [entry.name, entry.h])).toEqual([['values', 6 * 27]]);
    }
    const none = draw(probeStep(onPage(3), { location: { state: 'none' } }, 0));
    expect([lines(none, 'labels'), lines(none, 'values')]).toEqual([['Location', 'Fix'], ['On', 'None']]);
  });

  it('5: a native list of Next page first, then six rows, and the row that was tapped', () => {
    const spec = draw(onPage(4));
    expect(box(spec, 'list')).toMatchObject({ kind: 'list', capture: true, items: ['Next page', 'Row 1', 'Row 2', 'Row 3', 'Row 4', 'Row 5', 'Row 6'] });
    expect(spec.picks).toHaveLength(7);
    expect(box(spec, 'foot').content).toBe('\u25cf Row');
    expect(box(draw(probeStep(onPage(4), { type: 'tap', source: 'list', index: 3 }, 9000)), 'foot').content).toBe('Tapped   Row 3');
  });

  it('6: the gestures as they came, with their gaps', () => {
    const empty = draw(onPage(5));
    expect([box(empty, 'labels').content, box(empty, 'values').content]).toEqual(['Events', 'None']);
    expect(box(empty, 'foot').content).toBe('\u25b2\u25bc End test');
    const state = [[tap, 9000], [tap, 9352], [{ type: 'double', source: 'sys', index: 0 }, 9352]].reduce((now, [input, at]) => probeStep(now, input, at), onPage(5));
    const spec = draw(state);
    expect(lines(spec, 'labels')).toEqual(['Tap', 'Tap', 'Double tap']);
    expect(lines(spec, 'values')).toEqual(['First', '352 ms', '0 ms']);
  });

  it('a state it cannot place is drawn as the first page', () => {
    expect(headParts(draw({ ...probeStart(), page: 9 }))[0]).toBe('Test 1 of 6');
  });
});
