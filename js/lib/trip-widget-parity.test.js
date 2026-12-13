// supabase/functions/_shared/trip-widget*.mjs write a few rules of the app again for the Dashboard
// card of the glasses, because nothing in _shared imports from js/. This file imports both sides
// and proves they agree, on the invented trip of the hud test kit.
import { describe, it, expect } from 'vitest';
import { countedItems, dayFacts, prepFacts } from '../../supabase/functions/_shared/trip-widget-facts.mjs';
import { WIDGET_GRIDS } from '../../supabase/functions/_shared/trip-widget-art.mjs';
import { WIDGET_WORDS, dateLine, hasGlyph, shortDate, startWords, wallIn, widgetText } from '../../supabase/functions/_shared/trip-widget-text.mjs';
import { widgetAnswer, widgetNotLinked } from '../../supabase/functions/_shared/trip-widget.mjs';
import { BRAND_GRIDS } from '../../g2/src/art-brand.js';
import { buildHud } from './hud-model.js';
import { HUD_WORDS, clean, dateLine as hudDateLine, shortDate as hudShortDate } from './hud-rows.js';
import { defaultHasGlyph, hudSafe } from './hud-text.js';
import { TOKYO, sampleTrip, tokyo } from './hud-test-kit.js';
import { readiness, reservationItems } from './readiness.js';
import { checklistKey } from './tick-keys.js';
import { statusText, tripStatus } from './trip-status.js';

const DAYS = ['2027-03-10', '2027-03-11', '2027-03-12', '2027-03-14'];
const TIMES = ['00:30', '08:30', '09:00', '09:01', '10:29', '10:30', '12:00', '12:31', '16:59', '17:00', '18:59', '19:01', '23:59'];
const moments = DAYS.flatMap((date) => TIMES.map((time) => ({ date, time, now: tokyo(date, time) })));
const isStop = (row) => row.kind === 'stop' || row.kind === 'train';

describe('trip-widget parity with the app', () => {
  it('counts the day of a live trip as trip-status.js does', () => {
    for (const { date, time, now } of moments) {
      const trip = sampleTrip();
      const wall = wallIn(now, TOKYO);
      const live = tripStatus(trip, trip.itinerary_days, now, TOKYO).live;
      expect(dayFacts(trip, wall.date, wall.minutes), `${date} ${time}`).toMatchObject({ dayNumber: live.dayNumber, dayCount: live.dayCount, daysLeft: live.daysLeft });
    }
  });

  it('holds the same stops as still ahead, and the same next one, as the glasses screens do', () => {
    for (const { date, time, now } of moments) {
      const trip = sampleTrip();
      const hud = buildHud({ feed: { linked: true, refs: false, trip }, now, deviceZone: TOKYO });
      const wall = wallIn(now, TOKYO);
      const facts = dayFacts(trip, wall.date, wall.minutes);
      const ahead = hud.rows.filter((row) => isStop(row) && !row.passed);
      expect(hud.nowMinutes, `${date} ${time}`).toBe(wall.minutes);
      expect(facts.stops.map((stop) => stop.minutes), `${date} ${time}`).toEqual(ahead.map((row) => row.minutes));
      expect(facts.stops.filter((stop, i) => ahead[i].kind === 'stop').map((stop) => stop.title)).toEqual(ahead.filter((row) => row.kind === 'stop').map((row) => row.title));
      const next = hud.rows.find((row) => isStop(row) && row.minutes !== null && row.minutes >= hud.nowMinutes) ?? null;
      expect(facts.next?.minutes ?? null, `${date} ${time}`).toBe(next?.minutes ?? null);
    }
  });

  it('counts the same things to book as readiness.js does', () => {
    const lists = [
      sampleTrip().extras.bookingChecklist,
      [{ group: 'Food', items: [{ label: 'B', by: '2027-03-01' }, { label: 'A' }, { label: 'C', by: '2027-02-01' }] }, { group: 'MUST book', items: [{ label: 'D' }, { label: 'E', by: 'soon' }, { label: 'F', by: '2027-01-01' }] }],
      [{ group: 'One', items: [{ label: 'A' }] }, { group: null, items: [{ label: 'B', by: '2027-03-01' }, null, 'x'] }, { items: 'x' }, null],
      [], null,
    ];
    for (const list of lists) {
      expect(countedItems(list).map(({ group, item }) => [group, item.label])).toEqual(reservationItems(list).map(({ group, item }) => [group, item.label]));
    }
  });

  it('says how many are left as the readiness card does, with ticks of every kind', () => {
    const base = sampleTrip();
    const [first, second] = base.extras.bookingChecklist[0].items;
    const stores = [
      {}, { checklist: {} }, { checklist: { 'ticked-already': true } }, { checklist: { [checklistKey('Must book', first)]: true, 'ticked-already': true } },
      { checklist: { [checklistKey('Must book', first)]: false, 'aso-crater-shuttle': true } }, { checklist: { 'kumamon-square-show': true, 'ticked-already': true, 'aso-crater-shuttle': true } },
      { quick: { reservations: true }, checklist: {} },
    ];
    for (const ticks of stores) {
      const trip = sampleTrip({ extras: { ...base.extras, prep: { ticks } } });
      const ready = readiness({ phase: 'upcoming', status: trip.status, extras: trip.extras, ticks, now: tokyo('2027-02-01', '09:00'), deviceZone: TOKYO, days: trip.itinerary_days, startDate: trip.start_date });
      const area = ready.items.find((item) => item.area === 'reservations');
      const { toBook } = prepFacts(trip, '2027-02-01');
      expect(area.status, JSON.stringify(ticks)).toBe(toBook.open ? `${toBook.open} to book` : 'All booked');
      expect(toBook.total).toBe(3);
    }
    expect(second.label).toBe('Kumamon square show');
  });

  it('says how far the start is as trip-status.js statusText does', () => {
    for (let daysToGo = -2; daysToGo <= 400; daysToGo += 1) expect(startWords(daysToGo), String(daysToGo)).toBe(statusText({ phase: 'upcoming', daysToGo }));
  });

  it('writes a date as hud-rows.js does', () => {
    for (const value of ['2027-01-13', '2026-12-13', '2027-02-28', '2028-02-29', '2027-02-30', '2027-01-13T09:00:00Z', '13 Jan', '', null, undefined, 20270113]) {
      expect(dateLine(value), String(value)).toBe(hudDateLine(value));
      expect(shortDate(value), String(value)).toBe(hudShortDate(value));
    }
  });

  it('knows the same glyphs as hud-text.js', () => {
    for (let cp = 0; cp < 0x30000; cp += 1) if (hasGlyph(cp) !== defaultHasGlyph(cp)) throw new Error(`glyph ${cp.toString(16)} differs`);
    expect(hasGlyph(0x41)).toBe(defaultHasGlyph(0x41));
  });

  it('cleans one line of stored text as the glasses screens do', () => {
    const inputs = ['Old Brewery Museum', '  spaced   out \n twice ', 'Hotel Sosei \u2013 Annex', '21\u201323 Jan', 'Lake \u00b7 Town', 'AAA \u2192 BBB', 'Wait\u2026 here',
      'Caf\u00e9 \u00c5lesund', 'Cafe\u0301', '\u672d\u5e4c\u96ea\u307e\u3064\u308a', 'Seoul \uc11c\uc6b8', 'Ski \ud83c\udfbf day', 'a\u0007b', '-9\u00b0C to -3\u00b0C', 'SIN\u2013CTS', '', 42];
    for (const input of inputs) expect(widgetText(input), String(input)).toBe(hudSafe(clean(input)).replace(/\s+/g, ' ').trim());
  });

  it('uses the words of the glasses screens for the same things', () => {
    const same = ['glasses', 'notLinked', 'step1', 'step1Value', 'step2', 'step2Value', 'trip', 'noneUpcoming', 'tomorrow', 'next', 'checkIn', 'ended', 'of'];
    for (const key of same) expect(WIDGET_WORDS[key], key).toBe(HUD_WORDS[key]);
    expect(WIDGET_WORDS.toBook).toBe(HUD_WORDS.toBook);
  });

  it('shows the fixed screens with the rows the glasses show', () => {
    const now = tokyo('2027-03-11', '09:00');
    const rowsOf = (card) => [[card.k1, card.v1], [card.k2, card.v2], [card.k3, card.v3]].filter(([label]) => label !== ' ');
    const hudRows = (hud) => hud.fixed.map((row) => [row.label, row.value]);
    expect(rowsOf(widgetNotLinked({ nowMs: now, zone: TOKYO }))).toEqual(hudRows(buildHud({ feed: { linked: false }, now, deviceZone: TOKYO })));
    expect(rowsOf(widgetAnswer([], { nowMs: now, zone: TOKYO }))).toEqual(hudRows(buildHud({ feed: { linked: true, trip: null }, now, deviceZone: TOKYO })));
  });

  it('writes the day line of a live trip with the day and the date the glasses show', () => {
    const trip = sampleTrip({ id: '11111111-1111-4111-8111-111111111111' });
    for (const { date, time, now } of moments) {
      const hud = buildHud({ feed: { linked: true, refs: false, trip }, now, deviceZone: TOKYO });
      const card = widgetAnswer([trip], { nowMs: now, zone: TOKYO });
      expect(card.state, `${date} ${time}`).toBe('live');
      expect(card.title).toBe(hud.trip.title);
      expect(`Day ${card.v1}`, `${date} ${time}`).toBe(`${hud.trip.dayLine}   ${hud.trip.dateLine}`);
    }
  });

  it('draws the same pictures as the plugin, name by name', () => {
    const shared = Object.keys(WIDGET_GRIDS).filter((name) => Object.hasOwn(BRAND_GRIDS, name));
    expect(shared).toEqual(Object.keys(WIDGET_GRIDS));
    for (const name of shared) expect([...WIDGET_GRIDS[name]], name).toEqual([...BRAND_GRIDS[name]]);
  });
});
