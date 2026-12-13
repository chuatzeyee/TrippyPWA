import { describe, it, expect, afterAll } from 'vitest';
import { tripRows, autoTripId, tripEnded } from './hud-trips.js';
import { sampleTripList, sampleFeed2, tokyo, SINGAPORE, TOKYO, LIVE_ID, SEOUL_ID, LISBON_ID, TAIPEI_ID } from './hud-test-kit.js';
import { buildHud } from './hud-model.js';

const MACHINE_ZONE = process.env.TZ;
process.env.TZ = 'UTC';
afterAll(() => {
  if (MACHINE_ZONE === undefined) delete process.env.TZ; else process.env.TZ = MACHINE_ZONE;
});

const DAY2_NOON = tokyo('2027-03-11', '12:00');
const rows = (over = {}) => tripRows({ trips: sampleTripList(), now: DAY2_NOON, deviceZone: SINGAPORE, ...over });
const entry = (id, start_date, end_date, more = {}) => ({ id, title: `Trip ${id}`, start_date, end_date, timezone: TOKYO, ...more });

describe('tripRows', () => {
  it('words each trip: the day of a live one, the count to an upcoming one, the end of a past one', () => {
    expect(rows()).toEqual([
      { id: LIVE_ID, title: 'Kyushu in spring', start: '10 Mar', state: 'Day 2 of 5', phase: 'live', shown: false, stored: false, openable: true },
      { id: SEOUL_ID, title: 'Seoul long weekend', start: '20 Mar', state: 'In 9 days', phase: 'upcoming', shown: false, stored: false, openable: true },
      { id: LISBON_ID, title: 'Lisbon in May', start: '3 May', state: 'In 53 days', phase: 'upcoming', shown: false, stored: false, openable: true },
      { id: TAIPEI_ID, title: 'Taipei food run', start: '27 Feb', state: 'Ended 3 Mar', phase: 'past', shown: false, stored: false, openable: true },
    ]);
  });

  it('says Tomorrow and Starts today as the PWA does', () => {
    const state = (now, deviceZone = SINGAPORE) => tripRows({ trips: [entry('a', '2027-03-20', '2027-03-23')], now, deviceZone })[0].state;
    expect(state(tokyo('2027-03-19', '12:00'))).toBe('Tomorrow');
    expect(state(tokyo('2027-03-19', '23:30'), 'Pacific/Kiritimati')).toBe('Starts today');
    expect(state(tokyo('2027-03-20', '00:00'))).toBe('Day 1 of 4');
  });

  it('puts the shown trip first, then live, upcoming by start, past by the latest end', () => {
    expect(rows({ shownId: LISBON_ID }).map((row) => [row.id, row.shown])).toEqual([[LISBON_ID, true], [LIVE_ID, false], [SEOUL_ID, false], [TAIPEI_ID, false]]);
    const mixed = [
      entry('p1', '2027-02-01', '2027-02-05'), entry('u2', '2027-04-01', '2027-04-02'), entry('p2', '2027-03-01', '2027-03-08'),
      entry('l2', '2027-03-11', '2027-03-12'), entry('u1b', '2027-03-20', '2027-03-21'), entry('u1a', '2027-03-20', '2027-03-25'), entry('l1', '2027-03-09', '2027-03-30'),
    ];
    expect(tripRows({ trips: mixed, now: DAY2_NOON, deviceZone: SINGAPORE }).map((row) => row.id)).toEqual(['l1', 'l2', 'u1a', 'u1b', 'u2', 'p2', 'p1']);
  });

  it('offline, a trip that is not stored reads Not stored and cannot be opened', () => {
    const offline = rows({ offline: true, storedIds: [LIVE_ID, TAIPEI_ID], shownId: LIVE_ID });
    expect(offline.map((row) => [row.state, row.stored, row.openable])).toEqual([
      ['Day 2 of 5', true, true], ['Not stored', false, false], ['Not stored', false, false], ['Ended 3 Mar', true, true],
    ]);
    expect(rows({ storedIds: [LIVE_ID] }).map((row) => [row.stored, row.openable])).toEqual([[true, true], [false, true], [false, true], [false, true]]);
  });

  it('places each trip by the date in its own zone', () => {
    // 23:30 on the 19th in Lisbon is already the 20th in Seoul.
    const now = Date.parse('2027-03-19T23:30:00Z');
    const two = [entry('s', '2027-03-20', '2027-03-21', { timezone: 'Asia/Seoul' }), entry('l', '2027-03-20', '2027-03-21', { timezone: 'Europe/Lisbon' })];
    expect(tripRows({ trips: two, now, deviceZone: 'Europe/Lisbon' }).map((row) => [row.id, row.phase, row.state])).toEqual([['s', 'live', 'Day 1 of 2'], ['l', 'upcoming', 'Tomorrow']]);
    // No zone on the entry: the zone of the phone.
    const bare = [{ id: 'b', title: 'Bare', start_date: '2027-03-20', end_date: '2027-03-21' }];
    expect(tripRows({ trips: bare, now, deviceZone: 'Asia/Seoul' })[0].phase).toBe('live');
    expect(tripRows({ trips: bare, now, deviceZone: 'Europe/Lisbon' })[0].phase).toBe('upcoming');
  });

  it('skips an entry without a string id, a title or a real start date, and keeps at most 20', () => {
    const odd = [null, 'x', 4, [], { id: 7, title: 'Number id', start_date: '2027-03-20' }, { id: 'a', title: '  ', start_date: '2027-03-20' }, { id: '', title: 'No id', start_date: '2027-03-20' },
      { id: 'b', title: 'No date' }, { id: 'c', title: 'Bad date', start_date: '2027-02-30' }, { id: 'd', title: ' One  day ', start_date: '2027-03-20', end_date: 'x' }];
    expect(tripRows({ trips: odd, now: DAY2_NOON, deviceZone: SINGAPORE })).toEqual([
      { id: 'd', title: 'One day', start: '20 Mar', state: 'In 9 days', phase: 'upcoming', shown: false, stored: false, openable: true },
    ]);
    const many = Array.from({ length: 25 }, (unused, i) => entry(`t${String(i).padStart(2, '0')}`, '2027-04-01', '2027-04-02'));
    const capped = tripRows({ trips: many, now: DAY2_NOON, deviceZone: SINGAPORE });
    expect(capped).toHaveLength(20);
    expect(capped[19].id).toBe('t19');
  });

  it('never throws', () => {
    expect(tripRows()).toEqual([]);
    expect(tripRows({ trips: 'x', now: DAY2_NOON, deviceZone: SINGAPORE })).toEqual([]);
    expect(tripRows({ trips: sampleTripList(), now: 'soon', deviceZone: SINGAPORE })).toEqual([]);
    expect(tripRows({ trips: sampleTripList(), now: DAY2_NOON, deviceZone: 'Not/AZone', storedIds: 'x' })).toHaveLength(4);
  });

  it('keeps a long title with macrons whole, for the screen to fit', () => {
    const title = 'Hokkaidō no fuyu, Kyūshū no haru, soshite Tōhoku no aki made no nagai tabi';
    expect(tripRows({ trips: [entry('m', '2027-03-20', '2027-03-23', { title })], now: DAY2_NOON, deviceZone: SINGAPORE })[0].title).toBe(title);
  });
});

describe('autoTripId', () => {
  it('is the first live trip, else the first to start, as the server picks', () => {
    expect(autoTripId(sampleTripList(), DAY2_NOON, SINGAPORE)).toBe(LIVE_ID);
    expect(autoTripId(sampleTripList(), tokyo('2027-03-15', '00:00'), SINGAPORE)).toBe(SEOUL_ID);
    expect(autoTripId(sampleTripList(), tokyo('2027-03-05', '00:00'), SINGAPORE)).toBe(LIVE_ID);
    expect(autoTripId(sampleTripList().reverse(), tokyo('2027-03-24', '12:00'), SINGAPORE)).toBe(LISBON_ID);
    expect(autoTripId(sampleTripList(), tokyo('2027-06-01', '12:00'), SINGAPORE)).toBe(null);
  });

  it('agrees with the feed on the sample list: auto is the trip the model shows live', () => {
    const feed = sampleFeed2();
    expect(autoTripId(feed.trips, DAY2_NOON, SINGAPORE)).toBe(feed.auto);
    expect(buildHud({ feed, now: DAY2_NOON, deviceZone: SINGAPORE }).trip).toMatchObject({ id: feed.auto, phase: 'live' });
  });

  it('turns at midnight in the zone of each trip, not of the phone', () => {
    expect(autoTripId(sampleTripList(), tokyo('2027-03-14', '23:59'), 'Pacific/Kiritimati')).toBe(LIVE_ID);
    expect(autoTripId(sampleTripList(), tokyo('2027-03-15', '00:00'), 'Pacific/Pago_Pago')).toBe(SEOUL_ID);
  });

  it('breaks a tie of start dates by id, and a live trip that started later still wins over an upcoming one', () => {
    expect(autoTripId([entry('b', '2027-03-20', '2027-03-21'), entry('a', '2027-03-20', '2027-03-22')], DAY2_NOON, SINGAPORE)).toBe('a');
    expect(autoTripId([entry('u', '2027-03-12', '2027-03-13'), entry('l2', '2027-03-11', '2027-03-11'), entry('l1', '2027-03-08', '2027-03-20')], DAY2_NOON, SINGAPORE)).toBe('l1');
  });

  it('is null for no list, and never throws', () => {
    for (const none of [null, undefined, 'x', [], [null, {}]]) expect(autoTripId(none, DAY2_NOON, SINGAPORE)).toBe(null);
    expect(autoTripId(sampleTripList(), 'soon', SINGAPORE)).toBe(null);
  });
});

describe('tripEnded', () => {
  const kyushu = sampleTripList()[0];
  it('is true from the midnight after the last day, in the zone of the trip', () => {
    expect(tripEnded(kyushu, tokyo('2027-03-14', '23:59'), 'Pacific/Kiritimati')).toBe(false);
    expect(tripEnded(kyushu, tokyo('2027-03-15', '00:00'), 'Pacific/Pago_Pago')).toBe(true);
    expect(tripEnded(kyushu, tokyo('2027-03-01', '00:00'), SINGAPORE)).toBe(false);
  });
  it('is false for what cannot be read', () => {
    for (const none of [null, 'x', {}, { id: 'a', start_date: 'x' }]) expect(tripEnded(none, DAY2_NOON, SINGAPORE)).toBe(false);
    expect(tripEnded(kyushu, 'soon', SINGAPORE)).toBe(false);
  });
});
