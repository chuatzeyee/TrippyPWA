import { describe, it, expect } from 'vitest';
import { pickAreaPage, resolveAreaPhoto } from './photo-area.mjs';

const page = (index, title, file, w = 960, h = 640) => ({ index, title, pageimage: file, thumbnail: { source: `https://upload.wikimedia.org/x/${file}/960px-${file}`, width: w, height: h } });

describe('area fallback (a labelled photo of the surroundings, never presented as the venue)', () => {
  it('takes the nearest landmark with a landscape photo', () => {
    const pages = [page(1, '109 (department store)', 'Shibuya_109.jpg'), page(0, 'Shibuya Station', 'Shibuya_station.jpg')];
    expect(pickAreaPage(pages)).toMatchObject({ title: 'Shibuya Station' });
  });
  it('skips maps, logos, diagrams, svg and png, portrait and small images', () => {
    const pages = [
      page(0, 'Ginza Line', 'Ginza_line_map.svg'), page(1, 'Tokyu', 'Tokyu_logo.png'), page(2, 'Tower', 'Tower.jpg', 640, 960),
      page(3, 'Small', 'Small.jpg', 500, 300), page(4, 'Center Gai', 'Shibuya_Center_Streets_2012.JPG'),
    ];
    expect(pickAreaPage(pages).title).toBe('Center Gai');
  });
  it('labels it "Near" the landmark, without notes in brackets or artefact glyphs', async () => {
    const fetchImpl = async () => new Response(JSON.stringify({ query: { pages: { a: page(0, '109 (department store)', 'Shibuya_109.jpg') } } }));
    const r = await resolveAreaPhoto({ lat: 35.66, lng: 139.70 }, { fetchImpl });
    expect(r).toEqual({ url: 'https://upload.wikimedia.org/x/Shibuya_109.jpg/960px-Shibuya_109.jpg', label: 'Near 109', credit: { via: 'Wikipedia', link: 'https://en.wikipedia.org/wiki/109_(department_store)' } });
    expect(r.label).not.toMatch(/[–—·•]/);
  });
  it('keeps the first of two places joined by a middle dot or dash', async () => {
    const f = async () => new Response(JSON.stringify({ query: { pages: { a: page(0, 'Site of the First CPC National Congress · South Huangpi Road station', 'Site.jpg') } } }));
    expect((await resolveAreaPhoto({ lat: 31.2, lng: 121.4 }, { fetchImpl: f })).label).toBe('Near Site of the First CPC National Congress');
  });
  it('null with no coordinates, no landmark, or a failed call', async () => {
    expect(await resolveAreaPhoto({ lat: null, lng: null }, { fetchImpl: async () => { throw new Error('no call'); } })).toBeNull();
    // Number(null) is 0: a stop with no coordinates must not get a photo of the Gulf of Guinea.
    expect(await resolveAreaPhoto({ lat: 0, lng: 0 }, { fetchImpl: async () => { throw new Error('no call'); } })).toBeNull();
    expect(await resolveAreaPhoto({ lat: 1, lng: 1 }, { fetchImpl: async () => new Response('{}') })).toBeNull();
    expect(await resolveAreaPhoto({ lat: 1, lng: 1 }, { fetchImpl: async () => new Response('x', { status: 500 }) })).toBeNull();
  });
});
