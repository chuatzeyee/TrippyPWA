// The request of the trip-route function: what body is accepted, what reads as "not linked", and
// the straight line that keeps the function from being a general router. Invented places only.
import { describe, it, expect } from 'vitest';
import { TOKEN_PATTERN } from '../trip-calendar/feed.mjs';
import { ROUTE_LIMITS, ROUTE_TOKEN_PATTERN, readRequest, straightMetres } from './route-request.mjs';

const TOKEN = 'ab'.repeat(32);
const FROM = { lat: 12.5, lng: 34.5 };
const TO = { lat: 12.5018, lng: 34.502 };
const body = (over = {}) => JSON.stringify({ v: 1, t: TOKEN, from: FROM, to: TO, ...over });
const BAD = { ok: false, reason: 'request' };

describe('ROUTE_LIMITS', () => {
  it('holds the numbers of the contract and cannot be changed', () => {
    expect(ROUTE_LIMITS).toEqual({ bodyBytes: 1024, straightM: 100000, routeM: 200000, driveStraightM: 300000, driveRouteM: 500000, linePoints: 2000, steps: 200, nameChars: 80, upstreamMs: 8000, placesNamedMs: 3000, placesMs: 4000, userHour: 30, userDay: 60, allDay: 2500 });
    expect(Object.isFrozen(ROUTE_LIMITS)).toBe(true);
  });

  it('keeps everyone together under the free quota of 3000 a day', () => {
    expect(ROUTE_LIMITS.allDay).toBeLessThan(3000);
  });
});

describe('the token pattern', () => {
  it('is the one of the calendar link', () => {
    expect(ROUTE_TOKEN_PATTERN.source).toBe(TOKEN_PATTERN.source);
    expect(ROUTE_TOKEN_PATTERN.flags).toBe(TOKEN_PATTERN.flags);
  });
});

describe('readRequest', () => {
  it('accepts the exact body', () => {
    expect(readRequest(body())).toEqual({ ok: true, token: TOKEN, from: FROM, to: TO, board: null });
  });

  it('reads no other key', () => {
    const read = readRequest(body({ from: { ...FROM, accuracy: 9, name: 'Larch Row' }, user: 'someone', trip: 'x' }));
    expect(read).toEqual({ ok: true, token: TOKEN, from: FROM, to: TO, board: null });
  });

  it('accepts a body of exactly 1024 bytes and refuses one byte more', () => {
    const base = body({ pad: '' });
    const at = (bytes) => body({ pad: 'x'.repeat(bytes - base.length) });
    expect(at(1024).length).toBe(1024);
    expect(readRequest(at(1024)).ok).toBe(true);
    expect(readRequest(at(1025))).toEqual(BAD);
  });

  it('counts bytes, not characters', () => {
    const base = body({ pad: '' });
    const wide = body({ pad: '柳'.repeat(Math.ceil((1025 - base.length) / 3)) });
    expect(wide.length).toBeLessThan(1024);
    expect(readRequest(wide)).toEqual(BAD);
  });

  it('refuses what is not text, not JSON or not an object', () => {
    for (const text of [null, undefined, 7, {}, '', 'route please', '[1,2]', '"text"', 'null', '7', body().slice(0, -1)]) {
      expect(readRequest(text), String(text)).toEqual(BAD);
    }
    expect(readRequest(JSON.stringify([{ v: 1, t: TOKEN, from: FROM, to: TO }]))).toEqual(BAD);
  });

  it('refuses a version other than 1', () => {
    for (const v of [undefined, 0, 2, '1', true, null]) expect(readRequest(body({ v })), String(v)).toEqual(BAD);
  });

  it('refuses a missing, non-finite, out of range or 0,0 point, for from and for to', () => {
    const bad = [
      undefined, null, 'here', [12.5, 34.5], {}, { lat: 12.5 }, { lng: 34.5 },
      { lat: '12.5', lng: 34.5 }, { lat: 12.5, lng: '34.5' }, { lat: null, lng: 34.5 },
      { lat: 90.0001, lng: 34.5 }, { lat: -90.0001, lng: 34.5 }, { lat: 12.5, lng: 180.0001 }, { lat: 12.5, lng: -180.0001 },
      { lat: 0, lng: 0 },
    ];
    for (const point of bad) {
      expect(readRequest(body({ from: point })), JSON.stringify(point)).toEqual(BAD);
      expect(readRequest(body({ to: point })), JSON.stringify(point)).toEqual(BAD);
    }
    // JSON has no NaN or Infinity: they arrive as text that does not parse.
    expect(readRequest(`{"v":1,"t":"${TOKEN}","from":{"lat":NaN,"lng":1},"to":{"lat":1,"lng":1}}`)).toEqual(BAD);
    expect(readRequest(`{"v":1,"t":"${TOKEN}","from":{"lat":1e999,"lng":1},"to":{"lat":1,"lng":1}}`)).toEqual(BAD);
  });

  it('accepts the edges of the range and a point on the equator or the prime meridian', () => {
    expect(readRequest(body({ from: { lat: 90, lng: -180 }, to: { lat: -90, lng: 180 } })).ok).toBe(true);
    expect(readRequest(body({ from: { lat: 0, lng: 34.5 }, to: { lat: 12.5, lng: 0 } })).ok).toBe(true);
  });

  it('reads a malformed token as no token, never as an error', () => {
    for (const t of [undefined, null, 7, '', 'abc', TOKEN.toUpperCase(), `${TOKEN}0`, TOKEN.slice(1), `${TOKEN.slice(0, 63)}g`, ` ${TOKEN}`, [TOKEN]]) {
      expect(readRequest(body({ t })), String(t)).toEqual({ ok: true, token: '', from: FROM, to: TO, board: null });
    }
  });

  it('checks the body before the token: a bad body with a bad token is a bad request', () => {
    expect(readRequest(body({ t: 'nope', v: 2 }))).toEqual(BAD);
  });

  it('gives new points and changes nothing given', () => {
    const text = body();
    const read = readRequest(text);
    expect(read.from).not.toBe(FROM);
    expect(FROM).toEqual({ lat: 12.5, lng: 34.5 });
    expect(Object.isFrozen(readRequest('x'))).toBe(true);
  });
});

describe('straightMetres', () => {
  const north = (metres) => ({ lat: FROM.lat + (metres / 6371008.8) * (180 / Math.PI), lng: FROM.lng });

  it('is 0 for the same point and the same both ways', () => {
    expect(straightMetres(FROM, FROM)).toBe(0);
    expect(straightMetres(FROM, TO)).toBeCloseTo(straightMetres(TO, FROM), 9);
  });

  it('measures a known arc: one degree of latitude is about 111.195 km', () => {
    expect(straightMetres({ lat: 10, lng: 20 }, { lat: 11, lng: 20 })).toBeCloseTo(111195.08, 0);
  });

  it('shrinks a degree of longitude with the latitude', () => {
    const atEquator = straightMetres({ lat: 0, lng: 20 }, { lat: 0, lng: 21 });
    const at60 = straightMetres({ lat: 60, lng: 20 }, { lat: 60, lng: 21 });
    expect(at60 / atEquator).toBeCloseTo(0.5, 2);
  });

  it('crosses the date line the short way', () => {
    expect(straightMetres({ lat: 5, lng: 179.999 }, { lat: 5, lng: -179.999 })).toBeLessThan(250);
  });

  it('puts 99999 m under the limit and 100001 m over it', () => {
    expect(straightMetres(FROM, north(99999))).toBeCloseTo(99999, 0);
    expect(straightMetres(FROM, north(99999)) > ROUTE_LIMITS.straightM).toBe(false);
    expect(straightMetres(FROM, north(100001)) > ROUTE_LIMITS.straightM).toBe(true);
  });
});
