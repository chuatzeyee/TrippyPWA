import { describe, it, expect } from 'vitest';
import {
  dayListText, offerDays, offerHtml, loadingHtml, previewHtml, errorHtml, reminderHtml,
  readPending, writePending, localKeysFor, MAX_REPLAN_DAYS, mountReplanOffers, BOOKING_SAVED_EVENT,
} from './replan-preview.js';

const GLYPHS = /[–—·•]/;

const memoryStorage = () => {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
};

describe('dayListText', () => {
  it('names one, two and many days', () => {
    expect(dayListText([3])).toBe('day 3');
    expect(dayListText([1, 2])).toBe('days 1 and 2');
    expect(dayListText([1, 2, 4])).toBe('days 1, 2 and 4');
  });
});

describe('offerDays', () => {
  it('drops past days, keeps the earliest four and counts the rest', () => {
    expect(offerDays([1, 2, 3], '2026-12-01', '2026-12-02')).toEqual({ days: [2, 3], more: 0 });
    expect(offerDays([7, 2, 3, 4, 5, 6], '2026-12-01', '2026-12-01')).toEqual({ days: [2, 3, 4, 5], more: 2 });
    expect(MAX_REPLAN_DAYS).toBe(4);
  });
  it('keeps every day when the trip has no start date', () => {
    expect(offerDays([1, 2], null, '2026-12-02')).toEqual({ days: [1, 2], more: 0 });
  });
  it('returns nothing for nothing', () => {
    expect(offerDays([], '2026-12-01', '2026-12-02')).toEqual({ days: [], more: 0 });
  });
});

describe('offerHtml', () => {
  it('asks about the days with Preview and Not now', () => {
    const html = offerHtml({ days: [1, 2], more: 0 });
    expect(html).toContain('Update days 1 and 2 for your booking?');
    expect(html).toContain('data-replan-preview');
    expect(html).toContain('Not now');
    expect(html).not.toMatch(GLYPHS);
  });
  it('says when more days were left out', () => {
    expect(offerHtml({ days: [1, 2, 3, 4], more: 2 })).toContain('2 more days');
    expect(offerHtml({ days: [1, 2, 3, 4], more: 1 })).toContain('1 more day ');
  });
});

describe('loadingHtml', () => {
  it('says what it is planning and that it can take a minute', () => {
    const html = loadingHtml([1, 2]);
    expect(html).toContain('Planning days 1 and 2');
    expect(html).toContain('up to a minute');
  });
});

describe('previewHtml', () => {
  const trip = { itinerary_days: [
    { id: 'd1', day_number: 1, activities: [
      { id: 'a1', venue_name: 'Museum', start_time: '09:00' },
      { id: 'a2', venue_name: 'Old <Cafe>', start_time: '16:00' },
      { id: 'a3', venue_name: 'Park', start_time: '13:00' },
    ] },
  ] };
  const proposal = [{ day_number: 1, title: 'Arrival', activities: [
    { venue_name: 'Museum', start_time: '09:00' },
    { venue_name: 'Park', start_time: '15:00', clash: true, clashReason: 'Overlaps <dinner> at 19:30' },
    { venue_name: 'Hotel', start_time: '18:00' },
  ] }];

  const rowOf = (html, name) => html.split('<li ').find((li) => li.includes(name));

  it('draws each day in place: every stop once in time order, with Removed, Added and what a moved stop was', () => {
    const html = previewHtml(trip, proposal);
    expect(html.match(/<section class="dp-day">/g)).toHaveLength(1);
    expect(html).toContain('<span class="dp-num"><span class="dp-sr">Day</span> 1</span>');
    expect(html).toContain('<span class="dp-name">Arrival</span>');
    expect([...html.matchAll(/class="td-activity-title">(?:<del>)?([^<]+)/g)].map((m) => m[1])).toEqual(['Museum', 'Park', 'Old &lt;Cafe&gt;', 'Hotel']);
    expect(rowOf(html, 'Museum')).not.toContain('dp-mark');
    expect(rowOf(html, 'Park')).toContain('<span class="dp-mark">Was 1:00 PM</span>');
    expect(rowOf(html, 'Park')).toContain('3:00<span class="td-activity-meridiem">PM</span>');
    expect(rowOf(html, 'Cafe')).toContain('<del>Old &lt;Cafe&gt;</del></span> <span class="dp-marks"><span class="dp-mark">Removed</span>');
    expect(rowOf(html, 'Hotel')).toContain('<span class="dp-mark dp-mark--added">Added</span>');
    for (const group of ['Moved', 'Kept', 'rp-group']) expect(html).not.toContain(group);
    expect(html).not.toMatch(GLYPHS);
  });

  it('names a clash under its stop and counts the clashes at the head of the day', () => {
    const html = previewHtml(trip, proposal);
    expect(rowOf(html, 'Park')).toContain('dp-stop--noted');
    // The reason comes from the server with a 24 hour time: it is written the way the traveller chose.
    expect(rowOf(html, 'Park')).toContain('<span class="dp-note">Overlaps &lt;dinner&gt; at 7:30 PM</span>');
    expect(html).toContain('<span class="dp-mark dp-head-mark">1 clash</span>');
    const twice = [{ ...proposal[0], activities: proposal[0].activities.map((a) => ({ ...a, clash: true })) }];
    expect(previewHtml(trip, twice)).toContain('<span class="dp-mark dp-head-mark">3 clashes</span>');
  });

  it('counts the changes of every day on the button that applies them, beside Cancel', () => {
    const html = previewHtml(trip, proposal);
    expect(html).toMatch(/data-replan-cancel>Cancel<\/button><button [^>]*data-replan-confirm>Apply 3 changes<\/button>/);
    const one = [{ day_number: 1, activities: trip.itinerary_days[0].activities.slice(0, 2) }];
    expect(previewHtml(trip, one)).toMatch(/data-replan-confirm>Apply 1 change</);
    const twoDays = { itinerary_days: [...trip.itinerary_days, { id: 'd2', day_number: 2, date: '2027-03-02', title: 'Temples', activities: [{ id: 'b1', venue_name: 'Shrine', start_time: '10:00' }] }] };
    const both = previewHtml(twoDays, [...proposal, { day_number: 2, activities: [] }]);
    expect(both.match(/<section class="dp-day">/g)).toHaveLength(2);
    expect(both).toContain('<span class="dp-name">Temples</span>');
    expect(both).toMatch(/data-replan-confirm>Apply 4 changes</);
  });

  it('says when a day does not change, and still shows it', () => {
    const same = [{ day_number: 1, activities: trip.itinerary_days[0].activities }];
    const html = previewHtml(trip, same);
    expect(html).toContain('<span class="dp-mark dp-head-mark">No changes</span>');
    expect(html.match(/<li class="td-activity dp-stop">/g)).toHaveLength(3);
    expect(html).toMatch(/data-replan-confirm>Confirm</);
  });
});

describe('errorHtml', () => {
  it('uses plain sentences, says the plan is unchanged, and offers Try again when it can help', () => {
    for (const code of ['failed', 'limit']) {
      const html = errorHtml(code);
      expect(html).toContain('Your plan is unchanged');
      expect(html).toContain('data-replan-retry');
      expect(html).not.toMatch(GLYPHS);
    }
    expect(errorHtml('past')).not.toContain('data-replan-retry');
    expect(errorHtml('forbidden')).toContain('owner or an editor');
    expect(errorHtml('weird')).toContain('Your plan is unchanged');
  });
});

describe('reminderHtml', () => {
  it('says the plan was not updated, with Update and Dismiss for the day', () => {
    const html = reminderHtml(3);
    expect(html).toContain('Plan not updated for your booking');
    expect(html).toContain('data-replan-update');
    expect(html).toContain('data-replan-dismiss="3"');
  });
});

describe('pending days', () => {
  it('remembers days per trip, sorted and unique', () => {
    const s = memoryStorage();
    writePending('t1', [3, 1, 3], s);
    expect(readPending('t1', s)).toEqual([1, 3]);
    expect(readPending('t2', s)).toEqual([]);
    writePending('t1', [], s);
    expect(readPending('t1', s)).toEqual([]);
  });
  it('ignores bad stored values and a missing storage', () => {
    const s = memoryStorage();
    s.setItem('trippy:replan-pending:t1', '{bad');
    expect(readPending('t1', s)).toEqual([]);
    s.setItem('trippy:replan-pending:t1', '["x", 2, -1]');
    expect(readPending('t1', s)).toEqual([2]);
    expect(readPending('t1', null)).toEqual([]);
    expect(() => writePending('t1', [1], null)).not.toThrow();
  });
});

describe('localKeysFor', () => {
  it('marks the old stops and the day inserts of the replaced days', () => {
    const trip = { itinerary_days: [
      { id: 'd1', day_number: 1, activities: [{ id: 'a1' }] },
      { id: 'd2', day_number: 2, activities: [{ id: 'a2' }, { id: 'a3' }] },
    ] };
    expect(localKeysFor(trip, [2])).toEqual(['day:d2', 'a2', 'a3']);
    expect(localKeysFor(null, [2])).toEqual([]);
  });
});

describe('mountReplanOffers', () => {
  const booked = (checkIn, checkOut) => ({ start_date: '2026-12-10', extras: { accommodation: [{ booked: true, name: 'Hotel A', checkIn, checkOut }] }, itinerary_days: [] });
  const setup = () => {
    const win = new EventTarget();
    globalThis.window = win;
    const inserted = [];
    const wrap = { insertAdjacentHTML: (pos, html) => inserted.push(html) };
    const root = Object.assign(new EventTarget(), {
      querySelector: (sel) => (sel === '.td-wrap' ? wrap : null),
      querySelectorAll: () => [],
    });
    const trip = { id: 't1', start_date: '2026-12-10', itinerary_days: [] };
    return { win, root, inserted, trip };
  };
  const saved = (detail) => new CustomEvent(BOOKING_SAVED_EVENT, { detail });

  it('offers the changed days for the open trip, and stops after cleanup', () => {
    const { win, root, inserted, trip } = setup();
    const stop = mountReplanOffers({ getTrip: () => trip, canEdit: true, refresh: async () => {}, restartPhotos: () => {}, root, now: () => new Date(2026, 11, 2), storage: null });
    win.dispatchEvent(saved({ tripId: 't1', before: booked(), after: booked('2026-12-10', '2026-12-11') }));
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toContain('Update days 1 and 2 for your booking?');
    win.dispatchEvent(saved({ tripId: 'other', before: booked(), after: booked('2026-12-10', '2026-12-11') }));
    expect(inserted).toHaveLength(1);
    stop();
    win.dispatchEvent(saved({ tripId: 't1', before: booked(), after: booked('2026-12-12', '2026-12-13') }));
    expect(inserted).toHaveLength(1);
  });

  it('offers nothing when no day changes, for a viewer, or after the signal aborts', () => {
    const { win, root, inserted, trip } = setup();
    const ctrl = new AbortController();
    const stopA = mountReplanOffers({ getTrip: () => trip, canEdit: () => false, root, now: () => new Date(2026, 11, 2), storage: null });
    win.dispatchEvent(saved({ tripId: 't1', before: booked(), after: booked('2026-12-10', '2026-12-11') }));
    stopA();
    mountReplanOffers({ getTrip: () => trip, canEdit: true, root, signal: ctrl.signal, now: () => new Date(2026, 11, 2), storage: null });
    win.dispatchEvent(saved({ tripId: 't1', before: booked(), after: booked() }));
    ctrl.abort();
    win.dispatchEvent(saved({ tripId: 't1', before: booked(), after: booked('2026-12-10', '2026-12-11') }));
    expect(inserted).toHaveLength(0);
  });
});
