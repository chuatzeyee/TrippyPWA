// trip-reservations.js: the Prep tab's booking list in view mode.
import { describe, it, expect } from 'vitest';
import { dayLabel, reservationsHtml, isTransportItem, reservationGroups, reservationEntry } from './trip-reservations.js';
import { checklistKey } from '../lib/tick-keys.js';
import { parseHtml, all, attr, textOf } from '../views/fixtures/checks/html-tree.js';
import { markupRules } from '../views/fixtures/checks/markup-rules.js';

const tree = (html) => {
  const { root, errors } = parseHtml(html);
  expect(errors).toEqual([]);
  expect(markupRules(root)).toEqual([]);
  return root;
};
const GROUPS = [
  { group: 'Must book ahead', items: [
    { label: 'Ateneum tickets', day: 1, note: 'Book a week ahead.', url: 'https://ateneum.fi' },
    { label: 'Sauna', day: 3, url: 'javascript:alert(1)' },
  ] },
  { group: 'Good to book', items: [{ label: '<img src=x onerror=1>' }] },
  { group: 'Empty', items: [] },
];

describe('dayLabel', () => {
  it('names the day and its date from the trip start', () => {
    // The date is in the reader's locale (en-US here): only its parts are checked.
    expect(dayLabel(1, '2026-11-26')).toMatch(/^Day 1, Thu (26 Nov|Nov 26)$/);
    expect(dayLabel(7, '2026-11-26')).toMatch(/^Day 7, Wed (2 Dec|Dec 2)$/);
  });
  it('falls back to the day alone, and to nothing for a bad day', () => {
    expect(dayLabel(2, '')).toBe('Day 2');
    expect(dayLabel(0, '2026-11-26')).toBe('');
    expect(dayLabel('x', '2026-11-26')).toBe('');
  });
});

describe('reservationsHtml', () => {
  it('draws nothing without items', () => {
    expect(reservationsHtml(undefined)).toBe('');
    expect(reservationsHtml([{ group: 'A', items: [] }])).toBe('');
  });
  it('keeps the groups with items, one box per item, keyed as the classic list keys them', () => {
    const root = tree(reservationsHtml(GROUPS, { startDate: '2026-11-26' }));
    expect(all(root, '.ui-res-group')).toHaveLength(2);
    const boxes = all(root, 'input[data-check-key]');
    expect(boxes.map((b) => attr(b, 'data-check-key'))).toEqual([
      checklistKey('Must book ahead', GROUPS[0].items[0]), checklistKey('Must book ahead', GROUPS[0].items[1]), checklistKey('Good to book', GROUPS[1].items[0]),
    ]);
    expect(attr(all(root, '[data-section]')[0], 'data-section')).toBe('checklist');
  });
  it('marks stored ticks done and leaves the rest open', () => {
    const key = checklistKey('Must book ahead', GROUPS[0].items[0]);
    const root = tree(reservationsHtml(GROUPS, { stored: { [key]: true } }));
    const items = all(root, '.ui-res-item');
    expect(attr(items[0], 'class')).toContain('is-done');
    expect(attr(all(items[0], 'input')[0], 'checked')).toBe('');
    expect(attr(items[1], 'class')).not.toContain('is-done');
  });
  it('links only safe booking addresses and escapes the text', () => {
    const root = tree(reservationsHtml(GROUPS));
    const links = all(root, 'a.ui-res-book');
    expect(links).toHaveLength(1);
    expect(attr(links[0], 'href')).toBe('https://ateneum.fi/');
    expect(all(root, 'img')).toHaveLength(0);
    expect(textOf(root)).toContain('<img src=x onerror=1>');
  });
});

// The multi-city Helsinki plan's checklist, shortened: the trip starts Wed 17 Jun 2026.
const FINLAND = [
  { group: 'Must Book Ahead', items: [
    { day: 1, label: 'Olo Restaurant reservation', note: 'Reserve 2-3 months in advance for tasting menu.', url: 'https://olo-helsinki.com/' },
    { day: 3, label: 'VR Express Train Helsinki to Tampere', note: 'Book seats 1 month in advance for the best prices.', url: 'https://www.vr.fi/en/' },
    { day: 1, label: 'Löyly Sauna reservation', note: 'Book a 1.5-hour slot for sunset (18:00).' },
    { day: 4, label: 'Finnair Business class Lite flight Tampere to Rovaniemi', note: 'Book 2 months in advance for the best prices.', url: 'https://www.finnair.com/' },
    { day: 3, label: 'Moomin Museum tickets', note: 'Book online 1-2 weeks in advance.', by: '2026-06-15' },
  ] },
  { group: 'Good to Book', items: [
    { day: 2, label: 'Suomenlinna Fortress ferry', note: 'Ferries run every 15-30 min. No need to book ahead.' },
    { day: 4, label: 'Arktikum tickets', note: 'Book online 1 week in advance for the planetarium show.' },
    { day: 4, label: 'Santa Claus Village sleigh ride', note: 'Book the 14:55-15:30 slot.' },
  ] },
];
const START = '2026-06-17';
const TODAY = new Date(2026, 4, 10); // 10 May 2026

describe('isTransportItem', () => {
  it('finds tickets between places in the label', () => {
    for (const label of [
      'Finnair Business class Lite flight Tampere to Rovaniemi', 'VR Express Train Helsinki to Tampere',
      'Flight LIS to RAK', 'AY 531 Helsinki', 'Finnair AY531', 'easyJet U2 8421', 'Night train from Vienna',
      'Ferry Helsinki to Tallinn', 'Coach between Lisbon and Seville', 'Iberia Coach LIS-SVQ', 'Bus Lisbon \u2192 Seville',
      'AY 531 \u2013 Helsinki to Rovaniemi', 'Ryanair FR8421 Dublin to London',
    ]) expect(isTransportItem({ label }), label).toBe(true);
  });
  it('leaves outings, venues and meals alone', () => {
    for (const label of [
      'Suomenlinna Fortress ferry', 'Restaurant Olo reservation', 'Santa Claus Village sleigh ride', 'Moomin Museum tickets',
      'Glacier train ride from Zermatt', 'Harbour cruise Helsinki to Suomenlinna', 'City bus tour', 'Train museum',
      'Löyly Sauna reservation', 'Restaurant C reservation (Tampere)', '', undefined,
      'Monaco GP 2026 grandstand tickets', 'Japan GP 2026 tickets', 'F1 2026 Singapore night race', 'EU 18-25 free Louvre entry',
      'Q2 2027 concert', 'Hop On Hop Off Bus from Central Station',
    ]) expect(isTransportItem({ label }), String(label)).toBe(false);
    expect(isTransportItem(null)).toBe(false);
  });
});

describe('reservationsHtml grouping and dates', () => {
  const titles = (root) => all(root, '.ui-res-group-title').map((h) => textOf(all(h, 'span')[0]));
  const names = (group) => all(group, '.ui-res-name').map(textOf);

  it('puts the counted tickets between places first, keyed by the group they came from', () => {
    const root = tree(reservationsHtml(FINLAND, { startDate: START, today: TODAY }));
    expect(titles(root)).toEqual(['Getting between cities', 'Must book ahead', 'Good to book Optional', 'Good to know']);
    const [travel, must, extra, info] = all(root, '.ui-res-group');
    expect(names(travel)).toEqual(['Finnair Business class Lite flight Tampere to Rovaniemi', 'VR Express Train Helsinki to Tampere']);
    expect(attr(travel, 'class')).not.toContain('ui-res-group--extra');
    expect(all(travel, 'input').map((b) => attr(b, 'data-check-key'))).toEqual([
      checklistKey('Must Book Ahead', FINLAND[0].items[3]), checklistKey('Must Book Ahead', FINLAND[0].items[1]),
    ]);
    expect(all(travel, 'input').every((b) => attr(b, 'data-res-counted') === '')).toBe(true);
    expect(names(must)).not.toContain('VR Express Train Helsinki to Tampere');
    // "No need to book ahead": no booking, so no box and no count, under Good to know.
    expect(names(extra)).not.toContain('Suomenlinna Fortress ferry');
    expect(names(info)).toEqual(['Suomenlinna Fortress ferry']);
    expect(all(info, 'input')).toHaveLength(0);
    expect(all(extra, 'input[data-res-counted]')).toHaveLength(0);
    expect(all(root, 'a.ui-res-book').map(textOf).filter((t) => t.startsWith('Book online'))).toHaveLength(3);
  });
  it('adds no travel group when nothing is travel, and an emptied group goes', () => {
    const plain = tree(reservationsHtml([FINLAND[1]], { startDate: START, today: TODAY }));
    expect(titles(plain)).toEqual(['Good to book']); // the only group: counted, so nothing moves to Good to know
    const onlyTravel = tree(reservationsHtml([{ group: 'Must book', items: [FINLAND[0].items[1]] }], { startDate: START, today: TODAY }));
    expect(titles(onlyTravel)).toEqual(['Getting between cities']);
  });
  it('dates items from their notes and sorts by the date, a real by date alike', () => {
    const root = tree(reservationsHtml(FINLAND, { startDate: START, today: TODAY }));
    const must = all(root, '.ui-res-group')[1];
    // Olo: 17 Jun less 3 months; Moomin: its own by; the sauna names no lead time and goes last.
    expect(names(must)).toEqual(['Olo Restaurant reservation', 'Moomin Museum tickets', 'Löyly Sauna reservation']);
    const due = all(must, '[data-due]');
    expect(due.map(textOf)).toEqual(['Book by 17 Mar, overdue', 'Book by 15 Jun']);
    expect(due.map((d) => attr(d, 'data-due'))).toEqual(['overdue', 'later']);
    const travel = all(root, '.ui-res-group')[0];
    expect(all(travel, '[data-due]').map(textOf)).toEqual(['Book by 20 Apr, overdue', 'Book by 19 May']);
    expect(all(travel, '[data-due]').map((d) => attr(d, 'data-due'))).toEqual(['overdue', 'soon']);
  });
  it('derives nothing without a start date or a lead time', () => {
    const root = tree(reservationsHtml(FINLAND, { today: TODAY }));
    expect(all(root, '[data-due]').map(textOf)).toEqual(['Book by 15 Jun']);
    const extra = all(tree(reservationsHtml(FINLAND, { startDate: START, today: TODAY })), '.ui-res-group--extra')[0];
    expect(all(extra, '[data-due]').map(textOf)).toEqual(['Book by 13 Jun']);
  });
  it('counts what readiness counts: every must item once, the optional ones apart', () => {
    const root = tree(reservationsHtml(FINLAND, { startDate: START, today: TODAY }));
    expect(all(root, 'input[data-res-counted]')).toHaveLength(5);
    expect(all(all(root, '.ui-res-group--extra')[0], 'input[data-check-key]')).toHaveLength(2);
    const keys = all(root, 'input[data-res-counted]').map((b) => attr(b, 'data-check-key')).sort();
    expect(keys).toEqual(FINLAND[0].items.map((it) => checklistKey('Must Book Ahead', it)).sort());
  });
});

// The model both lists draw from: the classic page's renderBookingChecklist (trip-detail.js) and reservationsHtml.
describe('reservationGroups', () => {
  const labels = (g) => g.entries.map((e) => e.it.label);

  it('has nothing for no plan or only empty groups', () => {
    expect(reservationGroups(undefined)).toEqual([]);
    expect(reservationGroups([{ group: 'A', items: [] }, null])).toEqual([]);
  });
  it('orders the groups as shown: travel first, the plan sentence-cased, Good to know last', () => {
    const shown = reservationGroups(FINLAND, { startDate: START });
    expect(shown.map((g) => [g.title, g.counted, g.info])).toEqual([
      ['Getting between cities', true, false], ['Must book ahead', true, false], ['Good to book', false, false], ['Good to know', false, true],
    ]);
  });
  it('sorts each group by book-by date, then by day', () => {
    const [travel, must, extra] = reservationGroups(FINLAND, { startDate: START });
    expect(labels(travel)).toEqual(['Finnair Business class Lite flight Tampere to Rovaniemi', 'VR Express Train Helsinki to Tampere']);
    expect(labels(must)).toEqual(['Olo Restaurant reservation', 'Moomin Museum tickets', 'Löyly Sauna reservation']);
    expect(labels(extra)).toEqual(['Arktikum tickets', 'Santa Claus Village sleigh ride']);
  });
  it('keeps the original group name on every entry, so tick keys do not move with the item', () => {
    const [travel, , , info] = reservationGroups(FINLAND, { startDate: START });
    expect(travel.entries.map((e) => e.group)).toEqual(['Must Book Ahead', 'Must Book Ahead']);
    expect(travel.entries.map((e) => reservationEntry(e).key)).toEqual([
      checklistKey('Must Book Ahead', FINLAND[0].items[3]), checklistKey('Must Book Ahead', FINLAND[0].items[1]),
    ]);
    expect(info.entries).toEqual([{ group: 'Good to Book', it: FINLAND[1].items[0] }]);
  });
  it('does not change the plan it reads', () => {
    const copy = structuredClone(FINLAND);
    reservationGroups(FINLAND, { startDate: START });
    expect(FINLAND).toEqual(copy);
  });
});

describe('reservationEntry', () => {
  const entry = { group: 'Must Book Ahead', it: { day: 1, label: 'Olo \u2014 tasting menu', note: 'Reserve 2\u20133 months in advance.', url: 'javascript:alert(1)' } };

  it('makes dashes plain, dates the item and drops an unsafe address', () => {
    const e = reservationEntry(entry, { startDate: START, today: TODAY });
    expect(e.label).toBe('Olo, tasting menu');
    expect(e.note).toBe('Reserve 2 to 3 months in advance.');
    expect(e.day).toMatch(/^Day 1, Wed (17 Jun|Jun 17)$/);
    expect(e.due).toMatchObject({ label: 'Book by 17 Mar', state: 'overdue' });
    expect(e.url).toBe('');
    expect(e.key).toBe(checklistKey('Must Book Ahead', entry.it));
  });
  it('reads the tick from the stored key, falling back to the old label key', () => {
    const { key } = reservationEntry(entry);
    expect(reservationEntry(entry, { stored: { [key]: true } }).done).toBe(true);
    expect(reservationEntry(entry, { stored: { [key]: false } }).done).toBe(false);
    expect(reservationEntry(entry).done).toBe(false);
  });
});
