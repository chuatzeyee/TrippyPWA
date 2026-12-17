// The walking route of the glasses, as the pure model reads and words it. Invented places only.
import { describe, it, expect } from 'vitest';
import { ROUTE_LIMITS, ROUTE_KINDS, ROUTE_WORDS, readRouteAnswer, buildRoute, routeName, routeDistance, routeTime, askCheck } from './hud-route.js';
import { defaultHasGlyph } from './hud-text.js';
import { CORNER, offset, ellRoute, chattyRoute, answerOf } from './hud-route-test-kit.js';

const glyphs = { hasGlyph: defaultHasGlyph };
const frozenCopy = (value) => JSON.parse(JSON.stringify(value));

describe('the limits and the words', () => {
  it('are frozen and hold the agreed figures', () => {
    expect(Object.isFrozen(ROUTE_LIMITS)).toBe(true);
    expect(Object.isFrozen(ROUTE_WORDS)).toBe(true);
    expect(ROUTE_LIMITS).toMatchObject({
      walkMaxM: 100000, arriveM: 25, arriveMaxM: 40, offM: 40, offAccuracyCapM: 100, offCount: 3, mergeM: 15, ttlMs: 3600000, askGapMs: 15000,
      fixFreshMs: 30000, fixRoughM: 150, staleShowMs: 45000, stream: { intervalMs: 5000, distanceFilter: 5 }, watchdogAskMs: 20000,
      watchdogRestartMs: 60000, mapMinMs: 10000, mapMovePx: 4, fetchMs: 12000,
    });
  });

  it('twelve kinds, each with a word, and what remains is never worded Left', () => {
    expect(ROUTE_KINDS).toEqual(['start', 'straight', 'slight-left', 'left', 'sharp-left', 'slight-right', 'right', 'sharp-right', 'back', 'roundabout', 'arrive', 'other']);
    expect(ROUTE_KINDS.map((kind) => ROUTE_WORDS[kind])).toEqual(['Start', 'Straight', 'Slight left', 'Left', 'Sharp left', 'Slight right', 'Right', 'Sharp right', 'Turn back', 'Roundabout', 'Arrive', 'Continue']);
    expect(ROUTE_WORDS.toGo).toBe('To go');
    expect(Object.entries(ROUTE_WORDS).filter(([key, words]) => words === 'Left' && key !== 'left')).toEqual([]);
    expect([ROUTE_WORDS.sendsValue, ROUTE_WORDS.toValue, ROUTE_WORDS.mapValue, ROUTE_WORDS.limitValue]).toEqual(['Position and stop', 'Trippy, then Geoapify', 'OpenStreetMap', '100 km']);
    expect([ROUTE_WORDS.off, ROUTE_WORDS.setup, ROUTE_WORDS.far, ROUTE_WORDS.none]).toEqual(['Off route', 'Not set up', 'Too far', 'No route']);
  });
});

describe('readRouteAnswer', () => {
  const good = () => answerOf(ellRoute());

  it('reads a route, a link that is no longer one and each refusal', () => {
    expect(readRouteAnswer(good())).toEqual({ kind: 'route', route: ellRoute() });
    expect(readRouteAnswer({ v: 1, linked: false })).toEqual({ kind: 'unlinked' });
    for (const reason of ['far', 'none', 'busy', 'setup', 'service']) expect(readRouteAnswer({ v: 1, linked: true, ok: false, reason })).toEqual({ kind: 'refused', reason });
  });

  it('ignores keys it does not know (a later answer may add streets)', () => {
    expect(readRouteAnswer({ ...good(), streets: [[1, 2]] })?.kind).toBe('route');
  });

  it.each([
    ['nothing', null], ['a list', []], ['another version', { ...answerOf(ellRoute()), v: 2 }], ['no linked flag', { v: 1, ok: true, route: ellRoute() }],
    ['an unknown reason', { v: 1, linked: true, ok: false, reason: 'tired' }], ['no route', { v: 1, linked: true, ok: true }],
    ['one point', answerOf({ ...ellRoute(), line: [[10, 20]] })], ['longitude first out of range', answerOf({ ...ellRoute(), line: [[120, 20], [10, 20]] })],
    ['a point at 0,0', answerOf({ ...ellRoute(), line: [[0, 0], [10, 20]] })], ['a point of text', answerOf({ ...ellRoute(), line: [['10', 20], [10, 20]] })],
    ['2001 points', answerOf({ ...ellRoute(), line: Array.from({ length: 2001 }, () => [10, 20]) })],
    ['one step', answerOf({ ...ellRoute(), steps: ellRoute().steps.slice(0, 1) })],
    ['201 steps', answerOf({ ...ellRoute(), steps: Array.from({ length: 201 }, () => ({ kind: 'left', at: 1, metres: 1, name: '' })) })],
    ['a step past the line', answerOf({ ...ellRoute(), steps: [{ kind: 'start', at: 0, metres: 1, name: '' }, { kind: 'arrive', at: 5, metres: 0, name: '' }] })],
    ['a step that goes back', answerOf({ ...ellRoute(), steps: [{ kind: 'start', at: 3, metres: 1, name: '' }, { kind: 'arrive', at: 2, metres: 0, name: '' }] })],
    ['a fraction as a place', answerOf({ ...ellRoute(), steps: [{ kind: 'start', at: 0.5, metres: 1, name: '' }, { kind: 'arrive', at: 4, metres: 0, name: '' }] })],
    ['a name that is no text', answerOf({ ...ellRoute(), steps: [{ kind: 'start', at: 0, metres: 1, name: 7 }, { kind: 'arrive', at: 4, metres: 0, name: '' }] })],
    ['a negative length', answerOf({ ...ellRoute(), metres: -1 })], ['no time', answerOf({ ...ellRoute(), seconds: Number.NaN })],
  ])('%s reads as null', (name, body) => {
    expect(readRouteAnswer(body)).toBeNull();
  });

  it('changes nothing it is given', () => {
    const body = good();
    const before = frozenCopy(body);
    readRouteAnswer(body);
    expect(body).toEqual(before);
  });
});

describe('buildRoute', () => {
  it('measures the line and numbers the steps of the L', () => {
    const route = buildRoute(ellRoute(), glyphs);
    expect(route.line).toHaveLength(5);
    expect(route.cum.map(Math.round)).toEqual([0, 150, 300, 400, 500]);
    expect(Math.round(route.length)).toBe(500);
    expect(route.steps.map((step) => [step.n, step.kind, step.word, step.at, Math.round(step.alongM), Math.round(step.metres), step.name])).toEqual([
      [1, 'start', 'Start', 0, 0, 300, 'Harbour Row'], [2, 'right', 'Right', 2, 300, 200, 'Mill Lane'], [3, 'arrive', 'Arrive', 4, 500, 0, ''],
    ]);
    expect(route.startWay).toBe('N');
    expect([route.metres, route.seconds]).toEqual([500, 400]);
  });

  it('joins steps that say nothing to the step before, and never drops a turn', () => {
    const route = buildRoute(chattyRoute(), glyphs);
    // The unnamed straight and the 9 m jog join the start; Tanner Row is a new name and stays; the
    // 8 m left is a turn and stays.
    expect(route.steps.map((step) => [step.n, step.kind, Math.round(step.metres)])).toEqual([
      [1, 'start', 209], [2, 'straight', 91], [3, 'right', 60], [4, 'left', 8], [5, 'slight-right', 132], [6, 'arrive', 0],
    ]);
    expect(route.steps.reduce((sum, step) => sum + step.metres, 0)).toBeCloseTo(route.length, 3);
  });

  it('keeps a name in kana, and leaves out a whole name the font cannot draw', () => {
    const route = buildRoute(chattyRoute(), glyphs);
    expect(route.steps[2].name).toBe('おおどおり');
    expect(route.steps[4].name).toBe('');
    expect(route.steps.some((step) => step.name.includes('?'))).toBe(false);
  });

  it('a straight step shorter than 15 m joins even with a new name; the first and last never join', () => {
    const wire = { ...chattyRoute(), steps: [
      { kind: 'start', at: 0, metres: 200, name: '' }, { kind: 'other', at: 2, metres: 9, name: 'Short Cut' }, { kind: 'right', at: 3, metres: 300, name: '' }, { kind: 'arrive', at: 7, metres: 0, name: '' },
    ] };
    expect(buildRoute(wire, glyphs).steps.map((step) => step.kind)).toEqual(['start', 'right', 'arrive']);
    const bare = { ...ellRoute(), steps: [{ kind: 'straight', at: 0, metres: 1, name: '' }, { kind: 'other', at: 4, metres: 0, name: '' }] };
    expect(buildRoute(bare, glyphs).steps.map((step) => step.kind)).toEqual(['straight', 'other']);
  });

  it('an unknown kind reads as Continue, and a route too short to have a way says none', () => {
    const wire = { ...ellRoute(), steps: [{ kind: 'start', at: 0, metres: 1, name: '' }, { kind: 'teleport', at: 2, metres: 1, name: 'Odd Way' }, { kind: 'arrive', at: 4, metres: 0, name: '' }] };
    expect(buildRoute(wire, glyphs).steps[1]).toMatchObject({ kind: 'other', word: 'Continue', name: 'Odd Way' });
    const near = offset(CORNER, 4, 0);
    const tiny = { metres: 4, seconds: 3, line: [[CORNER.lat, CORNER.lng], [near.lat, near.lng]], steps: [{ kind: 'start', at: 0, metres: 4, name: '' }, { kind: 'arrive', at: 1, metres: 0, name: '' }] };
    expect(buildRoute(tiny, glyphs).startWay).toBe('');
  });

  it('changes nothing it is given', () => {
    const wire = chattyRoute();
    const before = frozenCopy(wire);
    buildRoute(wire, glyphs);
    expect(wire).toEqual(before);
  });
});

describe('routeName', () => {
  it('cleans a name as the other words of the glasses are cleaned', () => {
    expect(routeName('  Rua   do\tMoinho ', defaultHasGlyph)).toBe('Rua do Moinho');
    expect(routeName('Quay \u2013 East', defaultHasGlyph)).not.toMatch(/\u2013/);
    expect(routeName('北三条通', defaultHasGlyph)).toBe('北三条通');
  });

  it('is empty when any letter has no glyph, and for what is no text', () => {
    expect(routeName('شارع Nile', defaultHasGlyph)).toBe('');
    expect(routeName('Soi สุข', defaultHasGlyph)).toBe('');
    expect(routeName(null, defaultHasGlyph)).toBe('');
    expect(routeName('Mill Lane', () => { throw new Error('no font'); })).toBe('');
  });
});

describe('routeDistance and routeTime', () => {
  it.each([
    [0, '10 m'], [4, '10 m'], [14, '10 m'], [15, '20 m'], [404, '400 m'], [994, '990 m'], [995, '1.0 km'], [1249, '1.2 km'], [1250, '1.3 km'],
    [9949, '9.9 km'], [9950, '10 km'], [12400, '12 km'],
  ])('%i m reads %s', (metres, words) => {
    expect(routeDistance(metres)).toBe(words);
  });

  it.each([[0, '1 min'], [59, '1 min'], [60, '1 min'], [61, '2 min'], [3540, '59 min'], [3541, '1 h'], [3900, '1 h 5 min'], [10740, '2 h 59 min']])('%i s reads %s', (seconds, words) => {
    expect(routeTime(seconds)).toBe(words);
  });

  it('say nothing for what is no number', () => {
    expect([routeDistance(Number.NaN), routeDistance(-5), routeDistance('40'), routeTime(null), routeTime(-1)]).toEqual(['', '', '', '', '']);
  });
});

describe('askCheck', () => {
  const to = offset(CORNER, 300, 200);
  const at = (north, east, accuracy = 10) => ({ ...offset(CORNER, north, east), accuracy });

  it('needs a fresh fix that is good to 150 m', () => {
    expect(askCheck({ fix: null, to, nowAge: 0 })).toBe('no-position');
    expect(askCheck({ fix: at(0, 0), to, nowAge: 30001 })).toBe('no-position');
    expect(askCheck({ fix: at(0, 0), to, nowAge: 30000 })).toBe('ok');
    expect(askCheck({ fix: at(0, 0, 151), to, nowAge: 0 })).toBe('weak');
    // A drive or a journey by public transport starts from a rougher reading, up to 500 m.
    expect(askCheck({ fix: at(0, 0, 500), to, nowAge: 0, roughM: ROUTE_LIMITS.fixRoughFarM })).toBe('ok');
    expect(askCheck({ fix: at(0, 0, 501), to, nowAge: 0, roughM: ROUTE_LIMITS.fixRoughFarM })).toBe('weak');
    expect(askCheck({ fix: at(0, 0, null), to, nowAge: 0 })).toBe('ok');
    expect(askCheck({ fix: { lat: 0, lng: 0, accuracy: 5 }, to, nowAge: 0 })).toBe('no-position');
    expect(askCheck({ fix: at(0, 0), to: null, nowAge: 0 })).toBe('no-position');
  });

  it('is here within 25 m, or within the accuracy up to 40 m', () => {
    expect(askCheck({ fix: at(280, 200), to, nowAge: 0 })).toBe('here');
    expect(askCheck({ fix: at(270, 200), to, nowAge: 0 })).toBe('ok');
    expect(askCheck({ fix: at(265, 200, 38), to, nowAge: 0 })).toBe('here');
    expect(askCheck({ fix: at(255, 200, 120), to, nowAge: 0 })).toBe('ok');
  });

  it('is far beyond 100 km in a straight line', () => {
    expect(askCheck({ fix: at(300 - 4990, 200), to, nowAge: 0 })).toBe('ok');
    expect(askCheck({ fix: at(300 - 100010, 200), to, nowAge: 0 })).toBe('far');
  });
});
