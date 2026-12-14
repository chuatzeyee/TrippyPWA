// The merge of tiny steps on invented walks: every point is given in metres north and east of a
// corner in open sea (10 north, 20 east) and every street name is made up. The three real walks
// are in route-merge-live.test.mjs.
import { describe, it, expect } from 'vitest';
import { fitRoute, routeBody } from './route-answer.mjs';
import { TINY_STEP_M, kindOfTurn, mergeTinySteps } from './route-merge.mjs';

const EARTH_M = 6371008.8;
const DEG = 180 / Math.PI;
const CORNER = [10, 20];
const round5 = (value) => Math.round(value * 1e5) / 1e5;
const point = ([north, east]) => [round5(CORNER[0] + (north / EARTH_M) * DEG), round5(CORNER[1] + (east / (EARTH_M * Math.cos(CORNER[0] / DEG))) * DEG)];

// A route through spots; each step is [kind, index of its spot, name]. The metres of a step are
// the metres between its spot and the next step's, as the service would say them.
function walk(spots, steps) {
  const along = spots.map((_, i) => spots.slice(1, i + 1).reduce((sum, spot, k) => sum + Math.hypot(spot[0] - spots[k][0], spot[1] - spots[k][1]), 0));
  const list = steps.map(([kind, at, name = ''], i) => ({ kind, at, metres: i < steps.length - 1 ? Math.round(along[steps[i + 1][1]] - along[at]) : 0, name }));
  return { metres: Math.round(along.at(-1)), seconds: Math.round(along.at(-1) / 1.25), line: spots.map(point), steps: list };
}
const read = (route) => route.steps.map((step) => `${step.kind} ${step.metres}${step.name ? ` ${step.name}` : ''}`);
const sum = (route) => route.steps.reduce((total, step) => total + step.metres, 0);
const merged = (spots, steps) => mergeTinySteps(walk(spots, steps));

describe('TINY_STEP_M', () => {
  it('is 20 m, under the 25 m at which the plugin says Arrived', () => {
    expect(TINY_STEP_M).toBe(20);
    expect(TINY_STEP_M).toBeLessThan(25);
  });
});

describe('kindOfTurn', () => {
  it('names a turn by its angle, right positive', () => {
    expect([0, 14, -14].map(kindOfTurn)).toEqual(['straight', 'straight', 'straight']);
    expect([15, 44, -15, -44].map(kindOfTurn)).toEqual(['slight-right', 'slight-right', 'slight-left', 'slight-left']);
    expect([45, 90, 134, -45, -90, -134].map(kindOfTurn)).toEqual(['right', 'right', 'right', 'left', 'left', 'left']);
    expect([135, 164, -135, -164].map(kindOfTurn)).toEqual(['sharp-right', 'sharp-right', 'sharp-left', 'sharp-left']);
    expect([165, 180, -165, -180].map(kindOfTurn)).toEqual(['back', 'back', 'back', 'back']);
  });
});

describe('mergeTinySteps: a route with nothing tiny', () => {
  const route = walk([[0, 0], [100, 0], [100, 100], [200, 100], [200, 130], [300, 130]], [
    ['start', 0, 'Quay Street'], ['right', 1, 'Mill Lane'], ['left', 2], ['right', 3, 'Kiln Road'], ['left', 4], ['arrive', 5],
  ]);

  it('is the same route, byte for byte on the wire', () => {
    expect(routeBody(mergeTinySteps(route))).toBe(routeBody(route));
    expect(mergeTinySteps(route)).toEqual(route);
  });

  it('hands on the very steps it was given, in a new route', () => {
    const out = mergeTinySteps(route);
    expect(out).not.toBe(route);
    out.steps.forEach((step, i) => expect(step).toBe(route.steps[i]));
    expect(out.line).toBe(route.line);
  });

  it('leaves a step of 22 m alone, and merges the same step at 18 m', () => {
    const side = (m) => walk([[0, 0], [100, 0], [100, -m], [200, -m]], [['start', 0], ['left', 1], ['right', 2], ['arrive', 3]]);
    expect(read(mergeTinySteps(side(22)))).toEqual(['start 100', 'left 22', 'right 100', 'arrive 0']);
    expect(read(mergeTinySteps(side(18)))).toEqual(['start 218', 'arrive 0']);
  });

  it('leaves a route of two steps alone', () => {
    const two = walk([[0, 0], [5, 0]], [['start', 0], ['arrive', 1]]);
    expect(mergeTinySteps(two)).toEqual(two);
  });
});

describe('mergeTinySteps: a jog', () => {
  const JOG = [[0, 0], [100, 0], [100, -8], [200, -8]];

  it('reads left 8 m then right as straight on, and joins it to the step before', () => {
    const out = merged(JOG, [['start', 0, 'Quay Street'], ['left', 1], ['right', 2], ['arrive', 3]]);
    expect(read(out)).toEqual(['start 208 Quay Street', 'arrive 0']);
    expect(out.steps.map((step) => step.at)).toEqual([0, 3]);
  });

  it('joins it to a turn before it, whose arrow stays', () => {
    const out = merged([[0, 0], [0, 100], ...JOG.slice(1).map(([n, e]) => [n, e + 100])], [['start', 0], ['left', 1, 'Mill Lane'], ['left', 2], ['right', 3, 'Mill Lane'], ['arrive', 4]]);
    expect(read(out)).toEqual(['start 100', 'left 208 Mill Lane', 'arrive 0']);
  });

  it('stays as straight on when it brings a new street name', () => {
    const out = merged(JOG, [['start', 0, 'Quay Street'], ['left', 1], ['right', 2, 'Tanner Row'], ['arrive', 3]]);
    expect(read(out)).toEqual(['start 100 Quay Street', 'straight 108 Tanner Row', 'arrive 0']);
    expect(out.steps[1].at).toBe(1);
  });

  it('is measured over 20 m of the line, not over its first short piece', () => {
    // After the jog the line starts 3 m to the north-east before it runs north.
    const out = merged([[0, 0], [100, 0], [100, -8], [102, -6], [200, -6]], [['start', 0], ['left', 1], ['right', 2], ['arrive', 4]]);
    expect(read(out)).toEqual(['start 209', 'arrive 0']);
  });

  it('shows the turn when the way after it is not the way before it', () => {
    const out = merged([[0, 0], [100, 0], [100, -8], [200, -108]], [['start', 0], ['left', 1], ['right', 2], ['arrive', 3]]);
    expect(read(out)).toEqual(['start 100', 'left 149', 'arrive 0']);
  });
});

describe('mergeTinySteps: two turns to the same side', () => {
  it('reads left 3 m then left as a turn back', () => {
    const out = merged([[0, 0], [100, 0], [100, -3], [0, -3]], [['start', 0], ['left', 1], ['left', 2], ['arrive', 3]]);
    expect(read(out)).toEqual(['start 100', 'back 103', 'arrive 0']);
    expect(out.steps[1].at).toBe(1);
  });

  it('reads two slight lefts as one left', () => {
    const out = merged([[0, 0], [100, 0], [107, -7], [107, -107]], [['start', 0], ['slight-left', 1], ['slight-left', 2], ['arrive', 3]]);
    expect(read(out)).toEqual(['start 100', 'left 110', 'arrive 0']);
  });

  it('reads a left and a slight left as a sharp left', () => {
    const out = merged([[0, 0], [100, 0], [100, -10], [13, -60]], [['start', 0], ['left', 1], ['slight-left', 2], ['arrive', 3]]);
    expect(read(out)).toEqual(['start 100', 'sharp-left 110', 'arrive 0']);
  });

  it('merges a run of three into one', () => {
    const out = merged([[0, 0], [100, 0], [100, 6], [110, 6], [110, 12], [200, 12]], [['start', 0], ['right', 1], ['left', 2], ['right', 3], ['left', 4], ['arrive', 5]]);
    expect(read(out)).toEqual(['start 212', 'arrive 0']);
  });
});

describe('mergeTinySteps: the two ends', () => {
  it('drops a turn within 20 m of the end: the glasses say Arrived before it', () => {
    const out = merged([[0, 0], [100, 0], [100, 100], [112, 100]], [['start', 0], ['right', 1, 'Mill Lane'], ['left', 2], ['arrive', 3]]);
    expect(read(out)).toEqual(['start 100', 'right 112 Mill Lane', 'arrive 0']);
    expect(out.steps.at(-1)).toEqual({ kind: 'arrive', at: 3, metres: 0, name: '' });
  });

  it('keeps that turn when it brings a new street name', () => {
    const route = walk([[0, 0], [100, 0], [100, 100], [112, 100]], [['start', 0], ['right', 1, 'Mill Lane'], ['left', 2, 'Kiln Road'], ['arrive', 3]]);
    expect(mergeTinySteps(route)).toEqual(route);
  });

  it('drops a run of tiny steps that ends within 20 m of the end', () => {
    const out = merged([[0, 0], [100, 0], [100, 6], [106, 6], [106, 12]], [['start', 0], ['right', 1], ['left', 2], ['right', 3], ['arrive', 4]]);
    expect(read(out)).toEqual(['start 118', 'arrive 0']);
  });

  it('merges by the line a run that ends farther than 20 m from the end', () => {
    const out = merged([[0, 0], [100, 0], [100, -10], [90, -10], [90, 5]], [['start', 0], ['left', 1], ['left', 2], ['left', 3], ['arrive', 4]]);
    expect(read(out)).toEqual(['start 100', 'right 35', 'arrive 0']);
  });

  it('keeps a turn after a tiny first step: the wearer still has to take it', () => {
    const route = walk([[0, 0], [5, 0], [5, -100]], [['start', 0, 'Quay Street'], ['left', 1, 'Mill Lane'], ['arrive', 2]]);
    expect(mergeTinySteps(route)).toEqual(route);
  });

  it('reads a jog after a tiny first step against the few metres there are', () => {
    const out = merged([[0, 0], [5, 0], [5, -4], [105, -4]], [['start', 0], ['left', 1], ['right', 2], ['arrive', 3]]);
    expect(read(out)).toEqual(['start 109', 'arrive 0']);
  });

  it('leaves start and arrive of a route of tiny steps alone, with the whole distance', () => {
    const out = merged([[0, 0], [5, 0], [5, -5], [10, -5], [10, -10]], [['start', 0, 'Quay Street'], ['left', 1], ['right', 2], ['left', 3], ['arrive', 4]]);
    expect(read(out)).toEqual(['start 20 Quay Street', 'arrive 0']);
    expect(out.steps.map((step) => step.at)).toEqual([0, 4]);
  });
});

describe('mergeTinySteps: street names', () => {
  const SPOTS = [[0, 0], [100, 0], [109, -9], [109, -5], [209, -105]];

  it('gives the merged step the name of a tiny step when its last step has none', () => {
    const out = merged(SPOTS, [['start', 0, 'Quay Street'], ['slight-left', 1, 'Rope Walk'], ['right', 2], ['left', 3], ['arrive', 4]]);
    expect(read(out)).toEqual(['start 100 Quay Street', 'slight-left 158 Rope Walk', 'arrive 0']);
  });

  it('prefers the name of the last step, the street walked after the turn', () => {
    const out = merged(SPOTS, [['start', 0, 'Quay Street'], ['slight-left', 1, 'Rope Walk'], ['right', 2], ['left', 3, 'Tanner Row'], ['arrive', 4]]);
    expect(read(out)).toEqual(['start 100 Quay Street', 'slight-left 158 Tanner Row', 'arrive 0']);
  });

  it('joins a jog that repeats the name of the step before it', () => {
    const out = merged([[0, 0], [100, 0], [100, -8], [200, -8]], [['start', 0, 'Quay Street'], ['left', 1], ['right', 2, 'Quay Street'], ['arrive', 3]]);
    expect(read(out)).toEqual(['start 208 Quay Street', 'arrive 0']);
  });
});

describe('mergeTinySteps: kinds that are no angle', () => {
  it('never merges a roundabout, into either side', () => {
    const route = walk([[0, 0], [100, 0], [100, -8], [108, -8], [108, -108]], [['start', 0], ['left', 1], ['roundabout', 2], ['left', 3], ['arrive', 4]]);
    expect(mergeTinySteps(route)).toEqual(route);
  });

  it('keeps a roundabout within 20 m of the end', () => {
    const route = walk([[0, 0], [100, 0], [110, 0]], [['start', 0], ['roundabout', 1], ['arrive', 2]]);
    expect(mergeTinySteps(route)).toEqual(route);
  });

  it('keeps a long "other" (stairs) as it came', () => {
    const route = walk([[0, 0], [100, 0], [130, 0], [130, 100]], [['start', 0], ['other', 1], ['right', 2], ['arrive', 3]]);
    expect(mergeTinySteps(route)).toEqual(route);
  });

  it('merges a tiny "other" as any step: the turn after the stairs shows, at its corner', () => {
    const out = merged([[0, 0], [100, 0], [110, 0], [110, 100]], [['start', 0], ['other', 1], ['right', 2], ['arrive', 3]]);
    expect(read(out)).toEqual(['start 110', 'right 100', 'arrive 0']);
    expect(out.steps[1].at).toBe(2);
  });

  it('shows a bend at tiny stairs as a turn, at the stairs', () => {
    const out = merged([[0, 0], [100, 0], [100, 10], [200, 10]], [['start', 0], ['other', 1], ['left', 2], ['arrive', 3]]);
    expect(read(out)).toEqual(['start 210', 'arrive 0']);
    const bend = merged([[0, 0], [100, 0], [100, 10], [100, 110]], [['start', 0], ['other', 1], ['straight', 2], ['arrive', 3]]);
    expect(read(bend)).toEqual(['start 100', 'right 110', 'arrive 0']);
  });

  it('joins a tiny "other" on a straight line to the step before it', () => {
    const out = merged([[0, 0], [100, 0], [110, 0], [210, 0]], [['start', 0], ['other', 1], ['other', 2], ['arrive', 3]]);
    expect(read(out)).toEqual(['start 210', 'arrive 0']);
  });
});

describe('mergeTinySteps: what always holds', () => {
  const SPOTS = [[0, 0], [100, 0], [100, -8], [200, -8], [200, 92], [203, 92], [203, 192], [215, 192]];
  const STEPS = [['start', 0, 'Quay Street'], ['left', 1], ['right', 2], ['right', 3, 'Mill Lane'], ['left', 4], ['right', 5, 'Mill Lane'], ['left', 6], ['arrive', 7]];

  it('keeps the total of the steps', () => {
    const route = walk(SPOTS, STEPS);
    const out = mergeTinySteps(route);
    expect(read(out)).toEqual(['start 208 Quay Street', 'right 215 Mill Lane', 'arrive 0']);
    expect(sum(out)).toBe(sum(route));
    expect([out.metres, out.seconds]).toEqual([route.metres, route.seconds]);
  });

  it('changes nothing it was given', () => {
    const route = walk(SPOTS, STEPS);
    const before = JSON.stringify(route);
    route.steps.forEach(Object.freeze);
    route.line.forEach(Object.freeze);
    mergeTinySteps(Object.freeze({ ...route, steps: Object.freeze(route.steps), line: Object.freeze(route.line) }));
    expect(JSON.stringify(route)).toBe(before);
  });

  it('leaves steps it cannot measure as they came (two manoeuvres at the first point)', () => {
    const route = walk([[0, 0], [0, 0], [100, 0]], [['start', 0], ['left', 0], ['right', 1], ['arrive', 2]]);
    expect(mergeTinySteps(route)).toEqual(route);
  });

  it('keeps every "at" on its point of the line, before and after a long line is cut', () => {
    // A jog every 100 m of a walk north with a point every metre: 2401 points, 49 steps.
    const spots = [];
    const steps = [['start', 0]];
    for (let leg = 0; leg < 24; leg += 1) {
      for (let m = 0; m < 100; m += 1) spots.push([leg * 100 + m, leg % 2 === 0 ? 0 : -8]);
      if (leg < 23) steps.push([leg % 2 === 0 ? 'left' : 'right', spots.length - 1], [leg % 2 === 0 ? 'right' : 'left', spots.length]);
    }
    spots.push([2400, -108]);
    steps.push(['left', spots.length - 2, 'Mill Lane'], ['arrive', spots.length - 1]);
    const route = walk(spots, steps);
    const out = mergeTinySteps(route);
    expect(read(out)).toEqual([`start ${route.steps.slice(0, -2).reduce((total, step) => total + step.metres, 0)}`, 'left 100 Mill Lane', 'arrive 0']);
    const turnPoint = route.line[out.steps[1].at];
    const fitted = fitRoute(out);
    expect(fitted.ok).toBe(true);
    expect(fitted.route.line.length).toBeLessThanOrEqual(2000);
    expect(fitted.route.line[fitted.route.steps[1].at]).toEqual(turnPoint);
    expect(fitted.route.steps.at(-1).at).toBe(fitted.route.line.length - 1);
    expect(fitted.route.steps.map((step) => step.kind)).toEqual(['start', 'left', 'arrive']);
  });
});

describe('mergeTinySteps: a sidestep the service calls one turn', () => {
  // South 100 m, 13 m east across a road, south again: one "left" and no turn back.
  const SIDE = [[0, 0], [-100, 0], [-100, 13], [-130, 13], [-130, 21], [-230, 21]];

  it('joins a lone turn after which the way is the way before it', () => {
    const out = merged(SIDE, [['start', 0], ['left', 1], ['left', 3], ['right', 4], ['arrive', 5]]);
    expect(read(out)).toEqual(['start 251', 'arrive 0']);
  });

  it('keeps it when it brings a new street name', () => {
    const out = merged(SIDE, [['start', 0, 'Quay Street'], ['left', 1, 'Rope Walk'], ['left', 3], ['right', 4], ['arrive', 5]]);
    expect(read(out)).toEqual(['start 100 Quay Street', 'left 151 Rope Walk', 'arrive 0']);
  });

  it('keeps a lone turn that is a turn, and one too short to be read past its first 20 m', () => {
    const turn = walk([[0, 0], [-100, 0], [-100, 13], [-100, 113]], [['start', 0], ['left', 1], ['arrive', 3]]);
    expect(mergeTinySteps(turn)).toEqual(turn);
    const short = walk([[0, 0], [-100, 0], [-100, 13], [-113, 13], [-113, 113]], [['start', 0], ['left', 1], ['left', 3], ['arrive', 4]]);
    expect(mergeTinySteps(short)).toEqual(short);
  });

  it('joins one a few metres after the start, read against the few metres there are', () => {
    const out = merged([[0, 0], [-3, 0], [-3, 13], [-103, 13]], [['start', 0], ['left', 1], ['arrive', 3]]);
    expect(read(out)).toEqual(['start 116', 'arrive 0']);
  });

  it('never joins a roundabout, an "other" or a "straight" this way', () => {
    for (const kind of ['roundabout', 'other', 'straight']) {
      const route = walk(SIDE.slice(0, 4), [['start', 0], [kind, 1], ['arrive', 3]]);
      expect(mergeTinySteps(route), kind).toEqual(route);
    }
  });
});

describe('mergeTinySteps: the way in is not read over the bend before', () => {
  // A right that curves round over 20 m, then a tiny step, stairs and a left onto a named street.
  const CURVE = [[0, 0], [100, 0], [105, 1], [108, 5], [108, 10], [106, 15], [106, 16], [105, 27], [136, 45]];
  const STEPS = [['start', 0], ['right', 1], ['slight-left', 5], ['other', 6], ['left', 7, 'Kiln Road'], ['arrive', 8]];

  it('reads a left 20 m after a curved corner as a left', () => {
    const out = merged(CURVE, STEPS);
    expect(read(out)).toEqual(['start 100', 'right 32', 'left 36 Kiln Road', 'arrive 0']);
    expect(sum(out)).toBe(sum(walk(CURVE, STEPS)));
  });

  it('never reads back past the step before: a jog 6 m after a roundabout that bends', () => {
    const out = merged([[0, 0], [100, 0], [100, 6], [108, 6], [108, 106]], [['start', 0], ['roundabout', 1], ['left', 2], ['right', 3], ['arrive', 4]]);
    expect(read(out)).toEqual(['start 100', 'roundabout 114', 'arrive 0']);
  });

  it('never reads on past the step after: a jog 6 m before a roundabout that bends', () => {
    const out = merged([[0, 0], [100, 0], [100, -8], [106, -8], [106, 92]], [['start', 0], ['left', 1], ['right', 2], ['roundabout', 3], ['arrive', 4]]);
    expect(read(out)).toEqual(['start 114', 'roundabout 100', 'arrive 0']);
  });
});

describe('mergeTinySteps: a long run of short stretches', () => {
  const kinds = (route) => route.steps.map((step) => step.kind);

  it('puts the turn at the corner, not at the first tiny step of a straight chain', () => {
    // North 100 m, four stretches of 19 m still north, then the right.
    const spots = [[0, 0], [100, 0], [119, 0], [138, 0], [157, 0], [176, 0], [176, 100]];
    const out = merged(spots, [['start', 0], ['slight-left', 1], ['slight-right', 2], ['slight-left', 3], ['slight-right', 4], ['right', 5], ['arrive', 6]]);
    expect(read(out)).toEqual(['start 176', 'right 100', 'arrive 0']);
    expect(out.steps[1].at).toBe(5);
  });

  it('never calls a gentle curve of 180 degrees a turn back', () => {
    // A half circle of 30 m radius in ten steps of 9 m.
    const arc = Array.from({ length: 11 }, (_, k) => [100 + 30 * Math.sin((k * Math.PI) / 10), 30 - 30 * Math.cos((k * Math.PI) / 10)]);
    const spots = [[0, 0], ...arc, [0, 60]];
    const steps = [['start', 0], ...arc.map((_, k) => ['slight-right', k + 1]), ['arrive', spots.length - 1]];
    const out = merged(spots, steps);
    expect(kinds(out)).not.toContain('back');
    expect(kinds(out).filter((kind) => /right/.test(kind)).length).toBeGreaterThan(1);
    expect(kinds(out).some((kind) => /left/.test(kind))).toBe(false);
    expect(sum(out)).toBe(sum(walk(spots, steps)));
  });

  it('keeps a turn on a staircase of six corners 18 m apart', () => {
    const spots = [[0, 0], [100, 0], [100, 18], [118, 18], [118, 36], [136, 36], [136, 54], [236, 54]];
    const steps = [['start', 0], ['right', 1], ['left', 2], ['right', 3], ['left', 4], ['right', 5], ['left', 6], ['arrive', 7]];
    const out = merged(spots, steps);
    expect(out.steps.length).toBeGreaterThan(2);
    expect(kinds(out)[1]).toBe('right');
    expect(out.steps[1].at).toBe(1);
    expect(sum(out)).toBe(sum(walk(spots, steps)));
  });

  it('puts the right after a zigzag of 60 m within 40 m of its corner', () => {
    const spots = [[0, 0], [100, 0]];
    const steps = [['start', 0]];
    for (let k = 0; k < 20; k += 1) {
      steps.push([k % 2 === 0 ? 'right' : 'left', spots.length - 1]);
      spots.push([100 + (k + 1) * 3, k % 2 === 0 ? 3 : 0]);
    }
    steps.push(['right', spots.length - 1], ['arrive', spots.length]);
    spots.push([160, 100]);
    const out = merged(spots, steps);
    const right = out.steps.at(-2);
    expect(right.kind).toBe('right');
    expect(spots[right.at][0]).toBeGreaterThan(120);
    expect(sum(out)).toBe(sum(walk(spots, steps)));
  });
});

describe('mergeTinySteps: a long "other" after a tiny step', () => {
  it('takes the measured kind of the run and keeps its name', () => {
    const out = merged([[0, 0], [100, 0], [100, -5], [160, -5], [260, -5]], [['start', 0], ['left', 1], ['other', 2, 'Stair Lane'], ['straight', 3], ['arrive', 4]]);
    expect(read(out)).toEqual(['start 100', 'straight 65 Stair Lane', 'straight 100', 'arrive 0']);
  });
});

