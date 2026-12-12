// supabase/functions/_shared/trip-calendar-text.mjs writes a few lines of the app again, because
// nothing in _shared imports from js/. This file imports both sides and proves they agree.
import { describe, it, expect } from 'vitest';
import * as calendar from '../../supabase/functions/_shared/trip-calendar-text.mjs';
import { startMinutes, sortDayActivities } from './day-order.js';
import { plainDashes } from './plain-text.js';
import { isoToUtc } from './trip-extras.js';
import { tripZone } from './trip-status.js';
import { checklistKey, legacyChecklistKey } from './tick-keys.js';

describe('trip-calendar parity with the app', () => {
  it('reads a leading clock time as day-order.js startMinutes does', () => {
    const inputs = ['09:00', '9:00', '09:00-10:00', '09:00 \u2013 10:00', '7:30 pm', '7:30PM', '12:00 am', '12:15 p.m.', '0:05', '23:59', '24:00', '13:00 pm', '0:30 am',
      '10:61', '09:00:30', ' 08:15 onwards', 'after 09:00', 'morning', '9am', '9', '', null, undefined, 930, '19:30 for 2', '1:5', '11:59 a m'];
    for (const input of inputs) expect(calendar.clockMinutes(input), String(input)).toBe(startMinutes(input));
  });

  it('orders the stops of a day as day-order.js sortDayActivities does', () => {
    const stop = (id, start_time, time_slot, sort_order) => ({ id, start_time, time_slot, sort_order });
    const days = [
      [stop('a', '19:30', 'evening', 3), stop('b', '15:00-15:40', 'afternoon', 1), stop('c', '7:30 pm', 'evening', 2), stop('d', 'after lunch', 'afternoon', 0)],
      [stop('a', null, 'morning', 0), stop('b', null, 'evening', 1), stop('c', null, 'afternoon', 2)],
      [stop('a', null, 'evening', 2), stop('b', '09:00', 'morning', 0), stop('c', null, 'morning', 1), stop('d', '08:00', 'morning', 3)],
      [stop('a', '10:00', 'morning', undefined), stop('b', '', 'night', 'x'), stop('c', '10:00', 'morning', 0)],
      // The start of each slot, pinned from both sides: an untimed stop listed first against a timed one.
      [stop('a', null, 'evening', 0), stop('b', '17:30', 'evening', 1)],
      [stop('a', null, 'evening', 0), stop('b', '16:59', 'afternoon', 1)],
      [stop('a', null, 'evening', 0), stop('b', '17:00', 'evening', 1)],
      [stop('a', null, 'afternoon', 0), stop('b', '12:30', 'afternoon', 1)],
      [stop('a', null, 'afternoon', 0), stop('b', '11:59', 'morning', 1)],
      [stop('a', null, 'afternoon', 0), stop('b', '12:00', 'afternoon', 1)],
      [stop('a', null, 'morning', 0), stop('b', '00:00', 'morning', 1), stop('c', null, 'night', 2)],
      [],
    ];
    for (const day of days) expect(calendar.sortStops(day).map((s) => s.id)).toEqual(sortDayActivities(day).map((s) => s.id));
    expect(calendar.sortStops(null)).toEqual(sortDayActivities(null));
  });

  it('cleans dashes, dots and bullets as plain-text.js plainDashes does', () => {
    const inputs = ['Hotel Sosei Sapporo \u2013 MGallery', '21\u201323 Jan', '9 AM \u2014 11 AM', 'Fly to Sapporo \u00b7 Jingisukan', 'SIN\u2013CTS', 'SIN \u2014 TPE \u2014 CTS',
      '\u2022 first\n\u2022 second\n  \u00b7 third', '\u2022', ' \u2022 ', 'ends with a dot \u00b7', 'Paral\u00b7lel', 'a\u00b7b', 'well\u2015known', 'well\u2012known', 'a\u2012b \u2012c', 'one \u2012 two \u2013 three', 'x \u00b7 \u00b7 y',
      'plain text, with commas', '-9\u00b0C to -3\u00b0C', '\u30fb katakana dot', 'a - b', '', null, undefined, 42];
    for (const input of inputs) expect(calendar.plainDashes(input), String(input)).toBe(plainDashes(input));
  });

  it('reads a calendar date as trip-extras.js isoToUtc does', () => {
    const inputs = ['2027-01-13', '2027-02-28', '2027-02-29', '2028-02-29', '2027-02-30', '2027-13-01', '2027-00-10', '2027-01-00', '2027-1-3', '2027-01-13T09:00', ' 2027-01-13',
      '13 Jan 2027', '0000-01-01', '9999-12-31', '', null, undefined, 20270113, {}];
    for (const input of inputs) expect(calendar.isoToUtc(input), String(input)).toBe(isoToUtc(input));
  });

  it('picks the zone of a trip in the order trip-status.js tripZone does, with null for its device step', () => {
    const DEVICE = 'Device/Fallback';
    const trips = [
      { timezone: 'Asia/Tokyo', wizard_state: { destination: { timezone: 'Asia/Singapore' } } },
      { timezone: null, wizard_state: { destination: { timezone: 'Asia/Singapore' } } },
      { timezone: 'Not/AZone', wizard_state: { destination: { timezone: 'Europe/Helsinki' } } },
      { timezone: '', wizard_state: { multiCity: true, destination: { timezone: 'Asia/Tokyo' }, destinations: [{ timezone: 'America/New_York' }, { timezone: 'Asia/Tokyo' }] } },
      { timezone: null, wizard_state: { multiCity: true, destination: { timezone: 'Asia/Tokyo' }, destinations: [] } },
      { timezone: null, wizard_state: { multiCity: false, destinations: [{ timezone: 'Asia/Tokyo' }] } },
      { timezone: 'x', wizard_state: { destination: { timezone: 'anything typed' } } },
      { timezone: 42, wizard_state: null },
      {}, null, undefined,
    ];
    for (const trip of trips) {
      const app = tripZone(trip, DEVICE);
      expect(calendar.tripZoneOf(trip), JSON.stringify(trip)).toBe(app === DEVICE ? null : app);
    }
  });

  it('keys a checklist tick as tick-keys.js does, under the new key and the legacy one', () => {
    const cases = [
      ['Food', { label: 'Crab dinner', by: '2026-12-20' }], ['Food', { label: 'Crab dinner' }], ['Tickets', { label: 'Crab dinner', by: '2026-12-20' }],
      ['', { label: '\u96ea\u307e\u3064\u308a', by: '2027-02-04' }], [null, { label: 'Caf\u00e9 \ud83c\udf63 table', by: null }], [undefined, {}], ['Group | with | bars', { label: 'A|B' }], ['G', null], ['G', undefined],
    ];
    for (const [group, item] of cases) {
      expect(calendar.checklistKey(group, item), JSON.stringify([group, item])).toBe(checklistKey(group, item));
      expect(calendar.legacyChecklistKey(item), JSON.stringify(item)).toBe(legacyChecklistKey(item));
    }
  });
});
