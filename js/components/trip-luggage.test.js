import { describe, it, expect } from 'vitest';
import { luggageHtml, hopLines } from './trip-luggage.js';
import { parseHtml, all, textOf } from '../views/fixtures/checks/html-tree.js';
import { markupRules } from '../views/fixtures/checks/markup-rules.js';

const HOPS = [
  { from: 'Hotel Sosei Sapporo', to: 'Tokyu Stay Hakodate', carrier: 'Yamato', sendOn: '2027-01-17', sendBy: '09:00', arrives: '2027-01-20', cost: '5,000 yen for two cases', note: 'Label – with the booking name', ref: 'YM123' },
  { from: 'Tokyu Stay Hakodate', to: 'Sapporo Stream Hotel', sendOn: '2027-01-22' },
];

describe('luggageHtml', () => {
  it('is empty with nothing forwarded', () => {
    expect(luggageHtml()).toBe('');
    expect(luggageHtml([])).toBe('');
    expect(luggageHtml([null, 'x'])).toBe('');
  });
  it('lists every hop with its send and arrival lines, carrier, cost and reference', () => {
    const html = luggageHtml(HOPS);
    const { root, errors } = parseHtml(html);
    expect(errors).toEqual([]);
    expect(markupRules(root)).toEqual([]);
    expect(all(root, 'li')).toHaveLength(2);
    const text = textOf(root);
    expect(text).toContain('Bags go ahead 2 times');
    expect(text).toContain('Hotel Sosei Sapporo to Tokyu Stay Hakodate');
    expect(text).toMatch(/Send Sun,? (17 Jan|Jan 17) by 09:00 at Hotel Sosei Sapporo\. Waiting at Tokyu Stay Hakodate from Wed,? (20 Jan|Jan 20)\./);
    for (const tag of ['Yamato', '5,000 yen for two cases', 'Ref YM123']) expect(text).toContain(tag);
    expect(html).not.toMatch(/[–—·]/);
  });
  it('escapes markup in the plan', () => {
    const html = luggageHtml([{ from: '<img src=x onerror=1>', to: 'B' }]);
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
  });
});

describe('hopLines', () => {
  it('leaves out what the hop does not say', () => {
    expect(hopLines({ to: 'Hotel B', arrives: '2027-01-20' })).toEqual({ send: '', wait: expect.stringMatching(/^Waiting at Hotel B from Wed,? (20 Jan|Jan 20)\.$/) });
    expect(hopLines({ from: 'Hotel A' })).toEqual({ send: 'Send at Hotel A.', wait: '' });
    expect(hopLines({})).toEqual({ send: '', wait: '' });
  });
});
