// What the route function does about its limits and about a slow or pointless find (0.10.0): a
// ride and a name that names no place cost nothing, a find ends inside the time the plugin waits,
// and Busy says which limit and for how long. Invented points and an invented key.
import { describe, it, expect } from 'vitest';
import { routeAnswer, refusedBody, readAgain } from './route-answer.mjs';
import { ROUTE_LIMITS } from './route-request.mjs';
import { ROUTE_LIMITS as PLUGIN_LIMITS } from '../../../js/lib/hud-route.js';

const TOKEN = 'ab'.repeat(32);
const NEAR = { lat: 43.05, lng: 141.35 };
const find = (name, mode) => ({ method: 'POST', text: JSON.stringify({ v: 2, t: TOKEN, find: { name, mode }, near: NEAR }) });
const place = (name, lat = 43.0687, lon = 141.3508, categories = []) => ({ properties: { name, lat, lon, categories } });

// answers: what each request to the service gets, in order: a body, 'slow' (the timeout fires) or a status.
function setup(answers = [], { ask = 'ok', again } = {}) {
  const urls = [];
  const limits = [];
  const counts = [];
  const logs = [];
  const agains = [];
  const deps = {
    configured: true, key: 'invented-key-1c7', lookup: async () => ({ userId: '6f1b7a52-0d3e-4c7a-9a55-2b1d8e4f0a11' }),
    ask: async (id) => { counts.push(id); return { data: ask }; },
    ...(again === undefined ? {} : { again: async (id) => { agains.push(id); if (again instanceof Error) throw again; return again; } }),
    timeout: (ms) => { limits.push(ms); return undefined; }, log: (what, code) => logs.push([what, code]),
    fetchImpl: async (url) => {
      urls.push(url);
      const next = answers.shift();
      if (next === 'slow') throw Object.assign(new Error('timed out'), { name: 'TimeoutError' });
      return typeof next === 'number' ? { status: next, body: null } : { status: 200, text: async () => JSON.stringify(next ?? { features: [] }) };
    },
  };
  return { deps, urls, limits, counts, logs, agains };
}
const reasonOf = (answer) => JSON.parse(answer.body).reason;

describe('a find that can have no boarding point', () => {
  it('for a ride is answered unfound at once: no count against the account, no request to the service', async () => {
    // The pick-ups a planner wrote, each of which timed out live after 8 s on the function before.
    for (const [name, mode] of [['Northfield Airport', 'taxi'], ['Elm Park Station', 'taxi'], ['The Pine Court', 'grab'], ['Cedar Shrine', 'uber'], ['Elm Park Station', 'private'], ['Brook Distillery', 'car']]) {
      const made = setup();
      const answer = await routeAnswer(find(name, mode), made.deps);
      expect([name, mode, answer.status, reasonOf(answer), made.counts.length, made.urls.length]).toEqual([name, mode, 200, 'unfound', 0, 0]);
    }
  });

  it('for a name that names no place is answered the same way', async () => {
    for (const name of ['home', 'the hotel', 'Station', 'your accommodation']) {
      const made = setup();
      expect([name, reasonOf(await routeAnswer(find(name, 'train'), made.deps)), made.counts.length, made.urls.length]).toEqual([name, 'unfound', 0, 0]);
    }
  });

  it('a version 1 walk to a boarding point by name is held to the same rule', async () => {
    const made = setup();
    const answer = await routeAnswer({ method: 'POST', text: JSON.stringify({ v: 1, t: TOKEN, from: NEAR, board: { name: 'Elm Park Station', mode: 'taxi' } }) }, made.deps);
    expect([reasonOf(answer), made.counts.length, made.urls.length]).toEqual(['unfound', 0, 0]);
  });

  it('a public mode that only sounds like a ride is still looked for', async () => {
    const made = setup([{ features: [place('Hill Top')] }]);
    const answer = await routeAnswer(find('Hill Top', 'cable car'), made.deps);
    expect([JSON.parse(answer.body).ok, made.counts.length, made.urls[0].includes('categories=public_transport.aerialway')]).toEqual([true, 1, true]);
  });
});

describe('the time a find may take', () => {
  it('is 3 s for the ask by name and 4 s for the one without: under the 12 s the plugin waits', async () => {
    const made = setup(['slow', { features: [place('Elm Park')] }]);
    const answer = await routeAnswer(find('Elm Park Station', 'train'), made.deps);
    // The ask by name did not answer: the nearest stations are read all the same, and the place is found.
    expect(JSON.parse(answer.body)).toMatchObject({ ok: true, to: { name: 'Elm Park' } });
    expect(made.limits).toEqual([ROUTE_LIMITS.placesNamedMs, ROUTE_LIMITS.placesMs]);
    expect(ROUTE_LIMITS.placesNamedMs + ROUTE_LIMITS.placesMs).toBeLessThan(PLUGIN_LIMITS.fetchMs - 2000);
    expect(made.urls.map((url) => url.includes('&name='))).toEqual([true, false]);
    expect(made.logs).toEqual([['places by name', 'TimeoutError']]);
  });

  it('a service that answers neither ask reads service, after both limits and one count', async () => {
    const made = setup(['slow', 'slow']);
    expect(reasonOf(await routeAnswer(find('Elm Park Station', 'train'), made.deps))).toBe('service');
    expect([made.urls.length, made.counts.length]).toEqual([2, 1]);
  });

  it('a mode that says nothing (the name of a line) is never asked by name nor over the whole of public transport', async () => {
    const made = setup([{ features: [place('Mill Lane')] }]);
    const answer = await routeAnswer(find('Mill Lane', 'wren'), made.deps);
    expect(JSON.parse(answer.body).ok).toBe(true);
    expect(made.urls).toHaveLength(1);
    expect(made.urls[0]).not.toContain('&name=');
    expect(made.urls[0]).toContain('categories=public_transport.subway,public_transport.train,public_transport.light_rail,public_transport.bus,public_transport.tram&');
    // With a name that says station, rail alone, and then by name first.
    const station = setup([{ features: [place('Elm Park')] }]);
    await routeAnswer(find('Elm Park Station', 'wren'), station.deps);
    expect(station.urls[0]).toContain('categories=public_transport.subway,public_transport.train,public_transport.light_rail&');
    expect(station.urls[0]).toContain('&name=');
  });

  it('a refused key or a service at its own limit is not asked a second time', async () => {
    for (const [status, reason] of [[401, 'setup'], [429, 'busy']]) {
      const made = setup([status]);
      expect([reasonOf(await routeAnswer(find('Elm Park Station', 'train'), made.deps)), made.urls.length]).toEqual([reason, 1]);
    }
  });
});

describe('a bus or a tram from a station', () => {
  it('is looked for among the bus stops and the stations in one request, and the bus stop of the name goes first', async () => {
    const features = [place('Brook', 43.0601, 141.3501, ['public_transport', 'public_transport.train']), place('Brook ekimae', 43.0605, 141.3512, ['public_transport', 'public_transport.bus'])];
    const made = setup([{ features: [] }, { features }]);
    const answer = await routeAnswer(find('Brook Station', 'bus'), made.deps);
    expect(JSON.parse(answer.body).to).toEqual({ lat: 43.0605, lng: 141.3512, name: 'Brook ekimae' });
    expect(made.urls[0]).toContain('categories=public_transport.bus,public_transport.subway,public_transport.train,public_transport.light_rail&');
    expect(made.counts).toHaveLength(1);
    // With no bus stop of the name the station itself is the answer: its stops stand at its door.
    const alone = setup([{ features: [features[0]] }]);
    expect(JSON.parse((await routeAnswer(find('Brook Station', 'bus'), alone.deps)).body).to.name).toBe('Brook');
  });

  it('a bus from a stop that is no station searches bus stops alone', async () => {
    const made = setup([{ features: [place('Mill Lane')] }]);
    await routeAnswer(find('Mill Lane', 'bus'), made.deps);
    expect(made.urls[0]).toContain('categories=public_transport.bus&');
  });
});

describe('Busy', () => {
  it('says which limit and in how many seconds an ask goes through again, when the database says so', async () => {
    const made = setup([], { ask: 'user', again: { data: 'hour:840' } });
    const answer = await routeAnswer(find('Elm Park Station', 'train'), made.deps);
    expect(JSON.parse(answer.body)).toEqual({ v: 1, linked: true, ok: false, reason: 'busy', again: 840, limit: 'hour' });
    expect([made.agains.length, made.urls.length]).toEqual([1, 0]);
    const all = setup([], { ask: 'all', again: { data: 'all:60' } });
    expect(JSON.parse((await routeAnswer(find('Elm Park Station', 'train'), all.deps)).body)).toMatchObject({ reason: 'busy', again: 60, limit: 'all' });
  });

  it('stays the plain Busy when migration 031 is not applied, the read fails or says nothing usable', async () => {
    const plain = { v: 1, linked: true, ok: false, reason: 'busy' };
    for (const again of [undefined, { data: null, code: 'PGRST202' }, { data: 'none' }, { data: 'hour:0' }, { data: 'week:99' }, { data: 840 }, new Error('down')]) {
      const made = setup([], { ask: 'user', again });
      expect(JSON.parse((await routeAnswer(find('Elm Park Station', 'train'), made.deps)).body)).toEqual(plain);
    }
  });

  it('is not asked about when the count lets the ask through', async () => {
    const made = setup([{ features: [place('Elm Park')] }], { again: { data: 'hour:840' } });
    await routeAnswer(find('Elm Park Station', 'train'), made.deps);
    expect(made.agains).toEqual([]);
  });

  it('reads the answer of route_again() strictly, and writes it on a busy body alone', () => {
    expect([readAgain('hour:840'), readAgain('day:86400'), readAgain('day:86401'), readAgain('hour:-1'), readAgain(null)]).toEqual([{ limit: 'hour', again: 840 }, { limit: 'day', again: 86400 }, null, null, null]);
    expect(JSON.parse(refusedBody('unfound', { limit: 'hour', again: 840 }))).toEqual({ v: 1, linked: true, ok: false, reason: 'unfound' });
  });
});
