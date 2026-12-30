// Diagnostics: the one sanitiser, the switch, the batches and the probe. Invented readings, an
// invented link and an invented server.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createDiag, clean, shapeOf, DIAG, FIELDS } from './diag.js';
import { ORIGIN, TOKEN } from './test-kit.js';
import { READING, SECRETS } from './test-located.js';

// What the server refuses as a key (the second lock, in trip-diag).
const SERVER_REFUSES = /^(lat|lng|lon|latitude|longitude|coords?|position|token|t)$/i;
const FLAT = (value) => value === null || ['string', 'number', 'boolean'].includes(typeof value);
const settle = () => new Promise((resolve) => { setTimeout(resolve, 0); });
const hasSecret = (value) => { const text = JSON.stringify(value); return [...SECRETS, TOKEN, '32.799', '130.703'].filter((secret) => text.includes(secret)); };

function setup({ settings = { diagnostics: true, location: true }, link = TOKEN, bridge = {}, nav = null, answer = { v: 1, ok: true } } = {}) {
  const world = { ms: 50000, settings, link, page: 'detail', posts: [], answer, waits: [] };
  const fetchImpl = async (url, init) => {
    world.posts.push({ url, init, body: JSON.parse(init.body), bytes: new TextEncoder().encode(init.body).length });
    if (world.answer === 'offline') throw new TypeError('Load failed');
    return typeof world.answer === 'number' ? { status: world.answer, json: async () => { throw new Error('no body'); } } : { status: 200, json: async () => world.answer };
  };
  // A wait that ends only when the test says so.
  const wait = (ms) => new Promise((resolve) => { world.waits.push({ ms, resolve }); });
  const diag = createDiag({ fetchImpl, origin: ORIGIN, now: () => world.ms, wait, state: () => ({ settings: world.settings, link: world.link }), page: () => world.page, bridge, nav, env: { ver: '1.1.8', sdk: '0.0.16', tz: 'Asia/Shanghai' } });
  // The events of every POST not yet looked at, the one of 20 seconds on included (a step of the probe sends by itself).
  let seen = 0;
  const sent = async () => { world.ms += DIAG.gapMs; await diag.tick(); const fresh = world.posts.slice(seen); seen = world.posts.length; return fresh.flatMap((post) => post.body.events); };
  return { diag, world, sent };
}

describe('the sanitiser', () => {
  const HOSTILE = {
    ...READING, lat: READING.latitude, lng: READING.longitude, lon: READING.longitude, Latitude: READING.latitude, LONGITUDE: READING.longitude, 'lat ': 1, La_T: 2,
    coords: { latitude: READING.latitude, longitude: READING.longitude }, position: READING, point: [READING.latitude, READING.longitude], token: TOKEN, Token: TOKEN, t: TOKEN, link: TOKEN,
    name: 'Ramen lunch', title: 'Kumamoto', stop: 'People Square', station: 'Hongqiao', trip: { id: 1 }, from: { lat: 1, lng: 2 }, to: { lat: 1, lng: 2 }, near: READING,
    // Fields that are allowed, holding what they must never hold.
    msg: `no fix at ${READING.latitude},${READING.longitude} for ${TOKEN}`, why: READING, keys: [READING.latitude], out: { lat: READING.latitude }, accM: READING.accuracy, ms: READING.latitude, code: READING.longitude,
    state: () => READING.latitude, check: NaN, head: Infinity, ua: `x${'y'.repeat(500)}`, reason: `${READING.latitude}`, value: String(READING.longitude), kept: true, json: null,
    error: Object.assign(new RangeError(`bad ${READING.latitude} ${READING.longitude} ${'z'.repeat(300)}`), { latitude: READING.latitude }),
  };

  it('emits the known fields alone, flat, and never a coordinate, a name or the code of the link', () => {
    const out = clean(HOSTILE);
    expect(Object.keys(out).filter((key) => !FIELDS.includes(key))).toEqual([]);
    expect(Object.values(out).filter((value) => !FLAT(value))).toEqual([]);
    expect(hasSecret(out)).toEqual([]);
    expect(JSON.stringify(out)).not.toMatch(/Ramen|Kumamoto|Square|Hongqiao/);
    // A number is a whole one; a text is cut to 200, the message of an error to 120.
    expect(out).toMatchObject({ accM: 23, ms: 33, code: 131, kept: true, json: null, err: 'RangeError', reason: '#', value: '#' });
    expect(out.msg).toBe('? #.# #.# ?');   // the message of an error: known words and # alone
    expect(out.ua).toHaveLength(DIAG.text);
    for (const dropped of ['why', 'keys', 'out', 'state', 'check', 'head', 'error']) expect([dropped, dropped in out]).toEqual([dropped, false]);
  });

  it('no field is a key the server refuses, and whatever is put under any field comes out flat and without the reading', () => {
    expect(FIELDS.filter((key) => SERVER_REFUSES.test(key))).toEqual([]);
    expect(new Set(FIELDS).size).toBe(FIELDS.length);
    for (const value of [READING, [READING], `${READING.latitude},${READING.longitude}`, `${READING.latitude}`.replace('.', ','), TOKEN, READING.latitude, READING.longitude, () => READING, Symbol('x'), 10n, undefined]) {
      const out = clean(Object.fromEntries(FIELDS.map((key) => [key, value])));
      expect(Object.values(out).filter((entry) => !FLAT(entry))).toEqual([]);
      expect(hasSecret(out)).toEqual([]);
    }
    // More fields than the server takes are cut to its limit; what is no map at all is an empty one.
    expect(Object.keys(clean(Object.fromEntries(FIELDS.map((key) => [key, 1]))))).toHaveLength(DIAG.fields);
    for (const none of [null, undefined, 'text', 7, [1, 2], READING.latitude]) expect(clean(none)).toEqual({});
    expect(clean({ ms: 1, get out() { throw new Error('no'); } })).toEqual({});
  });

  it('the shape of a reading says how it is made, never what it reads', () => {
    const now = READING.timestamp + 4000;
    expect(shapeOf(READING, now)).toEqual({
      type: 'object', n: 7, keys: 'latitude:number,longitude:number,accuracy:number,heading:number,altitude:number,speed:number,timestamp:number',
      latOk: true, lngOk: true, zero: false, accM: READING.accuracy, head: true, tsAgeMs: 4000,
    });
    expect(clean(shapeOf(READING, now)).accM).toBe(23);
    // What a host may give in place of a reading.
    expect(shapeOf(null, now)).toEqual({ type: 'null' });
    expect(shapeOf(undefined, now)).toEqual({ type: 'undefined' });
    expect(shapeOf(false, now)).toEqual({ type: 'boolean' });
    expect(shapeOf({ latitude: '32.7991234', longitude: '130.7034567' }, now)).toMatchObject({ keys: 'latitude:string,longitude:string', latOk: false, lngOk: false, accM: null, head: false, tsAgeMs: null });
    expect(shapeOf({ lat: 32.7991234, lng: 130.7034567, timestamp: (now - 9000) / 1000 }, now)).toMatchObject({ keys: 'lat:number,lng:number,timestamp:number', latOk: true, lngOk: true, tsAgeMs: 9000 });
    expect(shapeOf({ latitude: 0, longitude: 0 }, now)).toMatchObject({ latOk: true, lngOk: true, zero: true });
    expect(shapeOf({ latitude: 132.7, longitude: 30.7 }, now)).toMatchObject({ latOk: false, lngOk: true });
    expect(shapeOf({ code: 0, data: { latitude: 32.7991234, longitude: 130.7034567 }, 'odd key 32.7991234': 1 }, now)).toMatchObject({ n: 3, keys: 'code:number,data:object(latitude:number longitude:number),?:number', latOk: false });
    // A host that answers JSON as text: the SDK reads that as nothing, and the shape says so.
    expect(shapeOf(JSON.stringify(READING), now)).toMatchObject({ type: 'string', json: true, len: JSON.stringify(READING).length, latOk: true, lngOk: true });
    expect(shapeOf('denied', now)).toEqual({ type: 'string', len: 6, json: false });
    for (const answer of [READING, JSON.stringify(READING), { data: READING }, { coords: READING }, [READING]]) expect(hasSecret(clean(shapeOf(answer, now)))).toEqual([]);
  });
});

describe('Diagnostics off', () => {
  it('nothing is noted, nothing is sent, the probe does not run, and the bridge is called as it always was', async () => {
    const calls = [];
    const bridge = { locate: async (...args) => { calls.push(['locate', ...args]); return null; }, probe: async (...args) => { calls.push(['probe', ...args]); return null; }, device: async () => { calls.push(['device']); return 'g2'; } };
    const { diag, world } = setup({ settings: { diagnostics: false, location: true }, bridge });
    diag.switched();
    diag.note('route.state', { state: 'no-position' });
    diag.launched('appMenu');
    expect(await diag.locate(10000)).toBeNull();
    expect(await diag.probe()).toBe(false);
    for (let i = 0; i < 5; i += 1) { world.ms += DIAG.gapMs; await diag.tick(); }
    await settle();
    expect([diag.waiting(), world.posts, world.waits]).toEqual([0, [], []]);
    expect(calls).toEqual([['locate', 10000]]);
  });

  it('switching it off drops what was not yet sent, and a record without the key reads as off', async () => {
    const { diag, world } = setup();
    diag.switched();
    diag.note('pos.ask', { gapMs: 0 });
    expect(diag.waiting()).toBe(2);
    world.settings = { location: true };
    diag.switched('diagnostics');
    expect(diag.waiting()).toBe(0);
    world.ms += DIAG.gapMs;
    await diag.tick();
    expect(world.posts).toEqual([]);
    // Without a link there is no one to send to: the events wait.
    world.settings = { diagnostics: true };
    world.link = '';
    diag.switched('diagnostics');
    world.ms += DIAG.gapMs;
    expect(await diag.tick()).toBe(false);
    expect([diag.waiting(), world.posts.length]).toEqual([1, 0]);
  });
});

describe('sending', () => {
  it('one POST of the contract: the code as the credential, the env, and events of whole numbers and flat maps', async () => {
    const nav = { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120.0.6099.230 Mobile', language: 'zh-CN', onLine: true, geolocation: {} };
    const { diag, world } = setup({ nav, bridge: { device: async () => 'g2' } });
    diag.switched();
    diag.launched('glassesMenu');
    world.ms += 1234.4;
    world.page = 'route';
    diag.note('Route State!', { state: 'ready', name: 'Ramen lunch' });
    await settle();
    expect(await diag.tick()).toBe(true);
    const [{ url, init, body }] = world.posts;
    expect(url).toBe(`${ORIGIN}/functions/v1/trip-diag`);
    expect(init).toMatchObject({ method: 'POST', cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
    expect([typeof init.body, 'headers' in init]).toEqual(['string', false]);
    expect(Object.keys(body)).toEqual(['v', 't', 'ver', 'sid', 'seq', 'env', 'events']);
    expect(body).toMatchObject({ v: 1, t: TOKEN, ver: '1.1.8', seq: 0 });
    expect(body.sid).toMatch(/^[a-z0-9]{8,24}$/);
    expect(body.env).toEqual({ ver: '1.1.8', sdk: '0.0.16', tz: 'Asia/Shanghai', ua: 'Android 14; Pixel 8; Chrome 120', lang: 'zh-CN', geo: true, device: 'g2', src: 'glassesMenu', online: true });
    expect(body.events).toEqual([
      { at: 0, k: 'diag.on', d: { pg: 'detail', location: true, directions: false, linked: true } },
      { at: 0, k: 'launch', d: { pg: 'detail', src: 'glassesMenu' } },
      { at: 1234, k: 'route-state-', d: { pg: 'route', state: 'ready' } },
    ]);
    expect(init.body.split(TOKEN)).toHaveLength(2);
    expect(diag.waiting()).toBe(0);
    // Another launch is another session.
    expect(setup().diag).not.toBe(diag);
  });

  it('batches of 100 at most, one POST in 20 seconds, the batch number counted up', async () => {
    const { diag, world } = setup();
    for (let i = 0; i < 250; i += 1) diag.note('pos.ask', { gapMs: i });
    expect(await diag.tick()).toBe(true);
    world.ms += DIAG.gapMs - 1;
    expect(await diag.tick()).toBe(false);
    expect(world.posts).toHaveLength(1);
    world.ms += 1;
    await diag.tick();
    world.ms += DIAG.gapMs;
    await diag.tick();
    world.ms += DIAG.gapMs;
    expect(await diag.tick()).toBe(false);   // nothing left to send
    expect(world.posts.map((post) => [post.body.seq, post.body.events.length, post.body.events[0].d.gapMs])).toEqual([[0, 100, 0], [1, 100, 100], [2, 50, 200]]);
    expect(new Set(world.posts.map((post) => post.body.sid)).size).toBe(1);
    expect(DIAG.gapMs).toBe(20000);
  });

  it('a POST that failed keeps its events for the next one, with the same batch number, and says so once', async () => {
    for (const [answer, out, status] of [['offline', 'offline', 0], [503, 'failed', 503], [{ v: 1, ok: false, reason: 'busy' }, 'busy', 200]]) {
      const { diag, world, sent } = setup({ answer });
      diag.note('pos.ask', { gapMs: 1 });
      expect(await diag.tick()).toBe(false);
      expect(diag.waiting()).toBe(2);
      // Each failure doubles the wait: 40 seconds after the first, 80 after the second.
      world.ms += 2 * DIAG.gapMs - 1;
      expect(await diag.tick()).toBe(false);
      expect(world.posts).toHaveLength(1);
      world.ms += 1;
      await diag.tick();
      expect([world.posts.length, diag.waiting()]).toEqual([2, 2]);   // the failure is noted once, however often it fails
      world.answer = { v: 1, ok: true };
      world.ms += 4 * DIAG.gapMs - 1;
      expect(await diag.tick()).toBe(false);
      world.ms += 1;
      expect(await diag.tick()).toBe(true);
      expect(world.posts.at(-1).body.events.map((event) => [event.k, event.d.out ?? null, event.d.status ?? null])).toEqual([['pos.ask', null, null], ['flush.fail', out, status]]);
      expect(world.posts.map((post) => post.body.seq)).toEqual([0, 0, 0]);
      expect(diag.waiting()).toBe(0);
      // Taken: the next one waits the 20 seconds again.
      diag.note('pos.ask', { gapMs: 2 });
      world.ms += DIAG.gapMs;
      expect(await diag.tick()).toBe(true);
    }
  });

  it('events the server will never take are dropped: a link it does not know, a body it refuses', async () => {
    for (const answer of [{ v: 1, linked: false }, 400]) {
      const { diag, world, sent } = setup({ answer });
      diag.note('pos.ask', { gapMs: 1 });
      await diag.tick();
      expect(diag.waiting()).toBe(0);
      await sent();
      expect(world.posts).toHaveLength(1);
    }
  });

  it('the cap: 300 events are held, the oldest go first, and a body stays under 48000 bytes', async () => {
    const { diag, world } = setup();
    for (let i = 0; i < 350; i += 1) diag.note('pos.ask', { gapMs: i });
    expect(diag.waiting()).toBe(DIAG.ring);
    await diag.tick();
    expect(world.posts[0].body.events[0].d.gapMs).toBe(50);
    const big = setup();
    const long = Object.fromEntries(FIELDS.slice(0, 22).map((key) => [key, String.fromCodePoint(0x4e2d).repeat(200)]));
    for (let i = 0; i < 100; i += 1) big.diag.note('probe.raw', long);
    await big.diag.tick();
    const [post] = big.world.posts;
    expect(post.bytes).toBeLessThanOrEqual(DIAG.bytes);
    expect(post.body.events.length).toBeGreaterThanOrEqual(1);
    expect(big.diag.waiting()).toBe(100 - post.body.events.length);
  });

  it('a page that reaches No position or Weak signal sends at once, 5 seconds after the last POST at the earliest', async () => {
    const { diag, world } = setup();
    diag.note('route.check', { check: 'no-position', fix: false });
    diag.note('route.state', { state: 'no-position' });
    await settle();
    expect(world.posts.map((post) => post.body.events.map((event) => event.k))).toEqual([['route.check', 'route.state']]);
    world.ms += DIAG.hurryMs - 1;
    diag.note('transit.state', { state: 'weak' });
    await settle();
    expect(world.posts).toHaveLength(1);
    world.ms += 1;
    await diag.tick();   // the tick sends it, well before the 20 seconds are over
    expect(world.posts).toHaveLength(2);
    diag.note('route.state', { state: 'far' });
    await settle();
    world.ms += DIAG.hurryMs;
    await diag.tick();
    expect(world.posts).toHaveLength(2);
  });
});

describe('a reading through the bridge', () => {
  const asked = (answer, failed = null) => ({ locate: async (timeoutMs, tell) => { if (failed) { tell(failed); return null; } return typeof answer === 'function' ? answer() : answer; } });

  it('a good reading is handed on as it came, and noted as its shape', async () => {
    const { diag, world, sent } = setup({ bridge: asked(() => { world.ms += 850; return READING; }) });
    expect(await diag.locate(10000)).toBe(READING);
    const [event] = await sent();
    expect(event).toMatchObject({ k: 'locate', d: { pg: 'detail', ask: 'high', timeoutMs: 10000, ms: 850, out: 'object', type: 'object', n: 7, latOk: true, lngOk: true, zero: false, accM: 23, head: true } });
    expect(hasSecret(world.posts.map((post) => post.body.events))).toEqual([]);
    expect(world.posts[0].body.events).toHaveLength(1);   // no probe after a reading
  });

  it('null, a throw and a bad shape are each told apart', async () => {
    const none = setup({ bridge: asked(null) });
    expect(await none.diag.locate(10000)).toBeNull();
    expect((await none.sent())[0].d).toMatchObject({ out: 'null', type: 'null' });
    const failure = new TypeError(`getLocation failed near ${READING.latitude}, ${READING.longitude}: ${'x'.repeat(200)}`);
    const threw = setup({ bridge: asked(null, failure) });
    expect(await threw.diag.locate(10000)).toBeNull();
    const [event] = await threw.sent();
    expect(event.d).toMatchObject({ out: 'threw', err: 'TypeError' });
    expect(event.d.msg).toBe('getLocation failed ? #.#, #.#: ?');   // the words of a fault stay, a figure is #, any other word is ?
    const odd = { latitude: '32.7991234', longitude: '130.7034567' };
    const bad = setup({ bridge: asked(odd) });
    expect(await bad.diag.locate(10000)).toBe(odd);
    expect((await bad.sent())[0].d).toMatchObject({ out: 'object', keys: 'latitude:string,longitude:string', latOk: false, lngOk: false });
    expect(hasSecret([none, threw, bad].flatMap((made) => made.world.posts.map((post) => post.body.events)))).toEqual([]);
    // A host with no such call is as before: no call, no event.
    const bare = setup({ bridge: {} });
    expect(bare.diag.locate(10000)).toBeNull();
    expect(bare.diag.waiting()).toBe(0);
  });
});

describe('the probe', () => {
  function probing({ answers = {}, nav, settings } = {}) {
    const calls = [];
    const busy = { now: 0, most: 0 };
    const run = async (call, answer) => {
      calls.push(call);
      busy.now += 1;
      busy.most = Math.max(busy.most, busy.now);
      await settle();
      busy.now -= 1;
      if (answer instanceof Error) throw answer;
      return typeof answer === 'function' ? answer() : answer;
    };
    const bridge = {
      locate: (timeoutMs) => run(['locate', timeoutMs], answers.locate ?? null),
      probe: (accuracy, timeoutMs, raw = false) => run(['probe', accuracy, timeoutMs, raw], answers[raw ? 'raw' : accuracy] ?? null),
    };
    const browser = nav === undefined ? {
      permissions: { query: (asked) => run(['permission', asked], answers.permission ?? { state: 'prompt' }) },
      geolocation: { getCurrentPosition: (ok, fail, options) => { run(['browser', options], null).then(() => (answers.browser ? fail(answers.browser) : ok({ coords: { latitude: READING.latitude, longitude: READING.longitude, accuracy: 41.6 }, timestamp: READING.timestamp }))); } },
    } : nav;
    return { ...setup({ bridge, nav: browser, settings }), calls, busy };
  }
  const done = async (made) => { for (let i = 0; i < 40; i += 1) await settle(); return made.sent(); };

  it('runs once by itself, after the first reading that gave nothing: every way of asking, one after the other', async () => {
    const made = probing({ answers: { low: READING, raw: JSON.stringify(READING), high: new Error('timeout') } });
    await made.diag.locate(10000);
    const events = await done(made);
    // The raw call first: it alone tells an answer the SDK threw away from no answer.
    expect(made.calls).toEqual([
      ['locate', 10000], ['probe', 'high', 10000, true], ['probe', 'medium', 10000, false], ['probe', 'low', 10000, false], ['probe', 'high', 20000, false],
      ['permission', { name: 'geolocation' }], ['browser', { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }],
    ]);
    expect(made.busy.most).toBe(1);
    expect(events.map((event) => [event.k, event.d.out ?? event.d.why])).toEqual([
      ['locate', 'null'], ['probe.start', 'null'], ['probe.raw', 'object'], ['probe.medium', 'null'], ['probe.low', 'object'], ['probe.high', 'threw'],
      ['probe.permission', 'prompt'], ['probe.browser', 'fix'], ['probe.end', undefined],
    ]);
    const by = Object.fromEntries(events.map((event) => [event.k, event.d]));
    expect(by['probe.medium']).toMatchObject({ ask: 'medium', timeoutMs: 10000, type: 'null' });
    expect(by['probe.low']).toMatchObject({ ask: 'low', latOk: true, lngOk: true, accM: 23 });
    expect(by['probe.high']).toMatchObject({ ask: 'high', timeoutMs: 20000, err: 'Error', msg: 'timeout' });
    expect(by['probe.raw']).toMatchObject({ type: 'string', json: true, latOk: true });
    expect(by['probe.browser']).toEqual({ pg: 'detail', timeoutMs: 15000, ms: 0, out: 'fix', accM: 42 });
    expect(hasSecret(made.world.posts.map((post) => post.body))).toEqual([TOKEN]);   // the credential, once
    expect(JSON.stringify(made.world.posts.map((post) => post.body.events))).not.toContain(TOKEN);
    // Not again by itself this launch; again on a tap of the Location page of the Display test.
    await made.diag.locate(10000);
    expect((await done(made)).map((event) => event.k)).toEqual(['locate']);
    expect(await made.diag.probe()).toBe(true);
    expect((await done(made)).map((event) => event.k)).toEqual(['probe.start', 'probe.raw', 'probe.medium', 'probe.low', 'probe.high', 'probe.permission', 'probe.browser', 'probe.end']);
  });

  it('a step the host never answers ends after 25 seconds and the next one runs; the browser may refuse', async () => {
    const made = probing({ answers: { raw: () => new Promise(() => {}), browser: { code: 1, message: 'User denied Geolocation' }, permission: { state: 'denied' } } });
    const run = made.diag.probe();
    await settle();
    await settle();
    expect(made.calls).toEqual([['probe', 'high', 10000, true]]);
    expect(made.world.waits.map((entry) => entry.ms)).toEqual([DIAG.stepMs]);
    made.world.ms += DIAG.stepMs;
    for (const entry of made.world.waits) entry.resolve();
    expect(await run).toBe(true);
    const events = await made.sent();
    expect(events.map((event) => [event.k, event.d.out ?? event.d.why])).toEqual([
      ['probe.start', 'tap'], ['probe.raw', 'late'], ['probe.medium', 'null'], ['probe.low', 'null'], ['probe.high', 'null'], ['probe.permission', 'denied'], ['probe.browser', 'error'], ['probe.end', undefined],
    ]);
    expect(events[1].d.ms).toBe(DIAG.stepMs);
    expect(events[6].d).toMatchObject({ code: 1, msg: 'User denied Geolocation' });
  });

  it('a reading the host never answers is looked into as a null one is, and nothing is asked with Location off', async () => {
    const made = probing({ nav: null });
    made.diag.note('pos.guard', { ms: 12000 });
    expect((await done(made)).map((event) => [event.k, event.d.out ?? event.d.why])).toEqual([
      ['pos.guard', undefined], ['probe.start', 'guard'], ['probe.raw', 'null'], ['probe.medium', 'null'], ['probe.low', 'null'], ['probe.high', 'null'], ['probe.permission', 'none'], ['probe.browser', 'none'], ['probe.end', undefined],
    ]);
    const off = probing({ settings: { diagnostics: true, location: false } });
    expect(await off.diag.probe()).toBe(false);
    off.diag.note('pos.guard', { ms: 12000 });
    await done(off);
    expect(off.calls).toEqual([]);
    // The glasses page closed: nothing more is asked.
    const closed = probing();
    closed.world.page = 'closed';
    expect(await closed.diag.probe()).toBe(false);
    expect(closed.calls).toEqual([]);
  });
});

describe('what is written down', () => {
  const ROOT = fileURLToPath(new URL('../', import.meta.url));
  const SOURCES = readdirSync(`${ROOT}src`).filter((name) => name.endsWith('.js') && !name.endsWith('.test.js') && !name.startsWith('test-')).map((name) => readFileSync(`${ROOT}src/${name}`, 'utf8'));
  const KINDS = [
    'diag.on', 'setting', 'launch', 'flush.fail', 'locate',
    'pos.ask', 'pos.skip', 'pos.guard', 'pos.late', 'pos.end', 'stream.start', 'stream.first', 'stream.quiet', 'stream.restart', 'stream.stop', 'stream.count', 'vis.change',
    'route.check', 'route.state', 'route.answer', 'transit.check', 'transit.state', 'transit.answer', 'start.check', 'start.state', 'start.answer', 'rides.state', 'rides.answer',
    'probe.start', 'probe.medium', 'probe.low', 'probe.high', 'probe.raw', 'probe.permission', 'probe.browser', 'probe.stream', 'probe.end',
  ];

  it('LOCATION.md lists every kind of event and every field, and the plugin notes no other kind', () => {
    const noted = SOURCES.flatMap((text) => [...text.matchAll(/(?:\bnote|tell\?\.|\bstep)\(\s*(?:quiet >= restartMs \? )?'([a-z]+(?:\.[a-z]+)?)'(?: : '([a-z.]+)')?/g)].flatMap((match) => [match[1], match[2]].filter(Boolean)));
    expect([...new Set(noted)].sort()).toEqual([...KINDS].sort());
    const doc = readFileSync(`${ROOT}LOCATION.md`, 'utf8');
    const section = doc.slice(doc.indexOf('## Diagnostics, off until switched on (1.1.8)'), doc.indexOf('## Checks only the phone and the glasses can answer'));
    expect(section.length).toBeGreaterThan(1000);
    expect(KINDS.filter((kind) => !section.includes(`\`${kind}\``))).toEqual([]);
    expect(FIELDS.filter((field) => !section.includes(`\`${field}\``))).toEqual([]);
    for (const promise of ['never stored and never logged', 'No coordinate', 'no name of a stop or a station', 'nothing of a trip']) expect(section, promise).toContain(promise);
  });
});
