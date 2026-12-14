import { describe, it, expect, afterAll } from 'vitest';
import { createHash } from 'node:crypto';
import { buildHud, nextRowIndex, HUD_WORDS } from './hud-model.js';
import { byteLength } from './hud-text.js';
import { zonedMinutes, rowOfToday, todayStops } from './trip-overview-model.js';
import { tripStatus } from './trip-status.js';
import { sampleFeed, sampleFeed2, sampleTrip, tokyo, TOKYO, SINGAPORE } from './hud-test-kit.js';

// The model takes the zone as an argument. The suite runs with the machine in UTC, and one test
// below moves the machine to prove the answer does not follow it.
const MACHINE_ZONE = process.env.TZ;
process.env.TZ = 'UTC';
afterAll(() => {
  if (MACHINE_ZONE === undefined) delete process.env.TZ; else process.env.TZ = MACHINE_ZONE;
});

// The phone is in Japan, on Tokyo time, unless a test says it is still at home.
const hud = (now, over = {}, feed = sampleFeed()) => buildHud({ feed, now, deviceZone: TOKYO, ...over });
const atHome = (now, over = {}, feed = sampleFeed()) => hud(now, { deviceZone: SINGAPORE, ...over }, feed);
const DAY2_NOON = tokyo('2027-03-11', '12:00');
const keys = (model) => model.rows.map((row) => row.key);
const rowOf = (model, key) => model.rows.find((row) => row.key === key);

describe('the fixed screens', () => {
  it('nothing cached and no failure: not linked, with the two steps', () => {
    const model = atHome(DAY2_NOON, {}, null);
    expect(model).toMatchObject({ v: 2, state: 'not-linked', zone: SINGAPORE, clock: '11:00', synced: '', syncFailed: false, refs: false, trip: null, rows: [], nextIndex: -1, list: [] });
    expect(model.fixed).toEqual([
      { key: 'glasses', label: 'Glasses', value: 'Not linked' },
      { key: 'step1', label: 'Step 1', value: 'Trippy, Settings, Calendar, Copy link' },
      { key: 'step2', label: 'Step 2', value: 'Phone, this app, Paste link' },
    ]);
  });

  it('nothing cached and the fetch failed: sync failed, with the time', () => {
    const model = atHome(DAY2_NOON, { syncFailed: true }, null);
    expect(model.state).toBe('sync-failed');
    expect(model.fixed).toEqual([{ key: 'sync', label: 'Sync', value: 'Failed 11:00' }]);
    expect(model.syncFailed).toBe(true);
  });

  it('a revoked link overwrites the trip with not linked', () => {
    expect(hud(DAY2_NOON, {}, { v: 1, linked: false }).state).toBe('not-linked');
    expect(hud(DAY2_NOON, {}, { v: 1, trip: sampleTrip() }).state).toBe('not-linked');
  });

  it('linked with no trip, a past trip or an undated one: no trip', () => {
    expect(hud(DAY2_NOON, {}, sampleFeed({ trip: null }))).toMatchObject({ state: 'no-trip', fixed: [{ key: 'trip', label: 'Trip', value: 'None upcoming' }], trip: null, rows: [] });
    expect(hud(tokyo('2027-03-15', '00:01')).state).toBe('no-trip');
    expect(hud(DAY2_NOON, {}, sampleFeed({}, { start_date: null, end_date: null })).state).toBe('no-trip');
  });

  it('shows when it last synced, on the clock of the phone', () => {
    expect(atHome(DAY2_NOON, { syncedAt: tokyo('2027-03-11', '08:05') }, sampleFeed({ trip: null })).synced).toBe('07:05');
    expect(atHome(DAY2_NOON, { syncedAt: tokyo('2027-03-11', '08:05') }).synced).toBe('07:05');
    expect(hud(DAY2_NOON, { syncedAt: tokyo('2027-03-11', '08:05') }).synced).toBe('08:05');
    expect(hud(DAY2_NOON, { syncedAt: 'never' }).synced).toBe('');
  });

  it('a cached trip stays on screen when the latest fetch failed', () => {
    expect(hud(DAY2_NOON, { syncFailed: true })).toMatchObject({ state: 'ready', syncFailed: true });
  });
});

describe('never throws', () => {
  it.each([
    ['no arguments', undefined],
    ['an invalid now', { feed: sampleFeed(), now: 'soon', deviceZone: SINGAPORE }],
    ['no now', { feed: sampleFeed(), deviceZone: SINGAPORE }],
    ['a feed that is text', { feed: '<html>', now: DAY2_NOON, deviceZone: SINGAPORE }],
    ['a feed that is a list', { feed: [], now: DAY2_NOON, deviceZone: SINGAPORE }],
  ])('%s gives the sync-failed model', (name, given) => {
    const model = buildHud(given);
    expect(model.state).toBe('sync-failed');
    expect(model.fixed[0].label).toBe('Sync');
    expect(model.fixed[0].value).toMatch(/^Failed( \d\d:\d\d)?$/);
    expect(model.rows).toEqual([]);
  });

  it('reads a trip of the wrong shapes as far as it can', () => {
    const odd = sampleTrip({
      wizard_state: 'x', extras: { accommodation: [null, 4, { checkIn: '2027-03-11' }], luggage: 'no', bookingChecklist: [null, { items: [null, {}] }], prep: { ticks: { checklist: [] } } },
      itinerary_days: [null, { day_number: 2, date: '2027-03-11', activities: [null, 'x', { title: 'Only a title' }] }],
    });
    const model = hud(DAY2_NOON, {}, sampleFeed({ trip: odd }));
    expect(model.state).toBe('ready');
    expect(model.rows.map((row) => row.title)).toEqual(['Only a title', 'Check in']);
    expect(model.rows[1].detail).toEqual([]);
    expect(hud(DAY2_NOON, {}, sampleFeed({ trip: 'x' })).state).toBe('no-trip');
    expect(hud(DAY2_NOON, { deviceZone: 'Not/AZone' }).state).toBe('ready');
  });
});

describe('the day of the trip', () => {
  it('turns at midnight in Tokyo, read on a machine in UTC with the phone still on Singapore time', () => {
    expect(new Date(0).getTimezoneOffset()).toBe(0);
    const before = atHome(tokyo('2027-03-10', '23:59'));
    expect(before.trip).toMatchObject({ phase: 'live', dayLine: 'Day 1 of 5', date: '2027-03-10', dateLine: 'Wed 10 Mar', dayTitle: 'Arrive in Fukuoka' });
    expect(before.clock).toBe('22:59');
    const after = atHome(tokyo('2027-03-11', '00:30'));
    expect(after.trip).toMatchObject({ id: 'trip-1', title: 'Kyushu in spring', phase: 'live', dayLine: 'Day 2 of 5', date: '2027-03-11', dateLine: 'Thu 11 Mar', dayTitle: 'South to Kumamoto' });
    // The day is the trip's, the clock is the phone's: still the evening before there, so nothing has passed.
    expect(after).toMatchObject({ zone: SINGAPORE, clock: '23:30', nextIndex: 2 });
    expect(after.rows.every((row) => !row.passed)).toBe(true);
    expect(rowOf(after, 'stop:b1')).toBeTruthy();
    expect(hud(tokyo('2027-03-11', '00:30'))).toMatchObject({ zone: TOKYO, clock: '00:30' });
  });

  it('reads the time of day on the phone, so the stops of the day of leaving home are not an hour early', () => {
    const leaving = [{ day_number: 1, date: '2027-03-10', activities: [
      { id: 't1', sort_order: 0, start_time: '03:45', title: 'Taxi to the airport' },
      { id: 't2', sort_order: 1, start_time: '06:10', title: 'Flight' },
    ] }];
    const feed = sampleFeed({}, { extras: {}, itinerary_days: leaving });
    // 02:50 in Singapore is 03:50 in Tokyo: the 03:45 taxi is still ahead on the phone in the hand.
    const early = atHome(Date.parse('2027-03-10T02:50:00+08:00'), {}, feed);
    expect(early).toMatchObject({ clock: '02:50', nextIndex: 0 });
    expect(early.trip.dayLine).toBe('Day 1 of 5');
    expect(early.rows.map((row) => row.passed)).toEqual([false, false]);
    expect(atHome(Date.parse('2027-03-10T05:10:00+08:00'), {}, feed).rows.map((row) => row.passed)).toEqual([true, false]);
    // 23:30 the evening before at home is already day 1 in Tokyo: nothing has passed.
    const eve = atHome(Date.parse('2027-03-09T23:30:00+08:00'), {}, feed);
    expect(eve.trip.dayLine).toBe('Day 1 of 5');
    expect(eve).toMatchObject({ clock: '23:30', nextIndex: 0 });
    expect(eve.rows.some((row) => row.passed)).toBe(false);
    // A phone a day ahead of the trip's date (Kiritimati is five hours ahead of Tokyo) has passed it all.
    const ahead = buildHud({ feed, now: tokyo('2027-03-10', '21:00'), deviceZone: 'Pacific/Kiritimati' });
    expect(ahead.trip.date).toBe('2027-03-10');
    expect(ahead.rows.every((row) => row.passed)).toBe(true);
  });

  it('gives the same model wherever the machine is', () => {
    const at = tokyo('2027-03-11', '08:30');
    const inUtc = hud(at, { syncedAt: at - 60000 });
    process.env.TZ = 'America/Los_Angeles';
    const inLa = hud(at, { syncedAt: at - 60000 });
    process.env.TZ = 'Pacific/Kiritimati';
    const inKiritimati = hud(at, { syncedAt: at - 60000 });
    process.env.TZ = 'UTC';
    expect(inLa).toEqual(inUtc);
    expect(inKiritimati).toEqual(inUtc);
    expect(inUtc.clock).toBe('08:30');
  });

  it('counts a book-by deadline on the date of the phone, not of the trip', () => {
    // 00:30 on 11 March in Tokyo is still 10 March in Singapore: the item due on the 10th shows.
    const model = atHome(tokyo('2027-03-11', '00:30'));
    const due = model.rows.filter((row) => row.kind === 'bookby');
    expect(due.map((row) => row.facts)).toEqual([['Aso crater shuttle']]);
    expect(hud(tokyo('2027-03-11', '08:30')).rows.filter((row) => row.kind === 'bookby').map((row) => row.facts)).toEqual([['Kumamon square show']]);
  });

  it('accepts now as a Date, as milliseconds and as ISO text', () => {
    const ms = tokyo('2027-03-11', '08:30');
    expect(hud(new Date(ms))).toEqual(hud(ms));
    expect(hud(new Date(ms).toISOString())).toEqual(hud(ms));
  });

  it('agrees with the PWA on the minute of the day and on the row of today', () => {
    for (const time of ['00:00', '00:30', '08:30', '12:00', '23:59']) {
      const now = tokyo('2027-03-11', time);
      expect(hud(now).clock).toBe(time);
      expect(zonedMinutes(now, TOKYO)).toBe(Number(time.slice(0, 2)) * 60 + Number(time.slice(3)));
    }
    // A plan with a row missing: day 4 has no row, and the row tripStatus would point at by number is none.
    const now = tokyo('2027-03-13', '10:00');
    const trip = sampleTrip();
    const status = tripStatus(trip, trip.itinerary_days, now, SINGAPORE);
    expect(rowOfToday(trip.itinerary_days, status.live, '2027-03-13')).toBe(null);
    const model = hud(now);
    expect(model.trip).toMatchObject({ dayLine: 'Day 4 of 5', dayTitle: '' });
    expect(model.rows.filter((row) => row.kind === 'stop')).toEqual([]);
  });
});

describe('an upcoming trip', () => {
  const model = atHome(Date.parse('2027-02-07T04:00:00Z'));

  it('counts down on the phone and previews the first day', () => {
    expect(model).toMatchObject({ state: 'ready', zone: SINGAPORE, clock: '12:00', nextIndex: -1 });
    expect(model.trip).toMatchObject({ phase: 'upcoming', dayLine: 'In 31 days', date: '2027-03-10', dateLine: 'Wed 10 Mar', dayTitle: 'Arrive in Fukuoka' });
    expect(keys(model)).toEqual(['stop:a1', 'stop:a2', 'checkin:0']);
    expect(model.rows.some((row) => row.passed)).toBe(false);
    expect(model.list.map((item) => item.rowIndex)).toEqual([0, 1, 2]);
  });

  it('says Tomorrow and Starts today as the PWA does', () => {
    expect(atHome(Date.parse('2027-03-09T04:00:00Z')).trip.dayLine).toBe('Tomorrow');
    // 23:30 on 9 March in Tokyo is not yet the trip, while the phone in Kiritimati is already on the 10th.
    expect(buildHud({ feed: sampleFeed(), now: tokyo('2027-03-09', '23:30'), deviceZone: 'Pacific/Kiritimati' }).trip.dayLine).toBe('Starts today');
  });
});

describe('the rail of a full day', () => {
  const model = hud(DAY2_NOON);

  it('orders the rows: deadline, check out, stops with the luggage deadline merged in, check in', () => {
    expect(keys(model)).toEqual(['bookby:ck-' + keys(model)[0].slice(10), 'checkout:0', 'send:0', 'stop:b1', 'train:b2', 'stop:b3', 'stop:b4', 'stop:b5', 'checkin:1']);
    expect(model.rows.map((row) => [row.time, row.title])).toEqual([
      ['', 'Book by today'], ['', 'Check out'], ['08:00', 'Luggage'], ['09:00', 'Kushida Shrine'], ['10:30', 'Hakata to Kumamoto'],
      ['12:30', 'Ramen lunch'], ['', 'Suizenji Garden'], ['19:00', 'Dinner at the hotel'], ['', 'Check in'],
    ]);
  });

  it('marks what has passed and finds the next timed row', () => {
    expect(model.rows.filter((row) => row.passed).map((row) => row.key)).toEqual(['checkout:0', 'send:0', 'stop:b1', 'train:b2']);
    expect(model.nextIndex).toBe(5);
    expect(model.rows[model.nextIndex].key).toBe('stop:b3');
  });

  it('agrees with the PWA on how many stops are still ahead, minute by minute', () => {
    // todayStops counts the next timed stop and what follows it, so the untimed stop is listed last here.
    const activities = [
      { id: 'p1', sort_order: 0, start_time: '09:00', time_slot: 'morning', title: 'One' },
      { id: 'p2', sort_order: 1, start_time: '12:30', time_slot: 'afternoon', title: 'Two' },
      { id: 'p3', sort_order: 2, start_time: '14:00', time_slot: 'afternoon', title: 'Three' },
      { id: 'p4', sort_order: 3, start_time: '', time_slot: 'afternoon', title: 'Four' },
    ];
    const feed = sampleFeed({}, { extras: {}, itinerary_days: [{ day_number: 2, date: '2027-03-11', activities }] });
    const seen = new Set();
    for (let minutes = 0; minutes < 1440; minutes += 15) {
      const now = tokyo('2027-03-11', `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`);
      const ahead = hud(now, {}, feed).rows.filter((row) => !row.passed).length;
      expect(ahead, String(minutes)).toBe(todayStops(activities, minutes).remainingToday);
      seen.add(ahead);
    }
    expect([...seen]).toEqual([4, 3, 2, 1, 0]);
  });

  it('lists the rows still ahead first, then the passed ones', () => {
    expect(model.list.map((item) => item.rowIndex)).toEqual([0, 5, 6, 7, 8, 1, 2, 3, 4]);
    expect(model.list.map((item) => item.label)).toEqual([
      'Book by today, Kumamon square show', '12:30  Ramen lunch, Booked 12:30 for 2', 'Suizenji Garden',
      '19:00  Dinner at the hotel', 'Check in, Kumamoto Castle Hotel', 'Check out, Hakata Riverside Inn', '08:00  Luggage, Send by 08:00', '09:00  Kushida Shrine',
      expect.stringMatching(/^10:30 {2}Hakata to Kumamoto/),
    ]);
  });

  it('keeps the first fact on a long list label, for the screens to cut to the width', () => {
    const long = sampleFeed({}, { itinerary_days: [{ day_number: 2, date: '2027-03-11', activities: [
      { id: 'x', start_time: '12:30', title: 'A very long lunch at the old market hall by the river', booking: { booked: true, time: '12:30', party: 2 } },
    ] }] });
    const item = hud(DAY2_NOON, {}, long).list.find((entry) => entry.label.startsWith('12:30'));
    expect(item.label).toBe('12:30  A very long lunch at the old market hall by the river, Booked 12:30 for 2');
  });

  it('keeps at most 20 list items and drops the earliest passed rows first', () => {
    const activities = Array.from({ length: 26 }, (unused, i) => ({ id: `s${i}`, sort_order: i, start_time: `${String(i % 24).padStart(2, '0')}:${i >= 24 ? '30' : '00'}`, title: `Stop ${i}` }));
    const many = sampleFeed({}, { extras: {}, itinerary_days: [{ day_number: 2, date: '2027-03-11', activities }] });
    const list = hud(DAY2_NOON, {}, many).list;
    expect(list).toHaveLength(20);
    // 12 timed rows from 12:00 on are ahead; of the 14 passed, the last 8 are kept.
    expect(list.slice(0, 12).map((item) => item.label.slice(0, 5))).toEqual(Array.from({ length: 12 }, (unused, i) => `${i + 12}:00`));
    expect(list.slice(12).map((item) => item.label.slice(0, 5))).toEqual(['04:00', '05:00', '06:00', '07:00', '08:00', '09:00', '10:00', '11:00']);
  });
});

describe('nextRowIndex', () => {
  const rows = [{ minutes: null }, { minutes: 540 }, { minutes: null }, { minutes: 750 }];
  it('is the first timed row at or after the minute', () => {
    expect(nextRowIndex(rows, 0)).toBe(1);
    expect(nextRowIndex(rows, 540)).toBe(1);
    expect(nextRowIndex(rows, 541)).toBe(3);
    expect(nextRowIndex(rows, 751)).toBe(-1);
  });
  it('is -1 without rows or without a minute', () => {
    expect(nextRowIndex([], 10)).toBe(-1);
    expect(nextRowIndex(null, 10)).toBe(-1);
    expect(nextRowIndex(rows, null)).toBe(-1);
  });
});

describe('HUD_WORDS', () => {
  it('is one frozen object of plain strings, shared with the row builders', () => {
    expect(Object.isFrozen(HUD_WORDS)).toBe(true);
    expect(Object.values(HUD_WORDS).every((word) => typeof word === 'string' && word)).toBe(true);
  });
});

// The fields the first plugin build reads, hashed from the model as it was before a day could be
// chosen (recorded from the untouched code). With the new arguments left out they must not move:
// only `v` changed, each row gained `mark` and `next`, and each labelled pair gained `key` (left
// out of the hash here, so the label and the value of every pair are held to what they were).
describe('the backward rule', () => {
  const OLD = ['state', 'zone', 'clock', 'synced', 'syncFailed', 'refs', 'fixed', 'trip', 'rows', 'nextIndex', 'list'];
  const TRIP = ['id', 'title', 'phase', 'dayLine', 'date', 'dateLine', 'dayTitle'];
  const ROW = ['key', 'kind', 'time', 'minutes', 'title', 'facts', 'passed', 'detail'];
  const pick = (from, names) => (from ? Object.fromEntries(names.map((name) => [name, from[name]])) : from);
  const unkeyed = (pairs) => pairs.map(({ label, value }) => ({ label, value }));
  const oldText = (model) => JSON.stringify({
    ...pick(model, OLD), fixed: unkeyed(model.fixed), trip: pick(model.trip, TRIP),
    rows: model.rows.map((row) => ({ ...pick(row, ROW), detail: unkeyed(row.detail) })),
  });
  const cases = {
    'day 1 23:59 at home': { feed: sampleFeed(), now: tokyo('2027-03-10', '23:59'), deviceZone: SINGAPORE },
    'day 2 00:30 at home': { feed: sampleFeed(), now: tokyo('2027-03-11', '00:30'), deviceZone: SINGAPORE },
    'day 2 08:30': { feed: sampleFeed(), now: tokyo('2027-03-11', '08:30'), deviceZone: TOKYO },
    'day 2 noon with refs': { feed: sampleFeed({ refs: true }), now: tokyo('2027-03-11', '12:00'), deviceZone: TOKYO, syncedAt: tokyo('2027-03-11', '08:05') },
    'day 4 no row': { feed: sampleFeed(), now: tokyo('2027-03-13', '10:00'), deviceZone: TOKYO },
    'day 5 late, fetch failed': { feed: sampleFeed(), now: tokyo('2027-03-14', '23:10'), deviceZone: TOKYO, syncFailed: true },
    upcoming: { feed: sampleFeed(), now: Date.parse('2027-02-07T04:00:00Z'), deviceZone: SINGAPORE },
    'upcoming, starts today': { feed: sampleFeed(), now: tokyo('2027-03-09', '23:30'), deviceZone: 'Pacific/Kiritimati' },
    ended: { feed: sampleFeed(), now: tokyo('2027-03-15', '00:01'), deviceZone: TOKYO },
    'nothing cached': { feed: null, now: tokyo('2027-03-11', '12:00'), deviceZone: SINGAPORE },
    'nothing cached, failed': { feed: null, now: tokyo('2027-03-11', '12:00'), deviceZone: SINGAPORE, syncFailed: true },
    'not linked': { feed: { v: 1, linked: false }, now: tokyo('2027-03-11', '12:00'), deviceZone: TOKYO },
    'no trip': { feed: sampleFeed({ trip: null }), now: tokyo('2027-03-11', '12:00'), deviceZone: TOKYO },
    unreadable: { feed: '<html>', now: tokyo('2027-03-11', '12:00'), deviceZone: TOKYO },
  };

  it.each([
    ['day 1 23:59 at home', '4bc56a49a3ba5c6a'],
    ['day 2 00:30 at home', '3d4149804fd1f42b'],
    ['day 2 08:30', 'e5e04c240b516206'],
    ['day 2 noon with refs', '493024d3a78bc9be'],
    ['day 4 no row', '5ce81b88cf0b71c3'],
    ['day 5 late, fetch failed', '1e741ffb056b1e06'],
    ['upcoming', 'a537cf0a012477ac'],
    ['upcoming, starts today', '52c238ef9d165392'],
    ['ended', 'a4da7c2bc9c834c6'],
    ['nothing cached', 'cb951071e33cffbb'],
    ['nothing cached, failed', '30613c4551ed8586'],
    ['not linked', '8e5a387ece554329'],
    ['no trip', 'dc3aa7a95a500d54'],
    ['unreadable', 'de3c627807297ddf'],
  ])('%s: every field of version 1 has the value it had', (name, hash) => {
    const model = buildHud(cases[name]);
    expect(createHash('sha256').update(oldText(model)).digest('hex').slice(0, 16)).toBe(hash);
    expect(model.v).toBe(2);
    expect(model.rows.every((row) => typeof row.mark === 'string' && typeof row.next === 'boolean')).toBe(true);
    expect([...model.fixed, ...model.rows.flatMap((row) => row.detail)].every((pair) => typeof pair.key === 'string' && pair.key)).toBe(true);
  });

  it('a version 2 body gives the same model as its trip in a version 1 body', () => {
    const now = tokyo('2027-03-11', '12:00');
    const two = sampleFeed2();
    expect(buildHud({ feed: two, now, deviceZone: TOKYO })).toEqual(buildHud({ feed: { linked: true, refs: false, trip: two.trip }, now, deviceZone: TOKYO }));
    expect(buildHud({ feed: { v: 2, linked: false }, now, deviceZone: TOKYO }).state).toBe('not-linked');
    expect(buildHud({ feed: sampleFeed2({ trip: null }), now, deviceZone: TOKYO }).state).toBe('no-trip');
  });
});
