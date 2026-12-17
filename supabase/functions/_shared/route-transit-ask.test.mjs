// Public transport for the glasses, the asking and its place in the order of the checks: Google
// first, Transitous when Google has no journey, the names on the signs after, the count, the
// refusals, and that no position reaches the log. Fakes for the database, the network, the clock
// and the log; an invented token, key and account. The answers of the sources are the live ones
// of the fixtures; the positions asked from are invented.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { BAD_REQUEST_BODY, NOT_LINKED_BODY, ROUTE_HEADERS, routeAnswer } from './route-answer.mjs';
import { readRequest } from './route-request.mjs';
import { askTransit, canAskTransit, sourceReason } from './route-transit-ask.mjs';
import { TRANSITOUS_AGENT } from './route-transit-motis.mjs';

const text = (name) => readFileSync(new URL(`./fixtures/transit/${name}.json`, import.meta.url), 'utf8');
const TOKEN = 'c4'.repeat(32);
const GOOGLE_KEY = 'invented-google-key-5d20';
const USER = '6f1b7a52-0d3e-4c7a-9a55-2b1d8e4f0a11';
const FROM = { lat: 12.50007, lng: 34.50003 };
const TO = { lat: 12.56183, lng: 34.50204 };
const bodyOf = (over = {}) => JSON.stringify({ v: 3, t: TOKEN, from: FROM, to: TO, mode: 'transit', ...over });
const refusedWith = (reason) => ({ v: 1, linked: true, ok: false, reason });
const ok = (name) => ({ status: 200, text: async () => text(name) });
const status = (code) => ({ status: code, text: async () => '', body: { cancel: async () => undefined } });
const isGoogle = (url) => url.startsWith('https://routes.googleapis.com/');
const languageOf = (url) => new URL(url).searchParams.get('language');

// The outside, all fakes. `google` and `motis` say what each source answers; the clock moves
// `tick` milliseconds with every request, so the time budget can be walked through.
function world(over = {}) {
  const calls = { lookup: [], ask: [], fetch: [], log: [], timeout: [], order: [] };
  let clock = Date.parse(over.now ?? '2026-12-18T01:00:00Z');
  const deps = {
    configured: true,
    key: '',
    googleKey: GOOGLE_KEY,
    transitous: true,
    now: () => clock,
    lookup: async (token) => { calls.lookup.push(token); calls.order.push('lookup'); return over.link ?? { userId: USER }; },
    ask: async (userId) => { calls.ask.push(userId); calls.order.push('ask'); return over.count ?? { data: 'ok' }; },
    again: async () => ({ data: 'hour:840' }),
    fetchImpl: async (url, init) => {
      const source = isGoogle(url) ? 'google' : `motis ${languageOf(url)}`;
      calls.fetch.push({ url, init });
      calls.order.push(source);
      clock += over.tick ?? 400;
      const answer = isGoogle(url) ? over.google ?? ok('google-empty') : languageOf(url) === 'en' ? over.motis ?? ok('motis-sapporo-en') : over.names ?? ok('motis-sapporo-ja');
      if (answer instanceof Error) throw answer;
      return answer;
    },
    timeout: (ms) => { calls.timeout.push(ms); return `signal ${ms}`; },
    log: (...args) => { calls.log.push(args); },
    ...(over.deps ?? {}),
  };
  return { deps, calls };
}
const post = (body, w) => routeAnswer({ method: 'POST', text: body }, w.deps);
const json = (answer) => JSON.parse(answer.body);

describe('the body of version 3', () => {
  it('is from, to and the mode transit', () => {
    expect(readRequest(bodyOf())).toEqual({ ok: true, token: TOKEN, from: FROM, to: TO, board: null, find: null, near: null, mode: 'transit' });
    expect(readRequest(bodyOf({ t: 'short' })).token).toBe('');
    expect(readRequest(bodyOf({ extra: 1 })).ok).toBe(true);
  });

  it('is nothing else', () => {
    const bad = [{ mode: 'walk' }, { mode: 'drive' }, { mode: undefined }, { mode: 'TRANSIT' }, { mode: ['transit'] }, { to: undefined }, { from: undefined }, { from: { lat: 0, lng: 0 } }, { to: { lat: 91, lng: 0 } }, { to: { lat: '12.5', lng: 34.5 } },
      { board: { name: 'Larch Row', mode: 'bus' } }, { find: { name: 'Larch Row', mode: 'bus' } }, { near: FROM }, { v: 4 }, { v: '3' }, { pad: 'x'.repeat(1024) }];
    for (const over of bad) expect(readRequest(bodyOf(over)), JSON.stringify(over)).toEqual({ ok: false, reason: 'request' });
  });

  it('leaves versions 1 and 2 as they were: neither reads the mode transit', () => {
    expect(readRequest(JSON.stringify({ v: 2, t: TOKEN, from: FROM, to: TO, mode: 'transit' }))).toEqual({ ok: false, reason: 'request' });
    expect(readRequest(JSON.stringify({ v: 1, t: TOKEN, from: FROM, to: TO, mode: 'transit' }))).toEqual({ ok: true, token: TOKEN, from: FROM, to: TO, board: null });
    expect(readRequest(JSON.stringify({ v: 2, t: TOKEN, from: FROM, to: TO, mode: 'walk' }))).toEqual({ ok: true, token: TOKEN, from: FROM, to: TO, board: null, find: null, near: null, mode: 'walk' });
  });
});

describe('routeAnswer, version 3: the order of the checks', () => {
  it('answers 400, not linked and far before anything is looked up or asked', async () => {
    const w = world();
    expect(await post(bodyOf({ mode: 'fly' }), w)).toEqual({ status: 400, headers: ROUTE_HEADERS, body: BAD_REQUEST_BODY });
    expect((await post(bodyOf({ t: 'nope' }), w)).body).toBe(NOT_LINKED_BODY);
    expect(json(await post(bodyOf({ to: { lat: 15.3, lng: 34.5 } }), w))).toEqual(refusedWith('far'));
    expect(w.calls.order).toEqual([]);
  });

  it('lets a journey be 300 km in a straight line, three times a walk', async () => {
    const w = world();
    const answer = json(await post(bodyOf({ to: { lat: 15.1, lng: 34.5 } }), w));
    expect(answer.ok).toBe(true);
    expect(json(await post(JSON.stringify({ v: 2, t: TOKEN, from: FROM, to: { lat: 15.1, lng: 34.5 }, mode: 'walk' }), world()))).toEqual(refusedWith('far'));
  });

  it('looks up the link, counts once, then asks Google and Transitous in turn', async () => {
    const w = world();
    const answer = await post(bodyOf(), w);
    expect(answer.status).toBe(200);
    expect(answer.headers).toEqual(ROUTE_HEADERS);
    expect(w.calls.order).toEqual(['lookup', 'ask', 'google', 'motis en', 'motis ja']);
    expect(w.calls.lookup).toEqual([TOKEN]);
    expect(w.calls.ask).toEqual([USER]);
  });

  it('answers a link that is not there as not linked, with no count and no request', async () => {
    const w = world({ link: { userId: null } });
    expect((await post(bodyOf(), w)).body).toBe(NOT_LINKED_BODY);
    expect(w.calls.order).toEqual(['lookup']);
  });

  it('needs no Geoapify key, and without any source answers setup before the count', async () => {
    expect(json(await post(bodyOf(), world({ deps: { key: '' } }))).ok).toBe(true);
    for (const deps of [{ googleKey: '', transitous: false }, { googleKey: undefined, transitous: undefined }, { now: undefined }]) {
      const w = world({ deps });
      expect(json(await post(bodyOf(), w))).toEqual(refusedWith('setup'));
      expect(w.calls.order).toEqual(['lookup']);
      expect(w.calls.log).toEqual([['no transit source', '']]);
    }
    expect(json(await post(bodyOf(), world({ deps: { configured: false } })))).toEqual(refusedWith('setup'));
  });

  it('asks nothing at a limit, and says which limit', async () => {
    const w = world({ count: { data: 'user' } });
    expect(json(await post(bodyOf(), w))).toEqual({ ...refusedWith('busy'), again: 840, limit: 'hour' });
    expect(w.calls.fetch).toEqual([]);
    const broken = world({ count: { data: null, code: 'PGRST202' } });
    expect(json(await post(bodyOf(), broken))).toEqual(refusedWith('setup'));
    expect(broken.calls.fetch).toEqual([]);
  });

  it('answers service when the outside throws', async () => {
    const w = world({ deps: { ask: async () => { throw new TypeError('database at 12.50007'); } } });
    expect(json(await post(bodyOf(), w))).toEqual(refusedWith('service'));
    expect(w.calls.log).toEqual([['failed', 'TypeError']]);
  });
});

describe('routeAnswer, version 3: the answers', () => {
  it('Google has the journey: its answer, and Transitous is not asked', async () => {
    const w = world({ google: ok('google-sg-tampines-changi'), now: '2026-12-17T07:14:00Z' });
    const answer = json(await post(bodyOf(), w));
    expect(w.calls.order).toEqual(['lookup', 'ask', 'google']);
    expect(Object.keys(answer)).toEqual(['v', 'linked', 'ok', 'transit']);
    expect(answer).toMatchObject({ v: 1, linked: true, ok: true, transit: { source: 'google', minutes: 23, leave: '15:18', arrive: '15:41', wait: 4 } });
    expect(answer.transit.steps.map((step) => step.kind)).toEqual(['walk', 'ride', 'walk']);
    expect(answer.transit.steps[1]).toMatchObject({ line: '27', stops: 5, board: { name: 'Opp Tampines Stn/Int' } });
  });

  it('Google answers {} (Sapporo, Tokyo, Shanghai): Transitous is asked, then the names on the signs', async () => {
    const w = world();
    const answer = json(await post(bodyOf(), w));
    expect(answer.transit).toMatchObject({ source: 'transitous', minutes: 46, leave: '10:01', arrive: '10:47', wait: 1 });
    expect(answer.transit.steps.map((step) => step.kind)).toEqual(['walk', 'ride', 'change', 'ride', 'walk']);
    expect(answer.transit.steps[1]).toMatchObject({ mode: 'subway', line: 'H', lineName: 'Toho Line', board: { name: 'Sapporo', local: 'さっぽろ' }, alight: { name: 'Odori', local: '大通' } });
    expect(answer.transit.steps[3]).toMatchObject({ mode: 'subway', line: 'T', lineName: 'Tozai Line', toward: 'Miyanosawa', stops: 3, before: 'Nishijuhatchome' });
  });

  it('where signs are in Latin script the names are not asked for', async () => {
    const w = world({ motis: ok('motis-sg-bugis-gardens'), now: '2026-12-18T02:00:00Z' });
    const answer = json(await post(bodyOf(), w));
    expect(w.calls.order).toEqual(['lookup', 'ask', 'google', 'motis en']);
    expect(answer.transit.steps[0]).toMatchObject({ line: 'DT', board: { name: 'Bugis', local: '', code: 'DT14' } });
  });

  it('without a key for Google, Transitous alone is asked', async () => {
    const w = world({ deps: { googleKey: '' } });
    expect(json(await post(bodyOf(), w)).transit.source).toBe('transitous');
    expect(w.calls.order).toEqual(['lookup', 'ask', 'motis en', 'motis ja']);
  });

  it('a Google that refuses the key, is over its quota, fails or is late does not stop the ask', async () => {
    for (const google of [status(403), status(401), status(429), status(400), status(500), new DOMException('late', 'TimeoutError'), { status: 200, text: async () => '<html>' }, { status: 200, text: async () => 'x'.repeat(1500001) }]) {
      const w = world({ google });
      expect(json(await post(bodyOf(), w)).transit.source, String(google.status)).toBe('transitous');
    }
  });

  it('neither has a journey: none', async () => {
    const w = world({ motis: ok('motis-empty') });
    expect(json(await post(bodyOf(), w))).toEqual(refusedWith('none'));
    expect(w.calls.order).toEqual(['lookup', 'ask', 'google', 'motis en']);
    expect(json(await post(bodyOf(), world({ deps: { transitous: false } })))).toEqual(refusedWith('none'));
    expect(json(await post(bodyOf(), world({ google: status(500), motis: ok('motis-empty') })))).toEqual(refusedWith('none'));
  });

  it('neither could be asked: busy, setup or service by what they said', async () => {
    expect(json(await post(bodyOf(), world({ google: status(500), motis: status(429) })))).toEqual(refusedWith('busy'));
    expect(json(await post(bodyOf(), world({ google: status(403), motis: status(502) })))).toEqual(refusedWith('service'));
    expect(json(await post(bodyOf(), world({ google: status(429), motis: status(403) })))).toEqual(refusedWith('setup'));
    expect(json(await post(bodyOf(), world({ google: status(500), motis: new TypeError('network at 12.50007,34.50003') })))).toEqual(refusedWith('service'));
    expect(json(await post(bodyOf(), world({ google: status(403), deps: { transitous: false } })))).toEqual(refusedWith('setup'));
    expect(['none', 'busy', 'setup', 'setup', 'service', 'service']).toEqual([200, 429, 401, 403, 500, 0].map(sourceReason));
  });

  it('a Transitous that is busy, down or late is not none where Google has no timetable', async () => {
    const said = async (motis) => json(await post(bodyOf(), world({ motis }))).reason;
    expect(await said(status(429))).toBe('busy');
    expect(await said(status(500))).toBe('service');
    expect(await said(status(403))).toBe('setup');
    expect(await said(new DOMException('late', 'TimeoutError'))).toBe('service');
    expect(await said({ status: 200, text: async () => 'not json' })).toBe('service');
    expect(await said(ok('motis-empty'))).toBe('none');
    expect(await askTransit(FROM, TO, world({ motis: status(429) }).deps)).toEqual({ ok: false, reason: 'busy' });
    // Without Google the same: what Transitous said.
    expect(await askTransit(FROM, TO, world({ motis: status(429), deps: { googleKey: '' } }).deps)).toEqual({ ok: false, reason: 'busy' });
  });

  it('answers without the names on the signs when that ask fails', async () => {
    for (const names of [status(500), new DOMException('late', 'TimeoutError'), { status: 200, text: async () => 'not json' }, ok('motis-empty')]) {
      const answer = json(await post(bodyOf(), world({ names })));
      expect(answer.transit.steps[1]).toMatchObject({ line: 'H', board: { name: 'Sapporo', local: '' } });
    }
  });
});

describe('askTransit: the requests, the time and the log', () => {
  it('sends Google the key in a header and Transitous the name of the app, and follows no redirect', async () => {
    const w = world();
    await askTransit(FROM, TO, w.deps);
    const [google, motis, names] = w.calls.fetch;
    expect(google.init).toMatchObject({ method: 'POST', redirect: 'error', signal: 'signal 3000' });
    expect(google.init.headers['X-Goog-Api-Key']).toBe(GOOGLE_KEY);
    expect(google.url).not.toContain(GOOGLE_KEY);
    expect(motis.init).toEqual({ headers: { 'User-Agent': TRANSITOUS_AGENT, Accept: 'application/json' }, redirect: 'error', signal: 'signal 5000' });
    expect(motis.url).not.toContain(GOOGLE_KEY);
    expect(new URL(names.url).searchParams.get('time')).toBe(new URL(motis.url).searchParams.get('time'));
    expect(new URL(motis.url).searchParams.get('time')).toBe('2026-12-18T01:00:00Z');
  });

  it('ends inside 8 s: each ask gets what is left, and the names are left out when little is', async () => {
    const slow = world({ tick: 2800 });
    const answer = await askTransit(FROM, TO, slow.deps);
    expect(slow.calls.timeout).toEqual([3000, 5000, 2400]);
    expect(answer.transit.steps[1].board.local).not.toBe('');
    const slower = world({ tick: 3400 });
    expect((await askTransit(FROM, TO, slower.deps)).ok).toBe(true);
    expect(slower.calls.timeout).toEqual([3000, 4600]);
    expect(slower.calls.order).toEqual(['google', 'motis en']);
    const spent = world({ tick: 8000 });
    expect(await askTransit(FROM, TO, spent.deps)).toEqual({ ok: false, reason: 'none' });
    expect(spent.calls.order).toEqual(['google']);
    expect(slow.calls.timeout.concat(slower.calls.timeout).every((ms) => ms > 0)).toBe(true);
  });

  it('logs the source, a status, a count and the milliseconds, and nothing else', async () => {
    const w = world();
    await post(bodyOf(), w);
    expect(w.calls.log).toEqual([['transit google', '200 0 steps 400 ms'], ['transit transitous', '200 5 steps 400 ms'], ['transit names', '200 5 stops 400 ms']]);
    const failing = world({ google: status(429), motis: new TypeError(`fetch failed for ${FROM.lat},${FROM.lng}`) });
    await post(bodyOf(), failing);
    expect(failing.calls.log).toEqual([['transit google', '429 0 steps 400 ms'], ['transit transitous', 'TypeError 400 ms']]);
  });

  it('never logs a position, a name, the key, the token or an address', async () => {
    for (const over of [{}, { google: ok('google-sg-tampines-changi'), now: '2026-12-17T07:14:00Z' }, { google: status(403), motis: status(500) }, { motis: new Error(`${TO.lat}`), names: status(500) }]) {
      const w = world(over);
      await post(bodyOf(), w);
      const logged = JSON.stringify(w.calls.log);
      for (const secret of ['12.5', '34.5', TOKEN, GOOGLE_KEY, USER, 'http', 'Sapporo', 'Tampines', 'Odori', '大通']) expect(logged, secret).not.toContain(secret);
      for (const [what, code] of w.calls.log) {
        expect(what).toMatch(/^transit (google|transitous|names)$/);
        expect(code).toMatch(/^(\d{3} \d+ (steps|stops)|[A-Za-z]+( \d+ stops)?) \d+ ms$/);
      }
    }
  });

  it('says whether there is anything to ask', () => {
    expect(canAskTransit({ googleKey: 'k', transitous: false })).toBe(true);
    expect(canAskTransit({ googleKey: '', transitous: true })).toBe(true);
    for (const deps of [{ googleKey: '', transitous: false }, {}, { googleKey: 7, transitous: 'yes' }]) expect(canAskTransit(deps)).toBe(false);
  });
});
