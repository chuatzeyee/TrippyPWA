import { describe, it, expect, vi } from 'vitest';
import {
  upsizeGoogleThumb, pickSerperPlace, tavilyCandidates, looseNameMatch,
  visionModels, geminiFirstAnswer, visionCheck, VISION_DEFAULT_MODELS,
} from './photo-web.mjs';

// A 1000 x 750 "JPEG" big enough to pass looksLikePhoto, served for every preview.
const JPEG = (() => {
  const b = new Uint8Array(100 * 1024);
  b.set([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0xee, 0x03, 0xe8]);
  return b;
})();
vi.mock('./photo-resolver.mjs', async (orig) => ({
  ...(await orig()),
  safeFetch: async () => new Response(JPEG, { status: 200, headers: { 'content-type': 'image/jpeg' } }),
}));

describe('Serper place photo', () => {
  const at = { lat: 43.0553, lng: 141.3530 };
  const places = [
    { title: 'Daruma Honten', latitude: 43.0554, longitude: 141.3531, thumbnailUrl: 'https://lh3.googleusercontent.com/p/abc=w80-h106-k-no', cid: '1' },
    { title: 'Daruma 6.4', latitude: 43.0600, longitude: 141.3600, thumbnailUrl: 'https://lh3.googleusercontent.com/p/def=w80-h80-k-no', cid: '2' },
    { title: 'Some Other Bar', latitude: 43.0700, longitude: 141.3700, thumbnailUrl: 'https://lh3.googleusercontent.com/p/x', cid: '3' },
  ];
  it('takes the named place nearest the venue and ignores far, unnamed ones', () => {
    expect(pickSerperPlace(places, { names: ['Daruma Honten'], ...at }).cid).toBe('1');
    expect(pickSerperPlace([places[2]], { names: ['Daruma Honten'], ...at })).toBeNull();
  });
  it("trusts Google's top result right at the venue, but not a nearby different shop", () => {
    const beat = { title: 'ビートレコーズ「Beat Records」', latitude: 43.0578 + 0.0033, longitude: 141.3562, thumbnailUrl: 'https://lh3.googleusercontent.com/p/b' };
    expect(pickSerperPlace([beat], { names: ['Beatnik Records'], lat: 43.0578, lng: 141.3562 })).toBeNull();
    const jp = { title: '炭焼き 北の味 大助', latitude: 43.0538 + 0.0009, longitude: 141.3521, thumbnailUrl: 'https://lh3.googleusercontent.com/p/c' };
    expect(pickSerperPlace([jp], { names: ['Robata Daisuke'], lat: 43.0538, lng: 141.3521 })).toBe(jp);
  });
  it('accepts an unnamed place only when it sits on the coordinates', () => {
    const onTop = { title: 'だるま 本店', latitude: 43.0553, longitude: 141.3531, thumbnailUrl: 'https://lh3.googleusercontent.com/p/j' };
    expect(pickSerperPlace([onTop], { names: ['Daruma Honten'], ...at })).toBe(onTop);
  });
  it('asks Google for a usable size', () => {
    expect(upsizeGoogleThumb('https://lh3.googleusercontent.com/p/abc=w80-h106-k-no')).toBe('https://lh3.googleusercontent.com/p/abc=w960-h720-p-k-no');
    expect(upsizeGoogleThumb('https://lh3.googleusercontent.com/p/abc')).toBe('https://lh3.googleusercontent.com/p/abc=w960-h720-p-k-no');
    expect(upsizeGoogleThumb('https://example.com/a.jpg')).toBe('https://example.com/a.jpg');
  });
});

describe('Tavily candidates', () => {
  it('keeps images only from pages that name the venue, and drops logos', () => {
    const json = { results: [
      { title: 'Daruma Honten: Sapporo Genghis Khan - Tabelog', url: 'https://tabelog.com/en/hokkaido/A0101/1', images: [{ url: 'https://tblg.k-img.com/a.jpg', description: 'lamb grill' }, 'https://tabelog.com/logo.png'] },
      { title: 'Top 10 things to do in Sapporo', url: 'https://example.com/top10', images: ['https://example.com/x.jpg'] },
    ] };
    const c = tavilyCandidates(json, { names: ['Daruma Honten'] });
    expect(c.map(x => x.url)).toEqual(['https://tblg.k-img.com/a.jpg']);
    expect(c[0].credit).toEqual({ via: 'tabelog.com', link: 'https://tabelog.com/en/hokkaido/A0101/1' });
  });
  it('matches names loosely on a distinctive word', () => {
    expect(looseNameMatch('Baristart Coffee Sapporo', 'BARISTART COFFEE')).toBe(true);
    expect(looseNameMatch('Starbucks Reserve', 'Baristart Coffee')).toBe(false);
    expect(looseNameMatch('FreshAir（フレッシュエアー）', 'Fresh Air Records')).toBe(true);
    expect(looseNameMatch('Osuke', 'Robata Oosuke Main Store')).toBe(true);
    expect(looseNameMatch('ビートレコーズ「Beat Records」', 'Beatnik Records')).toBe(false);
  });
});

const modelOf = (url) => decodeURIComponent(String(url).split('/models/')[1].split(':')[0]);
const reply = (obj) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] }), { status: 200 });
// A fake Gemini: per model, a Response, 'timeout', 'network' or a function of the call.
function fakeGemini(plan) {
  const tried = [];
  const fetchImpl = async (url) => {
    const model = modelOf(url);
    tried.push(model);
    const step = plan[model];
    if (step === 'timeout') throw Object.assign(new Error('t'), { name: 'TimeoutError' });
    if (step === 'network' || !step) throw new TypeError('fetch failed');
    return typeof step === 'function' ? step() : step.clone();
  };
  return { fetchImpl, tried };
}
const busy = (status = 503) => new Response('busy', { status });

describe('vision model list', () => {
  it('prefers models, then model, then the Flash-Lite default', () => {
    expect(visionModels({ models: ['a', 'b', 'a', ''], model: 'c' })).toEqual(['a', 'b']);
    expect(visionModels({ model: 'c' })).toEqual(['c']);
    expect(visionModels({ models: [] })).toEqual(VISION_DEFAULT_MODELS);
    expect(visionModels()).toEqual(VISION_DEFAULT_MODELS);
  });
});

describe('geminiFirstAnswer', () => {
  const run = (plan, models = ['m1', 'm2', 'm3']) => {
    const g = fakeGemini(plan);
    return geminiFirstAnswer(models, 'key', { contents: [] }, { timeoutMs: 10_000, parse: (t) => JSON.parse(t), fetchImpl: g.fetchImpl })
      .then((r) => ({ ...r, tried: g.tried }));
  };
  it('moves on after 429, 5xx, a timeout or a network error', async () => {
    const r = await run({ m1: busy(503), m2: busy(429), m3: reply({ x: 1 }) });
    expect(r).toMatchObject({ ok: true, model: 'm3', value: { x: 1 }, tried: ['m1', 'm2', 'm3'] });
    expect(await run({ m1: 'timeout', m2: 'network', m3: reply({ y: 2 }) })).toMatchObject({ ok: true, model: 'm3' });
  });
  it('moves on after an unusable reply', async () => {
    const bad = new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'not json' }] } }] }), { status: 200 });
    expect(await run({ m1: bad, m2: reply({ z: 3 }) }, ['m1', 'm2'])).toMatchObject({ ok: true, model: 'm2' });
  });
  it('stops on a bad request, which would fail on every model', async () => {
    const r = await run({ m1: busy(400), m2: reply({}) }, ['m1', 'm2']);
    expect(r).toMatchObject({ ok: false, reason: 'http 400', tried: ['m1'] });
  });
  it('reports the last failure when every model failed', async () => {
    expect(await run({ m1: busy(503), m2: 'timeout' }, ['m1', 'm2'])).toMatchObject({ ok: false, reason: 'timeout' });
    expect(await run({}, [])).toMatchObject({ ok: false, reason: 'no model' });
  });
  it('shares one time limit across models, so a slow model leaves none for the next', async () => {
    let t = 0;
    const seenTimeouts = [];
    const fetchImpl = async (url, init) => {
      seenTimeouts.push(modelOf(url));
      t += modelOf(url) === 'slow' ? 9000 : 100;
      if (modelOf(url) === 'slow') throw Object.assign(new Error('t'), { name: 'TimeoutError' });
      return busy(503);
    };
    const opts = { timeoutMs: 10_000, parse: JSON.parse, fetchImpl, minCallMs: 3000, now: () => t };
    expect(await geminiFirstAnswer(['slow', 'm2'], 'k', { contents: [] }, opts)).toMatchObject({ ok: false, reason: 'timeout' });
    expect(seenTimeouts).toEqual(['slow']);
    t = 0; seenTimeouts.length = 0;
    expect(await geminiFirstAnswer(['m1', 'm2'], 'k', { contents: [] }, opts)).toMatchObject({ ok: false, reason: 'http 503' });
    expect(seenTimeouts).toEqual(['m1', 'm2']);
  });
  it('skips thought parts and sends the key in a header only', async () => {
    let seen = null;
    const fetchImpl = async (url, init) => {
      seen = { url, init };
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'thinking', thought: true }, { text: '{"a":1}' }] } }] }), { status: 200 });
    };
    const r = await geminiFirstAnswer(['m1'], 'secret', { contents: [] }, { timeoutMs: 1000, parse: JSON.parse, fetchImpl });
    expect(r.value).toEqual({ a: 1 });
    expect(String(seen.url)).not.toMatch(/secret/);
    expect(seen.init.headers['x-goog-api-key']).toBe('secret');
  });
});

describe('visionCheck with several models', () => {
  const cands = [{ url: 'https://example.com/a.jpg' }, { url: 'https://example.com/b.jpg' }];
  const place = { query: 'Daruma Honten', category: 'restaurant', city: 'Sapporo' };
  const check = (plan, opts) => {
    const g = fakeGemini(plan);
    return visionCheck(cands, place, { geminiKey: 'k', ...opts }, g.fetchImpl).then((r) => ({ r, tried: g.tried }));
  };
  it('finds a photo on the next model when the first is busy', async () => {
    const { r, tried } = await check({ a: busy(503), b: reply({ images: [{ index: 0, ok: false }, { index: 1, ok: true }] }) }, { models: ['a', 'b'] });
    expect(r).toEqual({ status: 'found', photo: cands[1] });
    expect(tried).toEqual(['a', 'b']);
  });
  it('treats a clean "nothing ok" verdict as final', async () => {
    const { r, tried } = await check({ a: reply({ images: [{ index: 0, ok: false }] }), b: reply({ images: [{ index: 0, ok: true }] }) }, { models: ['a', 'b'] });
    expect(r).toEqual({ status: 'nothing' });
    expect(tried).toEqual(['a']);
  });
  it('is unavailable only when every model failed', async () => {
    const { r, tried } = await check({ a: busy(503), b: 'timeout' }, { models: ['a', 'b'] });
    expect(r).toEqual({ status: 'unavailable', reason: 'vision: timeout' });
    expect(tried).toEqual(['a', 'b']);
  });
  it('still accepts a single model', async () => {
    const { r, tried } = await check({ solo: busy(500) }, { model: 'solo' });
    expect(r).toEqual({ status: 'unavailable', reason: 'vision: http 500' });
    expect(tried).toEqual(['solo']);
  });
  it('needs a key and candidates before calling anything', async () => {
    expect(await visionCheck([], place, { geminiKey: 'k' })).toEqual({ status: 'nothing' });
    expect(await visionCheck(cands, place, {})).toEqual({ status: 'unavailable', reason: 'vision: no key' });
  });
});
