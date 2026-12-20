// Diagnostics under a hostile host and a server that fails: what a text written by the Even app
// may keep, the body the real server check takes, a probe that never holds a reading up, a POST
// that fails, and the page closed early. Invented readings, places and servers.
import { describe, it, expect } from 'vitest';
import { createDiag, clean, shapeOf, DIAG, WORDS } from './diag.js';
import { readDiag } from '../../supabase/functions/_shared/diag-request.mjs';
import { ORIGIN, TOKEN, TAP } from './test-kit.js';
import { READING } from './test-located.js';
import { routed, openRoute, CLOSED } from './test-routed.js';

const settle = () => new Promise((resolve) => { setTimeout(resolve, 0); });
const EMOJI = String.fromCodePoint(0x1f600);
const STATION = String.fromCodePoint(0x5357, 0x4eac, 0x4e1c, 0x8def, 0x7ad9);   // a station of Shanghai, in Chinese
const WIDE = [0xff13, 0xff11, 0xff0e, 0xff12, 0xff13].map((code) => String.fromCodePoint(code)).join('');   // 31.23 in full-width digits

function setup({ settings = { diagnostics: true, location: true }, bridge = {}, nav = null, answer = { v: 1, ok: true } } = {}) {
  const world = { ms: 50000, settings, link: TOKEN, page: 'detail', posts: [], answer, waits: [] };
  const fetchImpl = async (url, init) => {
    world.posts.push({ url, init, text: init.body, body: JSON.parse(init.body), at: world.ms });
    if (world.answer === 'offline') throw new TypeError('Load failed');
    return typeof world.answer === 'number' ? { status: world.answer, json: async () => { throw new Error('no body'); } } : { status: 200, json: async () => world.answer };
  };
  const wait = (ms) => new Promise((resolve) => { world.waits.push({ ms, resolve }); });
  const diag = createDiag({ fetchImpl, origin: ORIGIN, now: () => world.ms, wait, state: () => ({ settings: world.settings, link: world.link }), page: () => world.page, bridge, nav, env: { ver: '1.1.8', sdk: '0.0.16', tz: 'Asia/Shanghai' } });
  const events = () => world.posts.flatMap((post) => post.body.events);
  return { diag, world, events };
}

// What an app that knows where the phone is may write into an error: each of these was sent as written before.
const TELLING = [
  'no fix near 31.23, 121.47', 'last 31230416, 121473701 rejected', `31${String.fromCodePoint(0xb0)}13'49.5"N 121${String.fromCodePoint(0xb0)}28'25.3"E`, `near ${STATION} People Square`, WIDE,
  'CLLocation <+31.23,+121.47> +/- 65.00m (speed -1.00 mps) @ Nanjing East Road rejected', 'lat=31,lng=121', 'x31-23_121-47', 'Xujiahui', `${'x'.repeat(119)}${EMOJI}`, `timeout${String.fromCodePoint(0)} at 3123`,
];
// Nothing of a place is left: no figure, no character beyond plain ASCII, and no word but those of the list.
const told = (text) => [/[0-9]/.test(text) && 'a figure', /[^\x20-\x7e]/.test(text) && 'not ASCII', ...(text.match(/[A-Za-z]+/g) ?? []).filter((run) => !WORDS.has(run.toLowerCase()) && !run.replace(/([a-z])([A-Z])/g, '$1 $2').split(' ').every((word) => WORDS.has(word.toLowerCase())))].filter(Boolean);

describe('a text the host wrote', () => {
  it('the name, the message and the code of an error keep the words of a fault and nothing else', () => {
    for (const text of TELLING) {
      for (const error of [new Error(text), Object.assign(new Error('x'), { name: text }), { message: text, code: text }, text]) {
        const out = clean({ out: 'threw', error });
        expect([text, told(`${out.err} ${out.msg} ${out.errCode ?? ''}`)]).toEqual([text, []]);
        expect(Math.max(out.err.length, out.msg.length, (out.errCode ?? '').length)).toBeLessThanOrEqual(DIAG.error);
      }
    }
    expect(clean({ error: new Error('no fix near 31.23, 121.47') }).msg).toBe('no fix ? #.#, #.#');
    expect(clean({ error: new Error(`near ${STATION} People Square`) }).msg).toBe('?  ? ?');
    // What a fault is told in stays readable.
    expect(clean({ error: new TypeError("Cannot read properties of undefined (reading 'callHandler')") })).toEqual({ err: 'TypeError', msg: "Cannot read properties of undefined (reading 'callHandler')" });
    expect(clean({ error: Object.assign(new Error('Location permission denied'), { name: 'PlatformException', code: 'PERMISSION_DENIED' }) })).toEqual({ err: 'PlatformException', msg: 'Location permission denied', errCode: 'PERMISSION_DENIED' });
    expect(clean({ error: { name: 'GeolocationPositionError', code: 1, message: 'User denied Geolocation' } })).toEqual({ err: 'GeolocationPositionError', msg: 'User denied Geolocation', code: 1 });
  });

  it('a rejection that is no object is told by its type and its text', () => {
    expect(clean({ out: 'threw', error: 'PERMISSION_DENIED' })).toEqual({ out: 'threw', err: 'string', msg: 'PERMISSION_DENIED' });
    expect(clean({ error: 'location service disabled near Xujiahui 200030' })).toEqual({ err: 'string', msg: 'location service disabled ? ? #' });
    expect(clean({ error: 2 })).toEqual({ err: 'number', msg: '#' });
    expect(clean({ error: false })).toEqual({ err: 'boolean', msg: 'false' });
    expect(clean({ out: 'null', error: null })).toEqual({ out: 'null' });
  });

  it('the key names of an answer: a place or a figure as a key is sent as ? or #', () => {
    const odd = { latitude: 1, longitude: 2, horizontalAccuracy: 5, Nanjing_East_Road: 1, 31.23: 2, 121.47: 2, 'x31-23_121-47': 1, data: { Peoples_Square: 1, 'lat31.23': 2, coords: {} } };
    const { keys } = clean(shapeOf(odd, 0));
    expect(keys).toBe('latitude:number,longitude:number,horizontalAccuracy:number,?_?_?:number,#.#:number,#.#:number,?#-#_#-#:number,data:object(?_?:number lat#.#:number coords:object)');
    expect(told(keys.replace(/#/g, ''))).toEqual([]);
    // Handed to the sanitiser by any other road, the field is held to the same rule.
    expect(clean({ keys: 'Xujiahui:number', src: `menu of ${STATION} 31.23`, err: 'Pudong', errCode: 'E31' })).toEqual({ keys: '?:number', src: 'menu of  #.#', err: '?', errCode: '?#' });
  });

  it('the user agent is sent as its named parts, whole, and nothing an app appends to it', async () => {
    const agents = [
      ['Mozilla/5.0 (Linux; Android 14; V2309A Build/UKQ1.230804.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 EvenApp/2.5.0 uid/1234567 dev/0a1b2c3d4e5f', 'Android 14; V2309A; wv; Chrome 131; WebKit 537; Version 4; EvenApp 2_5_0'],
      ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_5_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', 'iOS 17_5; WebKit 605'],
      [`${STATION} 31.230416,121.473701 ${TOKEN}`, ''], [undefined, ''],
    ];
    for (const [userAgent, ua] of agents) {
      const { diag, world } = setup({ nav: { userAgent, language: userAgent ? 'zh-Hans-CN' : `${STATION}`, onLine: true }, bridge: { device: async () => (userAgent ? 'g2' : `S/N ${TOKEN}`) } });
      diag.switched();
      await settle();
      await diag.tick();
      expect(world.posts[0].body.env).toMatchObject({ ua, lang: userAgent ? 'zh-Hans-CN' : '', device: userAgent ? 'g2' : '?' });
      expect(world.posts[0].text.split(TOKEN)).toHaveLength(2);   // the credential, once
      expect(readDiag(world.posts[0].text).ok).toBe(true);
    }
  });

  it('end to end: whatever the host throws, the body is one the server takes, and holds nothing of a place', async () => {
    for (const text of TELLING) {
      const { diag, world } = setup({ bridge: { locate: async (timeoutMs, tell) => { tell(new Error(text)); return null; }, probe: async () => { throw text; } } });
      diag.switched();
      expect(await diag.locate(10000)).toBeNull();
      for (let i = 0; i < 20; i += 1) await settle();
      world.ms += DIAG.gapMs;
      await diag.tick();
      expect(world.posts.length).toBeGreaterThan(0);
      for (const post of world.posts) {
        expect([text, readDiag(post.text).ok]).toEqual([text, true]);   // an emoji cut in half or a NUL would lose the whole batch
        expect(post.text).not.toMatch(/31\.?23|121\.?47|Nanjing|Square|Xujiahui|[^\x20-\x7e]/);
      }
      expect(diag.waiting()).toBe(0);
    }
  });
});

describe('a POST that fails, and a page closed early', () => {
  it('a server that is not there is asked once: 404 (the kill switch) and "setup" end the sending for this launch', async () => {
    for (const answer of [404, { v: 1, ok: false, reason: 'setup' }]) {
      const { diag, world } = setup({ answer });
      diag.note('pos.ask', { gapMs: 1 });
      expect(await diag.tick()).toBe(false);
      for (let i = 0; i < 30; i += 1) { world.ms += DIAG.gapMs; diag.note('pos.ask', { gapMs: i }); await diag.tick(); await diag.closing(); }   // ten minutes
      expect(world.posts).toHaveLength(1);
      expect(diag.waiting()).toBeGreaterThan(1);
    }
    // A server that fails is asked ever more rarely, every two minutes in the end: 20 minutes, 11 POSTs and not 60.
    const { diag, world } = setup({ answer: 503 });
    diag.note('pos.ask', { gapMs: 1 });
    for (let i = 0; i < 60; i += 1) { await diag.tick(); world.ms += DIAG.gapMs; }
    expect(world.posts).toHaveLength(11);
    expect(DIAG.backMs).toBe(120000);
  });

  it('the glasses page closed: what waits is sent at once, and the POST may outlive the page', async () => {
    const { diag, world } = setup();
    diag.note('pos.ask', { gapMs: 1 });
    await diag.tick();
    world.ms += 100;
    diag.note('pos.end', { kept: false, why: 'late' });
    expect(await diag.tick()).toBe(false);   // 20 seconds are not over
    world.page = 'closed';
    expect(await diag.closing()).toBe(true);
    expect(world.posts.map((post) => [post.init.keepalive, post.body.events.map((event) => event.k)])).toEqual([[true, ['pos.ask']], [true, ['pos.end']]]);
  });
});

describe('the probe never holds a reading up', () => {
  it('a reading asked for while a step waits on the host is asked at once, and says a step was asking', async () => {
    const calls = [];
    const bridge = { locate: async () => { calls.push('locate'); return calls.filter((call) => call === 'locate').length > 1 ? READING : null; }, probe: () => { calls.push('probe'); return new Promise(() => {}); } };
    const { diag, world, events } = setup({ bridge });
    expect(await diag.locate(10000)).toBeNull();   // the first gives nothing: the probe starts
    await settle();
    expect(calls).toEqual(['locate', 'probe']);
    world.ms += 2000;   // the raw step is two seconds in, and the host has not answered it
    expect(await diag.locate(10000)).toBe(READING);
    expect(calls).toEqual(['locate', 'probe', 'locate']);
    expect(world.waits.map((entry) => entry.ms)).toEqual([DIAG.stepMs]);   // the step alone waits; no reading waited for it
    world.ms += DIAG.gapMs;
    await diag.tick();
    expect(events().filter((event) => event.k === 'locate').map((event) => [event.d.out, event.d.probing, event.d.ms])).toEqual([['null', false, 0], ['object', true, 0]]);
  });

  it('a step waits for a reading under way, 12 seconds at most, and not for one the host left unanswered', async () => {
    let answer = null;
    const calls = [];
    const bridge = { locate: () => { calls.push('locate'); return new Promise((resolve) => { answer = resolve; }); }, probe: async () => { calls.push('probe'); return null; } };
    const { diag, world } = setup({ bridge });
    const asked = diag.locate(10000);
    const run = diag.probe();
    await settle();
    expect(calls).toEqual(['locate']);
    expect(world.waits.map((entry) => entry.ms)).toEqual([DIAG.yieldMs]);
    answer(READING);
    expect(await asked).toBe(READING);
    expect(await run).toBe(true);
    expect(calls).toEqual(['locate', 'probe', 'probe', 'probe', 'probe']);
    // The guard of position.js has fired (12 s): the probe it starts does not wait for that reading.
    const late = setup({ bridge: { locate: () => new Promise(() => {}), probe: async () => { calls.push('late'); return null; } } });
    late.diag.locate(10000);
    late.world.ms += DIAG.yieldMs;
    late.diag.note('pos.guard', { ms: 12000 });
    for (let i = 0; i < 20; i += 1) await settle();
    expect(calls.filter((call) => call === 'late')).toHaveLength(4);
    expect(late.world.waits.filter((entry) => entry.ms === DIAG.yieldMs)).toEqual([]);
  });

  it('each answer of the probe is sent as it comes, 5 seconds apart at the least, the raw call first', async () => {
    const { diag, world } = setup({ bridge: { locate: async () => null, probe: async () => { world.ms += DIAG.hurryMs; return null; } } });
    await diag.locate(10000);
    for (let i = 0; i < 40; i += 1) await settle();
    expect(world.posts.map((post) => post.body.events.map((event) => event.k))).toEqual([
      ['locate', 'probe.start', 'probe.raw'], ['probe.medium'], ['probe.low'], ['probe.high'],
    ]);
    // What the last steps noted in the same moment goes 5 seconds on, with the tick or the closing.
    world.ms += DIAG.hurryMs;
    await diag.tick();
    expect(world.posts.at(-1).body.events.map((event) => event.k)).toEqual(['probe.permission', 'probe.browser', 'probe.end']);
    expect(world.posts.map((post) => post.body.seq)).toEqual([0, 1, 2, 3, 4]);
  });
});

describe('the running plugin', () => {
  const diagPosts = (made) => made.server.posts.filter((post) => post.url.endsWith('/functions/v1/trip-diag'));
  const kindsOf = (made) => diagPosts(made).flatMap((post) => JSON.parse(post.body).events.map((event) => event.k));

  it('switching Diagnostics on asks for a reading at once, and closing the glasses page sends what waits', async () => {
    const made = await routed({ reading: null });
    const before = made.bridge.calls.filter(([call]) => call === 'locate').length;
    made.clock.ms += 6000;
    await made.app.setSetting('diagnostics', 'true');
    await made.flush();
    expect(made.bridge.calls.filter(([call]) => call === 'locate').length).toBe(before + 1);
    expect(kindsOf(made)).toEqual(expect.arrayContaining(['diag.on', 'pos.ask', 'locate', 'probe.raw']));
    // Switching it off asks for nothing.
    const off = await routed({ reading: null });
    await off.app.setSetting('diagnostics', 'true');
    await off.flush();
    const asked = off.bridge.calls.filter(([call]) => call === 'locate').length;
    await off.app.setSetting('diagnostics', 'false');
    await off.flush();
    expect(off.bridge.calls.filter(([call]) => call === 'locate').length).toBe(asked);
    // Closed before the next tick: the events noted since the last POST go out with the closing.
    await openRoute(made);
    await made.press(TAP);   // Ask: No position
    await made.flush();
    const sent = diagPosts(made).length;
    made.clock.ms += DIAG.hurryMs;
    await made.press(CLOSED);
    await made.flush();
    expect(diagPosts(made).length).toBe(sent + 1);
    expect(made.server.posts.filter((post) => post.url.endsWith('/functions/v1/trip-diag')).at(-1).init?.keepalive ?? true).toBe(true);
    // And the tick still drains what a POST under way left behind, with the page closed.
    made.clock.ms += DIAG.gapMs;
    await made.app.tick();
    await made.flush();
    expect(diagPosts(made).length).toBeGreaterThanOrEqual(sent + 1);
  });
});
