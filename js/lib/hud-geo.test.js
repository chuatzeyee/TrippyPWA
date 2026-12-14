import { describe, it, expect } from 'vitest';
import { validPoint, distanceMetres, bearing, compassWord, aboutDistance, hereRadius, usablePosition, whereText } from './hud-geo.js';

// Invented points: a made-up square in Nagano and offsets from it.
const BASE = { lat: 36.65, lng: 138.19 };
const M_PER_DEG = 111195;   // one degree of latitude on the sphere used
const north = (metres, from = BASE) => ({ lat: from.lat + metres / M_PER_DEG, lng: from.lng });
const east = (metres, from = BASE) => ({ lat: from.lat, lng: from.lng + metres / (M_PER_DEG * Math.cos((from.lat * Math.PI) / 180)) });
const fix = (point, more = {}) => ({ ...point, accuracy: 20, heading: null, ageMs: 1000, ...more });

describe('validPoint', () => {
  it('takes two finite numbers inside the globe, and never 0,0', () => {
    expect(validPoint(36.65, 138.19)).toEqual({ lat: 36.65, lng: 138.19 });
    expect(validPoint(-90, 180)).toEqual({ lat: -90, lng: 180 });
    expect(validPoint(0, 138)).toEqual({ lat: 0, lng: 138 });
    for (const [lat, lng] of [[0, 0], [91, 0], [-90.1, 0], [10, 180.1], [10, -181], ['36.65', 138.19], [36.65, null], [NaN, 1], [1, Infinity], [undefined, undefined]]) {
      expect([lat, lng, validPoint(lat, lng)]).toEqual([lat, lng, null]);
    }
  });
});

describe('distanceMetres and bearing', () => {
  it('one degree of latitude is about 111.2 km, and a point is 0 m from itself', () => {
    expect(distanceMetres({ lat: 0, lng: 10 }, { lat: 1, lng: 10 })).toBeCloseTo(111195, -1);
    expect(distanceMetres(BASE, BASE)).toBe(0);
    expect(distanceMetres(BASE, north(400))).toBeCloseTo(400, 0);
    expect(distanceMetres(BASE, east(2000))).toBeCloseTo(2000, 0);
    // Half the equator.
    expect(distanceMetres({ lat: 0, lng: 0.0001 }, { lat: 0, lng: 180 }) / 1000).toBeCloseTo(20015.1, 0);
  });

  it('gives null for a point that is none', () => {
    for (const bad of [null, undefined, {}, { lat: 0, lng: 0 }, { lat: 91, lng: 1 }, { lat: '1', lng: 1 }]) {
      expect(distanceMetres(BASE, bad)).toBeNull();
      expect(distanceMetres(bad, BASE)).toBeNull();
      expect(bearing(BASE, bad)).toBeNull();
      expect(bearing(bad, BASE)).toBeNull();
    }
  });

  it('points due north, east, south and west, from 0 up to 360', () => {
    expect(bearing(BASE, north(500))).toBeCloseTo(0, 1);
    expect(bearing(BASE, east(500))).toBeCloseTo(90, 1);
    expect(bearing(north(500), BASE)).toBeCloseTo(180, 1);
    expect(bearing(east(500), BASE)).toBeCloseTo(270, 1);
    expect(bearing(BASE, east(500, north(500)))).toBeCloseTo(45, 0);
  });

  it('crosses the date line the short way', () => {
    expect(bearing({ lat: 10, lng: 179.9 }, { lat: 10, lng: -179.9 })).toBeCloseTo(90, 0);
    expect(bearing({ lat: 10, lng: -179.9 }, { lat: 10, lng: 179.9 })).toBeCloseTo(270, 0);
    expect(distanceMetres({ lat: 10, lng: 179.9 }, { lat: 10, lng: -179.9 }) / 1000).toBeCloseTo(21.9, 0);
  });

  it('has no direction between points under a metre apart', () => {
    expect(bearing(BASE, BASE)).toBeNull();
    expect(bearing(BASE, north(0.5))).toBeNull();
    expect(bearing(BASE, north(2))).toBeCloseTo(0, 1);
  });
});

describe('compassWord', () => {
  it('names the eight points', () => {
    expect([0, 45, 90, 135, 180, 225, 270, 315].map(compassWord)).toEqual(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']);
  });

  it('turns over at every 22.5 degree edge', () => {
    const edges = [[22.4, 'N'], [22.5, 'NE'], [67.4, 'NE'], [67.5, 'E'], [112.4, 'E'], [112.5, 'SE'], [157.4, 'SE'], [157.5, 'S'],
      [202.4, 'S'], [202.5, 'SW'], [247.4, 'SW'], [247.5, 'W'], [292.4, 'W'], [292.5, 'NW'], [337.4, 'NW'], [337.5, 'N'], [359.9, 'N'], [360, 'N']];
    for (const [deg, word] of edges) expect([deg, compassWord(deg)]).toEqual([deg, word]);
  });

  it('reads a negative or a large angle around the circle, and nothing from what is no number', () => {
    expect([-1, -45, -90, -360, 405, 725].map(compassWord)).toEqual(['N', 'NW', 'W', 'N', 'NE', 'N']);
    for (const bad of [NaN, Infinity, null, undefined, '90']) expect(compassWord(bad)).toBe('');
  });
});

describe('aboutDistance', () => {
  it('rounds to 100 m steps under a kilometre, to whole kilometres under 100, then to tens', () => {
    const table = [[0, 'About 100 m'], [49, 'About 100 m'], [149, 'About 100 m'], [150, 'About 200 m'], [949, 'About 900 m'], [950, 'About 1 km'],
      [1499, 'About 1 km'], [1500, 'About 2 km'], [99499, 'About 99 km'], [99500, 'About 100 km'], [994999, 'About 990 km']];
    for (const [metres, words] of table) expect([metres, aboutDistance(metres)]).toEqual([metres, words]);
  });

  it('says nothing from 995 km on, or for what is no distance', () => {
    for (const bad of [995000, 5e6, NaN, -1, Infinity, null, undefined, '400']) expect([bad, aboutDistance(bad)]).toEqual([bad, '']);
  });
});

describe('hereRadius', () => {
  it('is the accuracy held between 75 and 150 metres', () => {
    expect([null, 10, 100, 500, undefined, NaN].map(hereRadius)).toEqual([75, 75, 100, 150, 75, 75]);
  });
});

describe('usablePosition', () => {
  const good = { lat: 36.65, lng: 138.19, accuracy: 18, heading: 214, ageMs: 5000 };

  it('gives the fix back as a new object', () => {
    expect(usablePosition(good)).toEqual(good);
    expect(usablePosition(good)).not.toBe(good);
    expect(usablePosition({ ...good, accuracy: undefined })).toEqual({ ...good, accuracy: null });
  });

  it('drops a fix older than three minutes, or with an age that is none', () => {
    expect(usablePosition({ ...good, ageMs: 180000 })).not.toBeNull();
    expect(usablePosition({ ...good, ageMs: 0 })).not.toBeNull();
    for (const ageMs of [180001, -1, NaN, null, undefined, '5']) expect([ageMs, usablePosition({ ...good, ageMs })]).toEqual([ageMs, null]);
  });

  it('drops a fix worse than a kilometre, and keeps one with no accuracy stated', () => {
    expect(usablePosition({ ...good, accuracy: 1000 })).not.toBeNull();
    expect(usablePosition({ ...good, accuracy: 1001 })).toBeNull();
    expect(usablePosition({ ...good, accuracy: null }).accuracy).toBeNull();
    expect(usablePosition({ ...good, accuracy: -5 }).accuracy).toBeNull();
  });

  it('drops a point that is none', () => {
    for (const over of [{ lat: 91 }, { lat: 0, lng: 0 }, { lng: '138' }, { lat: NaN }]) expect(usablePosition({ ...good, ...over })).toBeNull();
    for (const none of [null, undefined, 'here', 4, []]) expect(usablePosition(none)).toBeNull();
  });

  it('keeps a heading only when it is a number, read into 0 up to 360', () => {
    expect(usablePosition({ ...good, heading: 370 }).heading).toBe(10);
    expect(usablePosition({ ...good, heading: -90 }).heading).toBe(270);
    for (const heading of [NaN, null, undefined, '90', Infinity]) expect(usablePosition({ ...good, heading }).heading).toBeNull();
  });
});

describe('whereText', () => {
  const at = (point, more) => whereText(usablePosition(fix(BASE, more)), point);

  it('says Here within the radius of a good fix', () => {
    expect(at(north(60))).toBe('Here');
    expect(at(BASE)).toBe('Here');
    expect(at(north(74))).toBe('Here');
    expect(at(north(76))).toBe('About 100 m');
    expect(at(north(90), { accuracy: 120 })).toBe('Here');
    expect(at(north(140), { accuracy: 150 })).toBe('Here');
  });

  it('gives a rounded distance, and the compass word only from twice the error on', () => {
    expect(at(north(120))).toBe('About 100 m');
    expect(at(north(149))).toBe('About 100 m');
    expect(at(east(400, north(400)))).toBe('About 600 m NE');
    expect(at(east(283, north(283)))).toBe('About 400 m NE');
    expect(at(north(150))).toBe('About 200 m N');
    expect(at(east(-1400, north(1400)))).toBe('About 2 km NW');
    expect(at(north(300), { accuracy: 160 })).toBe('About 300 m');
    expect(at(north(320), { accuracy: 160 })).toBe('About 300 m N');
    expect(at(north(-52000), { accuracy: null })).toBe('About 52 km S');
  });

  it('says nothing inside the error circle of a fix too rough for Here', () => {
    expect(at(north(180), { accuracy: 200 })).toBe('');
    expect(at(north(60), { accuracy: 200 })).toBe('');
    expect(at(north(200), { accuracy: 200 })).toBe('About 200 m');
  });

  it('says nothing beyond 995 km, for a stale or useless fix, or without a point', () => {
    expect(at({ lat: 26.2, lng: 127.7 })).toBe('');
    expect(whereText(usablePosition(fix(BASE, { ageMs: 180001 })), north(400))).toBe('');
    expect(whereText(usablePosition(fix(BASE, { accuracy: 1500 })), north(400))).toBe('');
    expect(whereText(null, north(400))).toBe('');
    expect(whereText(fix(BASE, { ageMs: 999999 }), north(400))).toBe('');
    for (const none of [null, undefined, {}, { lat: 0, lng: 0 }]) expect(at(none)).toBe('');
  });

  it('never hands the position back: only words leave', () => {
    const words = [at(north(60)), at(north(400)), at(east(3000))].join(' ');
    expect(words).not.toMatch(/\d\.\d|36|138/);
  });
});
