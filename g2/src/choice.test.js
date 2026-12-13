import { describe, it, expect } from 'vitest';
import { resolveTrip, choiceKind, pinHolds, placeTrip, knownTrips, storedIds, slotKeyOf, automaticId, listedSlots, EMPTY_SLOTS, AUTOMATIC } from './choice.js';
import { sampleTrip, sampleTripList, tokyo, TOKYO, LIVE_ID, SEOUL_ID, LISBON_ID, TAIPEI_ID } from '../../js/lib/hud-test-kit.js';

const NOW = tokyo('2027-03-11', '10:00');
const list = (over = {}) => ({ v: 1, syncedAt: NOW, refs: false, auto: LIVE_ID, trips: sampleTripList(), ...over });
const record = (id, syncedAt = NOW, over = {}) => ({ v: 1, id, syncedAt, refs: false, trip: sampleTrip({ id, ...over }) });
const ask = (over = {}) => resolveTrip({ choice: AUTOMATIC, sessionId: null, list: list(), slots: EMPTY_SLOTS, now: NOW, deviceZone: TOKYO, ...over });

describe('resolveTrip', () => {
  it('automatic: the live trip of the list, with its stored copy when there is one', () => {
    expect(ask()).toEqual({ id: LIVE_ID, source: 'auto', slot: null });
    const kept = record(LIVE_ID);
    expect(ask({ slots: { a: null, b: kept } })).toEqual({ id: LIVE_ID, source: 'auto', slot: kept });
  });

  it('automatic follows the dates of the list, not a stale answer of the server', () => {
    // Offline since the 11th: on the 16th the live trip has ended and Seoul is the next to start.
    expect(ask({ now: tokyo('2027-03-16', '09:00') }).id).toBe(SEOUL_ID);
    expect(ask({ now: tokyo('2027-03-21', '09:00') }).id).toBe(SEOUL_ID);
  });

  it('automatic with no list entries: what the server said; before any list, the newest stored trip', () => {
    const slots = { a: record('old', NOW - 9), b: record('new', NOW) };
    expect(ask({ list: list({ trips: [], auto: 'trip-1' }) }).id).toBe('trip-1');
    // The server said there is no trip: a stored one is not shown in its place.
    expect(ask({ list: list({ trips: [], auto: null }), slots }).id).toBe(null);
    expect(ask({ list: null, slots }).id).toBe('new');
    expect(ask({ list: null })).toEqual({ id: null, source: 'auto', slot: null });
  });

  it('a pin on a listed trip that has not ended wins over automatic', () => {
    expect(ask({ choice: { v: 1, tripId: LISBON_ID } })).toEqual({ id: LISBON_ID, source: 'pin', slot: null });
  });

  it('a pin whose trip has ended, or left the list, no longer counts', () => {
    expect(ask({ choice: { v: 1, tripId: TAIPEI_ID } })).toMatchObject({ id: LIVE_ID, source: 'auto' });
    expect(ask({ choice: { v: 1, tripId: '99999999-9999-4999-8999-999999999999' } })).toMatchObject({ id: LIVE_ID, source: 'auto' });
  });

  it('a pin lasts until the end of the last day in the zone of the trip', () => {
    const pin = { v: 1, tripId: SEOUL_ID };   // 20 to 23 March, Asia/Seoul (the same clock as Tokyo)
    expect(pinHolds(pin, list(), tokyo('2027-03-23', '23:59'), TOKYO)).toBe(true);
    expect(pinHolds(pin, list(), tokyo('2027-03-24', '00:00'), TOKYO)).toBe(false);
    // A phone in Honolulu is still on the 23rd, but the trip has ended where it happens.
    expect(pinHolds(pin, list(), tokyo('2027-03-24', '00:30'), 'Pacific/Honolulu')).toBe(false);
    expect(pinHolds(AUTOMATIC, list(), NOW, TOKYO)).toBe(false);
    expect(pinHolds(pin, null, NOW, TOKYO)).toBe(false);
  });

  it('a session choice (an ended trip) wins over a pin', () => {
    expect(ask({ sessionId: TAIPEI_ID, choice: { v: 1, tripId: LISBON_ID } })).toEqual({ id: TAIPEI_ID, source: 'session', slot: null });
  });
});

describe('placeTrip keeps the trip a relaunch would show', () => {
  it('a third trip takes the slot that does not hold the kept one, however old that one is', () => {
    const slots = { a: record(LIVE_ID, NOW - 9000), b: record(SEOUL_ID, NOW - 10) };
    expect(placeTrip(slots, record(TAIPEI_ID), LIVE_ID).key).toBe('b');
    expect(placeTrip(slots, record(TAIPEI_ID)).key).toBe('a');
    expect(placeTrip(slots, record(TAIPEI_ID), LISBON_ID).key).toBe('a');
    // Its own slot and an empty slot still come first.
    expect(placeTrip(slots, record(LIVE_ID), LIVE_ID).key).toBe('a');
    expect(placeTrip({ a: record(LIVE_ID), b: null }, record(TAIPEI_ID), LIVE_ID).key).toBe('b');
  });
});

describe('choiceKind', () => {
  const kind = (id, over = {}) => choiceKind({ id, list: list(), slots: EMPTY_SLOTS, now: NOW, deviceZone: TOKYO, ...over });

  it('the trip automatic would show clears the pin, another current trip is pinned, an ended one is for the session', () => {
    expect(kind(null)).toBe('auto');
    expect(kind(LIVE_ID)).toBe('auto');
    expect(kind(SEOUL_ID)).toBe('pin');
    expect(kind(TAIPEI_ID)).toBe('session');
  });

  it('a stored trip the list does not hold is for the session', () => {
    expect(kind('older', { slots: { a: record('older'), b: null } })).toBe('session');
  });
});

describe('the two stored trips', () => {
  it('a trip goes to the slot holding its id, else to an empty slot, else to the one fetched longest ago', () => {
    const first = placeTrip(EMPTY_SLOTS, record('one', 1));
    expect(first.key).toBe('a');
    const second = placeTrip(first.slots, record('two', 2));
    expect(second.key).toBe('b');
    expect(placeTrip(second.slots, record('two', 3)).key).toBe('b');
    const third = placeTrip(second.slots, record('three', 4));
    expect(third.key).toBe('a');
    expect(storedIds(third.slots)).toEqual(['three', 'two']);
    expect(placeTrip(third.slots, record('four', 5)).key).toBe('b');
    expect(EMPTY_SLOTS).toEqual({ a: null, b: null });
    expect(slotKeyOf(third.slots, 'two')).toBe('b');
    expect(slotKeyOf(third.slots, null)).toBe(null);
  });

  it('the Trips list names the listed trips, then the stored ones the list does not hold', () => {
    const slots = { a: record(LIVE_ID), b: record('older', NOW, { title: 'Older plan', start_date: '2027-01-02', end_date: '2027-01-04' }) };
    expect(knownTrips(list(), slots).map((entry) => entry.id)).toEqual([LIVE_ID, SEOUL_ID, LISBON_ID, TAIPEI_ID, 'older']);
    expect(knownTrips(list({ trips: [] }), slots)).toEqual([
      { id: LIVE_ID, title: 'Kyushu in spring', start_date: '2027-03-10', end_date: '2027-03-14', timezone: TOKYO },
      { id: 'older', title: 'Older plan', start_date: '2027-01-02', end_date: '2027-01-04', timezone: TOKYO },
    ]);
    expect(knownTrips(null, EMPTY_SLOTS)).toEqual([]);
    expect(automaticId(null, slots, NOW, TOKYO)).toBe(LIVE_ID);
  });

  it('a stored trip the list no longer names is let go', () => {
    const slots = { a: record(LIVE_ID), b: record('deleted') };
    expect(listedSlots(slots, sampleTripList())).toEqual({ a: slots.a, b: null });
    expect(listedSlots(slots, [])).toEqual({ a: null, b: null });
    expect(slots.b.id).toBe('deleted');
  });
});
