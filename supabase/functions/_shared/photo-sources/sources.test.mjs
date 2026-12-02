import { describe, it, expect, beforeEach } from 'vitest';
import { SOURCES } from './index.mjs';
import * as serper from './serper-maps.mjs';
import * as places from './google-places.mjs';
import * as tavily from './tavily.mjs';
import * as brave from './brave.mjs';
import { resetSerperKeys } from '../serper.mjs';
import { venueIdentity } from '../photo-identity.mjs';

const id = { ...venueIdentity({ name: 'Streamer Coffee Company Shibuya', lat: 35.6595, lng: 139.7005, dest: { name: 'Tokyo', lat: 35.6762, lng: 139.6503 } }), category: 'Cafe' };
const KEYS = { serper: 'k1', places: 'p1', tavily: 't1', brave: 'b1', gemini: { geminiKey: 'g', model: 'm' } };

const reply = (status, body) => async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const timeout = async () => { const e = new Error('timed out'); e.name = 'TimeoutError'; throw e; };
const ctx = (fetchImpl, extra = {}) => ({ keys: KEYS, fetchImpl, take: async () => true, vision: async (c) => ({ status: 'found', photo: c[0] }), ...extra });

// One happy answer per source, shaped like the real API.
const OK = {
  serper: { places: [{ title: 'STREAMER COFFEE COMPANY SHIBUYA', latitude: 35.6596, longitude: 139.7006, thumbnailUrl: 'https://lh3.googleusercontent.com/p/abc=w80-h80-k-no', cid: '42' }] },
  tavily: { results: [{ title: 'Streamer Coffee Company Shibuya review', url: 'https://blog.example/streamer-coffee-company-shibuya', images: ['https://blog.example/a.jpg'] }] },
  brave: { results: [{ title: 'STREAMER COFFEE COMPANY SHIBUYA_外観', url: 'https://coffere.com/coffeeshop/streamer-coffee-company-shibuya/', properties: { url: 'https://coffere.com/a.jpg' } }] },
};
const placesOk = async (url) => (String(url).includes(':searchText')
  ? new Response(JSON.stringify({ places: [{ id: 'X', displayName: { text: 'Streamer Coffee Company Shibuya' }, location: { latitude: 35.6596, longitude: 139.7006 },
    photos: [{ name: 'places/X/photos/P1', widthPx: 4000, heightPx: 3000, authorAttributions: [{ displayName: 'Ann', uri: 'https://maps.google.com/maps/contrib/1' }] }] }] }))
  : new Response(JSON.stringify({ name: 'places/X/photos/P1/media', photoUri: 'https://lh3.googleusercontent.com/place-photos/P1=s1200' })));

const okFetch = { serper: reply(200, OK.serper), places: placesOk, tavily: reply(200, OK.tavily), brave: reply(200, OK.brave) };
const emptyFetch = { serper: reply(200, { places: [] }), places: reply(200, {}), tavily: reply(200, { results: [] }), brave: reply(200, { results: [] }) };

beforeEach(() => resetSerperKeys());

describe('every source answers found, nothing or unavailable', () => {
  const adapters = { serper, places, tavily, brave };
  for (const [key, a] of Object.entries(adapters)) {
    describe(a.name, () => {
      it('found', async () => {
        const r = await a.lookup(id, ctx(okFetch[key]));
        expect(r.status).toBe('found');
        expect(r.photo.url).toMatch(/^https:\/\//);
        expect(r.photo.source).toBe(a.photoSource);
      });
      it('nothing', async () => expect((await a.lookup(id, ctx(emptyFetch[key]))).status).toBe('nothing'));
      for (const [label, f] of [['out of credits', reply(400, '{"message":"Not enough credits"}')], ['rate limited', reply(429, '{}')],
        ['server error', reply(503, 'oops')], ['timeout', timeout], ['bad json', reply(200, 'not json')]]) {
        it(`unavailable: ${label}`, async () => {
          const r = await a.lookup(id, ctx(f));
          expect(r.status).toBe('unavailable');
          expect(r.reason).not.toMatch(/k1|p1|t1|b1/); // no key text in reasons
        });
      }
      it('unavailable when the monthly cap is reached', async () => {
        const r = await a.lookup(id, ctx(okFetch[key], { take: async () => false }));
        expect(r).toEqual({ status: 'unavailable', reason: expect.stringMatching(/cap/) });
      });
      it('unavailable without a key', async () => {
        const r = await a.lookup(id, { ...ctx(okFetch[key]), keys: {} });
        expect(r.status).toBe('unavailable');
      });
    });
  }
});

describe('source details', () => {
  it('Serper: a far, unnamed place is nothing, and the photo is asked at a usable size', async () => {
    const far = { places: [{ title: 'Lawson', latitude: 35.70, longitude: 139.70, thumbnailUrl: 'https://lh3.googleusercontent.com/p/x' }] };
    expect((await serper.lookup(id, ctx(reply(200, far)))).status).toBe('nothing');
    const r = await serper.lookup(id, ctx(okFetch.serper));
    expect(r.photo.url).toBe('https://lh3.googleusercontent.com/p/abc=w960-h720-p-k-no');
    expect(r.photo.credit.link).toContain('cid=42');
  });
  it('Serper: an empty street-level view is asked once more at city zoom', async () => {
    const asked = [];
    const f = async (url, init) => { const ll = JSON.parse(init.body).ll; asked.push(ll); return new Response(JSON.stringify(ll.endsWith('17z') ? { places: [] } : OK.serper)); };
    const r = await serper.lookup(id, ctx(f));
    expect(r.status).toBe('found');
    expect(asked.map((ll) => ll.split(',').pop())).toEqual(['17z', '13z']);
  });
  it('Google Places: credits the photo author and reports where the place is', async () => {
    const r = await places.lookup(id, ctx(okFetch.places));
    expect(r.photo.credit).toMatchObject({ via: 'Google Maps', creator: 'Ann' });
    expect(r.coords).toEqual({ lat: 35.6596, lng: 139.7006 });
  });
  it('Google Places: a nearer, photo-less twin does not hide the venue', async () => {
    const twin = { id: 'Y', displayName: { text: 'Streamer Coffee Company Shibuya Podium' }, location: { latitude: 35.6595, longitude: 139.7005 } };
    const f = async (url) => (String(url).includes(':searchText')
      ? new Response(JSON.stringify({ places: [twin, { id: 'X', displayName: { text: 'Streamer Coffee Company Shibuya' }, location: { latitude: 35.6596, longitude: 139.7006 }, photos: [{ name: 'places/X/photos/P1', authorAttributions: [] }] }] }))
      : placesOk(url));
    expect((await places.lookup(id, ctx(f))).status).toBe('found');
  });
  it('Google Places: a place without photos is nothing', async () => {
    const f = reply(200, { places: [{ id: 'X', displayName: { text: 'Streamer Coffee Company Shibuya' }, location: { latitude: 35.6596, longitude: 139.7006 } }] });
    expect((await places.lookup(id, ctx(f))).status).toBe('nothing');
  });
  it('web sources: a failed vision check is unavailable, a clean "no" is nothing', async () => {
    for (const a of [tavily, brave]) {
      const key = a === tavily ? 'tavily' : 'brave';
      expect((await a.lookup(id, ctx(okFetch[key], { vision: async () => ({ status: 'unavailable', reason: 'vision: timeout' }) }))).status).toBe('unavailable');
      expect((await a.lookup(id, ctx(okFetch[key], { vision: async () => ({ status: 'nothing' }) }))).status).toBe('nothing');
    }
  });
  it('web sources: images from pages that do not name the venue are not even checked', async () => {
    let checked = 0;
    const other = { results: [{ title: 'Best cafes in Tokyo', url: 'https://x.example/best-cafes', properties: { url: 'https://x.example/a.jpg' } }] };
    const r = await brave.lookup(id, ctx(reply(200, other), { vision: async () => { checked++; return { status: 'nothing' }; } }));
    expect(r.status).toBe('nothing');
    expect(checked).toBe(0);
  });
  it('web sources: a page sharing one word is not the venue (Longhu Courtyard Restaurant is not Courtyard by Marriott)', async () => {
    const longhu = { ...venueIdentity({ name: 'Longhu Courtyard Restaurant', lat: 24.48, lng: 118.09, dest: { name: 'Xiamen' } }), category: 'Lunch' };
    const marriott = { results: [{ title: 'Courtyard by Marriott Xiamen Haicang', url: 'https://marriott.example/courtyard-xiamen', properties: { url: 'https://marriott.example/a.jpg' } }] };
    let checked = 0;
    const r = await brave.lookup(longhu, ctx(reply(200, marriott), { vision: async () => { checked++; return { status: 'found', photo: {} }; } }));
    expect(r.status).toBe('nothing');
    expect(checked).toBe(0);
  });
  it('the order: Google Places (monthly free allowance) first, Serper (one-off credits) next, then web search', () => {
    expect(SOURCES.map((s) => s.name)).toEqual(['places', 'serper', 'tavily', 'brave']);
  });
});
