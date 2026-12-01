import { describe, it, expect } from 'vitest';
import { isThemePark, parkKey, themeParks, pickMapPage, mapImageCandidates, cleanGuide, guidePrompt } from './park-guide.mjs';

describe('isThemePark and themeParks', () => {
  it('spots parks by title or venue, not other stops', () => {
    expect(isThemePark({ title: 'A day of rides', venue_name: 'LEGOLAND Malaysia Resort' })).toBe(true);
    expect(isThemePark({ title: 'Universal Studios Singapore', venue_name: '' })).toBe(true);
    expect(isThemePark({ title: 'Splash at Desaru Coast Adventure Waterpark' })).toBe(true);
    expect(isThemePark({ title: "Tokyo DisneySea" })).toBe(true);
    expect(isThemePark({ title: 'Lunch', venue_name: 'Restoran Hua Mui' })).toBe(false);
    expect(isThemePark({ title: 'Evening show', venue_name: 'Zhuhai Chimelong Circus' })).toBe(false);
    expect(isThemePark({ title: 'Rides', venue_name: 'Zhuhai Chimelong Ocean Kingdom' })).toBe(true);
    expect(isThemePark({ title: 'Bus to Legoland', venue_name: 'LEGOLAND Malaysia', category: 'transport' })).toBe(false);
  });

  it('lists each park once with its first date', () => {
    const days = [
      { date: '2026-12-04', activities: [{ title: 'Lunch', venue_name: 'Hua Mui' }, { title: 'Rides', venue_name: 'LEGOLAND Malaysia Resort' }] },
      { date: '2026-12-05', activities: [{ title: 'Back again', venue_name: 'Legoland Malaysia Resort' }] },
    ];
    expect(themeParks(days)).toEqual([{ key: 'legoland malaysia resort', name: 'LEGOLAND Malaysia Resort', date: '2026-12-04' }]);
    expect(parkKey({ venue_name: 'Tokyo DisneySea!' })).toBe('tokyo disneysea');
    expect(themeParks(null)).toEqual([]);
    expect(themeParks([{ activities: [{ title: 'Universal Studios Singapore', venue_name: 'Resorts World Sentosa' }] }])[0])
      .toEqual({ key: 'resorts world sentosa', name: 'Universal Studios Singapore', date: '' });
  });
});

describe('pickMapPage', () => {
  const organic = [
    { title: 'Legoland Malaysia map | Pinterest', link: 'https://www.pinterest.com/pin/1' },
    { title: 'Legoland Malaysia review', link: 'https://blog.example.com/legoland-review' },
    { title: 'Park map, LEGOLAND Malaysia', link: 'https://blog.example.com/legoland-map' },
    { title: 'Theme Park Map', link: 'https://www.legoland.com.my/media/park-map.pdf' },
    { title: 'Universal map', link: 'https://www.legoland.com.my/universal-map' },
  ];
  it('prefers the park\'s own site and PDFs, needs the park name and "map"', () => {
    expect(pickMapPage({ organic, knowledgeGraph: { website: 'https://www.legoland.com.my/' } }, 'LEGOLAND Malaysia Resort'))
      .toEqual({ url: 'https://www.legoland.com.my/media/park-map.pdf', title: 'Theme Park Map', domain: 'legoland.com.my' });
    expect(pickMapPage({ organic: organic.slice(0, 3) }, 'LEGOLAND Malaysia Resort').url).toBe('https://blog.example.com/legoland-map');
    expect(pickMapPage({ organic: organic.slice(0, 2) }, 'LEGOLAND Malaysia Resort')).toBeNull();
    expect(pickMapPage({}, 'x')).toBeNull();
  });
});

describe('mapImageCandidates', () => {
  it('keeps large map images about the park, from sites that are not image collectors', () => {
    const images = [
      { title: 'Legoland Malaysia park map', imageUrl: 'https://a.example/map.jpg', imageWidth: 2000, link: 'https://a.example/page' },
      { title: 'Legoland Malaysia park map', imageUrl: 'https://i.pinimg.com/x.jpg', imageWidth: 2000, link: 'https://www.pinterest.com/pin/2' },
      { title: 'Legoland Malaysia park map', imageUrl: 'https://b.example/small.jpg', imageWidth: 400, link: 'https://b.example/p' },
      { title: 'Legoland Malaysia entrance', imageUrl: 'https://c.example/gate.jpg', imageWidth: 2000, link: 'https://c.example/p' },
      { title: 'Park map', imageUrl: 'http://d.example/legoland-map.jpg', imageWidth: 2000, link: 'https://d.example/p' },
    ];
    expect(mapImageCandidates({ images }, 'LEGOLAND Malaysia Resort'))
      .toEqual([{ url: 'https://a.example/map.jpg', page: 'https://a.example/page', domain: 'a.example' }]);
  });
});

describe('guide', () => {
  it('keeps a known park\'s advice, clipped and without banned glyphs', () => {
    const g = cleanGuide({ known: true, route: ['Start at The Dragon — queues build fast', '', 'x'.repeat(400)], crowds: ['Arrive by 9:30 AM'], express: 'Buy Express on busy days.' });
    expect(g.route).toEqual(['Start at The Dragon, queues build fast', 'x'.repeat(220)]);
    expect(g.crowds).toEqual(['Arrive by 9:30 AM']);
    expect(cleanGuide({ known: false, route: ['x'] })).toBeNull();
    expect(cleanGuide({ known: true, route: [], crowds: [], express: '' })).toBeNull();
  });

  it('fences the park name and gives the date and weekday', () => {
    const p = guidePrompt({ name: 'Legoland <b>', city: 'Johor Bahru', date: '2026-12-05', weekday: 'Saturday' });
    expect(p).toContain('<park>Legoland b></park>');
    expect(p).toContain('Saturday 2026-12-05');
  });
});
