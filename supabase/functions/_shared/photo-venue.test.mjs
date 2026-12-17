import { describe, it, expect } from 'vitest';
import { resolveVenuePhoto } from './photo-venue.mjs';

const venue = { name: 'Mother Roaster', address: 'Charoen Krung, Bangkok', category: 'Cafe', lat: 13.72, lng: 100.51, dest: { name: 'Bangkok', lat: 13.75, lng: 100.5 } };
const src = (name, answer, calls = []) => ({
  name, photoSource: name, configured: () => true,
  lookup: async () => { calls.push(name); return typeof answer === 'function' ? answer() : answer; },
});
const found = (url, source = 'maps') => ({ status: 'found', photo: { url, source, hotlink: true }, coords: { lat: 13.7201, lng: 100.5101 } });
const deps = (sources, extra = {}) => ({
  keys: {}, sources, licensed: async () => [], keepLicensed: async (c) => c.url, realPhoto: async () => true, geocode: async () => null, ...extra,
});

describe('resolveVenuePhoto', () => {
  it('stops at the first source that finds a photo', async () => {
    const calls = [];
    const r = await resolveVenuePhoto(venue, deps([src('a', { status: 'nothing' }, calls), src('b', found('https://x/b.jpg'), calls), src('c', found('https://x/c.jpg'), calls)]));
    expect(r).toMatchObject({ status: 'found', photo: { url: 'https://x/b.jpg' }, coords: { lat: 13.7201 } });
    expect(calls).toEqual(['a', 'b']);
  });
  it('is retry, never none, when any source could not answer', async () => {
    const r = await resolveVenuePhoto(venue, deps([src('a', { status: 'unavailable', reason: 'a: http 429' }), src('b', { status: 'nothing' })]));
    expect(r).toEqual({ status: 'retry', reasons: ['a: http 429'] });
    expect(r.geocoded).toBeUndefined();
  });
  it('is none only when every source searched and found nothing', async () => {
    expect((await resolveVenuePhoto(venue, deps([src('a', { status: 'nothing' }), src('b', { status: 'nothing' })]))).status).toBe('none');
  });
  it('does not count a source with no key as unavailable', async () => {
    const off = { ...src('a', { status: 'unavailable', reason: 'no key' }), configured: () => false };
    expect((await resolveVenuePhoto(venue, deps([off, src('b', { status: 'nothing' })]))).status).toBe('none');
  });
  it('skips sources switched off by the enabled list', async () => {
    const calls = [];
    await resolveVenuePhoto(venue, deps([src('a', { status: 'nothing' }, calls), src('b', { status: 'nothing' }, calls)], { enabled: ['b'] }));
    expect(calls).toEqual(['b']);
  });
  it('moves on when a linked map photo does not load as a real photo', async () => {
    const r = await resolveVenuePhoto(venue, deps([src('a', found('https://x/broken.jpg')), src('b', found('https://x/ok.jpg'))], {
      realPhoto: async (url) => url.endsWith('ok.jpg'),
    }));
    expect(r.photo.url).toBe('https://x/ok.jpg');
  });
  it('a thrown error in one source is unavailable, not a crash', async () => {
    const r = await resolveVenuePhoto(venue, deps([src('a', () => { throw new Error('boom'); }), src('b', { status: 'nothing' })]));
    expect(r.status).toBe('retry');
  });
  it('uses a licensed photo first and calls no paid source', async () => {
    const calls = [];
    const r = await resolveVenuePhoto(venue, deps([src('a', found('https://x/a.jpg'), calls)], {
      licensed: async () => [{ url: 'https://commons/x.jpg', source: 'wikidata' }],
      keepLicensed: async () => 'https://stored/x.jpg',
    }));
    expect(r).toMatchObject({ status: 'found', photo: { url: 'https://stored/x.jpg', source: 'wikidata', stored: true } });
    expect(calls).toEqual([]);
  });
  it('a name-only licensed match needs the vision check, and a failed check means retry if nothing else is found', async () => {
    const r = await resolveVenuePhoto(venue, deps([src('a', { status: 'nothing' })], {
      licensed: async () => [{ url: 'https://commons/y.jpg', source: 'commons' }],
      vision: async () => ({ status: 'unavailable', reason: 'vision: timeout' }),
    }));
    expect(r).toEqual({ status: 'retry', reasons: ['vision: timeout'] });
  });
  it('geocodes a venue with no coordinates for the licensed sources, but does not trust the point for map matching', async () => {
    let seen;
    const r = await resolveVenuePhoto({ ...venue, lat: null, lng: null }, deps([{ ...src('a', { status: 'nothing' }), lookup: async (id) => { seen = id; return { status: 'nothing' }; } }], {
      geocode: async () => ({ lat: 13.73, lng: 100.52 }),
    }));
    expect(r).toMatchObject({ status: 'none', geocoded: { lat: 13.73, lng: 100.52 } });
    expect(seen.coordsTrusted).toBe(false);
    expect(seen.anchor).toEqual({ lat: 13.73, lng: 100.52 });
  });
});

import { photoOutcome, MAX_ATTEMPTS, RETRY_AFTER_MS } from './photo-venue.mjs';

describe('photoOutcome (what the worker writes)', () => {
  const now = new Date('2026-12-01T00:00:00Z');
  const act = { latitude: 13.72, longitude: 100.51 };
  it('found: the photo, and the attempts row goes', () => {
    const o = photoOutcome({ status: 'found', photo: { url: 'https://x/a.jpg', source: 'maps' } }, act, 2, now);
    expect(o).toEqual({ activity: { photo_url: 'https://x/a.jpg', photo_source: 'maps' }, attempts: null });
  });
  it('found: saves coordinates only when the place is more than 300 m from the stored point', () => {
    const near = photoOutcome({ status: 'found', photo: { url: 'u', source: 'maps' }, coords: { lat: 13.7205, lng: 100.5105 } }, act, 0, now);
    expect(near.activity.latitude).toBeUndefined();
    const far = photoOutcome({ status: 'found', photo: { url: 'u', source: 'maps' }, coords: { lat: 13.75, lng: 100.51 } }, act, 0, now);
    expect(far.activity).toMatchObject({ latitude: 13.75, longitude: 100.51 });
    const geo = photoOutcome({ status: 'none', reasons: [], geocoded: { lat: 1, lng: 2 } }, { latitude: null, longitude: null }, 0, now);
    expect(geo.activity).toMatchObject({ latitude: 1, longitude: 2 });
  });
  it('retry: counts the attempt and waits before the next', () => {
    const o = photoOutcome({ status: 'retry', reasons: ['serper: out of credits', 'tavily: http 429'] }, act, 1, now);
    expect(o.activity).toEqual({ photo_source: 'retry' });
    expect(o.attempts).toEqual({ attempts: 2, next_try_at: new Date(now.getTime() + RETRY_AFTER_MS).toISOString(), last_reason: 'serper: out of credits; tavily: http 429' });
  });
  it('retry: gives up after the last attempt', () => {
    const o = photoOutcome({ status: 'retry', reasons: ['x'] }, act, MAX_ATTEMPTS - 1, now);
    expect(o.activity).toEqual({ photo_source: 'none' });
    expect(o.attempts.attempts).toBe(MAX_ATTEMPTS);
  });
  it('none: marked for good', () => {
    expect(photoOutcome({ status: 'none', reasons: [] }, act, 0, now)).toEqual({ activity: { photo_source: 'none' }, attempts: null });
  });
});

describe('photoOutcome, a map match in mainland China', () => {
  it('saves the point moved off the shifted datum, and a point elsewhere as it came', () => {
    const none = { latitude: null, longitude: null };
    const shanghai = photoOutcome({ status: 'found', photo: { url: 'https://x/a.jpg', source: 'places' }, coords: { lat: 31.2345104, lng: 121.4730224 } }, none).activity;
    expect(shanghai.longitude).toBeLessThan(121.4700);
    expect(shanghai.latitude).toBeGreaterThan(31.2355);
    const singapore = photoOutcome({ status: 'found', photo: { url: 'https://x/a.jpg', source: 'places' }, coords: { lat: 1.3644, lng: 103.9915 } }, none).activity;
    expect([singapore.latitude, singapore.longitude]).toEqual([1.3644, 103.9915]);
  });
});
