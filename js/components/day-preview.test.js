import { describe, it, expect, afterEach } from 'vitest';
import { dayBlockHtml, tripMoney } from './day-preview.js';
import { dayRows } from '../lib/day-diff.js';
import { formatWeekdayDate, setDisplayPrefs } from '../lib/locale.js';

const GLYPHS = /[–—·•…]/;
const HKD = { code: 'HKD', symbol: '$' };
const stop = (title, time, cost = 0, extra = {}) => ({ title, venue_name: title, start_time: time, cost_amount: cost, cost_currency: 'HKD', ...extra });
const day = { day_number: 2, date: '2027-02-28', title: 'Peak Views & Heritage Walks' };
const current = [stop('Dim Sum', '08:30', 160), stop('Tai Kwun', '13:30'), stop('M+ <Museum>', '15:00', 240), stop('Coffee Break', '16:00', 90), stop('Dinner', '18:00', 150)];
const proposed = [stop('Dim Sum', '08:30', 160), stop('Tai Kwun', '14:00'), stop('M+ <Museum>', '15:00', 120), stop('LockCha Tea', '16:00', 180), stop('Dinner', '19:00', 200)];
const block = (opts) => dayBlockHtml({ day, rows: dayRows(current, proposed) }, { money: HKD, ...opts });
const rowOf = (html, title) => html.split('<li ').find((li) => li.includes(title));

afterEach(() => setDisplayPrefs({ timeFormat: '12h' }));

describe('tripMoney', () => {
  it('reads the code and symbol the trip page shows costs in', () => {
    expect(tripMoney({ budget_currency: 'eur', budget_currency_symbol: '€' })).toEqual({ code: 'EUR', symbol: '€' });
    expect(tripMoney({ budget_currency: 'SGD', wizard_state: { destination: { currencyCode: 'HKD', currencySymbol: 'HK$' } } })).toEqual({ code: 'HKD', symbol: 'HK$' });
    expect(tripMoney(null)).toEqual({ code: 'USD', symbol: '$' });
  });
});

describe('dayBlockHtml', () => {
  it('heads the day as the day list writes it: number, date, title', () => {
    const html = block();
    expect(html).toMatch(/^<section class="dp-day">/);
    expect(html).toContain(`<h3 class="dp-head"><span class="dp-num"><span class="dp-sr">Day</span> 2</span> <span class="dp-date">${formatWeekdayDate('2027-02-28')}</span> <span class="dp-name">Peak Views &amp; Heritage Walks</span></h3>`);
    expect(dayBlockHtml({ day: { day_number: 3 }, rows: [] }, { money: HKD })).toContain('<h3 class="dp-head"><span class="dp-num"><span class="dp-sr">Day</span> 3</span></h3>');
    expect(block({ mark: '2 clashes' })).toContain('<span class="dp-mark dp-head-mark">2 clashes</span></h3>');
  });

  it('draws every stop once on the timeline row classes, in time order', () => {
    const html = block();
    expect(html.match(/<li class="td-activity dp-stop/g)).toHaveLength(6);
    expect(html.match(/<span class="td-activity-dot"><\/span>/g)).toHaveLength(6);
    // The cells are parted by a space, so the row reads as words wherever its text is taken whole.
    expect(html.replace(/<[^>]+>/g, '')).toContain('4:00PM  Coffee Break Removed');
    expect([...html.matchAll(/class="td-activity-title">(?:<del>)?([^<]+)/g)].map((m) => m[1]))
      .toEqual(['Dim Sum', 'Tai Kwun', 'M+ &lt;Museum&gt;', 'Coffee Break', 'LockCha Tea', 'Dinner']);
  });

  it('leaves an unchanged stop quiet: time, dot, title and its cost', () => {
    expect(rowOf(block(), 'Dim Sum')).toBe('class="td-activity dp-stop"><span class="td-activity-time">8:30<span class="td-activity-meridiem">AM</span></span>'
      + ' <span class="td-activity-dot"></span> <span class="td-activity-title">Dim Sum</span>'
      + ' <span class="dp-marks"><span class="td-cost-badge">$160</span></span></li>');
  });

  it('strikes a removed stop and says Removed in words, with no cost', () => {
    expect(rowOf(block(), 'Coffee Break')).toBe('class="td-activity dp-stop dp-stop--removed"><span class="td-activity-time">4:00<span class="td-activity-meridiem">PM</span></span>'
      + ' <span class="td-activity-dot"></span> <span class="td-activity-title"><del>Coffee Break</del></span>'
      + ' <span class="dp-marks"><span class="dp-mark">Removed</span></span></li>');
  });

  it('puts an added stop in its slot and says Added in words, with its cost', () => {
    expect(rowOf(block(), 'LockCha Tea')).toContain('class="td-activity dp-stop dp-stop--added">');
    expect(rowOf(block(), 'LockCha Tea')).toContain('<span class="td-activity-title">LockCha Tea</span> <span class="dp-marks"><span class="dp-mark dp-mark--added">Added</span> <span class="td-cost-badge">$180</span></span>');
  });

  it('shows a moved stop once at its new time, with the old time as a fact', () => {
    const row = rowOf(block(), 'Tai Kwun');
    expect(row).toContain('class="td-activity dp-stop dp-stop--changed"><span class="td-activity-time">2:00<span class="td-activity-meridiem">PM</span></span>');
    expect(row).toContain('<span class="dp-marks"><span class="dp-mark">Was 1:30 PM</span></span>');
    expect(block().match(/Tai Kwun/g)).toHaveLength(1);
  });

  it('shows another cost as the new cost and what it was, and both when the time moves too', () => {
    expect(rowOf(block(), 'Museum')).toContain('<span class="dp-marks"><span class="dp-mark">Was $240</span> <span class="td-cost-badge">$120</span></span>');
    expect(rowOf(block(), 'Dinner')).toContain('<span class="dp-marks"><span class="dp-mark">Was 6:00 PM, $150</span> <span class="td-cost-badge">$200</span></span>');
    const free = dayBlockHtml({ day, rows: dayRows([stop('Pier', '17:00', 10)], [stop('Pier', '17:00', 0)]) }, { money: HKD });
    expect(free).toContain('<span class="dp-mark">Was $10</span> <span class="td-cost-badge">Free</span>');
  });

  it('writes clock times the way the traveller chose, and a cost in another currency with its code', () => {
    setDisplayPrefs({ timeFormat: '24h' });
    const html = block();
    expect(rowOf(html, 'Tai Kwun')).toContain('<span class="td-activity-time">14:00</span>');
    expect(html).toContain('Was 13:30');
    const yen = dayBlockHtml({ day, rows: dayRows([], [stop('Sushi', '12:00:00', 1500, { cost_currency: 'JPY' })]) }, { money: HKD });
    expect(yen).toContain('<span class="td-activity-time">12:00</span>');
    expect(yen).toContain('<span class="td-cost-badge">JPY 1,500</span>');
  });

  it('takes a note under a stop and one more mark from the caller, ahead of the change so the cost stays beside it', () => {
    const html = block({ noteOf: (a) => (a.title === 'Dinner' ? 'Overlaps <Tour> at 19:30' : ''), markOf: (row) => (row.state === 'added' ? '<span class="dp-mark">Not saved</span>' : '') });
    expect(rowOf(html, 'Dinner')).toContain('class="td-activity dp-stop dp-stop--changed dp-stop--noted">');
    expect(rowOf(html, 'Dinner')).toContain('<span class="td-activity-title">Dinner<span class="dp-note">Overlaps &lt;Tour&gt; at 19:30</span></span>');
    expect(rowOf(html, 'LockCha Tea')).toContain('<span class="dp-mark">Not saved</span> <span class="dp-mark dp-mark--added">Added</span> <span class="td-cost-badge">$180</span>');
  });

  it('falls back to the venue for a stop with no title, and keeps the copy free of dashes, dots and bullets', () => {
    expect(dayBlockHtml({ day, rows: dayRows([], [{ venue_name: 'Park', start_time: '' }]) }, { money: HKD })).toContain('<span class="td-activity-time"></span> <span class="td-activity-dot"></span> <span class="td-activity-title">Park</span>');
    expect(block()).not.toMatch(GLYPHS);
  });
});
