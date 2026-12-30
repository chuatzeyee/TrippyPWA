import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { findPark, parkLiveHtml, parkLiveSlotHtml, resetParkLive } from './park-live.js';
import { liveModel } from '../../supabase/functions/_shared/park-live.mjs';

const load = (name) => JSON.parse(readFileSync(new URL(`../lib/fixtures-park/${name}.json`, import.meta.url), 'utf8'));
const USS = 'f95d7f76-2024-4510-b799-26e122d0e448';
const answers = { '/destinations': load('destinations'), [`/entity/${USS}`]: { location: { latitude: 1.254, longitude: 103.8239 }, timezone: 'Asia/Singapore' }, [`/entity/${USS}/live`]: load('uss-live'), [`/entity/${USS}/schedule`]: load('uss-schedule') };
function fakeFetch(calls) {
  return async (url) => {
    const path = url.replace('https://api.themeparks.wiki/v1', '');
    calls.push(path);
    return Object.hasOwn(answers, path) ? { ok: true, json: async () => answers[path] } : { ok: false, status: 404, json: async () => ({}) };
  };
}
const stop = { title: 'Universal Studios Singapore', venue_name: 'Universal Studios Singapore', latitude: 1.254, longitude: 103.824, category: 'attraction' };

describe('live at the park', () => {
  beforeEach(() => { resetParkLive(); });

  it('finds the park of a stop and asks for the list once', async () => {
    const calls = [];
    const fetchImpl = fakeFetch(calls);
    expect((await findPark(stop, { fetchImpl }))?.id).toBe(USS);
    expect((await findPark(stop, { fetchImpl }))?.timezone).toBe('Asia/Singapore');
    expect(calls.filter((c) => c === '/destinations')).toHaveLength(1);
    expect(await findPark({ title: 'Dinner', venue_name: 'Lau Pa Sat' }, { fetchImpl })).toBeNull();
    expect(await findPark(stop, { fetchImpl: async () => { throw new Error('down'); } })).not.toBeUndefined();
  });

  it('gives no slot to a journey, and escapes what a stop is called', () => {
    expect(parkLiveSlotHtml({ title: 'Taxi', category: 'transport' })).toBe('');
    expect(parkLiveSlotHtml({ title: '"><img src=x onerror=1>', venue_name: 'x' })).not.toContain('<img');
  });

  it('draws facts and aligned rows with no sentence, dash or glyph the owner bans, and escapes names', () => {
    const now = Date.parse('2026-12-30T12:20:00+08:00');
    const live = load('uss-live');
    live.liveData[0] = { ...live.liveData[0], name: '<b>Ride</b>' };
    const model = liveModel(live, load('uss-schedule'), { now, date: '2026-12-31', today: '2026-12-30' });
    const html = parkLiveHtml({ id: USS, name: 'USS', timezone: 'Asia/Singapore' }, model, { date: '2026-12-31', today: '2026-12-30', now });
    expect(html).not.toContain('<b>Ride</b>');
    expect(html).toContain('&lt;b&gt;Ride&lt;/b&gt;');
    expect(html).toMatch(/Today<\/dt><dd>10:00/);
    expect(html).toContain('Queue times');
    expect(html).toContain('Next shows');
    expect(html).not.toMatch(/[\u2013\u2014\u00b7\u2022]/);
    const closed = parkLiveHtml({ id: USS, name: 'USS', timezone: 'Asia/Singapore' }, liveModel(live, load('uss-schedule'), { now: Date.parse('2026-12-30T23:30:00+08:00'), today: '2026-12-30' }), { today: '2026-12-30', now });
    expect(closed).toContain('<dd>Closed</dd>');
    expect(closed).not.toContain('Queue times');
  });
});
