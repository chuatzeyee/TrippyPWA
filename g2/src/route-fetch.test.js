// The one request through which a position leaves the phone. Invented places and an invented link.
import { describe, it, expect } from 'vitest';
import { fetchRoute, fetchTransit } from './route-fetch.js';
import { ORIGIN, TOKEN } from './test-kit.js';
import { ellRoute, answerOf } from '../../js/lib/hud-route-test-kit.js';
import { TAMPINES, answerOf as journeyAnswer } from '../../js/lib/hud-transit-test-kit.js';

const FROM = { lat: 10.123456789, lng: 20.987654321 };
const TO = { lat: 10.127, lng: 20.99 };
const json = (body, status = 200) => ({ status, headers: new Headers({ 'content-type': 'application/json; charset=utf-8' }), json: async () => structuredClone(body) });

function server(answer) {
  const requests = [];
  const fetchImpl = async (url, init) => {
    requests.push({ url, init });
    if (answer instanceof Error) throw answer;
    return typeof answer === 'function' ? answer() : answer;
  };
  return { requests, ask: () => fetchRoute({ origin: ORIGIN, token: TOKEN, from: FROM, to: TO, fetchImpl }) };
}

describe('fetchRoute', () => {
  it('is one POST to the route function, with no header and nothing of the link or a position in the address', async () => {
    const { requests, ask } = server(json(answerOf(ellRoute())));
    expect(await ask()).toEqual({ kind: 'route', route: ellRoute() });
    expect(requests).toHaveLength(1);
    const [{ url, init }] = requests;
    expect(url).toBe(`${ORIGIN}/functions/v1/trip-route`);
    expect(url).not.toContain(TOKEN);
    expect(url).not.toMatch(/10\.1|20\.9|\?/);
    expect(init.headers).toBeUndefined();
    expect({ ...init, body: undefined, signal: undefined }).toEqual({ method: 'POST', cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', body: undefined, signal: undefined });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(typeof init.body).toBe('string');
  });

  it('the body holds exactly v, t, from and to, the coordinates at five decimals', async () => {
    const { requests, ask } = server(json(answerOf(ellRoute())));
    await ask();
    const body = JSON.parse(requests[0].init.body);
    expect(body).toEqual({ v: 1, t: TOKEN, from: { lat: 10.12346, lng: 20.98765 }, to: { lat: 10.127, lng: 20.99 } });
    expect(Object.keys(body)).toEqual(['v', 't', 'from', 'to']);
    expect(new TextEncoder().encode(requests[0].init.body).length).toBeLessThan(1024);
  });

  it('hands on only the point of a reading: no accuracy, heading or age goes with it', async () => {
    const requests = [];
    await fetchRoute({ origin: ORIGIN, token: TOKEN, from: { ...FROM, accuracy: 23.4567, heading: 214.3456, ageMs: 4321 }, to: TO, fetchImpl: async (url, init) => { requests.push(init.body); return json(answerOf(ellRoute())); } });
    expect(requests[0]).not.toMatch(/23\.4567|214\.3456|4321|accuracy|heading/);
  });

  it('a link that is no longer one, and each refusal of the function', async () => {
    expect(await server(json({ v: 1, linked: false })).ask()).toEqual({ kind: 'unlinked' });
    for (const reason of ['far', 'none', 'busy', 'setup', 'service']) expect(await server(json({ v: 1, linked: true, ok: false, reason })).ask()).toEqual({ kind: 'refused', reason });
  });

  it('no network is offline; everything else that is no answer is failed', async () => {
    expect(await server(new TypeError('Load failed')).ask()).toEqual({ kind: 'offline' });
    expect(await server(json({ v: 1, linked: true, ok: false, reason: 'request' }, 400)).ask()).toEqual({ kind: 'failed' });
    expect(await server({ status: 503, headers: new Headers({ 'content-type': 'text/plain' }), json: async () => { throw new Error('no body'); } }).ask()).toEqual({ kind: 'failed' });
    expect(await server({ status: 200, headers: new Headers({ 'content-type': 'text/calendar' }), json: async () => { throw new SyntaxError('not json'); } }).ask()).toEqual({ kind: 'failed' });
    expect(await server(json({ v: 1, linked: true, ok: true, route: { ...ellRoute(), line: [] } })).ask()).toEqual({ kind: 'failed' });
    expect(await server(json('nonsense')).ask()).toEqual({ kind: 'failed' });
    expect(await server(null).ask()).toEqual({ kind: 'failed' });
  });

  it('never throws, whatever it is handed', async () => {
    await expect(fetchRoute({ origin: ORIGIN, token: TOKEN, from: null, to: TO, fetchImpl: async () => json({}) })).resolves.toEqual({ kind: 'offline' });
    await expect(fetchRoute({ origin: ORIGIN, token: TOKEN, from: FROM, to: TO, fetchImpl: null })).resolves.toEqual({ kind: 'offline' });
  });
});

describe('fetchTransit', () => {
  const ask = (fetchImpl) => fetchTransit({ origin: ORIGIN, token: TOKEN, from: { ...FROM, accuracy: 23.4567, ageMs: 4321 }, to: TO, fetchImpl });

  it('is one POST of version 3 to the same function: the link, the two points at five decimals and the mode, and nothing else', async () => {
    const requests = [];
    const answer = await ask(async (url, init) => { requests.push({ url, init }); return json(journeyAnswer(TAMPINES)); });
    expect(answer).toEqual({ kind: 'transit', transit: TAMPINES });
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(`${ORIGIN}/functions/v1/trip-route`);
    expect(JSON.parse(requests[0].init.body)).toEqual({ v: 3, t: TOKEN, from: { lat: 10.12346, lng: 20.98765 }, to: { lat: 10.127, lng: 20.99 }, mode: 'transit' });
    expect([requests[0].init.method, requests[0].init.headers, requests[0].init.credentials]).toEqual(['POST', undefined, 'omit']);
  });

  it('reads the unlinked answer and each refusal; a route, a 400 of an older function and a broken body are failed; no network is offline', async () => {
    expect(await ask(async () => json({ v: 1, linked: false }))).toEqual({ kind: 'unlinked' });
    expect(await ask(async () => json({ v: 1, linked: true, ok: false, reason: 'none' }))).toEqual({ kind: 'refused', reason: 'none' });
    expect(await ask(async () => json({ v: 1, linked: true, ok: false, reason: 'busy', again: 60, limit: 'hour' }))).toEqual({ kind: 'refused', reason: 'busy', again: 60, limit: 'hour' });
    for (const reply of [json(answerOf(ellRoute())), json({}, 400), json({ v: 1, linked: true, ok: true, transit: { ...TAMPINES, steps: [] } }), { status: 200, json: async () => { throw new SyntaxError('x'); } }]) expect(await ask(async () => reply)).toEqual({ kind: 'failed' });
    expect(await ask(async () => { throw new TypeError('Load failed'); })).toEqual({ kind: 'offline' });
    await expect(fetchTransit({ origin: ORIGIN, token: TOKEN, from: null, to: TO, fetchImpl: async () => json({}) })).resolves.toEqual({ kind: 'offline' });
  });
});
