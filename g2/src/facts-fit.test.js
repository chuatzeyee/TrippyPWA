// A line of facts fitted by whole facts: under the fake font and the shaped one.
import { describe, it, expect } from 'vitest';
import { fakeMeasure, shapedMeasure } from './test-kit.js';
import { fitter } from './text-fit.js';
import { fitFacts, fitForms } from './facts-fit.js';

describe('fitFacts', () => {
  it('keeps a line that fits as it is, with its facts cleaned one by one', () => {
    const t = fitter(fakeMeasure);
    expect(fitFacts(t, 'Leaves 10:09   59 min   12 stops', 1000)).toBe('Leaves 10:09   59 min   12 stops');
    expect(fitFacts(t, '  Leaves  10:09     59 min ', 1000)).toBe('Leaves 10:09   59 min');
    expect([fitFacts(t, '', 100), fitFacts(t, '      ', 100)]).toEqual(['', '']);
  });

  it('drops the last facts whole, never half of one: no bare number is left where "9 stops" stood', () => {
    for (const measure of [fakeMeasure, shapedMeasure]) {
      const t = fitter(measure);
      const line = 'Leaves 10:09   1 h 5 min   9 stops';
      for (let px = t.width('Leaves 10:09'); px < t.width(line); px += 1) {
        const made = fitFacts(t, line, px);
        expect(['Leaves 10:09', 'Leaves 10:09   1 h 5 min']).toContain(made);
        expect(t.width(made)).toBeLessThanOrEqual(px);
      }
      // What a plain cut would leave at that width.
      const tight = t.width(line) - 1;
      expect(t.fit(line, tight)).not.toBe(fitFacts(t, line, tight));
    }
  });

  it('cuts only a first fact that is too wide by itself, at a whole word', () => {
    const t = fitter(fakeMeasure);
    const name = 'Changi Airport Terminal Three Departure Hall';
    const made = fitFacts(t, `${name}   95109`, t.width('Changi Airport Terminal Th'));
    expect(made).toBe('Changi Airport Terminal');
  });
});

describe('fitForms', () => {
  it('takes the first form that fits whole, and the last one by whole facts when none does', () => {
    const t = fitter(fakeMeasure);
    const forms = ['Leaves 10:09   1 h 5 min   9 stops', 'Leaves 10:09   1:05 h   9 stops'];
    expect(fitForms(t, forms, t.width(forms[0]))).toBe(forms[0]);
    expect(fitForms(t, forms, t.width(forms[0]) - 1)).toBe(forms[1]);
    expect(fitForms(t, forms, t.width(forms[1]) - 1)).toBe('Leaves 10:09   1:05 h');
    expect(fitForms(t, ['1 h 25 min', '1:25 h'], t.width('1 h 25 min') - 1)).toBe('1:25 h');
    expect(fitForms(t, [], 100)).toBe('');
  });
});
