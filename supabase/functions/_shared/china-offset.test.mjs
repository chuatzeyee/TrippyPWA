// The live case: four Shanghai venues as Google gave them, against where OpenStreetMap has them.
import { describe, it, expect } from 'vitest';
import { gcjToWgs, inShiftedChina } from './china-offset.mjs';

const metres = (a, b) => Math.hypot((a.lat - b.lat) * 111320, (a.lng - b.lng) * 111320 * Math.cos(a.lat * Math.PI / 180));

describe('gcjToWgs', () => {
  it('moves a Shanghai point about 450 m west and a little north, onto the place on the open map', () => {
    // New World City and Tianzifang: Google's point, and the OpenStreetMap point of the same place.
    for (const [google, osm] of [[{ lat: 31.2345104, lng: 121.4730224 }, { lat: 31.2369, lng: 121.4691 }], [{ lat: 31.2088, lng: 121.4689 }, { lat: 31.2103, lng: 121.4641 }]]) {
      const moved = gcjToWgs(google);
      expect(metres(google, moved)).toBeGreaterThan(350);
      expect(metres(moved, osm)).toBeLessThan(250);
      expect(moved.lng).toBeLessThan(google.lng);
    }
  });

  it('leaves Singapore, Tokyo, Hong Kong and Taipei where they are, and passes on what is no point', () => {
    for (const point of [{ lat: 1.3644, lng: 103.9915 }, { lat: 35.6812, lng: 139.7671 }, { lat: 22.2819, lng: 114.1582 }, { lat: 25.033, lng: 121.5654 }]) expect(gcjToWgs(point)).toBe(point);
    expect(gcjToWgs(null)).toBeNull();
    expect(inShiftedChina(31.23, 121.47)).toBe(true);
  });
});
