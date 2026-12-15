// Where a planned journey starts: which ways there are offered, which place of the plan the start
// is looked for round, and the answer of a find. Invented places.
import { describe, it, expect } from 'vitest';
import { startWays, startOf, readStartAnswer, startAway, tooFarToFind, START_RULE } from './hud-start.js';
import { dayRows } from './hud-rows.js';
import { trainLegs } from './trains.js';
import { isJourneyStop } from './transport-kind.js';

describe('startWays', () => {
  it('offers a walk up to 3 km, transit and drive from 1 km, and all three without a reading', () => {
    expect(START_RULE).toEqual({ walkMaxM: 3000, rideMinM: 1000, farM: 50000 });
    expect(startWays(400)).toEqual(['walk']);
    expect(startWays(2000)).toEqual(['walk', 'transit', 'drive']);
    expect(startWays(3001)).toEqual(['transit', 'drive']);
    expect(startWays(null)).toEqual(['walk', 'transit', 'drive']);
    // No drive past the longest drive a route is asked for: the list never leads to Too far.
    expect([startWays(300000), startWays(300001), startWays(1851000)]).toEqual([['transit', 'drive'], ['transit'], ['transit']]);
  });
});

describe('tooFarToFind', () => {
  it('is true only for a reading more than 50 km from the place; without either nothing is judged', () => {
    const stop = { lat: 43.06, lng: 141.35 };
    expect(tooFarToFind({ lat: 1.35, lng: 103.99 }, stop)).toBe(true);
    expect(tooFarToFind({ lat: 43.3, lng: 141.35 }, stop)).toBe(false);
    expect([tooFarToFind(null, stop), tooFarToFind({ lat: 1.35, lng: 103.99 }, null)]).toEqual([false, false]);
  });
});

describe('startOf', () => {
  it('is the boarding point of a public way, and nothing else: a ride has no start to find', () => {
    expect(startOf({ kind: 'public', mode: 'train', board: 'Kita Station', pickup: '' })).toEqual({ name: 'Kita Station', mode: 'train' });
    expect(startOf({ kind: 'private', mode: 'taxi', board: '', pickup: 'Harbour Hotel' })).toBeNull();
    expect([startOf({ kind: 'private', mode: 'taxi', board: '', pickup: '' }), startOf({ kind: 'walk', mode: 'walk', board: '', pickup: '' }), startOf({ kind: 'public', mode: 'bus', board: '' })]).toEqual([null, null, null]);
  });
});

describe('the place before a stop (the anchor of a find)', () => {
  const way = [{ mode: 'train', label: 'Train from Kita Station to Minami', duration: '12 min' }];
  const stop = (id, start_time, more = {}) => ({ id, title: `Stop ${id}`, start_time, sort_order: 0, ...more });
  const rowsOf = (activities) => dayRows({
    trip: { start_date: '2027-05-01', extras: { accommodation: [{ name: 'Inn', checkIn: '2027-04-30', checkOut: '2027-05-02', lat: 43.05, lng: 141.35 }] }, itinerary_days: [] },
    day: { date: '2027-05-01', activities }, date: '2027-05-01', deviceToday: '2027-04-01', nowMinutes: null, refs: false,
  });
  const beforeOf = (rows, id) => rows.find((row) => row.key === `stop:${id}`).before ?? null;

  it('stays known after a place that was reached by a ride, and is unknown only after a journey', () => {
    // The shapes of a filled plan: every stop stores how it is reached in transport_mode.
    const rows = rowsOf([
      stop('a', '09:00', { category: 'culture', transport_mode: 'tram', transport_options: way, latitude: 43.06, longitude: 141.36 }),
      stop('b', '10:00', { category: 'food', transport_mode: 'taxi', transport_options: way, latitude: 43.07, longitude: 141.37 }),
      stop('c', '11:00', { category: 'food', transport_mode: 'wren', transport_options: way, latitude: 43.08, longitude: 141.38 }),
      stop('d', '12:00', { category: 'flight', title: 'KX12 to Northfield', latitude: 43.5, longitude: 141.9 }),
      stop('e', '13:00', { transport_options: way, latitude: 35.1, longitude: 139.1 }),
    ]);
    expect(['a', 'b', 'c', 'e'].map((id) => beforeOf(rows, id))).toEqual([{ lat: 43.05, lng: 141.35 }, { lat: 43.06, lng: 141.36 }, { lat: 43.07, lng: 141.37 }, null]);
    expect(rows.filter((row) => row.journey).map((row) => row.key)).toEqual(['stop:d']);
    // Reached by a ride and near the stop before: a walk there may still be routed.
    expect(['a', 'b', 'c'].map((id) => rows.find((row) => row.key === `stop:${id}`).walkable)).toEqual([true, true, true]);
  });

  it('after a stop with no place the last known place is still looked round, and no distance is judged from it', () => {
    const rows = rowsOf([
      stop('a', '09:00', { latitude: 43.06, longitude: 141.36 }),
      stop('b', '10:00', { title: 'Dinner somewhere' }),
      stop('c', '11:00', { transport_options: way, latitude: 43.1, longitude: 141.36 }),
    ]);
    expect(beforeOf(rows, 'c')).toEqual({ lat: 43.06, lng: 141.36 });
    // 4.4 km from stop a, which is not the stop before it: not judged too far for a walk.
    expect(rows.find((row) => row.key === 'stop:c').walkable).toBe(true);
  });

  it('a flight never says Transport, Not planned; another journey with no way does', () => {
    const rows = rowsOf([stop('a', '09:00', { category: 'flight', title: 'KX12 to Northfield', latitude: 43.5, longitude: 141.9 }), stop('b', '10:00', { category: 'transport', title: 'Taxi to the inn', latitude: 43.5, longitude: 141.9 })]);
    expect(rows.map((row) => [row.journey, row.walkable, row.detail.some((pair) => pair.key === 'transport')])).toEqual([[true, false, false], [true, false, true]]);
  });

  it('an errand filed under transport is a place: it is walked to, says nothing of transport, and the stop after it is looked for round it', () => {
    const rows = rowsOf([
      stop('a', '09:00', { category: 'transport', title: 'Check out, leave bags at the inn', transport_options: [{ mode: 'walk', label: 'Walk to the inn', duration: '5 min' }], latitude: 43.051, longitude: 141.351 }),
      stop('b', '10:00', { category: 'transport', title: 'Pack: one case rides the express tomorrow', latitude: 43.051, longitude: 141.351 }),
      stop('c', '11:00', { category: 'transport', title: 'Land at Brook T1, red channel', latitude: 43.3, longitude: 141.9 }),
      stop('d', '12:00', { transport_options: way, latitude: 43.31, longitude: 141.9 }),
    ]);
    expect(rows.filter((row) => row.kind === 'stop').map((row) => [row.journey ?? false, row.walkable])).toEqual([[false, true], [false, true], [false, false], [false, true]]);
    // With no way planned and a sane walk it says nothing; the far one has words to say so.
    expect(rows.map((row) => row.detail.some((pair) => pair.key === 'transport'))).toEqual([false, false, true, false]);
    expect(beforeOf(rows, 'd')).toEqual({ lat: 43.3, lng: 141.9 });
  });

  it('the stored place of a journey is looked round only when the next stop lies within a sane walk of it; never after a flight or a train row', () => {
    const taxi = (id, at, latitude) => stop(id, at, { category: 'transport', title: 'Taxi to the Pine Court Hotel', latitude, longitude: 141.35 });
    // The taxi stores where it ends: dinner is 600 m off.
    expect(beforeOf(rowsOf([taxi('a', '09:00', 43.2), stop('b', '10:00', { transport_options: way, latitude: 43.205, longitude: 141.35 })]), 'b')).toEqual({ lat: 43.2, lng: 141.35 });
    // The taxi stores where it began (an airport 40 km off): nothing is known of where it ends.
    expect(beforeOf(rowsOf([taxi('a', '09:00', 43.6), stop('b', '10:00', { transport_options: way, latitude: 43.205, longitude: 141.35 })]), 'b')).toBeNull();
    const flight = stop('a', '09:00', { category: 'flight', title: 'KX12 to Brook', latitude: 43.2, longitude: 141.35 });
    expect(beforeOf(rowsOf([flight, stop('b', '10:00', { transport_options: way, latitude: 43.2, longitude: 141.35 })]), 'b')).toBeNull();
    // No distance is judged from it: the stop stays walkable for the phone to judge.
    expect(rowsOf([taxi('a', '09:00', 43.2), stop('b', '10:00', { latitude: 43.205, longitude: 141.35 })]).at(-1).walkable).toBe(true);
  });

  it('is the stop before it that day, else the stay of the night, and unknown after a ride', () => {
    const rows = rowsOf([
      stop('a', '09:00', { transport_options: way }),
      stop('b', '10:00', { latitude: 43.06, longitude: 141.36 }),
      stop('c', '11:00', { transport_options: way, latitude: 43.2, longitude: 141.5 }),
      stop('d', '12:00', { category: 'transport', title: 'Train to Otaru' }),
      stop('e', '13:00', { transport_options: way }),
    ]);
    expect(beforeOf(rows, 'a')).toEqual({ lat: 43.05, lng: 141.35 });
    expect(beforeOf(rows, 'c')).toEqual({ lat: 43.06, lng: 141.36 });
    expect(beforeOf(rows, 'e')).toBeNull();
    expect(Object.hasOwn(rows.find((row) => row.key === 'stop:b'), 'before')).toBe(false);
  });
});

describe('readStartAnswer and startAway', () => {
  it('reads a place, a refusal and an unlinked answer, and nothing else', () => {
    const to = { lat: 43.0687, lng: 141.3508, name: 'Kita Station' };
    expect(readStartAnswer({ v: 1, linked: true, ok: true, to })).toEqual({ kind: 'found', to });
    expect(readStartAnswer({ v: 1, linked: true, ok: false, reason: 'unfound' })).toEqual({ kind: 'refused', reason: 'unfound' });
    expect(readStartAnswer({ v: 1, linked: false })).toEqual({ kind: 'unlinked' });
    // A busy function may say when to ask again and which limit; anything odd is left out.
    expect(readStartAnswer({ v: 1, linked: true, ok: false, reason: 'busy', again: 840, limit: 'day' })).toEqual({ kind: 'refused', reason: 'busy', again: 840, limit: 'day' });
    expect(readStartAnswer({ v: 1, linked: true, ok: false, reason: 'busy', again: 840 })).toEqual({ kind: 'refused', reason: 'busy', again: 840, limit: 'hour' });
    expect(readStartAnswer({ v: 1, linked: true, ok: false, reason: 'busy', again: -3, limit: 'x' })).toEqual({ kind: 'refused', reason: 'busy' });
    expect(readStartAnswer({ v: 1, linked: true, ok: false, reason: 'unfound', again: 60 })).toEqual({ kind: 'refused', reason: 'unfound' });
    expect([readStartAnswer({ v: 1, linked: true, ok: true }), readStartAnswer({ v: 1, linked: true, ok: true, to: { lat: 0, lng: 0, name: 'x' } }), readStartAnswer(null)]).toEqual([null, null, null]);
    expect(startAway({ lat: 43.05, lng: 141.3508 }, to).words).toBe('2.1 km N');
  });
});

describe('a ride from where the traveller is', () => {
  it('has no start to find', () => {
    expect(startOf({ kind: 'private', mode: 'taxi', pickup: 'home' })).toBeNull();
    expect(startOf({ kind: 'private', mode: 'taxi', pickup: 'the hotel' })).toBeNull();
    // Every pick-up the audit saw time out live: a cafe, a hotel, a station, an airport.
    for (const pickup of ['Pine Court Cafe', 'The Harbour Canvas', 'Elm Park Station', 'Northfield Airport']) expect(startOf({ kind: 'private', mode: 'taxi', pickup, board: '' })).toBeNull();
  });
});

describe('a train ride of the Trains tab', () => {
  it('is a journey to the planner and the glasses, however its title joins the two places', () => {
    const titles = ['JR Brook \u2192 Elm Park \u2192 Northfield', 'JR Limited Express Northfield \u2192 Brook', 'Shinkansen Brook to Northfield', 'Train: Brook > Northfield', 'Limited Express Brook -> Elm Park', 'JR Brook to Elm Park'];
    const trip = { wizard_state: {}, itinerary_days: [{ day_number: 1, date: '2027-05-01', activities: titles.map((title, id) => ({ id, title, category: 'transport' })) }] };
    expect(trainLegs(trip, { today: '2027-04-01' }).map((leg) => leg.id)).toEqual(titles.map((unused, id) => id));
    expect(titles.map((title) => isJourneyStop({ title, category: 'transport' }))).toEqual(titles.map(() => true));
  });
});
