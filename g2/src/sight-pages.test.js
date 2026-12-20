// The pages and the phone page out of sight (1.1.9), under fakes: a find round the last good
// reading, the page that is judged again when a reading comes (and sends nothing), the Phone fact
// on the three screens, and the last step of the probe. Invented names and places.
import { describe, it, expect } from 'vitest';
import { createStart } from './start.js';
import { createRoute } from './route.js';
import { createTransit } from './transit.js';
import { createDiag, DIAG, FIELDS, clean } from './diag.js';
import { routeScreen, transitScreen, startScreen } from './views.js';
import { specProblems } from './spec-check.js';
import { WORDS } from './words.js';
import { fakeMeasure, shapedMeasure, ORIGIN, TOKEN } from './test-kit.js';
import { seasonAt, factsOf, LOOKS, DRAWN, VIEW, lines, footParts } from './test-models.js';
import { stopOptions } from '../../js/lib/hud-options.js';
import { defaultHasGlyph } from '../../js/lib/hud-text.js';
import { ROUTE_LIMITS as L } from '../../js/lib/hud-route.js';

const NEAR = { lat: 43.0621, lng: 141.3544 };
const STOP = { lat: 43.07, lng: 141.36 };
const HERE = { lat: 43.05, lng: 141.35, accuracy: 9 };
const settle = () => new Promise((resolve) => { setTimeout(resolve, 0); });
// A phone whose reading and last good reading the test sets; every request is recorded.
function world() {
  const made = { fix: null, last: null, sent: [], notes: [], answer: { kind: 'refused', reason: 'none' } };
  const send = async (asked) => { made.sent.push(asked); return made.answer; };
  const common = { now: () => 1000000, fix: () => made.fix, readOnce: async () => {}, note: (kind, data) => made.notes.push([kind, data]) };
  made.start = createStart({ ...common, lastGood: () => made.last, fetchStart: send });
  made.route = createRoute({ ...common, last: () => made.last, fetchRoute: send, hasGlyph: defaultHasGlyph });
  made.transit = createTransit({ ...common, last: () => made.last, fetchTransit: send });
  return made;
}
const WAY = { tripId: 't1', key: 'stop:a', opt: 0, name: 'Mill Lane', mode: 'bus', near: null, place: STOP };

describe('a find round the wearer with no fresh reading', () => {
  it('goes by the last good reading of the hour, and by an old reading held never', async () => {
    const made = world();
    made.fix = { ...HERE, lat: 43.0, ageMs: L.fixFreshMs + 1 };
    made.last = { ...HERE, ageMs: 20 * 60000 };
    made.answer = { kind: 'found', to: { lat: 43.0687, lng: 141.3508, name: 'Mill Lane' } };
    made.start.open(WAY);
    expect(await made.start.find({ wide: true })).toBe(true);
    expect(made.sent).toEqual([{ find: { name: 'Mill Lane', mode: 'bus' }, near: { lat: HERE.lat, lng: HERE.lng } }]);
    expect(made.notes[0]).toEqual(['start.check', { check: 'ok', fix: true, ageMs: L.fixFreshMs + 1, accM: 9, wide: true, lastAgeMs: 20 * 60000, used: 'last' }]);
    expect(made.start.current(WAY).state).toBe('found');
  });

  it('a fresh reading is used before it; a last good reading older than the hour is not used: No position, nothing sent', async () => {
    const fresh = world();
    fresh.fix = { ...HERE, lat: 43.06, ageMs: 1000 };
    fresh.last = { ...HERE, ageMs: 60000 };
    fresh.start.open(WAY);
    await fresh.start.find({ wide: true });
    expect(fresh.sent[0].near).toEqual({ lat: 43.06, lng: HERE.lng });
    const old = world();
    old.last = { ...HERE, ageMs: L.lastGoodMs + 1 };
    old.start.open(WAY);
    expect(await old.start.find({ wide: true })).toBe(false);
    expect([old.sent, old.start.current(WAY).state]).toEqual([[], 'no-position']);
    expect(old.notes[0][1]).toMatchObject({ check: 'no-position', used: 'none' });
  });

  it('the tap that opens a page still sends no position, and a last good reading far from the stop looks for nothing', async () => {
    const made = world();
    made.last = { ...HERE, ageMs: 60000 };
    made.start.open(WAY);
    expect(await made.start.find()).toBe(false);
    made.last = { lat: 35, lng: 139, accuracy: 9, ageMs: 60000 };   // hundreds of kilometres from the stop
    expect(await made.start.find({ wide: true })).toBe(false);
    expect(made.sent).toEqual([]);
  });
});

describe('a page that said it had no reading, when one comes', () => {
  it('Start: offers its find again, and sends nothing', async () => {
    const made = world();
    made.start.open(WAY);
    await made.start.find({ wide: true });
    expect(made.start.current(WAY)).toMatchObject({ state: 'no-position' });
    made.start.rejudge();
    expect(made.start.current(WAY).state).toBe('no-position');   // still none
    made.fix = { ...HERE, ageMs: 0 };
    made.start.rejudge();
    expect(made.start.current(WAY)).toMatchObject({ state: 'idle', askable: true, wide: true });
    expect(made.sent).toEqual([]);
  });

  it('Route and Transit: read Ready, or Here, Too far or Weak signal as the reading says, and send nothing', async () => {
    const cases = [[{ ...HERE, ageMs: 0 }, 'ready'], [{ ...STOP, accuracy: 9, ageMs: 0 }, 'here'], [{ ...HERE, accuracy: 900, ageMs: 0 }, 'weak'], [{ ...HERE, ageMs: L.fixFreshMs + 1 }, 'no-position'], [null, 'no-position']];
    for (const [reading, state] of cases) {
      const made = world();
      made.route.open({ tripId: 't1', key: 'stop:a', opt: 0, to: STOP });
      made.transit.open({ tripId: 't1', key: 'stop:a', to: STOP });
      await made.route.ask();
      await made.transit.ask();
      expect([made.route.current().state, made.transit.current().state]).toEqual(['no-position', 'no-position']);
      made.fix = reading;
      made.route.rejudge();
      made.transit.rejudge();
      expect([state, made.route.current().state, made.transit.current().state]).toEqual([state, state, state]);
      expect(made.sent).toEqual([]);
      // What is told is the state alone.
      if (state !== 'no-position') expect(made.notes.slice(-2)).toEqual([['route.state', { state }], ['transit.state', { state }]]);
    }
  });

  it('a page in any other state is left as it is: a refusal of the server is not judged away', async () => {
    const made = world();
    made.fix = { ...HERE, ageMs: 0 };
    made.route.open({ tripId: 't1', key: 'stop:a', opt: 0, to: STOP });
    made.transit.open({ tripId: 't1', key: 'stop:a', to: STOP });
    await made.route.ask();
    await made.transit.ask();
    made.route.rejudge();
    made.transit.rejudge();
    expect([made.route.current().state, made.transit.current().state, made.sent.length]).toEqual(['none', 'none', 2]);
  });
});

describe('the Phone fact on the screens', () => {
  const hud = seasonAt('2027-02-09', '13:20');
  const WAYS = stopOptions({ transport_mode: 'bus', transport_options: [{ mode: 'bus', label: 'Bus 96 from Mill Lane to Harbour St', duration: '12 min', cost: '$3' }] });
  const facts = { ...factsOf(hud, 'stop:b4'), options: WAYS };
  const labels = (spec) => lines(spec, 'labels').map((line) => line.trim()).filter(Boolean);
  const values = (spec) => lines(spec, 'values').map((line) => line.trim()).filter(Boolean);
  const route = (more, look = DRAWN, measure = fakeMeasure) => routeScreen(hud, { ...VIEW, facts, route: { pages: 1, route: null, prog: null, stale: false, asOf: '', map: null, mapOff: false, askable: true, ...more } }, measure, look);
  const transit = (more, look = DRAWN, measure = fakeMeasure) => transitScreen(hud, { ...VIEW, facts, plan: WAYS[0], away: '', transit: { journey: null, since: 0, askable: true, busy: null, ...more } }, measure, look);
  const start = (more, look = DRAWN, measure = fakeMeasure) => startScreen(hud, { ...VIEW, facts, opt: 0, start: { name: 'Mill Lane', state: 'no-position', to: null, away: null, ways: [], why: null, retry: true, again: true, busy: null, sends: true, ...more } }, measure, look);

  it('stands on No position and Weak signal alone, first, and only when the page says the phone is out of sight', () => {
    for (const state of ['no-position', 'weak']) {
      expect([labels(route({ state, phone: true })), values(route({ state, phone: true }))]).toEqual([[WORDS.phone], [WORDS.openEven]]);
      expect(labels(route({ state, phone: false }))).toEqual([]);
      expect(labels(transit({ state, phone: true }))[0]).toBe(WORDS.phone);
      expect(labels(transit({ state, phone: false }))).not.toContain(WORDS.phone);
    }
    // Over the wait of 15 seconds, which keeps its row; the plan of a Transit page gives way.
    expect(labels(route({ state: 'no-position', phone: true, askable: false }))).toEqual([WORDS.phone, 'Retry']);
    expect(labels(transit({ state: 'no-position', phone: true, askable: false }))).toEqual([WORDS.phone, 'Plan', 'From', 'Retry']);
    for (const state of ['ready', 'asking', 'here', 'far', 'offline', 'none', 'busy', 'setup', 'failed']) {
      expect([state, labels(route({ state, phone: true })).includes(WORDS.phone), labels(transit({ state, phone: true })).includes(WORDS.phone)]).toEqual([state, false, false]);
    }
    expect([labels(start({ phone: true })), values(start({ phone: true }))]).toEqual([[WORDS.phone, 'To'], [WORDS.openEven, 'Harbour St']]);
    expect(labels(start({ phone: false }))).toEqual(['To']);
    for (const state of ['idle', 'unfound', 'failed', 'busy', 'asking']) expect([state, labels(start({ state, phone: true })).includes(WORDS.phone)]).toEqual([state, false]);
  });

  it('is plain letters the font has, and every page with it holds the limits of the display in every look and both fonts', () => {
    for (const words of [WORDS.phone, WORDS.openEven, WORDS.sendsLast]) expect([...words].every((char) => /[A-Za-z ]/.test(char) && defaultHasGlyph(char.codePointAt(0)))).toBe(true);
    for (const look of LOOKS) for (const measure of [fakeMeasure, shapedMeasure]) for (const askable of [true, false]) {
      for (const state of ['no-position', 'weak']) {
        expect([look.rail, specProblems(route({ state, phone: true, askable }, look, measure), measure)]).toEqual([look.rail, []]);
        expect([look.rail, specProblems(transit({ state, phone: true, askable }, look, measure), measure)]).toEqual([look.rail, []]);
      }
      expect([look.rail, specProblems(start({ phone: true, retry: askable, wait: !askable }, look, measure), measure)]).toEqual([look.rail, []]);
      expect([look.rail, specProblems(start({ state: 'found', ways: ['walk', 'transit', 'drive'], away: { metres: 1600, distance: '1.6 km', words: '1.6 km N' }, last: true }, look, measure), measure)]).toEqual([look.rail, []]);
    }
  });

  it('the footer of a Start page says Sends last position where the tap would go by the last good reading', () => {
    expect(footParts(start({ state: 'idle', last: true }))).toEqual([WORDS.tapFind, WORDS.back, WORDS.sendsLast]);
    expect(footParts(start({ state: 'idle' }))).toEqual([WORDS.tapFind, WORDS.back, WORDS.sendsPosition]);
    const found = { state: 'found', ways: ['walk', 'transit', 'drive'], away: { metres: 1600, distance: '1.6 km', words: '1.6 km N' } };
    for (const measure of [fakeMeasure, shapedMeasure]) expect(footParts(start({ ...found, last: true }, DRAWN, measure)).at(-1)).toBe(WORDS.sendsLast);
    // A find round a place of the plan sends no position, and says neither.
    expect(footParts(start({ state: 'unfound', sends: false, last: true }))).toEqual([WORDS.tapRetry, WORDS.back]);
  });
});

describe('the last step of the probe: the stream tried out of sight', () => {
  function setup({ trial, settings = { diagnostics: true, location: true } } = {}) {
    const made = { ms: 50000, posts: [], asked: [] };
    const fetchImpl = async (url, init) => { made.posts.push(JSON.parse(init.body)); return { status: 200, json: async () => ({ v: 1, ok: true }) }; };
    made.diag = createDiag({
      fetchImpl, origin: ORIGIN, now: () => made.ms, wait: () => new Promise(() => {}), state: () => ({ settings, link: TOKEN }), page: () => 'day', bridge: {}, env: { ver: '1.1.9' },
      ...(trial === undefined ? {} : { trial: (ms) => { made.asked.push(ms); return trial(ms); } }),
    });
    made.events = async () => { for (let i = 0; i < 20; i += 1) await settle(); made.ms += DIAG.gapMs; await made.diag.tick(); return made.posts.flatMap((post) => post.events); };
    return made;
  }

  it('runs after the reading of the WebView, for 30 s, and tells counts alone', async () => {
    const made = setup({ trial: async () => ({ started: true, heard: 3, kept: 2, latitude: 43.123456, name: 'Mill Lane' }) });
    expect(await made.diag.probe()).toBe(true);
    const events = await made.events();
    expect(events.map((event) => event.k).slice(-3)).toEqual(['probe.browser', 'probe.stream', 'probe.end']);
    expect(events.find((event) => event.k === 'probe.stream').d).toEqual({ pg: 'day', timeoutMs: 30000, ms: 0, out: 'ran', started: true, heard: 3, kept: 2 });
    expect([made.asked, DIAG.trialMs]).toEqual([[30000], 30000]);
    expect(JSON.stringify(made.posts)).not.toMatch(/43\.12|Mill/);
  });

  it('a trial whose stream the Route page replaced says so, with no counts', async () => {
    const made = setup({ trial: async () => ({ replaced: true }) });
    await made.diag.probe();
    expect((await made.events()).find((event) => event.k === 'probe.stream').d).toEqual({ pg: 'day', timeoutMs: 30000, ms: 0, out: 'replaced' });
  });

  it('a trial that is not made (the page in front, a stream that runs) leaves no row, and a plugin without one probes as 1.1.8 did', async () => {
    for (const trial of [() => null, undefined]) {
      const made = setup({ trial });
      await made.diag.probe();
      expect((await made.events()).map((event) => event.k).slice(-2)).toEqual(['probe.browser', 'probe.end']);
    }
  });

  it('with Diagnostics or Location off no trial is asked for', async () => {
    for (const settings of [{ diagnostics: false, location: true }, { diagnostics: true, location: false }]) {
      const made = setup({ trial: async () => ({ started: true, heard: 1, kept: 1 }), settings });
      expect(await made.diag.probe()).toBe(false);
      expect(made.asked).toEqual([]);
    }
  });

  it('the new fields are counts and shapes: whole numbers, never a text or a coordinate', () => {
    expect(FIELDS).toEqual(expect.arrayContaining(['visN', 'hidN']));
    expect(clean({ visN: 3.7, hidN: 43.123456, heard: 2 })).toEqual({ visN: 4, hidN: 43, heard: 2 });
    expect(clean({ visN: { lat: 1 }, hidN: [43.1] })).toEqual({});
  });
});
