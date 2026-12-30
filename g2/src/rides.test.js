// The state of the Rides page under fakes: when the feed is asked for, each state and its pause,
// what is held and for how long, and what Diagnostics is told. Invented rides.
import { describe, it, expect } from 'vitest';
import { createRides, RIDES_RETRY } from './rides.js';
import { clean, FIELDS } from './diag.js';
import { readParkAnswer, PARK_LIMITS } from '../../js/lib/hud-park.js';
import { ROUTE_LIMITS } from '../../js/lib/hud-route.js';
import { parkAnswer, refusal, RIDES } from './test-park.js';

const STOP = { title: 'Hinokuni Theme Park', venue: 'Hinokuni Bay Resort', lat: 32.7906, lng: 130.7335 };
const TARGET = { tripId: 'trip-1', key: 'stop:b4', stop: STOP };
const OTHER = { tripId: 'trip-1', key: 'stop:c1', stop: { title: 'Kumamoto Water Park', venue: '', lat: null, lng: null } };
const GAP = ROUTE_LIMITS.askGapMs;
const MINUTE = PARK_LIMITS.freshMs;

function setup(answer = parkAnswer()) {
  const made = { ms: 1000000, asked: [], notes: [], draws: 0, unlinked: 0, answer };
  made.rides = createRides({
    now: () => made.ms,
    fetchPark: async (stop) => { made.asked.push(stop); const given = typeof made.answer === 'function' ? await made.answer() : made.answer; return given === 'offline' ? { kind: 'offline' } : readParkAnswer(given) ?? { kind: 'failed' }; },
    onChange: () => { made.draws += 1; }, onUnlinked: () => { made.unlinked += 1; }, note: (kind, data) => made.notes.push([kind, data]),
  });
  made.state = () => made.rides.current().state;
  return made;
}

describe('when the feed is asked for', () => {
  it('opening the page asks nothing; the draw that follows asks once, and no draw after it asks again within a minute', async () => {
    const made = setup();
    made.rides.open(TARGET);
    expect([made.asked, made.state()]).toEqual([[], 'asking']);
    expect(await made.rides.want()).toBe(true);
    expect([made.asked, made.state(), made.rides.current().rides.map((ride) => ride.name)]).toEqual([[STOP], 'up', RIDES.map((ride) => ride.name)]);
    for (const later of [1000, 15000, MINUTE - 20000]) { made.ms += later; expect(await made.rides.want()).toBe(false); }
    expect(made.asked).toHaveLength(1);
  });

  it('asks again once what is held is a minute old, while the page is up, and never when it is not', async () => {
    const made = setup();
    made.rides.open(TARGET);
    await made.rides.want();
    made.ms += MINUTE;
    expect(await made.rides.want()).toBe(true);
    made.ms += MINUTE;
    made.rides.leave();
    expect([await made.rides.want(), await made.rides.load(), made.asked.length]).toEqual([false, false, 2]);
    // Opened again: what is held shows at once, and the draw asks because it is old.
    made.rides.open(TARGET);
    expect(made.state()).toBe('up');
    expect([await made.rides.want(), made.asked.length]).toEqual([true, 3]);
  });

  it('one request at a time, and the list stays up while the next one is on its way', async () => {
    let release;
    const made = setup();
    made.rides.open(TARGET);
    await made.rides.want();
    made.ms += MINUTE;
    made.answer = () => new Promise((resolve) => { release = () => resolve(parkAnswer(RIDES.slice(0, 2))); });
    const flying = made.rides.want();
    await Promise.resolve();
    expect([await made.rides.want(), made.state(), made.rides.current().rides.length, made.rides.current().askable]).toEqual([false, 'up', RIDES.length, false]);
    release();
    await flying;
    expect([made.asked.length, made.rides.current().rides.length]).toEqual([2, 2]);
  });

  it('a tap asks only on a page with no list, and only after the pause of a Route page', async () => {
    const made = setup('offline');
    made.rides.open(TARGET);
    expect(await made.rides.load()).toBe(false);          // still to be asked for the first time: the draw does that
    await made.rides.want();
    expect([made.state(), made.rides.current().askable]).toEqual(['offline', false]);
    made.ms += GAP - 1;
    expect([await made.rides.load(), await made.rides.want(), made.asked.length]).toEqual([false, false, 1]);
    made.ms += 1;
    made.answer = parkAnswer();
    expect(made.rides.current().askable).toBe(true);
    expect([await made.rides.load(), made.state(), made.asked.length]).toEqual([true, 'up', 2]);
    made.ms += GAP;
    expect(await made.rides.load()).toBe(false);          // a list is up: the tap opens a ride, it asks nothing
  });
});

describe('each state', () => {
  it('reads every answer as its state, and offers a retry in all of them but the list', async () => {
    const cases = [[refusal('none'), 'none'], [refusal('setup'), 'setup'], [refusal('service'), 'failed'], ['offline', 'offline'], [{ nonsense: true }, 'failed'], [() => { throw new Error('boom'); }, 'failed'], [parkAnswer(), 'up']];
    for (const [answer, state] of cases) {
      const made = setup(answer);
      made.rides.open(TARGET);
      await made.rides.want();
      expect([state, made.state()]).toEqual([state, state]);
      expect(RIDES_RETRY.includes(state)).toBe(state !== 'up');
    }
  });

  it('a link the function does not know reads Failed and tells the plugin to read the feed', async () => {
    const made = setup({ v: 1, linked: false });
    made.rides.open(TARGET);
    await made.rides.want();
    expect([made.state(), made.unlinked, made.rides.holds()]).toEqual(['failed', 1, false]);
  });

  it('a page opened again within the pause shows the same failure and asks nothing; after it, it asks anew', async () => {
    const made = setup(refusal('none'));
    made.rides.open(TARGET);
    await made.rides.want();
    made.rides.leave();
    made.ms += 5000;
    made.rides.open(TARGET);
    expect([made.state(), await made.rides.want(), made.asked.length]).toEqual(['none', false, 1]);
    made.rides.leave();
    made.ms += GAP;
    made.rides.open(TARGET);
    expect([made.state(), await made.rides.want(), made.asked.length]).toEqual(['asking', true, 2]);
  });

  it('a list under ten minutes old stays up over an ask that failed and says it is stale; an older one gives way', async () => {
    const made = setup();
    made.rides.open(TARGET);
    await made.rides.want();
    made.answer = 'offline';
    for (let minute = 1; minute <= 9; minute += 1) { made.ms += MINUTE; await made.rides.want(); expect([minute, made.state(), made.rides.current().stale]).toEqual([minute, 'up', minute >= 3]); }
    expect(made.asked).toHaveLength(10);
    made.ms += 2 * MINUTE;
    await made.rides.want();
    expect([made.state(), made.rides.holds()]).toEqual(['offline', false]);
  });

  it('says when its figures are from: the time of the feed, never later than when it was read', async () => {
    const made = setup();
    made.answer = parkAnswer(RIDES, { at: made.ms - 5 * MINUTE });
    made.rides.open(TARGET);
    await made.rides.want();
    expect([made.rides.current().readAt, made.rides.current().stale]).toEqual([made.ms - 5 * MINUTE, true]);
    made.rides.drop();
    made.answer = parkAnswer(RIDES, { at: made.ms + 5 * MINUTE });
    made.rides.open(TARGET);
    await made.rides.want();
    expect([made.rides.current().readAt, made.rides.current().stale]).toEqual([made.ms, false]);
  });
});

describe('what is held, and for how long', () => {
  async function held() {
    const made = setup();
    made.rides.open(TARGET);
    await made.rides.want();
    return made;
  }

  it('is held for the stop it was asked for: a ride is found by its id for that stop alone', async () => {
    const made = await held();
    const [first] = made.rides.current().rides;
    expect(made.rides.ride('trip-1', 'stop:b4', first.id)).toEqual(first);
    expect([made.rides.ride('trip-1', 'stop:c1', first.id), made.rides.ride('trip-2', 'stop:b4', first.id), made.rides.ride('trip-1', 'stop:b4', 'no such ride')]).toEqual([null, null, null]);
    expect(made.rides.ids('trip-1')).toEqual({ 'stop:b4': made.rides.current().rides.map((ride) => ride.id) });
    expect(made.rides.ids('trip-2')).toEqual({});
  });

  it('stays when the page is left, and goes with drop, with another trip, with another stop and when the stop changed in the plan', async () => {
    const left = await held();
    left.rides.leave();
    expect(left.rides.holds()).toBe(true);
    const dropped = await held();
    dropped.rides.drop();
    expect([dropped.rides.holds(), dropped.state()]).toEqual([false, null]);
    const moved = await held();
    moved.rides.keepTrip('trip-1');
    expect(moved.rides.holds()).toBe(true);
    moved.rides.keepTrip('trip-2');
    expect(moved.rides.holds()).toBe(false);
    const other = await held();
    other.rides.open(OTHER);
    expect([other.rides.holds(), other.state()]).toEqual([false, 'asking']);
    const edited = await held();
    edited.rides.leave();
    edited.rides.open({ ...TARGET, stop: { ...STOP, venue: 'Another venue' } });
    expect(edited.rides.holds()).toBe(false);
  });

  it('an answer that lands after a drop is thrown away', async () => {
    let release;
    const made = setup(() => new Promise((resolve) => { release = () => resolve(parkAnswer()); }));
    made.rides.open(TARGET);
    const flying = made.rides.want();
    await Promise.resolve();
    made.rides.drop();
    release();
    await flying;
    expect([made.rides.holds(), made.state()]).toEqual([false, null]);
  });
});

describe('what Diagnostics is told', () => {
  it('the states and how each request ended, with the count of rides: never a name or a coordinate', async () => {
    const made = setup();
    made.rides.open(TARGET);
    await made.rides.want();
    made.ms += MINUTE;
    made.answer = refusal('none');
    await made.rides.want();
    made.ms += 11 * MINUTE;
    made.answer = 'offline';
    await made.rides.want();
    made.ms += GAP;
    made.answer = () => { throw new Error('Comet Coaster at 32.7906, 130.7335'); };
    await made.rides.load();
    expect(made.notes.map(([kind, data]) => [kind, data.error ? { ...data, error: 'thrown' } : data])).toEqual([
      ['rides.state', { state: 'asking' }], ['rides.answer', { out: 'rides', reason: null, count: RIDES.length }], ['rides.state', { state: 'up' }],
      ['rides.state', { state: 'asking' }], ['rides.answer', { out: 'refused', reason: 'none', count: null }],
      ['rides.state', { state: 'asking' }], ['rides.answer', { out: 'offline', reason: null, count: null }], ['rides.state', { state: 'offline' }],
      ['rides.state', { state: 'asking' }], ['rides.answer', { out: 'threw', error: 'thrown' }], ['rides.state', { state: 'failed' }],
    ]);
    // What a note is handed, and what the sanitiser lets through of it.
    const told = JSON.stringify(made.notes.filter(([, data]) => !data.error));
    for (const secret of ['Hinokuni', 'Comet', 'River', '32.79', '130.73', ...RIDES.map((ride) => String(ride.lat))]) expect([secret, told.includes(secret)]).toEqual([secret, false]);
    const sent = JSON.stringify(made.notes.map(([, data]) => clean(data)));
    for (const secret of ['Hinokuni', 'Comet', '32.79', '130.73']) expect([secret, sent.includes(secret)]).toEqual([secret, false]);
  });

  it('the count of rides is a field the sanitiser knows, a whole number', () => {
    expect(FIELDS).toContain('count');
    expect(clean({ out: 'rides', reason: null, count: 30 })).toEqual({ out: 'rides', reason: null, count: 30 });
    expect(clean({ out: 'rides', name: 'Comet Coaster', lat: 32.7906, park: 'Hinokuni', rides: RIDES })).toEqual({ out: 'rides' });
  });
});
