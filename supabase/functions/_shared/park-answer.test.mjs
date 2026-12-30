import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { newParkCache, parkAnswer, readParkRequest, PARK_LIMITS } from './park-answer.mjs';

const load = (name) => JSON.parse(readFileSync(new URL(`../../../js/lib/fixtures-park/${name}.json`, import.meta.url), 'utf8'));
const USS = 'f95d7f76-2024-4510-b799-26e122d0e448';
const T = 'a'.repeat(64);
const feeds = { '/destinations': load('destinations'), [`/entity/${USS}`]: { location: { latitude: 1.254, longitude: 103.8239 }, timezone: 'Asia/Singapore' }, [`/entity/${USS}/children`]: load('uss-children'), [`/entity/${USS}/live`]: load('uss-live') };
function deps(more = {}) {
  const calls = [];
  const logs = [];
  return { calls, logs, configured: true, lookup: async () => ({ userId: 'u1' }), now: () => Date.parse('2026-12-30T12:20:00+08:00'), cache: newParkCache(), log: (...a) => logs.push(a.join(' ')),
    getJson: async (path) => { calls.push(path); if (!Object.hasOwn(feeds, path)) throw new Error('404'); return feeds[path]; }, ...more };
}
const post = (body, d) => parkAnswer({ method: 'POST', text: typeof body === 'string' ? body : JSON.stringify(body) }, d);
const stop = { title: 'Universal Studios Singapore', venue: 'Universal Studios Singapore', lat: 1.2541, lng: 103.8227 };

describe('rides of a park for the glasses', () => {
  it('names the park and lists its rides, shortest queue first, with no more than the contract', async () => {
    const d = deps();
    const answer = await post({ v: 1, t: T, stop }, d);
    expect(answer.status).toBe(200);
    const body = JSON.parse(answer.body);
    expect(body).toMatchObject({ v: 1, linked: true, ok: true, park: { name: 'Universal Studios Singapore', tz: 'Asia/Singapore' }, open: true });
    expect(body.rides.length).toBe(18);
    const waits = body.rides.filter((r) => r.wait !== null).map((r) => r.wait);
    expect(waits).toEqual([...waits].sort((a, b) => a - b));
    expect(Object.keys(body.rides[0]).sort()).toEqual(['lat', 'lng', 'name', 'state', 'wait']);
    expect(new TextEncoder().encode(answer.body).length).toBeLessThan(4000);
    expect(answer.headers['Cache-Control']).toBe('no-store');
  });

  it('keeps the list of parks and a feed, so a second ask reads nothing again within the minute', async () => {
    const d = deps();
    await post({ v: 1, t: T, stop }, d);
    const first = d.calls.length;
    await post({ v: 1, t: T, stop }, d);
    expect(d.calls.length).toBe(first);
    let clock = Date.parse('2026-12-30T12:22:00+08:00');
    await post({ v: 1, t: T, stop }, { ...d, now: () => clock });
    expect(d.calls.slice(first)).toEqual([`/entity/${USS}/live`]);
  });

  it('refuses what is not the contract, and says not linked for a token it does not know', async () => {
    for (const bad of ['', '{', '[]', { v: 2, t: T, stop }, { v: 1, t: T }, { v: 1, t: T, stop: { title: '', venue: '' } }, { v: 1, t: T, stop: { title: 'x'.repeat(121) } },
      { v: 1, t: T, stop: { title: 'A', lat: 1 } }, { v: 1, t: T, stop: { title: 'A', lat: '1', lng: 2 } }, { v: 1, t: T, stop: { title: 'A', lat: 91, lng: 2 } }, JSON.stringify({ v: 1, t: T, stop, pad: 'x'.repeat(PARK_LIMITS.bodyBytes) })]) {
      expect((await post(bad, deps())).status, JSON.stringify(bad).slice(0, 60)).toBe(400);
    }
    expect(readParkRequest(JSON.stringify({ v: 1, t: T, stop: { title: 'A' } }))).toEqual({ token: T, stop: { title: 'A', venue_name: '', latitude: null, longitude: null } });
    expect(JSON.parse((await post({ v: 1, t: 'short', stop }, deps())).body)).toEqual({ v: 1, linked: false });
    const unknown = deps({ lookup: async () => ({ userId: null }) });
    expect(JSON.parse((await post({ v: 1, t: T, stop }, unknown)).body)).toEqual({ v: 1, linked: false });
    expect(unknown.calls).toEqual([]);
    expect((await parkAnswer({ method: 'GET', text: null }, deps())).status).toBe(405);
    expect((await parkAnswer({ method: 'OPTIONS', text: null }, deps())).status).toBe(204);
  });

  it('says none for a stop that is no park of the service, and service when the feed fails', async () => {
    const none = await post({ v: 1, t: T, stop: { title: 'Dinner', venue: 'Lau Pa Sat', lat: 1.28, lng: 103.85 } }, deps());
    expect(JSON.parse(none.body)).toEqual({ v: 1, linked: true, ok: false, reason: 'none' });
    const far = await post({ v: 1, t: T, stop: { ...stop, lat: 35.6, lng: 139.7 } }, deps());
    expect(JSON.parse(far.body).reason).toBe('none');
    const down = deps({ getJson: async () => { throw new Error('secret words'); } });
    expect(JSON.parse((await post({ v: 1, t: T, stop }, down)).body)).toEqual({ v: 1, linked: true, ok: false, reason: 'service' });
    expect(down.logs.join(' ')).not.toMatch(/secret|Universal|a{10}/);
    expect(JSON.parse((await post({ v: 1, t: T, stop }, deps({ configured: false }))).body).reason).toBe('setup');
    expect(JSON.parse((await post({ v: 1, t: T, stop }, deps({ lookup: async () => ({ userId: null, code: '500' }) }))).body).reason).toBe('service');
  });

  it('wires the function with no log of a body and one console call', () => {
    const source = readFileSync(new URL('../trip-park/index.ts', import.meta.url), 'utf8');
    expect(source.match(/console\.\w+\(/g)).toHaveLength(1);
    expect(source).not.toMatch(/req\.url|\.message/);
    expect(source).toContain('--no-verify-jwt');
  });
});
