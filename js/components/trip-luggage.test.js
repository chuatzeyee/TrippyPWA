import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { luggageHtml, carrierLogo, CARRIER_LOGOS } from './trip-luggage.js';
import { parseHtml, all, attr, textOf } from '../views/fixtures/checks/html-tree.js';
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

describe('carrier logos', () => {
  it('finds a carrier by the names a plan writes for it', () => {
    for (const name of ['Yamato', 'Yamato Transport (TA-Q-BIN)', 'Kuroneko Yamato', 'ヤマト運輸', 'takkyubin']) expect(carrierLogo(name)).toBe('yamato');
    expect(carrierLogo('Sagawa Express')).toBe('sagawa');
    expect(carrierLogo('Japan Post Yu-Pack')).toBe('japan-post');
    expect(carrierLogo('JAL ABC')).toBe('jal-abc');
    expect(carrierLogo('Send My Bag')).toBe('send-my-bag');
    for (const name of ['', 'Hotel porter', 'Some Courier Co']) expect(carrierLogo(name)).toBe('');
  });
  it('does not take an ordinary phrase for a company name', () => {
    for (const name of ['Send My Bag', 'SendMyBag.com', 'send my bag']) expect(carrierLogo(name), name).toBe('send-my-bag');
    for (const name of ['Luggage Forward', 'LuggageForward (door to door)']) expect(carrierLogo(name), name).toBe('luggage-forward');
    expect(carrierLogo('TA Q BIN')).toBe('yamato');
    for (const name of ['Send my bag to the front desk', 'Hotel luggage forwarding', 'Luggage forwarded by the ryokan']) expect(carrierLogo(name), name).toBe('');
  });
  it('ships a picture for every carrier it knows', () => {
    const folder = fileURLToPath(new URL('../../public/img/carriers/', import.meta.url));
    expect(CARRIER_LOGOS.length).toBeGreaterThan(0);
    for (const [slug] of CARRIER_LOGOS) expect(existsSync(`${folder}${slug}.webp`), slug).toBe(true);
  });
  it('draws the logo before the carrier name, as a picture a screen reader skips, and none for a carrier it does not know', () => {
    const { root, errors } = parseHtml(luggageHtml([{ from: 'A', to: 'B', carrier: 'Yamato' }, { from: 'B', to: 'C', carrier: 'Hotel porter <b>' }]));
    expect(errors).toEqual([]);
    expect(markupRules(root)).toEqual([]);
    const [known, unknown] = all(root, '.ui-lug-hop');
    const [logo] = all(known, '.ui-lug-logo');
    expect(logo.tag).toBe('img');
    expect(attr(logo, 'src')).toMatch(/^\/(.+\/)?img\/carriers\/yamato\.webp$/);
    expect(attr(logo, 'alt')).toBe('');
    expect(textOf(all(known, 'dd')[0])).toBe('Yamato');
    expect(all(unknown, '.ui-lug-logo')).toHaveLength(0);
    expect(textOf(all(unknown, 'dd')[0])).toBe('Hotel porter <b>');
  });
});
