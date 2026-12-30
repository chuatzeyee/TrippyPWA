// The one request for the rides of a theme park: the stop of the plan and the link, and no
// position of the phone. An invented stop and an invented link.
import { describe, it, expect } from 'vitest';
import { fetchPark } from './park-fetch.js';
import { ORIGIN, TOKEN } from './test-kit.js';
import { parkAnswer, refusal, RIDES } from './test-park.js';

const STOP = { title: 'Hinokuni Theme Park', venue: 'Hinokuni Bay Resort', lat: 32.7906, lng: 130.7335 };
const json = (body, status = 200) => ({ status, headers: new Headers({ 'content-type': 'application/json; charset=utf-8' }), json: async () => structuredClone(body) });

function server(answer) {
  const requests = [];
  const fetchImpl = async (url, init) => {
    requests.push({ url, init });
    if (answer instanceof Error) throw answer;
    return typeof answer === 'function' ? answer() : answer;
  };
  return { requests, ask: (stop = STOP) => fetchPark({ origin: ORIGIN, token: TOKEN, stop, fetchImpl }) };
}

describe('fetchPark', () => {
  it('is one POST to the park function, with no header and nothing of the link or the stop in the address', async () => {
    const { requests, ask } = server(json(parkAnswer()));
    const read = await ask();
    expect([read.kind, read.rides.length, read.park.name]).toEqual(['rides', RIDES.length, 'Hinokuni Theme Park']);
    expect(requests).toHaveLength(1);
    const [{ url, init }] = requests;
    expect(url).toBe(`${ORIGIN}/functions/v1/trip-park`);
    expect(url).not.toContain(TOKEN);
    expect(url).not.toMatch(/32\.7|130\.7|Hinokuni|\?/);
    expect(init.headers).toBeUndefined();
    expect({ ...init, body: undefined, signal: undefined }).toEqual({ method: 'POST', cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', body: undefined, signal: undefined });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(typeof init.body).toBe('string');
  });

  it('the body is exactly v, t and the stop: its title, its venue and its place, and no other key', async () => {
    const { requests, ask } = server(json(parkAnswer()));
    await ask();
    const body = JSON.parse(requests[0].init.body);
    expect(body).toEqual({ v: 1, t: TOKEN, stop: STOP });
    expect([Object.keys(body), Object.keys(body.stop)]).toEqual([['v', 't', 'stop'], ['title', 'venue', 'lat', 'lng']]);
    expect(new TextEncoder().encode(requests[0].init.body).length).toBeLessThan(1200);
  });

  it('sends a stop with no place as two nulls, and nothing else that was handed in with the stop', async () => {
    const { requests, ask } = server(json(parkAnswer()));
    await ask({ title: 'Hinokuni Theme Park', venue: '', lat: null, lng: null, accuracy: 23.4567, heading: 214.3456, from: { lat: 1.23456, lng: 2.34567 }, position: { lat: 9.87654, lng: 8.76543 } });
    expect(JSON.parse(requests[0].init.body).stop).toEqual({ title: 'Hinokuni Theme Park', venue: '', lat: null, lng: null });
    expect(requests[0].init.body).not.toMatch(/23\.4567|214\.3456|1\.23456|9\.87654|accuracy|heading|from|position/);
  });

  it('reads a refusal, a link that is not known, and anything else as failed', async () => {
    expect(await server(json(refusal('none'))).ask()).toEqual({ kind: 'refused', reason: 'none' });
    expect(await server(json(refusal('setup'))).ask()).toEqual({ kind: 'refused', reason: 'setup' });
    expect(await server(json({ v: 1, linked: false })).ask()).toEqual({ kind: 'unlinked' });
    for (const answer of [json({ v: 1, ok: false, reason: 'request' }, 400), json(parkAnswer(), 503), json(parkAnswer(), 404), json({ nonsense: true }), json(null), null, undefined, { status: 200, json: async () => { throw new SyntaxError('not json'); } }, { status: 200 }]) {
      expect(await server(answer).ask()).toEqual({ kind: 'failed' });
    }
  });

  it('never throws: a request that gets no answer is offline, whatever went wrong', async () => {
    expect(await server(new TypeError('Load failed')).ask()).toEqual({ kind: 'offline' });
    expect(await server(() => { throw new DOMException('timed out', 'TimeoutError'); }).ask()).toEqual({ kind: 'offline' });
    expect(await fetchPark({ origin: ORIGIN, token: TOKEN, stop: null, fetchImpl: async () => json(parkAnswer()) })).toEqual({ kind: 'offline' });
    expect(await fetchPark({ origin: ORIGIN, token: TOKEN, stop: STOP, fetchImpl: null })).toEqual({ kind: 'offline' });
  });
});
