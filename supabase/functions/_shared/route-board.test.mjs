// The boarding point of a planned transport option: how it is asked for, which place counts as
// found, and the order of a board ask through the function. Invented places, token, key and account.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { categoriesOf, placesUrl, matchStop, readPlaces } from './route-board.mjs';
import { readRequest } from './route-request.mjs';
import { routeAnswer } from './route-answer.mjs';

const TOKEN = 'c4'.repeat(32);
const KEY = 'invented-key-9f31';
const FROM = { lat: 12.50007, lng: 34.50003 };
const BOARD = { name: 'Harbour St', mode: 'bus' };
const place = (name, lat, lng) => ({ properties: { name, lat, lon: lng } });
const PLACES = JSON.stringify({ features: [
  place('Harbour Road', 12.5002, 34.5002), place('Harbour Street / Mill Lane', 12.5031, 34.5019), place('Harbour Street North', 12.5012, 34.5011), place('Harbour Street 2', 12.5022, 34.5015),
] });
const bodyOf = (over = {}) => JSON.stringify({ v: 1, t: TOKEN, from: FROM, board: BOARD, ...over });

describe('the boarding point by name', () => {
  it('asks Places for the kind of stop, in a circle round the wearer, longitude first', () => {
    const url = placesUrl(FROM, BOARD, KEY);
    expect(url).toContain('categories=public_transport.bus&filter=circle:34.50003,12.50007,1500&bias=proximity:34.50003,12.50007&name=Harbour%20St&limit=20');
    expect(categoriesOf('MRT')).toContain('public_transport.subway');
    // A mode that says nothing never searches the whole of public transport: rail, bus and tram.
    expect(categoriesOf('transit')).toBe('public_transport.subway,public_transport.train,public_transport.light_rail,public_transport.bus,public_transport.tram');
  });

  it('takes the place of the same name, a number more allowed, never a nearer place of a longer name', () => {
    expect(readPlaces(200, PLACES, 'Harbour St', FROM)).toEqual({ ok: true, to: { name: 'Harbour Street 2', lat: 12.5022, lng: 34.5015 } });
  });

  it('refuses a weak match: a word missing, only generic words, or a place outside the circle', () => {
    expect(readPlaces(200, PLACES, 'Harbour Square', FROM)).toEqual({ ok: false, reason: 'unfound' });
    expect(matchStop('Bus stop', [{ name: 'Bus stop', lat: 1, lng: 1, distance: 10 }])).toBeNull();
    expect(matchStop('Mill Lane', [{ name: 'Mill Lane', lat: 1, lng: 1, distance: 1501 }])).toBeNull();
    const near = (name, distance) => ({ name, lat: 1, lng: 1, distance });
    const wrong = [['Shinjuku', 'Shinjuku-sanchome'], ['Central Station', 'Central Park'], ['the city', 'City Hall Station'], ['the hotel', 'Hotel Okura'], ['airport', 'Airport West'], ['Main St', 'Main Street North']];
    for (const [asked, found] of wrong) expect(matchStop(asked, [near(found, 10)]), asked).toBeNull();
    expect(matchStop('Shinjuku', [near('Shinjuku-sanchome', 10), near('Shinjuku Station', 400)])?.name).toBe('Shinjuku Station');
    expect(matchStop('City Hall', [near('Town Hall', 10), near('City Hall Station', 300)])?.name).toBe('City Hall Station');
    expect(readPlaces(429, null, 'Harbour St', FROM)).toEqual({ ok: false, reason: 'busy' });
  });
});

describe('a board ask', () => {
  it('is a request with exactly one of to and board', () => {
    expect(readRequest(bodyOf())).toMatchObject({ ok: true, to: null, board: BOARD });
    expect(readRequest(bodyOf({ to: { lat: 12.5, lng: 34.5 } })).ok).toBe(false);
    expect(readRequest(bodyOf({ board: undefined })).ok).toBe(false);
    expect(readRequest(bodyOf({ board: { name: 'x'.repeat(81), mode: 'bus' } })).ok).toBe(false);
  });

  function world(places) {
    const order = [];
    const log = [];
    const route = readFileSync(new URL('./fixtures/route-plain.json', import.meta.url), 'utf8');
    return { order, log, deps: {
      configured: true, key: KEY, lookup: async () => ({ userId: 'invented-account' }),
      ask: async () => { order.push('ask'); return { data: 'ok' }; },
      fetchImpl: async (url) => { order.push(url.includes('/v2/places') ? 'places' : 'routing'); return { status: 200, text: async () => (url.includes('/v2/places') ? places : route) }; },
      timeout: () => null, log: (...args) => log.push(args),
    } };
  }

  it('counts twice, finds the place, then routes to it and names it', async () => {
    const w = world(PLACES);
    const answer = JSON.parse((await routeAnswer({ method: 'POST', text: bodyOf() }, w.deps)).body);
    expect(w.order).toEqual(['ask', 'places', 'ask', 'routing']);
    expect(answer).toMatchObject({ v: 1, linked: true, ok: true, to: { name: 'Harbour Street 2', lat: 12.5022, lng: 34.5015 } });
    expect(answer.route.steps.length).toBeGreaterThan(1);
  });

  it('answers unfound and routes nowhere when no place matches, and logs nothing of the ask', async () => {
    const w = world(JSON.stringify({ features: [place('Mill Lane', 12.5002, 34.5002)] }));
    const answer = await routeAnswer({ method: 'POST', text: bodyOf() }, w.deps);
    expect(JSON.parse(answer.body)).toEqual({ v: 1, linked: true, ok: false, reason: 'unfound' });
    expect(w.order).toEqual(['ask', 'places', 'places']);
    expect(JSON.stringify(w.log)).not.toMatch(/Harbour|12\.5|invented-key/);
  });
});

describe('other names of a place', () => {
  it('matches the English name the map holds beside the local one, and asks without name= when told', () => {
    const from = { lat: 35.6938, lng: 139.7034 };
    const body = { features: [{ properties: { name: '新宿', lat: 35.6905, lon: 139.7005, name_international: { en: 'Shinjuku' }, datasource: { raw: { 'name:en': 'Shinjuku' } } } },
      { properties: { name: '新宿三丁目', lat: 35.6908, lon: 139.7046, datasource: { raw: { 'name:en': 'Shinjuku-sanchome' } } } }] };
    expect(readPlaces(200, body, 'Shinjuku Station', from)).toMatchObject({ ok: true, to: { name: 'Shinjuku', lat: 35.6905 } });
    expect(placesUrl(from, { name: 'Shinjuku', mode: 'train' }, 'k', false)).not.toContain('name=');
  });
});
