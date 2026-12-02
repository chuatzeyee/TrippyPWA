import { describe, it, expect } from 'vitest';
import { venueIdentity, searchName, matchPlace } from './photo-identity.mjs';

describe('searchName', () => {
  it('drops an address tail but keeps a real second part of the name', () => {
    expect(searchName('Olympia, Kita 4-jo Building B1F, Kita 4 Nishi 6')).toBe('Olympia');
    expect(searchName('Nemuro Hanamaru, Stellar Place')).toBe('Nemuro Hanamaru, Stellar Place');
    expect(searchName('Bread, Espresso & (BREAD,ESPRESSO & 🍞)')).toBe('Bread, Espresso &');
    expect(searchName('Café de L\'Ambre')).toBe('Café de L\'Ambre');
  });
});

describe('venueIdentity', () => {
  it('uses the trip city and trusts real coordinates', () => {
    const id = venueIdentity({ name: 'Mother Roaster', address: 'Charoen Krung 1, Bangkok', lat: 13.72, lng: 100.51, dest: { name: 'Bangkok', lat: 13.75, lng: 100.5 } });
    expect(id).toMatchObject({ query: 'Mother Roaster', city: 'Bangkok', coordsTrusted: true, anchor: { lat: 13.72, lng: 100.51 } });
  });
  it('anchors on the destination when the venue has no coordinates', () => {
    const id = venueIdentity({ name: 'Burg Colmberg', address: '', lat: null, lng: null, dest: { name: 'Rothenburg', lat: 49.37, lng: 10.18 } });
    expect(id.coordsTrusted).toBe(false);
    expect(id.anchor).toEqual({ lat: 49.37, lng: 10.18 });
    expect(id.city).toBe('Rothenburg');
  });
  it('treats 0,0 as no coordinates', () => {
    expect(venueIdentity({ name: 'X Y', lat: 0, lng: 0 }).coordsTrusted).toBe(false);
  });
});

describe('matchPlace', () => {
  const at = { name: 'Streamer Coffee Company Shibuya', lat: 35.6595, lng: 139.7005, dest: { name: 'Tokyo', lat: 35.6762, lng: 139.6503 } };
  const id = venueIdentity(at);
  it('takes a strongly named place a few km off when the stored point is AI-made', () => {
    const p = { title: 'STREAMER COFFEE COMPANY SHIBUYA', lat: 35.6640, lng: 139.6990, rank: 0 };
    expect(matchPlace([p], id)).toBe(p);
    const far = { ...p, lat: 35.6595 + 0.03 }; // about 3.3 km
    expect(matchPlace([far], id)).toBe(far);
  });
  it('accepts an unnamed place only right on the coordinates', () => {
    const jp = { title: 'ストリーマーコーヒー', lat: 35.6596, lng: 139.7006, rank: 0 };
    expect(matchPlace([jp], id)).toBe(jp);
    expect(matchPlace([{ ...jp, lat: 35.6640 }], id)).toBeNull();
  });
  it('rejects a similar name, and the same name in another city', () => {
    const bad = { title: 'Beat Records', lat: 43.0578, lng: 141.3562, rank: 0 };
    const beatnik = venueIdentity({ name: 'Beatnik Records', lat: 43.0611, lng: 141.3562, dest: { name: 'Sapporo' } });
    expect(matchPlace([bad], beatnik)).toBeNull();
    const osaka = { title: 'Streamer Coffee Company Shibuya', lat: 34.69, lng: 135.50, rank: 0 };
    expect(matchPlace([osaka], id)).toBeNull();
  });
  it('does not take another branch of a chain across town', () => {
    const roastery = venueIdentity({ name: 'Starbucks Reserve Roastery Tokyo', lat: 35.6495, lng: 139.6933, dest: { name: 'Tokyo', lat: 35.6762, lng: 139.6503 } });
    const other = { title: 'Starbucks Coffee Shibuya Tsutaya', lat: 35.6597, lng: 139.7005, rank: 0 };
    expect(matchPlace([other], roastery)).toBeNull();
  });
  it('prefers the named place over a nearer unnamed one', () => {
    const near = { title: 'Lawson', lat: 35.6595, lng: 139.7005, rank: 1 };
    const named = { title: 'Streamer Coffee Company', lat: 35.6600, lng: 139.7010, rank: 0 };
    expect(matchPlace([near, named], id)).toBe(named);
  });
});
