import { describe, it, expect } from 'vitest';
import { trainsHtml } from './trip-trains.js';
import { parseHtml, all, attr, classesOf, textOf } from '../views/fixtures/checks/html-tree.js';
import { markupRules } from '../views/fixtures/checks/markup-rules.js';
import { BANNED_GLYPH } from '../lib/plain-text.js';
import { formatWeekdayDate } from '../lib/locale.js';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../../css/views/shared/common.css', import.meta.url), 'utf8');
/** The declarations of the rule whose selector is exactly `[data-view] :where(<inner>)`. */
const rule = (inner) => { const at = css.indexOf(`[data-view] :where(${inner}) {`); return at < 0 ? '' : css.slice(at, css.indexOf('}', at)); };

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
const ticks = (rail) => all(rail, '.ui-trn-tick').map((tick) => all(tick, 'span').map(textOf));
const marks = (rail) => all(rail, '.ui-trn-track')[0].children.filter((el) => el.tag).map((el) => classesOf(el).map((name) => name.replace(/^ui-trn-(dot--)?/, '')).join(' '));
const kids = (el) => el.children.filter((child) => child.tag).map((child) => classesOf(child)[0]);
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
  it('draws the sale rail of a ride whose sales are still to open: today, the opening day, the day of travel', () => {
    const [card] = all(tree([leg()], { canBook: true, today: '2026-12-06' }), '.ui-trn-leg');
    const [rail] = all(card, '.ui-trn-rail');
    // It stands between the facts and the actions, in one foot with the actions (the card's last row).
    expect(kids(card)).toEqual(['ui-trn-head', 'ui-lug-route', 'ui-lug-facts', 'ui-trn-foot']);
    expect(kids(all(card, '.ui-trn-foot')[0])).toEqual(['ui-trn-rail', 'ui-trn-actions']);
    expect(ticks(rail)).toEqual([['Today'], ['Sales open', formatWeekdayDate('2026-12-20')], ['Travel', formatWeekdayDate('2027-01-20')]]);
    // 14 of the 45 days from today to the ride: 31 parts of the line before the point, 69 after (in two halves).
    expect(attr(rail, 'style')).toBe('--a:31fr;--b:34.5fr');
    expect(classesOf(rail)).toEqual(['ui-trn-rail']);
    expect(marks(rail)).toEqual(['dot', 'dash', 'dot on', 'dash', 'dot']);
    expect(all(rail, '.ui-trn-tick--on').map((el) => textOf(all(el, 'span')[0]))).toEqual(['Sales open']);
    // One text for a screen reader, with the three days; the drawing is hidden from it.
    expect([attr(rail, 'role'), attr(rail, 'aria-label')]).toEqual(['img', `Today ${formatWeekdayDate('2026-12-06')}; Sales open ${formatWeekdayDate('2026-12-20')}; Travel ${formatWeekdayDate('2027-01-20')}`]);
    expect(rail.children.filter((el) => el.tag).map((el) => attr(el, 'aria-hidden'))).toEqual(['true', 'true', 'true', 'true']);
    expect(BANNED_GLYPH.test(`${textOf(rail)} ${attr(rail, 'aria-label')}`)).toBe(false);
  });
  it('once sales are open the rail runs from the opening day to the day of travel, with today the filled point', () => {
    const [rail] = all(tree([leg({ state: 'open', daysToOpen: 0 })], { today: '2027-01-05' }), '.ui-trn-rail');
    // The first point is worded as its row of the facts ("Opened"), so it and "Today" beside it are not read as one phrase.
    expect(ticks(rail)).toEqual([['Opened', formatWeekdayDate('2026-12-20')], ['Today'], ['Travel', formatWeekdayDate('2027-01-20')]]);
    // 16 of the 31 days sales run for are gone: past the middle, so the line before the point is the one in two halves.
    expect(attr(rail, 'style')).toBe('--a:26fr;--b:48fr');
    expect(classesOf(rail)).toEqual(['ui-trn-rail', 'ui-trn-rail--late']);
    expect(marks(rail)).toEqual(['dot', 'dash', 'dot on', 'dash', 'dot']);
    expect(all(rail, '.ui-trn-tick--on').map(textOf)).toEqual(['Today']);
    expect(attr(rail, 'aria-label')).toBe(`Sales opened ${formatWeekdayDate('2026-12-20')}; Today ${formatWeekdayDate('2027-01-05')}; Travel ${formatWeekdayDate('2027-01-20')}`);
  });
  it('keeps the middle point off both ends of the rail', () => {
    const at = (over, today) => attr(all(tree([leg(over)], { today }), '.ui-trn-rail')[0], 'style');
    // Sales opened today; the ride is today; sales open tomorrow for a ride 300 days away; sales open the day before the ride.
    expect(at({ state: 'open', daysToOpen: 0 }, '2026-12-20')).toBe('--a:1fr;--b:49.5fr');
    // Sales that opened today still say which day that was.
    expect(ticks(all(tree([leg({ state: 'open', daysToOpen: 0 })], { today: '2026-12-20' }), '.ui-trn-rail')[0])).toEqual([['Opened', formatWeekdayDate('2026-12-20')], ['Today'], ['Travel', formatWeekdayDate('2027-01-20')]]);
    expect(at({ state: 'open', daysToOpen: 0 }, '2027-01-20')).toBe('--a:49.5fr;--b:1fr');
    expect(at({ date: '2027-10-01', opens: '2026-12-06', daysToOpen: 1 }, '2026-12-05')).toBe('--a:1fr;--b:49.5fr');
    expect(at({ opens: '2027-01-19', daysToOpen: 44 }, '2026-12-06')).toBe('--a:49fr;--b:2fr');
  });
  it('past the middle of the line the point\'s words hang back from it, and at the middle or before they run on from it', () => {
    const rail = (opens) => all(tree([leg({ opens })], { today: '2026-12-06' }), '.ui-trn-rail')[0];
    // 30 of the 45 days: sales that open a fortnight before a ride six weeks out.
    expect([classesOf(rail('2027-01-05')), attr(rail('2027-01-05'), 'style')]).toEqual([['ui-trn-rail', 'ui-trn-rail--late'], '--a:33.5fr;--b:33fr']);
    // 22 of the 44 days.
    const half = all(tree([leg({ opens: '2026-12-28', date: '2027-01-19' })], { today: '2026-12-06' }), '.ui-trn-rail')[0];
    expect([classesOf(half), attr(half, 'style')]).toEqual([['ui-trn-rail'], '--a:50fr;--b:25fr']);
  });
  it('draws no rail for a ride with nothing to book, with no known opening day or no date, or when the day is not given', () => {
    const rails = (over, opts = { today: '2026-12-06' }) => all(tree([leg(over)], opts), '.ui-trn-rail').length;
    expect(rails({ kind: 'walkup', reservedOnly: false, state: 'walkup', opens: null })).toBe(0);
    expect(rails({ booked: true, ref: 'E123', state: 'booked' })).toBe(0);
    // A booked ride keeps its actions in the foot; a ride with neither rail nor actions has no foot.
    expect(kids(all(tree([leg({ booked: true, ref: 'E123', state: 'booked' })], { canBook: true, today: '2026-12-06' }), '.ui-trn-foot')[0])).toEqual(['ui-trn-actions']);
    expect(all(tree([leg({ state: 'past' })], { canBook: true, today: '2026-12-06' }), '.ui-trn-foot')).toHaveLength(0);
    expect(rails({ state: 'past' })).toBe(0);
    expect(rails({ operator: { ...JR, opens: null }, opens: null, state: 'open', daysToOpen: 0 })).toBe(0);
    expect(rails({ date: '', opens: null, state: 'open', daysToOpen: 0 })).toBe(0);
    expect(rails({}, {})).toBe(0);
    // A day that is not a day draws nothing rather than a broken line.
    expect(rails({}, { today: 'soon' })).toBe(0);
    expect(rails({ opens: '2027-01-20', state: 'open', daysToOpen: 0 }, { today: '2027-01-20' })).toBe(0);
  });
  it('the stylesheet places the rail by --a and --b, keeps its words apart, and keeps a card with no rail level with its neighbour', () => {
    // Dot, line before the point, dot, the line after it in two halves (one under each of the last two labels), dot.
    expect(rule('.ui-trn-rail')).toContain('grid-template-columns: 14px var(--a, 1fr) 14px var(--b, 1fr) var(--b, 1fr) 14px;');
    // Without a least width a label that spans a flexible column gives way, and two labels print over each other.
    // 24 px between two labels at least: at 12 "Opened" and "Today" on one line read as one phrase.
    expect(rule('.ui-trn-tick')).toMatch(/grid-column: span 2;.* min-width: max-content;.* padding-right: var\(--sp-6\);.* white-space: nowrap;/);
    // Past the middle the halves are before the point, its words end under it, and the last label keeps the gap.
    expect(rule('.ui-trn-rail--late')).toContain('grid-template-columns: 14px var(--a, 1fr) var(--a, 1fr) 14px var(--b, 1fr) 14px;');
    expect(rule('.ui-trn-rail--late .ui-trn-tick--on')).toMatch(/justify-self: end;.* padding-right: 0;/);
    expect(rule('.ui-trn-rail--late .ui-trn-tick:last-child')).toContain('padding-left: var(--sp-6);');
    // The card is four rows, as before the rail: the rail shares the last with the actions, which stay at its foot.
    expect(rule('.ui-trn-leg')).toContain('grid-row: span 4;');
    expect(rule('.ui-trn-foot')).toMatch(/display: flex; flex-direction: column; justify-content: flex-end;/);
    expect(css).not.toMatch(/\.ui-trn-leg > \.ui-trn-(rail|actions)\)/);
    // The line and the filled point are the terracotta, by token.
    expect(rule('.ui-trn-dot--on')).toContain('background: var(--terracotta)');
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
