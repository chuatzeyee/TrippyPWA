// The state of a journey by public transport, and the rule about sending a position: under a fake
// clock, a fake reading and a fake request. Invented places.
import { describe, it, expect } from 'vitest';
import { createTransit } from './transit.js';
import { readTransit } from '../../js/lib/hud-transit.js';
import { TAMPINES } from '../../js/lib/hud-transit-test-kit.js';

const STOP = { tripId: 'trip-1', key: 'stop:x', to: { lat: 10.05, lng: 20.05 } };
const HERE = { lat: 10, lng: 20, accuracy: 12, ageMs: 2000 };
const JOURNEY = readTransit({ ...TAMPINES, wait: 10 });
const GOOD = { kind: 'transit', transit: JOURNEY };

function setup({ fix = HERE, answer = GOOD, read = null } = {}) {
  const made = { ms: 1000000, fix, answer, sent: [], reads: 0, changes: 0, unlinked: 0 };
  made.transit = createTransit({
    now: () => made.ms, fix: () => made.fix, onChange: () => { made.changes += 1; }, onUnlinked: () => { made.unlinked += 1; },
    readOnce: async () => { made.reads += 1; if (read) made.fix = read; },
    fetchTransit: async (points) => { made.sent.push(points); if (made.answer instanceof Error) throw made.answer; return made.answer; },
  });
  return made;
}

describe('createTransit', () => {
  it('opens ready and sends nothing; ask sends the point of the reading and of the stop, once', async () => {
    const made = setup();
    expect(made.transit.current().state).toBeNull();
    made.transit.open(STOP);
    expect([made.transit.current().state, made.sent]).toEqual(['ready', []]);
    expect(await made.transit.ask()).toBe(true);
    expect(made.sent).toEqual([{ from: { lat: 10, lng: 20 }, to: STOP.to }]);
    expect(made.transit.current()).toMatchObject({ state: 'up', journey: JOURNEY, since: 0 });
    // With a journey up a tap asks nothing more.
    made.ms += 60000;
    expect([await made.transit.ask(), made.sent.length, made.transit.current().since]).toEqual([false, 1, 1]);
  });

  it('asks nothing without a page, and nothing twice at once or within 15 seconds', async () => {
    const made = setup({ answer: { kind: 'refused', reason: 'none' } });
    expect(await made.transit.ask()).toBe(false);
    made.transit.open(STOP);
    const [first, second] = await Promise.all([made.transit.ask(), made.transit.ask()]);
    expect([first, second, made.sent.length, made.transit.current().state, made.transit.current().askable]).toEqual([true, false, 1, 'none', false]);
    made.ms += 14999;
    expect(await made.transit.ask()).toBe(false);
    made.ms += 1;
    expect([made.transit.current().askable, await made.transit.ask(), made.sent.length]).toEqual([true, true, 2]);
  });

  it('decides on the phone first: no reading, an old or rough one, a stop that is here or too far send nothing', async () => {
    const cases = [[null, 'no-position'], [{ ...HERE, ageMs: 31000 }, 'no-position'], [{ ...HERE, accuracy: 501 }, 'weak'], [{ ...HERE, lat: 10.05, lng: 20.05 }, 'here'], [{ ...HERE, lat: 14 }, 'far']];
    for (const [fix, state] of cases) {
      const made = setup({ fix });
      made.transit.open(STOP);
      expect([await made.transit.ask(), made.transit.current().state, made.sent]).toEqual([false, state, []]);
    }
  });

  it('waits for one reading when the one held is old or missing, and sends the new one', async () => {
    const made = setup({ fix: null, read: HERE });
    made.transit.open(STOP);
    expect([await made.transit.ask(), made.reads, made.sent.length]).toEqual([true, 1, 1]);
  });

  it('reads each refusal, no network, no answer and a thrown request as its state; a busy function says when', async () => {
    const cases = [[{ kind: 'refused', reason: 'none' }, 'none'], [{ kind: 'refused', reason: 'setup' }, 'setup'], [{ kind: 'refused', reason: 'far' }, 'far'], [{ kind: 'refused', reason: 'service' }, 'failed'],
      [{ kind: 'offline' }, 'offline'], [{ kind: 'failed' }, 'failed'], [null, 'failed'], [new Error('x'), 'failed']];
    for (const [answer, state] of cases) {
      const made = setup({ answer });
      made.transit.open(STOP);
      await made.transit.ask();
      expect([made.transit.current().state, made.transit.current().journey]).toEqual([state, null]);
    }
    const busy = setup({ answer: { kind: 'refused', reason: 'busy', again: 600, limit: 'day' } });
    busy.transit.open(STOP);
    await busy.transit.ask();
    expect(busy.transit.current()).toMatchObject({ state: 'busy', againAt: { at: busy.ms + 600000, limit: 'day' } });
  });

  it('a link that is no longer one reads failed and says so once', async () => {
    const made = setup({ answer: { kind: 'unlinked' } });
    made.transit.open(STOP);
    await made.transit.ask();
    expect([made.transit.current().state, made.unlinked]).toEqual(['failed', 1]);
  });

  it('keeps the journey while its page is up, and over a leave until it has left; then the page opens ready', async () => {
    const made = setup();
    made.transit.open(STOP);
    await made.transit.ask();
    // On the bus an hour later, the page never left: the steps are still there.
    made.ms += 3600000;
    made.transit.open(STOP);
    expect(made.transit.current().state).toBe('up');
    const again = setup();
    again.transit.open(STOP);
    await again.transit.ask();
    again.transit.leave();
    again.ms += 12 * 60000;
    again.transit.open(STOP);
    expect(again.transit.current().state).toBe('up');
    again.transit.leave();
    again.ms += 1;
    again.transit.open(STOP);
    expect([again.transit.current().state, again.transit.holds()]).toEqual(['ready', false]);
  });

  it('forgets a failure when the page is left, and the journey for another stop, a moved stop or another trip', async () => {
    const failed = setup({ answer: { kind: 'offline' } });
    failed.transit.open(STOP);
    await failed.transit.ask();
    failed.transit.leave();
    failed.transit.open(STOP);
    expect(failed.transit.current().state).toBe('ready');
    for (const other of [{ ...STOP, key: 'stop:y' }, { ...STOP, to: { lat: 10.06, lng: 20.05 } }]) {
      const made = setup();
      made.transit.open(STOP);
      await made.transit.ask();
      made.transit.leave();
      made.transit.open(other);
      expect([made.transit.current().state, made.transit.holds()]).toEqual(['ready', false]);
    }
    const trip = setup();
    trip.transit.open(STOP);
    await trip.transit.ask();
    trip.transit.keepTrip('trip-1');
    expect(trip.transit.holds()).toBe(true);
    trip.transit.keepTrip('trip-2');
    expect(trip.transit.holds()).toBe(false);
  });

  it('drop forgets everything, and an answer on its way is thrown away', async () => {
    const made = setup();
    made.transit.open(STOP);
    const asked = made.transit.ask();
    made.transit.drop();
    await asked;
    expect([made.transit.holds(), made.transit.current().state]).toEqual([false, null]);
    made.transit.open(STOP);
    expect(made.transit.current().state).toBe('ready');
  });

  it('an answer for a stop no longer on the page is kept for that stop and shows nothing here', async () => {
    const made = setup({ answer: { kind: 'refused', reason: 'none' } });
    made.transit.open(STOP);
    const asked = made.transit.ask();
    made.transit.leave();
    made.transit.open({ ...STOP, key: 'stop:y' });
    await asked;
    expect(made.transit.current().state).toBe('ready');
  });

  // The rule of the late reading: the position is sent only while the page that was tapped is up.
  describe('a reading that comes after the wearer has gone', () => {
    // A reading the test lets through when it chooses.
    function slow() {
      const made = { ms: 1000000, fix: null, sent: [], land: null };
      made.transit = createTransit({
        now: () => made.ms, fix: () => made.fix,
        readOnce: () => new Promise((done) => { made.land = () => { made.fix = HERE; done(); }; }),
        fetchTransit: async (points) => { made.sent.push(points); return GOOD; },
      });
      return made;
    }

    it('sends nothing once the page was left, and the page opens Ready again and may be asked', async () => {
      const made = slow();
      made.transit.open(STOP);
      const asked = made.transit.ask();
      expect(made.transit.current().state).toBe('asking');
      made.transit.leave();
      made.land();
      expect([await asked, made.sent]).toEqual([false, []]);
      made.transit.open(STOP);
      expect(made.transit.current()).toMatchObject({ state: 'ready', askable: true });
    });

    it('sends nothing when another stop is on the page, or the same stop was left and opened again', async () => {
      const other = slow();
      other.transit.open(STOP);
      const first = other.transit.ask();
      other.transit.open({ ...STOP, key: 'stop:y', to: { lat: 10.2, lng: 20.2 } });
      other.land();
      expect([await first, other.sent, other.transit.current().state]).toEqual([false, [], 'ready']);
      const back = slow();
      back.transit.open(STOP);
      const second = back.transit.ask();
      back.transit.leave();
      back.transit.open(STOP);
      back.land();
      expect([await second, back.sent, back.transit.current().state]).toEqual([false, [], 'ready']);
    });

    it('still sends when the wearer stayed on the page', async () => {
      const made = slow();
      made.transit.open(STOP);
      const asked = made.transit.ask();
      made.transit.open(STOP);
      made.land();
      expect([await asked, made.sent]).toEqual([true, [{ from: { lat: 10, lng: 20 }, to: STOP.to }]]);
    });
  });
});

describe('a rough reading indoors', () => {
  it('a journey is asked for from a reading good to 300 m, which a walk would refuse', async () => {
    const sent = [];
    const transit = createTransit({ now: () => 1000000, fix: () => ({ ...HERE, accuracy: 300 }), readOnce: async () => {}, fetchTransit: async (points) => { sent.push(points); return GOOD; } });
    transit.open(STOP);
    expect([await transit.ask(), sent.length, transit.current().state]).toEqual([true, 1, 'up']);
  });
});

describe('where a journey starts when the phone has no reading good enough', () => {
  const PRIOR = { lat: 10.02, lng: 20.02, name: 'Mill Lane Market' };
  const LAST = { lat: 10.01, lng: 20.01, accuracy: 20 };
  const made = ({ fix = null, last = null, prior = PRIOR } = {}) => {
    const world = { ms: 5000000, sent: [] };
    world.transit = createTransit({ now: () => world.ms, fix: () => fix, last: () => last, readOnce: async () => {}, fetchTransit: async (points) => { world.sent.push(points); return GOOD; } });
    world.transit.open({ ...STOP, prior });
    return world;
  };

  it('first the last good reading of the hour, with its age; then the stop before; else the refusal stands', async () => {
    const recent = made({ last: { ...LAST, ageMs: 12 * 60000 } });
    expect(await recent.transit.ask()).toBe(true);
    expect([recent.sent[0].from, recent.transit.current().from]).toEqual([{ lat: LAST.lat, lng: LAST.lng }, { kind: 'last', ago: 12 }]);

    const old = made({ last: { ...LAST, ageMs: 61 * 60000 } });
    expect(await old.transit.ask()).toBe(true);
    expect([old.sent[0].from, old.transit.current().from]).toEqual([{ lat: PRIOR.lat, lng: PRIOR.lng }, { kind: 'prior', name: 'Mill Lane Market' }]);

    const weak = made({ fix: { ...HERE, accuracy: 900 }, prior: null });
    expect([await weak.transit.ask(), weak.sent, weak.transit.current().state]).toEqual([false, [], 'weak']);
    const none = made({ prior: null });
    expect([await none.transit.ask(), none.sent, none.transit.current().state]).toEqual([false, [], 'no-position']);
  });

  it('a good fresh reading is always used, and the journey then names no other start', async () => {
    const live = made({ fix: HERE, last: { ...LAST, ageMs: 60000 } });
    expect(await live.transit.ask()).toBe(true);
    expect([live.sent[0].from, live.transit.current().from]).toEqual([{ lat: HERE.lat, lng: HERE.lng }, null]);
  });
});

describe('a phone too far from the stop (the plan looked at from home)', () => {
  it('starts the journey from the stop before, and stays Too far with none', async () => {
    const away = { lat: 1.3, lng: 103.8, accuracy: 10, ageMs: 1000 };
    const prior = { lat: 10.02, lng: 20.02, name: 'Mill Lane Market' };
    const run = async (given) => {
      const sent = [];
      const transit = createTransit({ now: () => 5000000, fix: () => away, last: () => away, readOnce: async () => {}, fetchTransit: async (points) => { sent.push(points); return GOOD; } });
      transit.open({ ...STOP, prior: given });
      return [await transit.ask(), sent.map((points) => points.from), transit.current().state, transit.current().from];
    };
    expect(await run(prior)).toEqual([true, [{ lat: prior.lat, lng: prior.lng }], 'up', { kind: 'prior', name: 'Mill Lane Market' }]);
    expect(await run(null)).toEqual([false, [], 'far', null]);
  });
});
