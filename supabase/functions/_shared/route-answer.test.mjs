// The answer of the trip-route function, the parts with no order to them: the constants of the
// wire, the bodies, the cut of a long line, the limits of a route and the reading of the count.
// The order of the checks is in route-answer-checks.test.mjs. Invented places only.
import { describe, it, expect } from 'vitest';
import { ROUTE_LIMITS } from './route-request.mjs';
import {
  BAD_REQUEST_BODY, NOT_LINKED_BODY, ROUTE_CORS, ROUTE_HEADERS, ROUTE_KINDS, ROUTE_OPTIONS_HEADERS, ROUTE_REASONS,
  askVerdict, fitRoute, refusedBody, routeBody, thinLine,
} from './route-answer.mjs';

describe('constants of the wire', () => {
  it('names the twelve kinds and the six reasons', () => {
    expect(ROUTE_KINDS).toEqual(['start', 'straight', 'slight-left', 'left', 'sharp-left', 'slight-right', 'right', 'sharp-right', 'back', 'roundabout', 'arrive', 'other']);
    expect(ROUTE_REASONS).toEqual(['far', 'none', 'busy', 'setup', 'service', 'unfound']);
    expect(Object.isFrozen(ROUTE_KINDS) && Object.isFrozen(ROUTE_REASONS)).toBe(true);
  });

  it('lets any origin read, stores nothing in a cache and forbids sniffing', () => {
    expect(ROUTE_CORS).toEqual({ 'Access-Control-Allow-Origin': '*' });
    expect(ROUTE_HEADERS).toEqual({ 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Type': 'application/json; charset=utf-8' });
    expect(ROUTE_OPTIONS_HEADERS).toEqual({
      'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Max-Age': '86400',
    });
  });

  it('writes the fixed bodies exactly', () => {
    expect(NOT_LINKED_BODY).toBe('{"v":1,"linked":false}');
    expect(BAD_REQUEST_BODY).toBe('{"v":1,"ok":false,"reason":"request"}');
  });
});

describe('refusedBody and routeBody', () => {
  it('writes a body for each reason, and service for anything else', () => {
    for (const reason of ROUTE_REASONS) expect(refusedBody(reason)).toBe(`{"v":1,"linked":true,"ok":false,"reason":"${reason}"}`);
    for (const reason of ['request', 'user', undefined, 7]) expect(JSON.parse(refusedBody(reason)).reason).toBe('service');
  });

  it('writes exactly the keys of the contract, whatever else the route holds', () => {
    const route = { metres: 40, seconds: 30, secret: 'x', line: [[1, 2, 99], [1.0003, 2]], steps: [{ kind: 'start', at: 0, metres: 40, name: 'Larch Row', text: 'Walk north.' }, { kind: 'arrive', at: 1, metres: 0, name: '' }] };
    const body = routeBody(route);
    expect(body).toBe('{"v":1,"linked":true,"ok":true,"route":{"metres":40,"seconds":30,"line":[[1,2],[1.0003,2]],"steps":[{"kind":"start","at":0,"metres":40,"name":"Larch Row"},{"kind":"arrive","at":1,"metres":0,"name":""}]}}');
    expect(route.line[0]).toEqual([1, 2, 99]);
  });
});

describe('thinLine', () => {
  const lineOf = (n) => Array.from({ length: n }, (_, i) => [10 + i / 1e5, 20]);
  const stepsAt = (ats) => ats.map((at, i) => ({ kind: i === 0 ? 'start' : i === ats.length - 1 ? 'arrive' : 'left', at, metres: 5, name: '' }));

  it('gives a line that fits back as it is, in new step objects', () => {
    const line = lineOf(10);
    const steps = stepsAt([0, 4, 9]);
    const cut = thinLine(line, steps, 10);
    expect(cut.line).toEqual(line);
    expect(cut.steps).toEqual(steps);
    expect(cut.steps[0]).not.toBe(steps[0]);
  });

  it('keeps both ends and every step boundary, and moves every at to the same point', () => {
    const line = lineOf(5000);
    const steps = stepsAt([0, 1, 2, 3, 777, 778, 2501, 4998, 4999]);
    const cut = thinLine(line, steps, 2000);
    expect(cut.line.length).toBeLessThanOrEqual(2000);
    expect(cut.line.length).toBeGreaterThan(1000);
    expect(cut.line[0]).toEqual(line[0]);
    expect(cut.line.at(-1)).toEqual(line.at(-1));
    cut.steps.forEach((step, i) => {
      expect(cut.line[step.at], `step ${i}`).toEqual(line[steps[i].at]);
      expect({ ...step, at: 0 }).toEqual({ ...steps[i], at: 0 });
    });
    const ats = cut.steps.map((step) => step.at);
    expect([...ats].sort((a, b) => a - b)).toEqual(ats);
    expect(ats.at(-1)).toBe(cut.line.length - 1);
  });

  it('keeps the order of the points', () => {
    const cut = thinLine(lineOf(4001), stepsAt([0, 4000]), 2000);
    const lats = cut.line.map(([lat]) => lat);
    expect([...lats].sort((a, b) => a - b)).toEqual(lats);
    expect(new Set(lats).size).toBe(lats.length);
  });

  it('keeps two steps on one point on one point', () => {
    const cut = thinLine(lineOf(300), stepsAt([0, 150, 150, 299]), 100);
    expect(cut.steps[1].at).toBe(cut.steps[2].at);
  });

  it('is null when the boundaries alone are too many', () => {
    expect(thinLine(lineOf(12), stepsAt([0, 2, 4, 6, 8, 11]), 5)).toBe(null);
  });

  it('changes nothing given', () => {
    const line = lineOf(50);
    const steps = stepsAt([0, 20, 49]);
    const before = JSON.stringify([line, steps]);
    thinLine(line, steps, 10);
    expect(JSON.stringify([line, steps])).toBe(before);
  });
});

describe('fitRoute', () => {
  const route = (points, ats) => ({
    metres: 900, seconds: 700, extra: true,
    line: Array.from({ length: points }, (_, i) => [10 + i / 1e5, 20]),
    steps: ats.map((at, i) => ({ kind: i === 0 ? 'start' : i === ats.length - 1 ? 'arrive' : 'right', at, metres: 3, name: '' })),
  });
  const SERVICE = { ok: false, reason: 'service' };

  it('passes a route inside the limits with the four keys alone', () => {
    const fitted = fitRoute(route(10, [0, 5, 9]));
    expect(fitted.ok).toBe(true);
    expect(Object.keys(fitted.route)).toEqual(['metres', 'seconds', 'line', 'steps']);
  });

  it('cuts a line of more than 2000 points', () => {
    const fitted = fitRoute(route(2001, [0, 1000, 2000]));
    expect(fitted.route.line.length).toBeLessThanOrEqual(ROUTE_LIMITS.linePoints);
    expect(fitted.route.steps.at(-1).at).toBe(fitted.route.line.length - 1);
    expect(fitRoute(route(2000, [0, 1999])).route.line.length).toBe(2000);
  });

  it('says service over 200 steps and takes exactly 200', () => {
    const ats = (n) => Array.from({ length: n }, (_, i) => i);
    expect(fitRoute(route(300, ats(201)))).toEqual(SERVICE);
    expect(fitRoute(route(300, [...ats(199), 299])).ok).toBe(true);
  });

  it('cuts a long line around 200 steps and keeps them all', () => {
    const many = route(4500, [0, 4499]);
    const packed = { ...many, steps: Array.from({ length: 200 }, (_, i) => ({ kind: 'left', at: Math.min(4499, i * 23), metres: 1, name: '' })) };
    const fitted = fitRoute(packed);
    expect(fitted.ok).toBe(true);
    expect(fitted.route.steps.length).toBe(200);
    expect(fitted.route.line.length).toBeLessThanOrEqual(ROUTE_LIMITS.linePoints);
  });

  it('says service for fewer than 2 steps or points, an at outside the line, one that decreases, or an unknown kind', () => {
    expect(fitRoute(route(10, [0]))).toEqual(SERVICE);
    expect(fitRoute(route(1, [0, 0]))).toEqual(SERVICE);
    expect(fitRoute(route(10, [0, 10]))).toEqual(SERVICE);
    expect(fitRoute(route(10, [0, 6, 5, 9]))).toEqual(SERVICE);
    expect(fitRoute(route(10, [0, 2.5, 9]))).toEqual(SERVICE);
    const odd = route(10, [0, 5, 9]);
    expect(fitRoute({ ...odd, steps: odd.steps.map((step, i) => (i === 1 ? { ...step, kind: 'stairs' } : step)) })).toEqual(SERVICE);
    expect(fitRoute({ metres: 1, seconds: 1 })).toEqual(SERVICE);
  });
});

describe('askVerdict', () => {
  it('reads what route_ask said', () => {
    expect(askVerdict('ok')).toBe('ok');
    expect(askVerdict('user')).toBe('busy');
    expect(askVerdict('all')).toBe('busy');
  });

  it('says setup when the function of migration 030 is missing', () => {
    expect(askVerdict(null, 'PGRST202')).toBe('setup');
    expect(askVerdict(null, '42883')).toBe('setup');
  });

  it('says service for any other error or answer, also when an error comes with "ok"', () => {
    expect(askVerdict(null, '57014')).toBe('service');
    expect(askVerdict('ok', 'XX000')).toBe('service');
    for (const data of [null, undefined, '', 'OK', true, 1, {}]) expect(askVerdict(data), String(data)).toBe('service');
  });
});
