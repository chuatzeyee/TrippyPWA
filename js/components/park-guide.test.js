import { describe, it, expect } from 'vitest';
import { parkGuideHtml, parkBlockHtml, needsParkGuides, fetchParkGuides } from './park-guide.js';

const BANNED = /[–—·•…]|\.\.\./;
const stop = { title: 'Rides all day', venue_name: 'LEGOLAND Malaysia Resort' };
const guide = {
  name: 'LEGOLAND Malaysia Resort',
  page: { url: 'https://www.legoland.com.my/park-map.pdf', title: 'Park map', domain: 'legoland.com.my' },
  image: { url: 'https://a.example/map.jpg', page: 'https://a.example/p', domain: 'a.example', width: 2000, height: 1400 },
  guide: { route: ['Start at The Dragon at 10:00 <b>'], crowds: ['Arrive by 9:30'], express: 'Express is sold on busy days.' },
};

describe('parkGuideHtml', () => {
  it('shows the map, the official link and the advice, escaped', () => {
    const html = parkGuideHtml(stop, { 'legoland malaysia resort': guide });
    expect(html).toContain('src="https://a.example/map.jpg"');
    expect(html).toContain('href="https://www.legoland.com.my/park-map.pdf"');
    expect(html).toContain('Map from <a href="https://a.example/p"');
    expect(html).toContain('Start at The Dragon at 10:00 AM &lt;b&gt;');
    expect(html).toContain('Park guide: map, route, crowds, Express');
    expect(html).toContain('>Park map (PDF) on legoland.com.my</a>');
    expect(html.replace(/<[^>]*>/g, '')).not.toMatch(BANNED);
  });

  it('leaves a hidden slot while unsearched, nothing when nothing was found, and skips other stops', () => {
    expect(parkGuideHtml(stop, {})).toContain('td-park--pending');
    expect(parkBlockHtml('k', { name: 'x', page: null, image: null, guide: null })).toBe('');
    expect(parkGuideHtml({ title: 'Lunch', venue_name: 'Hua Mui' }, {})).toBe('');
  });

  it('drops links that are not https', () => {
    const html = parkBlockHtml('k', { ...guide, page: { url: 'javascript:alert(1)' }, image: { url: 'http://x/map.jpg' } });
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('http://x');
  });
});

describe('needsParkGuides and fetchParkGuides', () => {
  const trip = (parkGuides) => ({ extras: { parkGuides }, itinerary_days: [{ activities: [stop] }] });
  it('knows when a park has not been looked for', () => {
    expect(needsParkGuides(trip({}))).toBe(true);
    expect(needsParkGuides(trip({ 'legoland malaysia resort': guide }))).toBe(false);
  });

  it('asks again while parks remain, and returns null when the first call fails', async () => {
    const replies = [{ data: { ok: true, parkGuides: { a: 1 }, remaining: 2 } }, { data: { ok: true, parkGuides: { a: 1, b: 2 }, remaining: 0 } }];
    const calls = [];
    const invoke = async (...args) => { calls.push(args); return replies.shift(); };
    expect(await fetchParkGuides('t1', { invoke })).toEqual({ a: 1, b: 2 });
    expect(calls).toHaveLength(2);
    expect(calls[0][1].body).toEqual({ tripId: 't1' });
    expect(await fetchParkGuides('t1', { invoke: async () => ({ error: new Error('x') }) })).toBeNull();
  });
});
