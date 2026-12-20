// Diagnostics at each boundary a reading passes: what position.js, route.js, transit.js and start.js
// tell (never a reading or a place), and the running plugin with the switch off and on. Invented
// readings and places.
import { describe, it, expect } from 'vitest';
import { createPosition, GUARD_MS } from './position.js';
import { createRoute } from './route.js';
import { createTransit } from './transit.js';
import { createStart } from './start.js';
import { defaultHasGlyph } from '../../js/lib/hud-text.js';
import { CORNER, offset, ellRoute, answerOf } from '../../js/lib/hud-route-test-kit.js';
import { readRouteAnswer } from '../../js/lib/hud-route.js';
import { TAP, TOKEN } from './test-kit.js';
import { READING, SECRETS } from './test-located.js';
import { openRoute, routed, STOP } from './test-routed.js';

const never = () => new Promise(() => {});
const settle = () => new Promise((resolve) => { setTimeout(resolve, 0); });
// What a note is handed, before the sanitiser: never a figure of a place.
const places = (notes, figures) => { const text = JSON.stringify(notes); return figures.filter((figure) => text.includes(String(figure).slice(0, 6))); };

describe('what position.js tells', () => {
  function setup({ answers = [READING], guard = never, watch = null } = {}) {
    const made = { ms: 1000000, notes: [], queue: [...answers] };
    const locate = async () => {
      const next = made.queue.length > 1 ? made.queue.shift() : made.queue[0];
      if (next instanceof Error) throw next;
      return typeof next === 'function' ? next() : next;
    };
    made.position = createPosition({ locate, now: () => made.ms, wait: guard, note: (kind, data) => made.notes.push([kind, data]), watch, unwatch: watch ? () => {} : null });
    return made;
  }
  const FIGURES = [READING.latitude, READING.longitude];

  it('asked or skipped and why: off, flying, the gap; each reason once in a row', async () => {
    const made = setup({ answers: [() => { made.ms += 700; return READING; }] });
    await made.position.ask();
    await made.position.ask();
    made.position.enable(true);
    const first = made.position.ask();
    made.position.ask();
    await first;
    await made.position.ask();
    await made.position.ask();
    expect(made.notes).toEqual([
      ['pos.skip', { why: 'off' }], ['pos.ask', { gapMs: 60000 }], ['pos.skip', { why: 'flying' }],
      ['pos.end', { kept: true, why: '', ms: 700, accM: READING.accuracy }], ['pos.skip', { why: 'gap' }],
    ]);
    expect(places(made.notes, FIGURES)).toEqual([]);
  });

  it('a reading rejected, and why: no object, no number, out of range, 0,0, a throw', async () => {
    const bad = [[null, 'not-object'], ['denied', 'not-object'], [{ latitude: '32.7991234', longitude: '130.7034567' }, 'not-number'], [{ latitude: 132.7991234, longitude: 30.7 }, 'range'], [{ latitude: 0, longitude: 0 }, 'zero'], [new Error(`at ${READING.latitude}`), 'not-object']];
    for (const [answer, why] of bad) {
      const made = setup({ answers: [answer] });
      made.position.enable(true);
      await made.position.ask(0);
      expect([why, made.notes]).toEqual([why, [['pos.ask', { gapMs: 0 }], ['pos.end', { kept: false, why, ms: 0, accM: null }]]]);
      expect(made.position.current()).toBeNull();
      expect(places(made.notes, [...FIGURES, 132.7991234])).toEqual([]);
    }
  });

  it('the guard, and an answer that comes after it', async () => {
    let answer = null;
    const made = setup({ answers: [() => new Promise((resolve) => { answer = resolve; })], guard: async () => {} });
    made.position.enable(true);
    await made.position.ask();
    answer(READING);
    await settle();
    expect(made.notes).toEqual([['pos.ask', { gapMs: 60000 }], ['pos.guard', { ms: GUARD_MS }], ['pos.end', { kept: false, why: 'late', ms: 0, accM: null }], ['pos.late', { kept: true, why: '' }]]);
    expect(made.position.current()).toMatchObject({ lat: READING.latitude });
    // Dropped meanwhile (the page closed): the answer is thrown away, and the note says so.
    const gone = setup({ answers: [() => new Promise((resolve) => { answer = resolve; })] });
    gone.position.enable(true);
    const asked = gone.position.ask();
    await settle();
    gone.position.drop();
    answer(READING);
    await asked;
    expect(gone.notes.at(-1)).toEqual(['pos.end', { kept: false, why: 'dropped' }]);
    expect(places([...made.notes, ...gone.notes], FIGURES)).toEqual([]);
  });

  it('the stream: what the host said to the start, the first reading, the count, the watchdog and the stop', async () => {
    const host = { listener: null, told: [] };
    const made = setup({ answers: [null], watch: (listener, options, tell) => { host.listener = listener; host.told.push(options); tell('stream.start', { started: true, ...options }); } });
    made.position.enable(true);
    made.position.stream(true, { intervalMs: 5000, distanceFilter: 5 });
    made.ms += 2400;
    host.listener({ latitude: 0, longitude: 0 });
    for (let i = 0; i < 3; i += 1) host.listener(READING);
    made.ms += 25000;
    made.position.watchdog(20000, 60000);
    await settle();
    made.ms += 40000;
    made.position.watchdog(20000, 60000);
    made.position.stream(false);
    expect(made.notes).toEqual([
      ['stream.start', { started: true, intervalMs: 5000, distanceFilter: 5 }], ['stream.first', { kept: false, why: 'zero', ms: 2400 }],
      ['stream.quiet', { quietMs: 25000, heard: 4 }], ['pos.ask', { gapMs: 20000 }], ['pos.end', { kept: false, why: 'not-object', ms: 0, accM: null }],
      ['stream.restart', { quietMs: 65000, heard: 4 }], ['stream.stop', { heard: 4, kept: 3 }], ['stream.start', { started: true, intervalMs: 5000, distanceFilter: 5 }], ['stream.stop', { heard: 0, kept: 0 }],
    ]);
    expect(places(made.notes, FIGURES)).toEqual([]);
    // A host whose stream call throws: the reason is told, where it was swallowed before.
    const broken = setup({ watch: () => { throw new TypeError('no stream'); } });
    broken.position.enable(true);
    broken.position.stream(true, {});
    expect(broken.notes).toEqual([['stream.start', { error: expect.any(TypeError) }]]);
  });

  it('without a note it is the position.js of before', async () => {
    const position = createPosition({ locate: async () => READING, now: () => 5, wait: never });
    position.enable(true);
    expect(await position.ask()).toBe(true);
    expect(position.current()).toMatchObject({ lat: READING.latitude, lng: READING.longitude });
  });
});

describe('what the pages tell', () => {
  const END = offset(CORNER, 300, 200);
  const PRIOR = { ...offset(CORNER, 900, 100), name: 'Hotel Sakura' };
  const FIGURES = [END.lat, END.lng, PRIOR.lat, PRIOR.lng, CORNER.lat + 0.000001, 'Sakura', 'Elm'];
  const here = (accuracy = 8, ageMs = 1000) => ({ ...offset(CORNER, 1, 1), accuracy, heading: null, ageMs });

  function made({ fix = null, last = null, answer }) {
    const world = { notes: [], fix, last, answer, sent: 0 };
    const note = (kind, data) => world.notes.push([kind, data]);
    const fetch = async () => { world.sent += 1; if (world.answer instanceof Error) throw world.answer; return world.answer; };
    const common = { now: () => 5000000, fix: () => world.fix, last: () => world.last, readOnce: async () => {}, note };
    world.route = createRoute({ ...common, hasGlyph: defaultHasGlyph, fetchRoute: fetch });
    world.transit = createTransit({ ...common, fetchTransit: fetch });
    world.start = createStart({ ...common, fetchStart: fetch });
    return world;
  }

  it('route.js: No position, Weak signal and Too far with the facts behind them, and nothing of the stop', async () => {
    const none = made({});
    none.route.open({ tripId: 't', key: 'stop:b3', to: END });
    await none.route.ask();
    expect(none.notes).toEqual([['route.check', { check: 'no-position', fix: false, ageMs: null, accM: null, lastAgeMs: null, prior: false, used: 'none' }], ['route.state', { state: 'no-position' }]]);
    const old = made({ fix: here(8, 45000) });
    old.route.open({ tripId: 't', key: 'stop:b3', to: END });
    await old.route.ask();
    expect(old.notes[0]).toEqual(['route.check', { check: 'no-position', fix: true, ageMs: 45000, accM: 8, lastAgeMs: null, prior: false, used: 'none' }]);
    // A rough reading with a last good one of the hour: the route starts there, and the note says which was used.
    const weak = made({ fix: here(900), last: { ...offset(CORNER, 2, 2), accuracy: 20, ageMs: 600000 }, answer: readRouteAnswer(answerOf(ellRoute())) });
    weak.route.open({ tripId: 't', key: 'stop:b3', to: END, prior: PRIOR });
    await weak.route.ask();
    expect(weak.notes).toEqual([
      ['route.check', { check: 'weak', fix: true, ageMs: 1000, accM: 900, lastAgeMs: 600000, prior: true, used: 'last' }],
      ['route.answer', { out: 'route', reason: null }], ['route.state', { state: 'ready' }],
    ]);
    const alone = made({ fix: here(900) });
    alone.route.open({ tripId: 't', key: 'stop:b3', to: END });
    await alone.route.ask();
    expect(alone.notes.map(([kind, data]) => [kind, data.check ?? data.state])).toEqual([['route.check', 'weak'], ['route.state', 'weak']]);
    expect([none.sent, old.sent, weak.sent, alone.sent]).toEqual([0, 0, 1, 0]);
    expect(places([none, old, weak, alone].flatMap((world) => world.notes), FIGURES)).toEqual([]);
  });

  it('the kind of each answer, never its content: a route, a refusal with its reason, offline, failed, a throw', async () => {
    const answers = [
      [readRouteAnswer(answerOf(ellRoute())), { out: 'route', reason: null }, 'ready'], [{ kind: 'refused', reason: 'far' }, { out: 'refused', reason: 'far' }, 'far'],
      [{ kind: 'refused', reason: 'busy', again: 60, limit: 'hour' }, { out: 'refused', reason: 'busy' }, 'busy'], [{ kind: 'offline' }, { out: 'offline', reason: null }, 'offline'],
      [{ kind: 'failed' }, { out: 'failed', reason: null }, 'failed'], [new TypeError('boom'), { out: 'threw', error: expect.any(TypeError) }, 'failed'],
    ];
    for (const [answer, told, state] of answers) {
      const world = made({ fix: here(), answer });
      world.route.open({ tripId: 't', key: 'stop:b3', to: END });
      await world.route.ask();
      expect(world.notes).toEqual([['route.check', { check: 'ok', fix: true, ageMs: 1000, accM: 8, lastAgeMs: null, prior: false, used: 'fix' }], ['route.answer', told], ['route.state', { state }]]);
      expect(places(world.notes.slice(0, 1), FIGURES)).toEqual([]);
      expect(JSON.stringify(world.notes)).not.toMatch(/"(steps|line|metres|route)":/);
    }
  });

  it('transit.js and start.js tell the same of their own pages', async () => {
    const transit = made({ fix: null, answer: { kind: 'refused', reason: 'none' } });
    transit.transit.open({ tripId: 't', key: 'stop:x', to: offset(CORNER, 5000, 5000), prior: PRIOR });
    await transit.transit.ask();
    expect(transit.notes).toEqual([
      ['transit.check', { check: 'no-position', fix: false, ageMs: null, accM: null, lastAgeMs: null, prior: true, used: 'prior' }],
      ['transit.answer', { out: 'refused', reason: 'none' }], ['transit.state', { state: 'none' }],
    ]);
    const lost = made({ fix: null });
    lost.transit.open({ tripId: 't', key: 'stop:x', to: offset(CORNER, 5000, 5000) });
    await lost.transit.ask();
    expect(lost.notes.map(([kind, data]) => [kind, data.check ?? data.state])).toEqual([['transit.check', 'no-position'], ['transit.state', 'no-position']]);
    const way = { tripId: 't', key: 'stop:a', opt: 0, name: 'Elm Park Station', mode: 'train', near: null, place: END };
    const blind = made({ fix: null });
    blind.start.open(way);
    await blind.start.find({ wide: true });
    expect(blind.notes).toEqual([['start.check', { check: 'no-position', fix: false, ageMs: null, accM: null, wide: true, lastAgeMs: null, used: 'none' }], ['start.state', { state: 'no-position' }]]);
    const found = made({ fix: here(), answer: { kind: 'refused', reason: 'unfound' } });
    found.start.open(way);
    await found.start.find({ wide: true });
    expect(found.notes).toEqual([['start.check', { check: 'ok', fix: true, ageMs: 1000, accM: 8, wide: true, lastAgeMs: null, used: 'fix' }], ['start.answer', { out: 'refused', reason: 'unfound', wide: true }], ['start.state', { state: 'unfound' }]]);
    expect(places([transit, lost, blind, found].flatMap((world) => world.notes), FIGURES)).toEqual([]);
  });
});

describe('the running plugin', () => {
  const diagPosts = (made) => made.server.posts.filter((post) => post.url.endsWith('/functions/v1/trip-diag'));
  const eventsOf = (made) => diagPosts(made).flatMap((post) => JSON.parse(post.body).events);
  const tick = async (made, times = 1) => { for (let i = 0; i < times; i += 1) { made.clock.ms += 20000; await made.app.tick(); await made.flush(); } };

  it('Diagnostics off, as stored by 1.1.7: a tour with an Ask sends nothing to the diagnostics function', async () => {
    const made = await routed({ reading: null });
    expect(made.app.status().settings.diagnostics).toBe(false);
    await openRoute(made);
    await made.press(TAP);
    await made.flush();
    await made.app.startProbe();
    for (let i = 0; i < 4; i += 1) await made.press(TAP);
    made.app.reopen('appMenu');
    await tick(made, 4);
    expect(diagPosts(made)).toEqual([]);
    expect(made.server.posts).toEqual([]);   // No position: the route request was refused on the phone
  });

  it('on, with a phone that gives no reading: one session tells where it breaks, and holds nothing of the trip', async () => {
    const made = await routed({ reading: null });
    made.server.route = { v: 1, ok: true };
    await made.app.setSetting('diagnostics', 'true');
    expect(made.app.status().settings.diagnostics).toBe(true);
    made.app.reopen('glassesMenu');
    await openRoute(made);
    await made.press(TAP);   // Ask: No position
    await made.flush();
    await tick(made);
    const [first] = diagPosts(made).map((post) => JSON.parse(post.body));
    expect(first).toMatchObject({ v: 1, t: TOKEN, seq: 0, env: { tz: 'Asia/Tokyo', src: 'glassesMenu', geo: false } });
    const events = eventsOf(made);
    const kinds = events.map((event) => event.k);
    for (const kind of ['diag.on', 'launch', 'pos.ask', 'locate', 'pos.end', 'probe.start', 'probe.end', 'route.check', 'route.state']) expect(kinds, kind).toContain(kind);
    expect(events.find((event) => event.k === 'locate').d).toMatchObject({ ask: 'high', timeoutMs: 10000, out: 'null', type: 'null' });
    expect(events.find((event) => event.k === 'pos.end').d).toMatchObject({ kept: false, why: 'not-object' });
    expect(events.find((event) => event.k === 'route.check').d).toEqual({ pg: 'route', check: 'no-position', fix: false, ageMs: null, accM: null, lastAgeMs: null, prior: expect.any(Boolean), used: 'none' });
    expect(events.find((event) => event.k === 'route.state').d).toEqual({ pg: 'route', state: 'no-position' });
    // No stop, no trip, no place: the page names and the facts alone. The code of the link once, as the credential.
    const text = diagPosts(made).map((post) => post.body).join('\n');
    expect(text).not.toMatch(/Ramen|Suizenji|Kumamoto|lunch/i);
    for (const figure of [STOP.lat, STOP.lng]) expect(text).not.toContain(String(figure).slice(0, 6));
    expect(text.split(TOKEN)).toHaveLength(diagPosts(made).length + 1);
    // Switched off: what waits is dropped and nothing more is sent.
    const before = diagPosts(made).length;
    await made.press(TAP);
    await made.app.setSetting('diagnostics', 'false');
    await tick(made, 3);
    expect(diagPosts(made)).toHaveLength(before);
  });

  it('on, with a good reading: the reading is in no event, and the tap on the Location page of the Display test runs the probe', async () => {
    const made = await routed();
    made.server.route = { v: 1, ok: true };
    const probes = [];
    made.bridge.probe = async (...args) => { probes.push(args); return READING; };
    await made.app.setSetting('diagnostics', 'true');
    await openRoute(made);
    await made.app.setSetting('rail', 'dots');
    await made.app.startProbe();
    for (let i = 0; i < 3; i += 1) await made.press(TAP);   // to the Location page
    expect(probes).toEqual([]);
    await made.press(TAP);
    for (let i = 0; i < 10; i += 1) await made.flush();
    expect(probes).toEqual([['high', 10000, true], ['medium', 10000], ['low', 10000], ['high', 20000]]);   // the raw call first
    await tick(made, 2);
    const events = eventsOf(made);
    expect(events.find((event) => event.k === 'setting').d).toMatchObject({ which: 'rail', value: 'dots' });
    // The tap that starts the probe is also the tap that leaves the page: the steps are noted on the next one.
    expect(events.filter((event) => event.k.startsWith('probe.')).map((event) => [event.k, event.d.pg, event.d.out ?? event.d.why])).toEqual([
      ['probe.start', 'test-location', 'tap'], ['probe.raw', 'test-list', 'object'], ['probe.medium', 'test-list', 'object'], ['probe.low', 'test-list', 'object'], ['probe.high', 'test-list', 'object'],
      ['probe.permission', 'test-list', 'none'], ['probe.browser', 'test-list', 'none'], ['probe.end', 'test-list', undefined],
    ]);
    expect(events.find((event) => event.k === 'locate').d).toMatchObject({ out: 'object', latOk: true, lngOk: true, accM: 23 });
    const text = diagPosts(made).map((post) => JSON.stringify(JSON.parse(post.body).events)).join('\n');
    expect([...SECRETS, TOKEN, 'Ramen'].filter((secret) => text.includes(secret))).toEqual([]);
  });
});
