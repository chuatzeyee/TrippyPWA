import { describe, it, expect } from 'vitest';
import { trainsHtml } from './trip-trains.js';
import { parseHtml, all, attr, textOf } from '../views/fixtures/checks/html-tree.js';
import { markupRules } from '../views/fixtures/checks/markup-rules.js';
import { BANNED_GLYPH } from '../lib/plain-text.js';
import { formatWeekdayDate } from '../lib/locale.js';

const JR = {
  slug: 'jr-hokkaido', name: 'JR Hokkaido', site: { name: 'Ekinet', url: 'https://www.eki-net.com/en/' }, counter: 'JR ticket offices',
  opens: { n: 1, unit: 'months', time: '10:00', zone: 'Japan time' }, opensNote: null, last: 'Until departure, if seats are left', price: 'fixed', seat: 'recommended', pass: 'Hokkaido Rail Pass',
};
const leg = (over = {}) => ({
  id: 'a1', day: 8, date: '2027-01-20', depart: '09:30', minutes: 270, from: 'Otaru', to: 'Hakodate', via: ['Sapporo'], station: 'Otaru Station', service: 'Hokuto',
  operator: JR, kind: 'reserve', reservedOnly: true, fare: { amount: 20000, currency: 'JPY', note: 'for two (estimate)' }, booked: false, ref: '', opens: '2026-12-20', state: 'soon', daysToOpen: 14, ...over,
});
const tree = (legs, opts) => { const { root, errors } = parseHtml(trainsHtml(legs, { currency: { code: 'JPY', symbol: '¥' }, ...opts })); expect(errors).toEqual([]); expect(markupRules(root)).toEqual([]); return root; };
const facts = (card) => Object.fromEntries(all(card, '.ui-lug-row').map((row) => [textOf(all(row, 'dt')[0]), all(row, '.ui-lug-fact').map(textOf)]));
const ends = (card) => all(card, '.ui-lug-stop').map((end) => ['.ui-lug-label', '.ui-lug-date', '.ui-lug-place'].map((part) => all(end, part).map(textOf).join('')));

describe('trainsHtml', () => {
  it('draws a ride as a card: who runs it, where it stands, the two ends and labelled facts', () => {
    const root = tree([leg()], { canBook: true });
    const [card] = all(root, '.ui-trn-leg');
    expect(attr(card, 'data-state')).toBe('soon');
    const [logo] = all(card, '.ui-lug-logo');
    expect(attr(logo, 'src')).toMatch(/^\/(.+\/)?img\/trains\/jr-hokkaido\.webp$/);
    expect(attr(logo, 'alt')).toBe('');
    expect(textOf(all(card, '.ui-trn-operator')[0])).toBe('JR Hokkaido');
    expect(textOf(all(card, '.ui-trn-service')[0])).toBe('Hokuto');
    expect(textOf(all(card, '.ui-trn-state')[0])).toBe('Opens in 14 days');
    expect(ends(card)).toEqual([[`${formatWeekdayDate('2027-01-20')}, 9:30 AM`, 'Otaru', 'Otaru Station'], ['About 4h 30m', 'Hakodate', 'Via Sapporo']]);
    // The day and the time each stay whole when the line breaks.
    expect(all(card, '.ui-trn-when').map(textOf)).toEqual([`${formatWeekdayDate('2027-01-20')},`, '9:30 AM']);
    expect(facts(card)).toEqual({
      Fare: ['¥20,000 for two (estimate)'], Seats: ['Reservation required'], Opens: [`${formatWeekdayDate('2026-12-20')}, 10:00 AM Japan time`],
      'Book by': ['Until departure, if seats are left'], Pricing: ['Fixed'], 'Book at': ['Ekinet', 'JR ticket offices'], 'Rail pass': ['Hokkaido Rail Pass'],
    });
    expect(all(card, '.ui-trn-note').map(textOf)).toEqual(['for two (estimate)']);
    const [site] = all(card, 'a');
    expect([attr(site, 'href'), attr(site, 'target'), attr(site, 'rel'), textOf(site)]).toEqual(['https://www.eki-net.com/en/', '_blank', 'noopener noreferrer', 'Book online']);
    // Sales are not open yet: nothing to record as booked.
    expect(all(card, 'button')).toHaveLength(0);
    const [book] = all(all(tree([leg({ state: 'open', daysToOpen: 0 })], { canBook: true }), '.ui-trn-leg')[0], 'button');
    expect([attr(book, 'data-book'), attr(book, 'data-book-activity'), textOf(book)]).toEqual(['stop', 'a1', 'I booked this']);
    expect(BANNED_GLYPH.test(textOf(root))).toBe(false);
  });
  it('says so when a ride needs no booking, and offers nothing to book', () => {
    const [card] = all(tree([leg({ kind: 'walkup', reservedOnly: false, state: 'walkup', opens: null, service: 'Rapid Airport', via: [], station: '' })], { canBook: true }), '.ui-trn-leg');
    expect(textOf(all(card, '.ui-trn-state')[0])).toBe('No booking needed');
    expect(facts(card)).toEqual({ Fare: ['¥20,000 for two (estimate)'], Seats: ['No reservation'], 'Buy at': ['JR ticket offices'], 'Rail pass': ['Hokkaido Rail Pass'] });
    expect(all(card, 'a')).toHaveLength(0);
    expect(all(card, 'button')).toHaveLength(0);
  });
  it('shows a booked ride with its reference and a way to edit it, and a viewer gets no button', () => {
    const booked = leg({ booked: true, ref: 'E123', state: 'booked' });
    const [card] = all(tree([booked], { canBook: true }), '.ui-trn-leg');
    expect(textOf(all(card, '.ui-trn-state')[0])).toBe('Booked');
    expect(facts(card)).toMatchObject({ Reference: ['E123'] });
    expect(Object.keys(facts(card))).not.toContain('Opens');
    expect(all(card, 'button').map(textOf)).toEqual(['Edit booking']);
    expect(all(tree([booked]), 'button')).toHaveLength(0);
  });
  it('words the other states and a ride with no known operator', () => {
    const state = (over) => textOf(all(tree([leg(over)]), '.ui-trn-state')[0]);
    expect(state({ state: 'open', daysToOpen: 0 })).toBe('Open to book');
    expect(state({ state: 'soon', daysToOpen: 1 })).toBe('Opens tomorrow');
    expect(state({ state: 'past' })).toBe('Travelled');
    const [bare] = all(tree([leg({ operator: null, service: '', opens: null, state: 'open', reservedOnly: false, fare: null, minutes: 0, depart: '', via: [], station: '' })], { canBook: true }), '.ui-trn-leg');
    // No picture to show: a plain train tile keeps the card heads alike.
    expect([all(bare, 'img').length, all(bare, '.ui-lug-logo.ui-trn-nologo').length]).toEqual([0, 1]);
    const [plain] = all(tree([leg({ operator: { ...JR, logo: false } })]), '.ui-trn-leg');
    expect([all(plain, 'img').length, all(plain, '.ui-lug-logo.ui-trn-nologo').length, textOf(all(plain, '.ui-trn-operator')[0])]).toEqual([0, 1, 'JR Hokkaido']);
    expect(facts(bare)).toEqual({ 'Book at': ['The station'] });
    expect(textOf(all(bare, '.ui-trn-state')[0])).toBe('To book');
    expect(all(bare, 'a')).toHaveLength(0);
  });
  it('words the seat rule as the operator has it', () => {
    const seats = (seat) => facts(all(tree([leg({ reservedOnly: false, operator: { ...JR, seat } })]), '.ui-trn-leg')[0]).Seats;
    expect(['required', 'recommended', 'optional'].map(seats)).toEqual([['Reservation required'], ['Reservation recommended'], ['Reservation optional']]);
  });
  it('words the pricing, and gives each part of a rule its own line', () => {
    const row = (operator, name) => facts(all(tree([leg({ operator: { ...JR, ...operator } })]), '.ui-trn-leg')[0])[name];
    expect(['fixed', 'rises', 'mixed'].map((price) => row({ price }, 'Pricing'))).toEqual([['Fixed'], ['Rises nearer the day'], ['Cheap fares sell out']]);
    expect(row({ last: 'Until departure; Advance fares close earlier' }, 'Book by')).toEqual(['Until departure', 'Advance fares close earlier']);
    expect(row({ opensNote: 'About 7 days ahead; To China about 14 days' }, 'Opens')).toEqual([`${formatWeekdayDate('2026-12-20')}, 10:00 AM Japan time`, 'About 7 days ahead', 'To China about 14 days']);
  });
  it('gives the operator\'s note with the opening day, and alone when sales have no set day', () => {
    const noted = { ...JR, opensNote: 'Varies with engineering work' };
    const [dated] = all(tree([leg({ operator: noted })]), '.ui-trn-leg');
    expect(facts(dated).Opens).toEqual([`${formatWeekdayDate('2026-12-20')}, 10:00 AM Japan time`, 'Varies with engineering work']);
    const [undated] = all(tree([leg({ operator: { ...noted, opens: null }, opens: null, state: 'open', daysToOpen: 0 })]), '.ui-trn-leg');
    expect(facts(undated).Opens).toEqual(['Varies with engineering work']);
    expect(textOf(all(undated, '.ui-trn-state')[0])).toBe('To book');
  });
  it('counts what is left to book, and draws nothing for a plan with no train', () => {
    const count = (legs) => textOf(all(tree(legs), '.ui-res-count')[0]);
    expect(count([leg(), leg({ id: 'a2', state: 'open' }), leg({ id: 'a3', state: 'walkup', kind: 'walkup' })])).toBe('2 to book');
    expect(count([leg({ state: 'booked', booked: true }), leg({ id: 'a3', state: 'walkup', kind: 'walkup' })])).toBe('All booked');
    expect(count([leg({ state: 'walkup', kind: 'walkup' })])).toBe('No booking needed');
    expect(trainsHtml([])).toBe('');
    expect(trainsHtml(undefined)).toBe('');
  });
  it('escapes what a plan wrote and reads it by the copy rule', () => {
    const root = tree([leg({ from: '<b>Otaru</b>', to: 'Hakodate – Goryokaku', fare: { amount: 100, currency: 'JPY', note: 'a · b' } })]);
    expect(all(root, 'b')).toHaveLength(0);
    expect(BANNED_GLYPH.test(textOf(root))).toBe(false);
  });
});
