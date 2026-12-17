// The state of the walking route, and the rule that a position is sent by Ask alone. Invented places.
import { describe, it, expect } from 'vitest';
import { createRoute, QUIET_STATES } from './route.js';
import { defaultHasGlyph } from '../../js/lib/hud-text.js';
import { CORNER, offset, ellRoute, answerOf } from '../../js/lib/hud-route-test-kit.js';
import { readRouteAnswer } from '../../js/lib/hud-route.js';

const END = offset(CORNER, 300, 200);
const STOP = { tripId: 'trip-1', key: 'stop:b3', to: END };
const OTHER = { tripId: 'trip-1', key: 'stop:b4', to: offset(CORNER, 900, 900) };
const reading = (north, east, ageMs = 1000, accuracy = 8) => ({ ...offset(CORNER, north, east), accuracy, heading: null, ageMs });
const ROUTE = readRouteAnswer(answerOf(ellRoute()));

function setup({ answer = ROUTE, at = reading(0, 0) } = {}) {
  const world = { ms: 5000000, fix: at, answer, once: null, sent: [], reads: 0, changes: 0, unlinked: 0 };
  const route = createRoute({
    now: () => world.ms, fix: () => world.fix, hasGlyph: defaultHasGlyph,
    readOnce: async () => { world.reads += 1; if (world.once !== null) world.fix = world.once; },
    fetchRoute: async (points) => { world.sent.push(points); if (world.answer instanceof Error) throw world.answer; return typeof world.answer === 'function' ? world.answer() : world.answer; },
    onChange: () => { world.changes += 1; }, onUnlinked: () => { world.unlinked += 1; },
  });
  return { route, world };
}
const stateOf = (route) => route.current().state;

describe('the Route page of a stop', () => {
  it('opens Ready and sends nothing, however often it is opened or looked at', () => {
    const { route, world } = setup();
    expect(stateOf(route)).toBeNull();
    route.open(STOP);
    route.open(STOP);
    route.update();
    expect(route.current()).toEqual({ state: 'ready', pages: 1, route: null, prog: null, progAt: null, stale: false, askable: true, found: null, from: null, againAt: null });
    expect(world.sent).toEqual([]);
    expect(world.reads).toBe(0);
  });

  it('Ask sends exactly one request: the point of the phone and of the stop, nothing else', async () => {
    const { route, world } = setup();
    route.open(STOP);
    expect(await route.ask()).toBe(true);
    expect(world.sent).toEqual([{ from: { lat: world.fix.lat, lng: world.fix.lng }, to: END, board: null, mode: 'walk' }]);
    const now = route.current();
    expect(now.state).toBe('up');
    expect(now.pages).toBe(2);
    expect(Math.round(now.prog.toGoM)).toBe(500);
    expect(now.stale).toBe(false);
    expect(world.changes).toBe(2);
  });

  it('shows Asking while the answer is on its way, and a second Ask then sends nothing', async () => {
    let answerNow = null;
    const { route, world } = setup({ answer: () => new Promise((resolve) => { answerNow = resolve; }) });
    route.open(STOP);
    const first = route.ask();
    await Promise.resolve();
    expect(stateOf(route)).toBe('asking');
    expect(await route.ask()).toBe(false);
    answerNow(ROUTE);
    await first;
    expect(stateOf(route)).toBe('up');
    expect(world.sent).toHaveLength(1);
  });

  it('a second Ask within 15 seconds of a request sends none; after them it does', async () => {
    const { route, world } = setup({ answer: { kind: 'offline' } });
    route.open(STOP);
    expect(route.current().askable).toBe(true);
    await route.ask();
    expect(stateOf(route)).toBe('offline');
    world.ms += 14000;
    // The page is told, so it offers no tap that would do nothing.
    expect(route.current().askable).toBe(false);
    expect(await route.ask()).toBe(false);
    expect(world.sent).toHaveLength(1);
    world.ms += 1000;
    expect(route.current().askable).toBe(true);
    expect(await route.ask()).toBe(true);
    expect(world.sent).toHaveLength(2);
  });

  it('a reading older than 30 seconds: one single reading is awaited first, and that one is sent', async () => {
    const { route, world } = setup({ at: reading(0, 0, 31000) });
    world.once = reading(50, 0, 0);
    route.open(STOP);
    await route.ask();
    expect(world.reads).toBe(1);
    expect(world.sent[0].from).toEqual({ lat: world.once.lat, lng: world.once.lng });
  });

  it('no position: nothing is sent, and the next tap may try at once', async () => {
    const { route, world } = setup({ at: null });
    route.open(STOP);
    expect(await route.ask()).toBe(false);
    expect([stateOf(route), world.reads, world.sent.length]).toEqual(['no-position', 1, 0]);
    world.fix = reading(0, 0, 31000);
    world.once = reading(0, 0, 40000);
    await route.ask();
    expect([stateOf(route), world.sent.length]).toEqual(['no-position', 0]);
    world.once = reading(0, 0, 0);
    expect(await route.ask()).toBe(true);
  });

  it('here and too far are decided on the phone: nothing is sent, and a tap then asks nothing', async () => {
    const near = setup({ at: reading(290, 200) });
    near.route.open(STOP);
    expect(await near.route.ask()).toBe(false);
    expect([stateOf(near.route), near.world.sent.length]).toEqual(['here', 0]);
    const far = setup({ at: reading(-100500, 0) });
    far.route.open(STOP);
    await far.route.ask();
    expect([stateOf(far.route), far.world.sent.length]).toEqual(['far', 0]);
    // A walk to a start is held to the walk of the Start rule, whatever the list offered.
    const start = setup({ at: reading(-3500, 0) });
    start.route.open({ ...STOP, opt: 0, mode: 'walk', maxM: 3000 });
    await start.route.ask();
    expect([stateOf(start.route), start.world.sent.length]).toEqual(['far', 0]);
    far.world.fix = reading(0, 0);
    expect(await far.route.ask()).toBe(false);
    expect(far.world.sent).toEqual([]);
    expect(QUIET_STATES).toEqual(['asking', 'here', 'far', 'arrived']);
  });

  it.each([
    [{ kind: 'refused', reason: 'far' }, 'far'], [{ kind: 'refused', reason: 'none' }, 'none'], [{ kind: 'refused', reason: 'busy' }, 'busy'],
    [{ kind: 'refused', reason: 'setup' }, 'setup'], [{ kind: 'refused', reason: 'service' }, 'failed'], [{ kind: 'offline' }, 'offline'],
    [{ kind: 'failed' }, 'failed'], [null, 'failed'], [new Error('broken'), 'failed'],
  ])('the answer %j lands in %s', async (answer, state) => {
    const { route, world } = setup({ answer });
    route.open(STOP);
    await route.ask();
    expect(stateOf(route)).toBe(state);
    expect(route.holds()).toBe(false);
    expect(world.unlinked).toBe(0);
  });

  it('a link that is no longer one reads Failed and tells the plugin, which reads the feed', async () => {
    const { route, world } = setup({ answer: { kind: 'unlinked' } });
    route.open(STOP);
    await route.ask();
    expect([stateOf(route), world.unlinked]).toEqual(['failed', 1]);
  });
});

describe('following the route', () => {
  async function up(given) {
    const made = setup(given);
    made.route.open(STOP);
    await made.route.ask();
    return made;
  }

  it('each reading moves the place along it, with no request', async () => {
    const { route, world } = await up();
    world.fix = reading(120, 0, 0);
    route.update();
    expect(Math.round(route.current().prog.toTurnM)).toBe(180);
    expect(world.sent).toHaveLength(1);
  });

  it('off route at the third reading beyond it; it never asks by itself; a reading back on it recovers', async () => {
    const { route, world } = await up();
    for (const east of [60, 70, 80]) { world.fix = reading(150, east, 0); route.update(); }
    expect(stateOf(route)).toBe('off');
    world.ms += 600000;
    world.fix = reading(150, 90, 0);
    route.update();
    expect(world.sent).toHaveLength(1);
    world.fix = reading(160, 5, 0);
    route.update();
    expect(stateOf(route)).toBe('up');
    expect(world.sent).toHaveLength(1);
  });

  it('off route, Ask is one new request from where the wearer now is', async () => {
    const { route, world } = await up();
    for (const east of [60, 70, 80]) { world.fix = reading(150, east, 0); route.update(); }
    world.ms += 20000;
    await route.ask();
    expect(world.sent).toHaveLength(2);
    expect(world.sent[1].from).toEqual({ lat: world.fix.lat, lng: world.fix.lng });
  });

  it.each([
    ['no-position', () => null], ['far', () => reading(109000, 0, 0)], ['weak', () => reading(150, 80, 0, 900)],
  ])('off route, an Ask the phone refuses shows %s and sends nothing: the old route does not hide it', async (state, at) => {
    const { route, world } = await up();
    for (const east of [60, 70, 80]) { world.fix = reading(150, east, 0); route.update(); }
    world.ms += 20000;
    world.fix = at();
    world.once = at();
    expect(await route.ask()).toBe(false);
    expect([stateOf(route), route.holds()]).toEqual([state, false]);
    expect(world.sent).toHaveLength(1);
    // Nothing was sent, so the next tap may ask at once.
    expect(route.current().askable).toBe(true);
  });

  it('arrival drops the route and says Arrived', async () => {
    const { route, world } = await up();
    world.fix = reading(300, 190, 0);
    route.update();
    expect([stateOf(route), route.holds()]).toEqual(['arrived', false]);
    expect(await route.ask()).toBe(false);
  });

  it('is stale after 45 seconds without a reading', async () => {
    const { route, world } = await up();
    world.ms += 44000;
    expect(route.current().stale).toBe(false);
    world.ms += 2000;
    expect(route.current().stale).toBe(true);
  });
});

describe('what is held, and when it is dropped', () => {
  async function held() {
    const made = setup();
    made.route.open(STOP);
    await made.route.ask();
    return made;
  }

  it('leaving and opening the same stop again within the hour shows the route with no request', async () => {
    const { route, world } = await held();
    route.leave();
    expect(stateOf(route)).toBeNull();
    world.ms += 59 * 60000;
    route.open(STOP);
    expect(stateOf(route)).toBe('up');
    expect(world.sent).toHaveLength(1);
  });

  it('after 60 minutes it is gone and the page is Ready again, with no request', async () => {
    const { route, world } = await held();
    world.ms += 60 * 60000 + 1;
    expect([stateOf(route), route.holds()]).toEqual(['ready', false]);
    expect(world.sent).toHaveLength(1);
  });

  it('another stop opens Ready and keeps the route until Ask there, which drops it', async () => {
    const { route, world } = await held();
    route.open({ ...OTHER, to: offset(CORNER, 200, 300) });
    expect([stateOf(route), route.holds()]).toEqual(['ready', true]);
    world.ms += 20000;
    world.answer = { kind: 'refused', reason: 'none' };
    await route.ask();
    expect([stateOf(route), route.holds()]).toEqual(['none', false]);
    route.open(STOP);
    expect(stateOf(route)).toBe('ready');
  });

  it('a stop whose place moved more than 25 m in the plan is another stop', async () => {
    const { route } = await held();
    route.leave();
    route.open({ ...STOP, to: offset(END, 20, 0) });
    expect(stateOf(route)).toBe('up');
    route.leave();
    route.open({ ...STOP, to: offset(END, 30, 0) });
    expect([stateOf(route), route.holds()]).toEqual(['ready', false]);
  });

  it('another trip drops it; the same trip keeps it', async () => {
    const { route } = await held();
    route.keepTrip('trip-1');
    expect(route.holds()).toBe(true);
    route.keepTrip('trip-2');
    expect(route.holds()).toBe(false);
  });

  it('drop forgets everything, and an answer still on its way is thrown away', async () => {
    let answerNow = null;
    const { route, world } = setup({ answer: () => new Promise((resolve) => { answerNow = resolve; }) });
    route.open(STOP);
    const asked = route.ask();
    await Promise.resolve();
    route.drop();
    answerNow(ROUTE);
    await asked;
    expect([stateOf(route), route.holds()]).toEqual([null, false]);
    route.open(STOP);
    expect(stateOf(route)).toBe('ready');
    expect(world.sent).toHaveLength(1);
  });

  it('an answer for a stop the wearer has left is kept for that stop, and shows on return', async () => {
    let answerNow = null;
    const { route } = setup({ answer: () => new Promise((resolve) => { answerNow = resolve; }) });
    route.open(STOP);
    const asked = route.ask();
    await Promise.resolve();
    route.leave();
    answerNow(ROUTE);
    await asked;
    route.open(STOP);
    expect(stateOf(route)).toBe('up');
  });
});

describe('a reading that comes after the wearer has left the Route page', () => {
  it('sends nothing, for the page left and for another stop opened meanwhile', async () => {
    for (const after of [(route) => route.leave(), (route) => { route.leave(); route.open(OTHER); }]) {
      const world = { fix: null, sent: [], land: null };
      const route = createRoute({
        now: () => 5000000, fix: () => world.fix, hasGlyph: defaultHasGlyph,
        readOnce: () => new Promise((done) => { world.land = () => { world.fix = reading(0, 0); done(); }; }),
        fetchRoute: async (points) => { world.sent.push(points); return ROUTE; },
      });
      route.open(STOP);
      const asked = route.ask();
      after(route);
      world.land();
      expect([await asked, world.sent]).toEqual([false, []]);
    }
  });
});

describe('where a route starts when the phone has no reading good enough', () => {
  const PRIOR = { ...offset(CORNER, 40, 40), name: 'Mill Lane Market' };
  const made = ({ fix = null, last = null, prior = PRIOR } = {}) => {
    const world = { sent: [] };
    world.route = createRoute({ now: () => 5000000, fix: () => fix, last: () => last, hasGlyph: defaultHasGlyph, readOnce: async () => {}, fetchRoute: async (points) => { world.sent.push(points); return ROUTE; } });
    world.route.open({ ...STOP, prior });
    return world;
  };

  it('a walk too starts from a reading good to 500 m; else from the last good one of the hour; else from the stop before; else it is refused', async () => {
    const rough = made({ fix: reading(0, 0, 1000, 400) });
    expect([await rough.route.ask(), rough.route.current().from]).toEqual([true, null]);

    const kept = made({ fix: reading(0, 0, 1000, 900), last: { ...offset(CORNER, 10, 10), accuracy: 20, ageMs: 7 * 60000 } });
    expect(await kept.route.ask()).toBe(true);
    expect([kept.sent[0].from, kept.route.current().from]).toEqual([offset(CORNER, 10, 10), { kind: 'last', ago: 7 }]);

    const before = made({ last: { ...offset(CORNER, 10, 10), accuracy: 20, ageMs: 61 * 60000 } });
    expect(await before.route.ask()).toBe(true);
    expect([before.sent[0].from, before.route.current().from]).toEqual([{ lat: PRIOR.lat, lng: PRIOR.lng }, { kind: 'prior', name: 'Mill Lane Market' }]);

    const none = made({ prior: null });
    expect([await none.route.ask(), none.sent, none.route.current().state]).toEqual([false, [], 'no-position']);
  });
});
