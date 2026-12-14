// Following a route on the phone: where the wearer is along it, what comes next, off route and
// arrival, and the words of the route pages. Invented places only.
import { describe, it, expect } from 'vitest';
import { progress, routeView, stepRows } from './hud-route-progress.js';
import { buildRoute, ROUTE_WORDS as W } from './hud-route.js';
import { defaultHasGlyph } from './hud-text.js';
import { CORNER, offset, ellRoute, crossingRoute, chattyRoute } from './hud-route-test-kit.js';

const built = (wire) => buildRoute(wire, { hasGlyph: defaultHasGlyph });
const at = (north, east, accuracy = 8) => ({ ...offset(CORNER, north, east), accuracy });
const walk = (route, spots) => spots.reduce((prev, spot) => progress(route, at(...spot), prev), null);

describe('progress along the L', () => {
  const route = built(ellRoute());

  it('at the start: on step 1, the right turn 300 m ahead, 500 m to go', () => {
    const prog = progress(route, at(0, 0), null);
    expect(prog).toMatchObject({ state: 'on', step: 0, offCount: 0 });
    expect(prog.next).toMatchObject({ n: 2, kind: 'right' });
    expect([Math.round(prog.alongM), Math.round(prog.toTurnM), Math.round(prog.toGoM), Math.round(prog.secondsLeft)]).toEqual([0, 300, 500, 400]);
  });

  it('a reading beside the street is put on it', () => {
    const prog = progress(route, at(120, 12), null);
    expect([Math.round(prog.alongM), Math.round(prog.offM), Math.round(prog.toTurnM)]).toEqual([120, 12, 180]);
    expect(Math.round(prog.secondsLeft)).toBe(304);
  });

  it('after the turn the coming manoeuvre is the arrival, and it stays the last step', () => {
    const prog = progress(route, at(300, 80), null);
    expect(prog.step).toBe(1);
    expect(prog.next).toMatchObject({ n: 3, kind: 'arrive' });
    expect([Math.round(prog.toTurnM), Math.round(prog.toGoM)]).toEqual([120, 120]);
  });

  it('arrives within 25 m of the end, or within the accuracy up to 40 m', () => {
    expect(progress(route, at(300, 170), null).state).toBe('on');
    expect(progress(route, at(300, 180), null).state).toBe('arrived');
    expect(progress(route, at(300, 165, 38), null).state).toBe('arrived');
    expect(progress(route, at(300, 150, 90), null).state).toBe('on');
  });

  it('is off route at the third reading beyond 40 m, never sooner, and one reading inside brings it back', () => {
    const one = walk(route, [[100, 0], [150, 60]]);
    expect([one.state, one.offCount]).toEqual(['on', 1]);
    const two = progress(route, at(160, 70), one);
    expect([two.state, two.offCount]).toEqual(['on', 2]);
    const three = progress(route, at(170, 80), two);
    expect([three.state, three.offCount]).toEqual(['off', 3]);
    // While beyond the street the place along it is not moved.
    expect(Math.round(three.alongM)).toBe(100);
    const back = progress(route, at(180, 10), three);
    expect([back.state, back.offCount, Math.round(back.alongM)]).toEqual(['on', 0, 180]);
  });

  it('a rough fix widens the street: twice the accuracy, the accuracy capped at 100 m', () => {
    expect(progress(route, at(150, 70, 40), null).offCount).toBe(0);
    expect(progress(route, at(150, 190, 400), null).offCount).toBe(0);
    expect(progress(route, at(-250, 0, 400), null).offCount).toBe(1);
    expect(progress(route, at(150, 70, null), null).offCount).toBe(1);
  });

  it('changes nothing it is given', () => {
    const prev = progress(route, at(0, 0), null);
    const before = JSON.stringify([route, prev]);
    progress(route, at(50, 0), prev);
    expect(JSON.stringify([route, prev])).toBe(before);
  });
});

describe('a route that crosses itself', () => {
  const route = built(crossingRoute());
  // The crossing: 100 m east on First Street, which Cross Street meets again after 500 m.
  it('stays on the stretch being walked when the reading lies on both', () => {
    const first = walk(route, [[0, 60], [0, 100]]);
    expect(Math.round(first.alongM)).toBe(100);
    const second = walk(route, [[0, 60], [0, 150], [60, 200], [100, 150], [40, 100], [0, 100]]);
    expect(Math.round(second.alongM)).toBe(500);
  });

  it('with nothing before it, the first of the two is taken', () => {
    expect(Math.round(progress(route, at(0, 100), null).alongM)).toBe(100);
  });
});

describe('routeView', () => {
  const route = built(ellRoute());

  it('on step 1: the turn, how far it is, Head, Onto and To go; Then gives way first', () => {
    const view = routeView(route, progress(route, at(0, 0), null), {});
    expect(view).toEqual({ kind: 'right', word: 'Right', turn: '300 m', pairs: [
      { label: W.head, value: 'N' }, { label: W.onto, value: 'Mill Lane' }, { label: W.toGo, value: '500 m   7 min' },
    ] });
  });

  it('later: Onto, To go and Then with the step after', () => {
    const long = built(crossingRoute());
    const view = routeView(long, walk(long, [[0, 60], [0, 150], [50, 200]]), {});
    expect(view.kind).toBe('left');
    expect(view.pairs).toEqual([{ label: W.onto, value: 'Upper Walk' }, { label: W.toGo, value: '450 m   6 min' }, { label: W.then, value: 'Left   100 m' }]);
  });

  it('on the last stretch there is no Then, and an unnamed step no Onto', () => {
    const view = routeView(route, progress(route, at(300, 80), null), {});
    expect(view).toEqual({ kind: 'arrive', word: 'Arrive', turn: '120 m', pairs: [{ label: W.toGo, value: '120 m   2 min' }] });
  });

  it('stale: No position stands for the distance, and As of for Then', () => {
    const long = built(crossingRoute());
    const view = routeView(long, walk(long, [[0, 60], [0, 150], [50, 200]]), { stale: true, asOf: '14:02' });
    expect(view.turn).toBe(W.noPosition);
    expect(view.pairs.at(-1)).toEqual({ label: W.asOf, value: '14:02' });
    expect(view.pairs).toHaveLength(3);
    expect(routeView(route, progress(route, at(0, 0), null), { stale: true, asOf: '14:02' }).pairs.map((pair) => pair.label)).toEqual([W.onto, W.toGo, W.asOf]);
  });

  it('off route: the words say so and only the straight line to the stop is left', () => {
    const off = walk(route, [[100, 0], [150, 60], [160, 70], [170, 80]]);
    expect(routeView(route, off, { where: 'About 200 m NE' })).toEqual({ kind: 'off', word: W.off, turn: '', pairs: [{ label: W.stop, value: 'About 200 m NE' }] });
    expect(routeView(route, off, {}).pairs).toEqual([]);
  });
});

describe('stepRows', () => {
  it('one row a step, the row the wearer is on marked, Arrive with no distance', () => {
    const route = built(chattyRoute());
    const rows = stepRows(route, progress(route, at(250, 0), null));
    expect(rows.map((row) => [row.n, row.word, row.distance, row.name, row.here])).toEqual([
      [1, 'Start', '210 m', 'Quay Street', false], [2, 'Straight', '90 m', 'Tanner Row', true], [3, 'Right', '60 m', 'おおどおり', false],
      [4, 'Left', '10 m', '', false], [5, 'Slight right', '130 m', '', false], [6, 'Arrive', '', '', false],
    ]);
  });

  it('without progress no row is marked', () => {
    expect(stepRows(built(ellRoute()), null).every((row) => row.here === false)).toBe(true);
  });
});
