import { describe, it, expect } from 'vitest';
import { luggageHtml } from './trip-luggage.js';
import { parseHtml, all, textOf } from '../views/fixtures/checks/html-tree.js';
import { markupRules } from '../views/fixtures/checks/markup-rules.js';

const HOPS = [
  { from: 'Hotel Sosei Sapporo', to: 'Tokyu Stay Hakodate', carrier: 'Yamato', sendOn: '2027-01-17', sendBy: '09:00', arrives: '2027-01-20', cost: '5,000 yen for two cases', note: "Two cases, labelled – with the booking name; the hotel holds them until check-in. Keep an overnight bag.", ref: 'YM123' },
  { from: 'Tokyu Stay Hakodate', to: 'Sapporo Stream Hotel', sendOn: '2027-01-22' },
];

describe('luggageHtml', () => {
  it('is empty with nothing forwarded', () => {
    expect(luggageHtml()).toBe('');
    expect(luggageHtml([])).toBe('');
    expect(luggageHtml([null, 'x'])).toBe('');
  });
  it('draws a hop as two stops and labelled facts, with no sentence to read', () => {
    const html = luggageHtml(HOPS);
    const { root, errors } = parseHtml(html);
    expect(errors).toEqual([]);
    expect(markupRules(root)).toEqual([]);
    expect(textOf(all(root, '.ui-res-count')[0])).toBe('Sent ahead 2 times');
    const hops = all(root, '.ui-lug-hop');
    expect(hops).toHaveLength(2);
    expect(all(root, '.ui-res-note')).toHaveLength(0);
    const stops = all(hops[0], '.ui-lug-stop').map((stop) => ['label', 'date', 'place'].map((part) => textOf(all(stop, `.ui-lug-${part}`)[0])));
    expect(stops[0][0]).toBe('Send by 09:00');
    expect(stops[0][1]).toMatch(/^Sun,? (17 Jan|Jan 17)$/);
    expect(stops[0][2]).toBe('Hotel Sosei Sapporo');
    expect(stops[1][0]).toBe('Arrives');
    expect(stops[1][1]).toMatch(/^Wed,? (20 Jan|Jan 20)$/);
    expect(stops[1][2]).toBe('Tokyu Stay Hakodate');
    expect(all(hops[0], '.ui-lug-way')).toHaveLength(1);
    const facts = Object.fromEntries(all(hops[0], 'dt').map((dt, i) => [textOf(dt), all(all(hops[0], 'dd')[i], '.ui-lug-fact').map(textOf)]));
    expect(facts).toEqual({ Carrier: ['Yamato'], Cost: ['5,000 yen for two cases'], Reference: ['YM123'], Notes: ['Two cases, labelled, with the booking name', 'The hotel holds them until check-in', 'Keep an overnight bag'] });
    expect(html).not.toMatch(/[–—·•]/);
  });
  it('leaves out what a hop does not say', () => {
    const { root } = parseHtml(luggageHtml(HOPS));
    const [, bare] = all(root, '.ui-lug-hop');
    const stops = all(bare, '.ui-lug-stop');
    expect(textOf(all(stops[0], '.ui-lug-label')[0])).toBe('Send');
    expect(textOf(all(stops[1], '.ui-lug-label')[0])).toBe('To');
    expect(all(stops[1], '.ui-lug-date')).toHaveLength(0);
    expect(all(bare, 'dl')).toHaveLength(0);
    const [only] = all(parseHtml(luggageHtml([{ to: 'Hotel B', arrives: '2027-01-20' }])).root, '.ui-lug-hop');
    expect(all(only, '.ui-lug-stop')).toHaveLength(1);
    expect(all(only, '.ui-lug-way')).toHaveLength(0);
    expect(all(parseHtml(luggageHtml([{ carrier: 'Yamato' }])).root, '.ui-lug-stop')).toHaveLength(0);
  });
  it('draws no card for a hop with nothing to show, and does not count it', () => {
    const { root } = parseHtml(luggageHtml([{}, { from: 'Hotel A', to: 'Hotel B' }, { unknown: 'x' }]));
    expect(all(root, '.ui-lug-hop')).toHaveLength(1);
    expect(textOf(all(root, '.ui-res-count')[0])).toBe('Sent ahead once');
    expect(luggageHtml([{}, { note: ' ' }])).toBe('');
  });
  it('escapes markup in the plan', () => {
    const html = luggageHtml([{ from: '<img src=x onerror=1>', to: 'B' }]);
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
  });
});
