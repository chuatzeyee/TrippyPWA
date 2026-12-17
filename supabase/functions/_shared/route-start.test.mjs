// Version 2 of the route contract (plugin 0.9.0): the find of where a journey starts, a route by
// car, and the reader of a drive. Invented points and an invented key; nothing here is a real trip.
import { describe, it, expect } from 'vitest';
import { readRequest } from './route-request.mjs';
import { geoapifyUrl, readGeoapify } from './route-geoapify.mjs';
import { categoriesOf, placesUrl } from './route-board.mjs';
import { routeAnswer } from './route-answer.mjs';

const TOKEN = 'ab'.repeat(32);
const FROM = { lat: 43.05, lng: 141.35 };
const TO = { lat: 43.0687, lng: 141.3508 };
const BAD = { ok: false, reason: 'request' };
const body = (over) => JSON.stringify({ v: 2, t: TOKEN, ...over });

describe('readRequest, version 2', () => {
  it('reads a find with its place, and a route with its way', () => {
    expect(readRequest(body({ find: { name: 'Kita Station', mode: 'train' }, near: FROM }))).toEqual({ ok: true, token: TOKEN, from: null, to: null, board: null, find: { name: 'Kita Station', mode: 'train' }, near: FROM, mode: 'walk' });
    expect(readRequest(body({ from: FROM, to: TO, mode: 'drive' }))).toMatchObject({ ok: true, from: FROM, to: TO, mode: 'drive', find: null });
  });

  it('refuses a find without a place or a name, a way it does not know, and a mix of the two bodies', () => {
    expect(readRequest(body({ find: { name: 'Kita Station' } }))).toEqual(BAD);
    expect(readRequest(body({ find: { name: '' }, near: FROM }))).toEqual(BAD);
    expect(readRequest(body({ find: { name: 'x'.repeat(81) }, near: FROM }))).toEqual(BAD);
    expect(readRequest(body({ find: { name: 'Kita Station' }, near: { lat: 91, lng: 0 } }))).toEqual(BAD);
    expect(readRequest(body({ find: { name: 'Kita Station' }, near: FROM, to: TO }))).toEqual(BAD);
    expect(readRequest(body({ from: FROM, to: TO }))).toEqual(BAD);
    expect(readRequest(body({ from: FROM, to: TO, mode: 'transit' }))).toEqual(BAD);
    expect(readRequest(body({ from: FROM, board: { name: 'Kita Station' }, mode: 'drive' }))).toEqual(BAD);
    expect(readRequest(JSON.stringify({ v: 3, t: TOKEN, from: FROM, to: TO }))).toEqual(BAD);
  });
});

// A drive in the shape of the service's reference: the steps of a walk, and a roundabout with its exit.
const step = (type, from_index, distance, more = {}) => ({ from_index, to_index: from_index + 1, distance, time: distance / 10, instruction: { type, text: 'x', ...more } });
const DRIVE = { features: [{ geometry: { type: 'MultiLineString', coordinates: [[[141.35, 43.05], [141.35, 43.055], [141.352, 43.06], [141.3508, 43.0687]]] }, properties: { distance: 2300, time: 320, legs: [{ steps: [
  step('StartAt', 0, 560, { streets: ['Poplar Road'] }), step('Roundabout', 1, 600, { roundabout_exit: 2, streets: ['Station Road'] }), step('ExitRight', 2, 1140), step('DestinationReached', 3, 0),
] }] } }] };

describe('a drive', () => {
  it('is asked for by car and without the avoid a walk has', () => {
    const drive = geoapifyUrl(FROM, TO, 'invented-key-1c7', 'drive');
    expect(drive).toContain('mode=drive');
    expect(drive).not.toContain('avoid=');
    expect(geoapifyUrl(FROM, TO, 'invented-key-1c7')).toContain('mode=walk&details=instruction_details&avoid=ferries');
  });

  it('reads as a walk does, with the exit of a roundabout, and may be longer than a walk', () => {
    const read = readGeoapify(200, DRIVE, 'drive');
    expect(read.route.steps.map((entry) => [entry.kind, entry.metres, entry.name, entry.exit])).toEqual([
      ['start', 560, 'Poplar Road', undefined], ['roundabout', 600, 'Station Road', 2], ['slight-right', 1140, '', undefined], ['arrive', 0, '', undefined],
    ]);
    const long = { features: [{ ...DRIVE.features[0], properties: { ...DRIVE.features[0].properties, distance: 320000 } }] };
    expect([readGeoapify(200, long, 'drive').ok, readGeoapify(200, long).reason]).toEqual([true, 'far']);
    const ferry = { features: [{ ...DRIVE.features[0], properties: { ...DRIVE.features[0].properties, legs: [{ steps: [step('StartAt', 0, 10), step('FerryEnter', 1, 900), step('DestinationReached', 3, 0)] }] } }] };
    expect(readGeoapify(200, ferry, 'drive')).toEqual({ ok: false, reason: 'none' });
  });
});

describe('routeAnswer, version 2', () => {
  const place = (name, lat, lon) => ({ properties: { name, lat, lon } });
  const setup = (answers) => {
    const urls = [];
    const counts = [];
    const deps = {
      configured: true, key: 'invented-key-1c7', lookup: async () => ({ userId: '6f1b7a52-0d3e-4c7a-9a55-2b1d8e4f0a11' }),
      ask: async (id) => { counts.push(id); return { data: 'ok' }; }, timeout: () => undefined, log: () => {},
      fetchImpl: async (url) => { urls.push(url); const next = answers.shift(); return { status: 200, text: async () => JSON.stringify(next) }; },
    };
    return { deps, urls, counts };
  };

  it('a find answers the place alone: one count, Places round the place given, 3 km, no routing', async () => {
    const { deps, urls, counts } = setup([{ features: [place('Kita Station', 43.0687, 141.3508), place('Kita Station North Exit Hotel', 43.051, 141.351)] }]);
    const answer = await routeAnswer({ method: 'POST', text: body({ find: { name: 'Kita Station', mode: 'train' }, near: FROM }) }, deps);
    expect(JSON.parse(answer.body)).toEqual({ v: 1, linked: true, ok: true, to: { lat: 43.0687, lng: 141.3508, name: 'Kita Station' } });
    expect([urls.length, counts.length]).toEqual([1, 1]);
    expect(urls[0]).toContain('/v2/places');
    expect(urls[0]).toContain('filter=circle:141.35000,43.05000,3000');
    expect(urls[0]).toBe(placesUrl(FROM, { name: 'Kita Station', mode: 'train' }, 'invented-key-1c7', true, 3000));
  });

  it('a rail station not found near is looked for once more by name across the city, and a bus stop never is', async () => {
    const far = place('Kita Station', 43.2, 141.35);
    const rail = setup([{ features: [] }, { features: [] }, { features: [far] }]);
    const answer = JSON.parse((await routeAnswer({ method: 'POST', text: body({ find: { name: 'Kita Station', mode: 'train' }, near: FROM }) }, rail.deps)).body);
    expect(answer.to).toMatchObject({ name: 'Kita Station', lat: 43.2, lng: 141.35 });
    expect(rail.urls[2]).toBe(placesUrl(FROM, { name: 'Kita Station', mode: 'train' }, 'invented-key-1c7', true, 50000));
    expect(rail.counts).toHaveLength(1);
    const bus = setup([{ features: [] }, { features: [] }, { features: [place('Mill Lane', 43.2, 141.35)] }]);
    expect(JSON.parse((await routeAnswer({ method: 'POST', text: body({ find: { name: 'Mill Lane', mode: 'bus' }, near: FROM }) }, bus.deps)).body).reason).toBe('unfound');
    expect(bus.urls).toHaveLength(2);
  });

  it('a find of no such place answers unfound, and a drive is routed by car', async () => {
    const none = setup([{ features: [] }, { features: [place('Minami Station', 43.06, 141.35)] }]);
    expect(JSON.parse((await routeAnswer({ method: 'POST', text: body({ find: { name: 'Kita Station', mode: 'train' }, near: FROM }) }, none.deps)).body).reason).toBe('unfound');
    const drive = setup([DRIVE]);
    const answer = JSON.parse((await routeAnswer({ method: 'POST', text: body({ from: FROM, to: TO, mode: 'drive' }) }, drive.deps)).body);
    expect(drive.urls[0]).toContain('mode=drive');
    expect(answer.route.steps[1]).toEqual({ kind: 'roundabout', at: 1, metres: 600, name: 'Station Road', exit: 2 });
    const far = await routeAnswer({ method: 'POST', text: body({ from: FROM, to: { lat: 46.5, lng: 141.35 }, mode: 'drive' }) }, setup([]).deps);
    expect(JSON.parse(far.body).reason).toBe('far');
  });
});
