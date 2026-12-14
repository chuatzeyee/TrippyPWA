// The merge of tiny steps on three real walks. The fixtures route-live-*.json are answers of
// Geoapify Routing of 14 December 2026 between public places (Sapporo: the station to the Clock
// Tower; Bangkok: Wat Pho to the Grand Palace; Lisbon: Rossio to the cathedral),
// reduced to what the adapter reads: the totals, each step's indexes, distance, time, type, text
// and streets, and the whole line. Nothing else of the answers was kept and no number was changed.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fitRoute, routeAnswer } from './route-answer.mjs';
import { readGeoapify } from './route-geoapify.mjs';
import { mergeTinySteps } from './route-merge.mjs';

const fixtureText = (name) => readFileSync(new URL(`./fixtures/route-live-${name}.json`, import.meta.url), 'utf8');
const asRead = (name) => readGeoapify(200, fixtureText(name)).route;
const read = (steps) => steps.map((step) => `${step.kind} ${step.metres} @${step.at}${step.name ? ` ${step.name}` : ''}`);
const sum = (steps) => steps.reduce((total, step) => total + step.metres, 0);

const MERGED = {
  // A walk due south with eight sidesteps of 8 to 14 m across roads: none of them is a turn, and
  // the one the service calls "left 43 m" with no turn back is no turn either.
  sapporo: ['start 760 @0', 'arrive 0 @43'],
  // The first "left 55 m" is a sidestep of 10 m and joins the start. The sidestep of 30 m east
  // (right, then left) stays; the last three corners are one left.
  bangkok: [
    'start 85 @0', 'left 29 @5', 'right 85 @8', 'slight-left 30 @14', 'left 50 @17 ถนนสนามไชย',
    'right 37 @21', 'left 239 @25 ถนนสนามไชย', 'left 35 @30 ประตูเทวาพิทักษ์', 'left 79 @33 ถนนเขื่อนขันธ์นิเวศ',
    'right 148 @35 ถนนราชสำราญ', 'right 61 @37', 'left 65 @38', 'right 89 @39 สนามราชกิจ', 'left 37 @40', 'left 24 @42', 'arrive 0 @46',
  ],
  // "left 41 m" was a kink of 6 m and is gone. "slight-right 5 m, left" is one left at the corner
  // (point 66, not 64). "Rua Augusto Rosa" comes once from a tiny step of 13 m and once as
  // straight on with a new name. The last left is read past the curve of the right before it.
  lisbon: [
    'start 19 @0', 'slight-left 103 @6', 'left 523 @21', 'left 215 @66 Rua das Pedras Negras',
    'slight-left 96 @75 Rua Augusto Rosa', 'left 37 @90', 'straight 101 @103 Rua Augusto Rosa', 'right 63 @117', 'right 21 @125',
    'straight 28 @128', 'right 19 @131', 'left 49 @137 Rua Norberto de Araújo', 'arrive 0 @147',
  ],
};
const BEFORE = { sapporo: 13, bangkok: 22, lisbon: 20 };

describe.each(Object.keys(MERGED))('mergeTinySteps on the real walk of %s', (name) => {
  const route = asRead(name);
  const out = mergeTinySteps(route);

  it('reads the steps that matter', () => {
    expect(route.steps.length).toBe(BEFORE[name]);
    expect(read(out.steps)).toEqual(MERGED[name]);
  });

  it('keeps the total of the steps, the line, the metres and the seconds', () => {
    expect(sum(out.steps)).toBe(sum(route.steps));
    expect(out.line).toBe(route.line);
    expect([out.metres, out.seconds]).toEqual([route.metres, route.seconds]);
  });

  it('keeps start, arrive and every step it did not merge as they were', () => {
    expect(out.steps[0]).toEqual({ ...route.steps[0], metres: out.steps[0].metres });
    expect(out.steps.at(-1)).toBe(route.steps.at(-1));
    const untouched = out.steps.filter((step) => route.steps.includes(step));
    expect(untouched.length).toBeGreaterThan(name === 'sapporo' ? 0 : 1);
    for (const step of out.steps) expect(route.steps.some((raw) => raw.at === step.at), `${step.kind} @${step.at}`).toBe(true);
  });

  it('is a route of the contract, and merging it again changes nothing', () => {
    expect(fitRoute(out).ok).toBe(true);
    expect(read(mergeTinySteps(out).steps)).toEqual(MERGED[name]);
  });
});

describe('the adapter on the real answers', () => {
  it('reads "Take the stairs" and "Take the elevator" (type Unknown) as "other"', () => {
    expect(asRead('bangkok').steps.filter((step) => step.kind === 'other').map((step) => step.metres)).toEqual([15]);
    expect(asRead('lisbon').steps.filter((step) => step.kind === 'other').map((step) => step.metres)).toEqual([11]);
  });
});

describe('routeAnswer', () => {
  it('answers the merged steps: the function merges, the plugin gets the same wire shape', async () => {
    const deps = {
      configured: true, key: 'invented-key-9f31',
      lookup: async () => ({ userId: '6f1b7a52-0d3e-4c7a-9a55-2b1d8e4f0a11' }),
      ask: async () => ({ data: 'ok' }),
      fetchImpl: async () => ({ status: 200, text: async () => fixtureText('sapporo') }),
      timeout: () => undefined,
      log: () => { throw new Error('nothing is logged on a route'); },
    };
    const text = JSON.stringify({ v: 1, t: 'c4'.repeat(32), from: { lat: 43.0687, lng: 141.3508 }, to: { lat: 43.0626, lng: 141.3536 } });
    const answer = await routeAnswer({ method: 'POST', text }, deps);
    const body = JSON.parse(answer.body);
    expect([body.v, body.linked, body.ok]).toEqual([1, true, true]);
    expect(read(body.route.steps)).toEqual(MERGED.sapporo);
    expect(Object.keys(body.route)).toEqual(['metres', 'seconds', 'line', 'steps']);
    expect(body.route.line.length).toBe(44);
  });
});
