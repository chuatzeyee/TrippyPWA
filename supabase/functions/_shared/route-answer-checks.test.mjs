// The answer of the trip-route function, the whole order of the checks from a request to its
// answer, with the database, the routing service and the log handed in as fakes: what is asked
// in which order, what every failure answers, and that nothing private reaches the log.
// Invented places, an invented token, an invented key and an invented account.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { BAD_REQUEST_BODY, NOT_LINKED_BODY, ROUTE_HEADERS, ROUTE_OPTIONS_HEADERS, routeAnswer } from './route-answer.mjs';

const fixtureText = (name) => readFileSync(new URL(`./fixtures/route-${name}.json`, import.meta.url), 'utf8');

const TOKEN = 'c4'.repeat(32);
const KEY = 'invented-key-9f31';
const USER = '6f1b7a52-0d3e-4c7a-9a55-2b1d8e4f0a11';
const FROM = { lat: 12.50007, lng: 34.50003 };
const TO = { lat: 12.50183, lng: 34.50204 };
const FAR = { lat: 13.5, lng: 34.5 };
const bodyOf = (over = {}) => JSON.stringify({ v: 1, t: TOKEN, from: FROM, to: TO, ...over });
const refusedWith = (reason) => ({ v: 1, linked: true, ok: false, reason });

// The outside of routeAnswer, all fakes; `calls` holds every use in order.
function world(over = {}) {
  const calls = { lookup: [], ask: [], fetch: [], log: [], timeout: [], order: [] };
  const upstream = over.upstream ?? (() => ({ status: 200, text: async () => fixtureText('plain') }));
  const deps = {
    configured: true,
    key: KEY,
    lookup: async (token) => { calls.lookup.push(token); calls.order.push('lookup'); return over.link ?? { userId: USER }; },
    ask: async (userId) => { calls.ask.push(userId); calls.order.push('ask'); return over.count ?? { data: 'ok' }; },
    fetchImpl: async (url, init) => { calls.fetch.push({ url, init }); calls.order.push('fetch'); return upstream(url, init); },
    timeout: (ms) => { calls.timeout.push(ms); return `signal ${ms}`; },
    log: (...args) => { calls.log.push(args); },
    ...(over.deps ?? {}),
  };
  return { deps, calls };
}
const post = (text, w) => routeAnswer({ method: 'POST', text }, w.deps);
const json = (answer) => JSON.parse(answer.body);

describe('routeAnswer: before anything is looked up', () => {
  it('answers OPTIONS with 204, the preflight headers and nothing else', async () => {
    const w = world();
    expect(await routeAnswer({ method: 'OPTIONS', text: null }, w.deps)).toEqual({ status: 204, headers: ROUTE_OPTIONS_HEADERS, body: null });
    expect(w.calls.order).toEqual([]);
  });

  it('answers any other method with 405 and Allow', async () => {
    for (const method of ['GET', 'HEAD', 'PUT', 'DELETE', 'PATCH']) {
      const w = world();
      const answer = await routeAnswer({ method, text: bodyOf() }, w.deps);
      expect(answer.status).toBe(405);
      expect(answer.headers).toEqual({ ...ROUTE_HEADERS, Allow: 'POST, OPTIONS' });
      expect(w.calls.order).toEqual([]);
    }
  });

  it('answers a bad body with 400, also when the token is good', async () => {
    for (const text of [null, '', 'x', bodyOf({ v: 2 }), bodyOf({ from: { lat: 0, lng: 0 } }), bodyOf({ pad: 'x'.repeat(1024) })]) {
      const w = world();
      const answer = await post(text, w);
      expect(answer).toEqual({ status: 400, headers: ROUTE_HEADERS, body: BAD_REQUEST_BODY });
      expect(w.calls.order).toEqual([]);
    }
  });

  it('answers a malformed token with "not linked" and looks nothing up', async () => {
    const w = world();
    const answer = await post(bodyOf({ t: 'ABC' }), w);
    expect(answer).toEqual({ status: 200, headers: ROUTE_HEADERS, body: NOT_LINKED_BODY });
    expect(w.calls.order).toEqual([]);
  });

  it('refuses two points more than 100 km apart before the database, the count and the service', async () => {
    const w = world();
    const answer = await post(bodyOf({ to: FAR }), w);
    expect(answer.status).toBe(200);
    expect(json(answer)).toEqual(refusedWith('far'));
    expect(w.calls.order).toEqual([]);
  });

  it('gives each answer its own headers object', async () => {
    const w = world();
    const answer = await post('x', w);
    expect(answer.headers).not.toBe(ROUTE_HEADERS);
    expect(Object.isFrozen(ROUTE_HEADERS)).toBe(true);
  });
});

describe('routeAnswer: the checks that fail closed', () => {
  it('says setup without the database settings, and asks nothing', async () => {
    const w = world({ deps: { configured: false } });
    expect(json(await post(bodyOf(), w))).toEqual(refusedWith('setup'));
    expect(w.calls.order).toEqual([]);
    expect(w.calls.log).toEqual([['not configured', '']]);
  });

  it('says service on a database error at the lookup', async () => {
    const w = world({ link: { userId: null, code: '57014' } });
    expect(json(await post(bodyOf(), w))).toEqual(refusedWith('service'));
    expect(w.calls.order).toEqual(['lookup']);
    expect(w.calls.log).toEqual([['link read', '57014']]);
  });

  it('says "not linked" for a token no row holds, without counting or asking', async () => {
    const w = world({ link: { userId: null } });
    expect(await post(bodyOf(), w)).toEqual({ status: 200, headers: ROUTE_HEADERS, body: NOT_LINKED_BODY });
    expect(w.calls.order).toEqual(['lookup']);
    expect(w.calls.log).toEqual([]);
  });

  it('says setup without the key, after the lookup and before the count', async () => {
    const w = world({ deps: { key: '' } });
    expect(json(await post(bodyOf(), w))).toEqual(refusedWith('setup'));
    expect(w.calls.order).toEqual(['lookup']);
    expect(w.calls.log).toEqual([['no key', '']]);
  });

  it('says busy at either limit and sends nothing to the service', async () => {
    for (const data of ['user', 'all']) {
      const w = world({ count: { data } });
      expect(json(await post(bodyOf(), w))).toEqual(refusedWith('busy'));
      expect(w.calls.order).toEqual(['lookup', 'ask']);
      expect(w.calls.ask).toEqual([USER]);
    }
  });

  it('says setup when route_ask is missing, and never runs without the limit', async () => {
    for (const code of ['PGRST202', '42883']) {
      const w = world({ count: { data: null, code } });
      expect(json(await post(bodyOf(), w))).toEqual(refusedWith('setup'));
      expect(w.calls.fetch).toEqual([]);
      expect(w.calls.log).toEqual([['limit', code]]);
    }
  });

  it('says service on another error of the count or an answer it does not know', async () => {
    for (const count of [{ data: null, code: 'XX000' }, { data: 'maybe' }, { data: null }]) {
      const w = world({ count });
      expect(json(await post(bodyOf(), w))).toEqual(refusedWith('service'));
      expect(w.calls.fetch).toEqual([]);
    }
  });

  it('says service when a fake throws, and logs the name of the error alone', async () => {
    const w = world({ deps: { lookup: async () => { throw new TypeError(`lookup of ${TOKEN} failed`); } } });
    expect(json(await post(bodyOf(), w))).toEqual(refusedWith('service'));
    expect(w.calls.log).toEqual([['failed', 'TypeError']]);
  });
});

describe('routeAnswer: the routing request', () => {
  it('asks once, in the order lookup, count, service, and answers the route', async () => {
    const w = world();
    const answer = await post(bodyOf(), w);
    expect(w.calls.order).toEqual(['lookup', 'ask', 'fetch']);
    expect(w.calls.lookup).toEqual([TOKEN]);
    expect(answer.status).toBe(200);
    expect(answer.headers).toEqual(ROUTE_HEADERS);
    const body = json(answer);
    expect(Object.keys(body)).toEqual(['v', 'linked', 'ok', 'route']);
    expect(body).toMatchObject({ v: 1, linked: true, ok: true, route: { metres: 417, seconds: 301 } });
    expect(Object.keys(body.route)).toEqual(['metres', 'seconds', 'line', 'steps']);
    expect(body.route.line[0]).toEqual([12.5, 34.5]);
    expect(body.route.steps.map((step) => step.kind)).toEqual(['start', 'right', 'slight-left', 'arrive']);
    expect(w.calls.log).toEqual([]);
  });

  it('sends the service the two points at 5 decimals and the key, with a time limit, no header and no redirect', async () => {
    const w = world();
    await post(bodyOf(), w);
    const { url, init } = w.calls.fetch[0];
    expect(url).toBe(`https://api.geoapify.com/v1/routing?waypoints=12.50007,34.50003%7C12.50183,34.50204&mode=walk&details=instruction_details&avoid=ferries&units=metric&lang=en&format=geojson&apiKey=${KEY}`);
    expect(init).toEqual({ redirect: 'error', signal: 'signal 8000' });
    expect(w.calls.timeout).toEqual([8000]);
    expect(url).not.toContain(TOKEN);
    expect(url).not.toContain(USER);
  });

  it('maps each status of the service, and never reads the body of a failure', async () => {
    const cases = [[401, 'setup', 'key refused'], [403, 'setup', 'key refused'], [429, 'busy', 'upstream'], [400, 'none', 'upstream'], [404, 'none', 'upstream'], [500, 'service', 'upstream'], [503, 'service', 'upstream']];
    for (const [status, reason, name] of cases) {
      let cancelled = 0;
      const upstream = () => ({ status, body: { cancel: async () => { cancelled += 1; } }, text: async () => { throw new Error('the body of a failure was read'); } });
      const w = world({ upstream });
      expect(json(await post(bodyOf(), w)), String(status)).toEqual(refusedWith(reason));
      expect(w.calls.log).toEqual([[name, status]]);
      expect(cancelled).toBe(1);
    }
  });

  it('says service on a timeout, no network or a redirect, and logs the name alone', async () => {
    for (const name of ['TimeoutError', 'TypeError', 'AbortError']) {
      const upstream = () => { const err = new Error(`could not reach https://api.geoapify.com/v1/routing?waypoints=12.50007,34.50003&apiKey=${KEY}`); err.name = name; throw err; };
      const w = world({ upstream });
      expect(json(await post(bodyOf(), w))).toEqual(refusedWith('service'));
      expect(w.calls.log).toEqual([['upstream', name]]);
    }
  });

  it('says service for a body that cannot be read or is no route', async () => {
    const unread = world({ upstream: () => ({ status: 200, text: async () => { throw new TypeError('cut off'); } }) });
    expect(json(await post(bodyOf(), unread))).toEqual(refusedWith('service'));
    expect(unread.calls.log).toEqual([['upstream body', 'TypeError']]);
    const broken = world({ upstream: () => ({ status: 200, text: async () => '<html>12.50007</html>' }) });
    expect(json(await post(bodyOf(), broken))).toEqual(refusedWith('service'));
    expect(broken.calls.log).toEqual([['upstream answer', 'service']]);
  });

  it('says none for a ferry and for an empty answer, far for a route over 200 km', async () => {
    const ferry = world({ upstream: () => ({ status: 200, text: async () => fixtureText('ferry') }) });
    expect(json(await post(bodyOf(), ferry))).toEqual(refusedWith('none'));
    const empty = world({ upstream: () => ({ status: 200, text: async () => '{"features":[]}' }) });
    expect(json(await post(bodyOf(), empty))).toEqual(refusedWith('none'));
    const long = JSON.parse(fixtureText('plain'));
    long.features[0].properties.distance = 200001;
    const far = world({ upstream: () => ({ status: 200, text: async () => JSON.stringify(long) }) });
    expect(json(await post(bodyOf(), far))).toEqual(refusedWith('far'));
  });

  it('counts an ask before the service is asked, so a failed one still counts', async () => {
    const w = world({ upstream: () => ({ status: 500 }) });
    await post(bodyOf(), w);
    expect(w.calls.order).toEqual(['lookup', 'ask', 'fetch']);
  });

  it('keeps street names in local scripts on the wire', async () => {
    const w = world({ upstream: () => ({ status: 200, text: async () => fixtureText('scripts') }) });
    const body = json(await post(bodyOf(), w));
    expect(body.route.steps.map((step) => step.name)).toEqual(['柳小路通り', 'ซอยมะม่วงหวาน 7', '', '月見橋', '']);
  });
});

describe('routeAnswer: nothing private reaches the log', () => {
  // Every path that logs, with messages that hold what must never be written.
  const leaky = (name) => () => { const err = new Error(`${TOKEN} ${KEY} 12.50007,34.50003 12.50183,34.50204`); err.name = name; throw err; };
  const paths = {
    'not configured': { deps: { configured: false } },
    'link error': { link: { userId: null, code: '57014' } },
    'link error with an object for a code': { link: { userId: null, code: { message: `token ${TOKEN}` } } },
    'no key': { deps: { key: '' } },
    'limit missing': { count: { data: null, code: 'PGRST202' } },
    'limit error with an object for a code': { count: { data: null, code: { hint: `${USER} 12.50007` } } },
    'key refused': { upstream: () => ({ status: 403 }) },
    'quota': { upstream: () => ({ status: 429 }) },
    'server error': { upstream: () => ({ status: 502 }) },
    'network': { upstream: leaky('TypeError') },
    'timeout': { upstream: leaky('TimeoutError') },
    'body cut off': { upstream: () => ({ status: 200, text: leaky('TypeError') }) },
    'body broken': { upstream: () => ({ status: 200, text: async () => `{"error":"${KEY} 12.50007"}` }) },
    'ferry': { upstream: () => ({ status: 200, text: async () => fixtureText('ferry') }) },
    'lookup throws': { deps: { lookup: leaky('PostgrestError') } },
    'count throws': { deps: { ask: leaky('Error') } },
  };
  const SAFE = /^[A-Za-z0-9 ]{0,24}$/;
  const PRIVATE = [TOKEN, KEY, USER, '12.5', '34.5', 'geoapify', 'http', 'waypoints'];

  it('logs a short name and a status or code, and nothing else, on every failing path', async () => {
    let logged = 0;
    for (const [name, over] of Object.entries(paths)) {
      const w = world(over);
      const answer = await post(bodyOf(), w);
      expect(json(answer).ok, name).toBe(false);
      expect(w.calls.log.length, name).toBe(1);
      logged += w.calls.log.length;
      for (const args of w.calls.log) {
        expect(args.length, name).toBe(2);
        expect(typeof args[0], name).toBe('string');
        expect(['string', 'number'], name).toContain(typeof args[1]);
        for (const arg of args) {
          expect(String(arg), name).toMatch(SAFE);
          for (const secret of PRIVATE) expect(String(arg).toLowerCase(), name).not.toContain(secret.toLowerCase());
        }
      }
    }
    expect(logged).toBe(Object.keys(paths).length);
  });

  it('logs nothing at all on a route, a refusal by distance, a bad body, an unknown link or a limit reached', async () => {
    const quiet = [[bodyOf(), {}], [bodyOf({ to: FAR }), {}], ['{', {}], [bodyOf({ t: 'x' }), {}], [bodyOf(), { link: { userId: null } }], [bodyOf(), { count: { data: 'user' } }]];
    for (const [text, over] of quiet) {
      const w = world(over);
      await post(text, w);
      expect(w.calls.log).toEqual([]);
    }
  });

  it('puts neither the token, the key nor the account in any answer', async () => {
    for (const over of [{}, ...Object.values(paths)]) {
      const answer = await post(bodyOf(), world(over));
      for (const secret of [TOKEN, KEY, USER]) expect(answer.body).not.toContain(secret);
      expect(JSON.stringify(answer.headers)).not.toContain(TOKEN);
    }
  });

  it('hands the token to the lookup alone and the account to the count alone', async () => {
    const w = world();
    await post(bodyOf(), w);
    expect(w.calls.lookup).toEqual([TOKEN]);
    expect(w.calls.ask).toEqual([USER]);
    expect(JSON.stringify(w.calls.fetch)).not.toContain(TOKEN);
  });
});
