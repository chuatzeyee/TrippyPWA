// The route screens against the limits of the display, in every state and both looks, and what
// each of them says. Invented trip, invented route.
import { describe, it, expect } from 'vitest';
import { fakeMeasure, shapedMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { routeScreen, stepsPageOf } from './views.js';
import { WORDS, ICON } from './words.js';
import { iconOps } from './art-icons.js';
import { seasonAt, fixNear, factsOf, LOOKS, DRAWN, DOTS, VIEW, box, lines, picture, headParts, footParts } from './test-models.js';
import { buildRoute, ROUTE_WORDS as R } from '../../js/lib/hud-route.js';
import { progress } from '../../js/lib/hud-route-progress.js';
import { defaultHasGlyph } from '../../js/lib/hud-text.js';
import { CORNER, offset, ellRoute, chattyRoute, wireRoute } from '../../js/lib/hud-route-test-kit.js';

const STATES = ['ready', 'asking', 'arrived', 'here', 'far', 'no-position', 'offline', 'none', 'busy', 'setup', 'failed'];
const built = (wire) => buildRoute(wire, { hasGlyph: defaultHasGlyph });
const fixAt = (north, east) => ({ ...offset(CORNER, north, east), accuracy: 8 });
// A walk of `count` steps, each a right turn onto a street with a long name.
const manySteps = (count) => built(wireRoute(Array.from({ length: count }, (unused, i) => [i * 40, (i % 2) * 40]), [
  ...Array.from({ length: count - 1 }, (unused, i) => ({ kind: i === 0 ? 'start' : i % 2 ? 'slight-right' : 'sharp-left', at: i, metres: 57, name: i % 3 ? `Nishi ${i}-chome Dori Avenue East of the Old Canal Bridge` : '' })),
  { kind: 'arrive', at: count - 1, metres: 0, name: '' },
]));

const model = () => seasonAt('2027-02-09', '13:20', { position: fixNear('b4', -300, -400) });
const KEY = 'stop:b4';
function screen({ state = 'up', route = built(ellRoute()), fix = fixAt(0, 0), prev = null, page = 0, look = DRAWN, measure = fakeMeasure, more = {}, under = null, way = null } = {}) {
  const hud = model();
  const up = state === 'up' || state === 'off';
  const prog = up ? { ...progress(route, fix, prev), ...(state === 'off' ? { state: 'off' } : {}) } : null;
  const now = { state, pages: 1, route: up ? route : null, prog, stale: false, asOf: '', map: up ? { prog, fix } : null, mapOff: false, ...more };
  return routeScreen(hud, { ...VIEW, facts: factsOf(hud, KEY), page, under, route: now, ...(way ? { way } : {}) }, measure, look);
}

describe('the limits of the display', () => {
  it('hold for every state page, in every look and both fonts', () => {
    for (const state of STATES) for (const look of LOOKS) for (const measure of [fakeMeasure, shapedMeasure]) {
      expect([state, look.rail, specProblems(screen({ state, look, measure }), measure)]).toEqual([state, look.rail, []]);
    }
  });

  it('hold for every page of a route, on and off it, stale or not, with and without the map', () => {
    let pages = 0;
    for (const route of [built(ellRoute()), built(chattyRoute()), manySteps(96), manySteps(200)]) {
      for (const state of ['up', 'off']) for (const look of LOOKS) for (const more of [{}, { stale: true, asOf: '14:02' }, { mapOff: true }]) {
        const first = screen({ state, route, look, more });
        for (let page = 0; page < first.pages; page += 1) {
          pages += 1;
          const spec = screen({ state, route, look, more, page });
          expect([state, look.rail, page, specProblems(spec, fakeMeasure)]).toEqual([state, look.rail, page, []]);
          expect(spec.page).toBe(page);
        }
      }
    }
    expect(pages).toBeGreaterThan(500);
  });

  it('the box that takes the input always holds the same number of lines: 4 on a state page, 3 on Route, 8 on a Steps page', () => {
    const captured = (spec) => spec.containers.find((entry) => entry.capture).content.split('\n').length;
    for (const state of STATES) for (const look of [DRAWN, DOTS]) expect([state, captured(screen({ state, look }))]).toEqual([state, 4]);
    expect(captured(screen())).toBe(3);
    expect(captured(screen({ state: 'off' }))).toBe(3);
    expect(captured(screen({ page: 1 }))).toBe(8);
    expect(captured(screen({ route: manySteps(11), page: 2 }))).toBe(8);
  });

  it('the first page of a route has exactly four pictures, the state page three, a Steps page two', () => {
    expect(screen().images.map((entry) => [entry.id, entry.name])).toEqual([[14, 'logo'], [10, 'status'], [15, 'arrow'], [16, 'map']]);
    // The state word is the first picture to land.
    expect(screen({ state: 'ready' }).images.map((entry) => [entry.id, entry.name])).toEqual([[13, 'hero'], [14, 'logo'], [10, 'status']]);
    expect(screen({ page: 1 }).images.map((entry) => entry.name)).toEqual(['logo', 'status']);
    expect([screen().containers.length, screen({ state: 'ready' }).containers.length, screen({ page: 1 }).containers.length]).toEqual([6, 7, 8]);
    for (const spec of [screen({ look: DOTS }), screen({ look: DOTS, state: 'ready' }), screen({ look: DOTS, page: 1 })]) expect(spec.images).toEqual([]);
    for (const state of STATES) expect([state, screen({ state }).containers.length, screen({ state, look: DOTS }).containers.length]).toEqual([state, 7, 8]);
  });

  it('the pictures stand where the page keeps room for them', () => {
    const spec = screen();
    expect(picture(spec, 'arrow')).toMatchObject({ x: 4, y: 34, w: 132, h: 132 });
    expect(picture(spec, 'map')).toMatchObject({ x: 284, y: 30, w: 288, h: 144 });
    expect(box(spec, 'turn')).toMatchObject({ x: 146, y: 60, w: 132, h: 54 });
    expect(box(screen({ look: DOTS }), 'turn').x).toBe(16);
  });

  it('the footers fit the line with a route of thirteen pages, in the shape of the real font', () => {
    const route = manySteps(96);
    for (const [state, page] of [['up', 0], ['up', 12], ['off', 0], ['off', 12], ['up', 5]]) {
      const spec = screen({ state, route, page, measure: shapedMeasure, under: 2 });
      expect(spec.pages).toBe(13);
      expect(shapedMeasure.width(box(spec, 'foot').content)).toBeLessThanOrEqual(560);
      expect(footParts(spec).at(-1)).toBe(`Page ${page + 1} of 13`);
    }
  });
});

describe('the state page', () => {
  const heroText = (spec) => picture(spec, 'hero').ops.find((op) => op.op === 'text');
  const frames = (spec) => spec.containers.map((entry) => [entry.id, entry.name, entry.x, entry.y, entry.w, entry.h, entry.color, entry.capture]);

  it('is headed Route with the day, and says the state in large words, a picture or plain text', () => {
    const spec = screen({ state: 'ready' });
    expect(headParts(spec)).toEqual(['Route', 'Tue 9 Feb', 'Day 2 of 6']);
    expect(picture(spec, 'hero')).toMatchObject({ id: 13, x: 2, y: 37, w: 234, h: 58 });
    expect(heroText(spec)).toMatchObject({ text: 'Ready', size: 34, fit: 168, x: 28, y: 50, anchor: 'ls', fill: 255, font: 'narrow', bold: true });
    expect(heroText(screen({ state: 'ready', look: { ...DRAWN, face: true } })).font).toBe('display');
    expect(lines(screen({ state: 'ready', look: DOTS }), 'when')).toEqual(['Ready', ' ']);
    const words = Object.fromEntries(STATES.map((state) => [state, heroText(screen({ state })).text]));
    expect(words).toEqual({ ready: 'Ready', asking: 'Asking', arrived: 'Arrived', here: 'Here', far: 'Too far', 'no-position': 'No position', offline: 'Offline', none: 'No route', busy: 'Busy', setup: 'Not set up', failed: 'Failed' });
    // Every state word in one size: none is shrunk by hand, and no state is greyed.
    for (const state of STATES) expect([state, heroText(screen({ state })).size, heroText(screen({ state })).fill]).toEqual([state, 34, 255]);
  });

  it('has one frame in every state: seven boxes and three pictures drawn, eight boxes in text alone', () => {
    for (const state of STATES) {
      expect([state, frames(screen({ state }))]).toEqual([state, [
        [1, 'head', 32, 0, 350, 27, 4, false], [2, 'clock', 512, 0, 60, 27, 4, false], [5, 'what', 240, 38, 328, 81, 4, false],
        [6, 'rule', 4, 119, 568, 27, 2, false], [3, 'labels', 32, 146, 104, 108, 2, false], [7, 'values', 140, 146, 428, 108, 4, true], [9, 'foot', 4, 259, 568, 27, 1, false],
      ]]);
      expect([state, frames(screen({ state, look: DOTS }))]).toEqual([state, [
        [1, 'head', 4, 0, 482, 27, 4, false], [2, 'clock', 486, 0, 86, 27, 4, false],
        [4, 'when', 4, 38, 132, 54, 4, false], [5, 'what', 140, 38, 428, 81, 4, false], [6, 'rule', 4, 119, 568, 27, 2, false],
        [3, 'labels', 4, 146, 132, 108, 2, false], [7, 'values', 140, 146, 428, 108, 4, true], [9, 'foot', 4, 259, 568, 27, 1, false],
      ]]);
      expect(screen({ state }).containers.some((entry) => entry.border || entry.radius)).toBe(false);
    }
  });

  it('shows the stop and the straight line to it, so a wild place is seen before asking', () => {
    // A title of one line stands on line 2, over the distance, with the kind mark before it.
    expect(lines(screen({ state: 'ready' }), 'what')).toEqual([' ', 'Matsumoto Castle', 'About 500 m NE']);
    expect(picture(screen({ state: 'ready' }), 'hero').ops.filter((op) => op.op !== 'text')).toEqual(iconOps('place', 212, 31, 255));
    expect(lines(screen({ state: 'ready', look: DOTS }), 'what')).toEqual(['Matsumoto Castle', 'About 500 m NE']);
    // A title of two lines starts on line 1, and so does its mark.
    const hud = seasonAt('2027-02-11', '10:20', { position: fixNear('d3', -300, -400) });
    const long = routeScreen(hud, { ...VIEW, facts: factsOf(hud, 'stop:d3'), page: 0, under: null, route: { state: 'ready', pages: 1, route: null, prog: null } }, fakeMeasure, DRAWN);
    expect(lines(long, 'what')).toEqual(['Jigokudani Snow Monkey Park Visitor', 'Centre and the long forest path', 'About 500 m NE']);
    expect(picture(long, 'hero').ops.filter((op) => op.op !== 'text')).toEqual(iconOps('place', 212, 4, 255));
  });

  it('draws the rule only over rows', () => {
    for (const state of STATES) for (const look of [DRAWN, DOTS]) {
      expect([state, look.rail, box(screen({ state, look }), 'rule').content]).toEqual([state, look.rail, ['ready', 'asking', 'far', 'failed'].includes(state) ? ICON.rule.repeat(28) : ' ']);
    }
  });

  it('before a request says what is sent, to whom, and whose map data: in Ready and Asking alone', () => {
    for (const state of ['ready', 'asking']) {
      for (const look of [DRAWN, DOTS]) {
        expect(lines(screen({ state, look }), 'labels')).toEqual(['Sends', 'To', 'Map data', ' ']);
        expect(lines(screen({ state, look }), 'values')).toEqual(['Position and stop', 'Trippy, then Geoapify', 'OpenStreetMap', ' ']);
      }
    }
    expect(lines(screen({ state: 'far' }), 'labels')).toEqual(['Limit', ' ', ' ', ' ']);
    // A stop with no planned way has the short limit of a sane walk.
    expect(lines(screen({ state: 'far' }), 'values')).toEqual(['3 km', ' ', ' ', ' ']);
    for (const state of STATES.filter((entry) => !['ready', 'asking', 'far', 'failed'].includes(entry))) expect([state, lines(screen({ state }), 'values')]).toEqual([state, [' ', ' ', ' ', ' ']]);
  });

  it('a refusal says what it was: Failed the service, Busy the limit and the time to ask again, and the wait where no tap asks', () => {
    expect([lines(screen({ state: 'failed' }), 'labels'), lines(screen({ state: 'failed' }), 'values')]).toEqual([['Service', ' ', ' ', ' '], ['No answer', ' ', ' ', ' ']]);
    const busy = screen({ state: 'busy', more: { busy: { limit: '30 an hour', again: '14:32' }, askable: false } });
    expect([lines(busy, 'labels'), lines(busy, 'values')]).toEqual([['Limit', 'Again', 'Retry', ' '], ['30 an hour', '14:32', 'After 15 s', ' ']]);
    expect(box(busy, 'foot').content).not.toContain(WORDS.tapRetry);
    // A function that says no time (migration 031 not applied): the word alone, and Retry in the footer.
    const plain = screen({ state: 'busy' });
    expect(lines(plain, 'values')).toEqual([' ', ' ', ' ', ' ']);
    expect(box(plain, 'foot').content).toContain(WORDS.tapRetry);
  });

  it('a planned way says how far off it lies before it is asked for, and the limit of its own kind when too far', () => {
    const way = { title: 'Ski school', where: 'Walk   2 min', byName: false, away: '17 km NE', limit: '100 km' };
    const ready = screen({ state: 'ready', way });
    expect([lines(ready, 'labels'), lines(ready, 'values')]).toEqual([['Away', 'Sends', 'To', 'Map data'], ['17 km NE', 'Position and stop', 'Trippy, then Geoapify', 'OpenStreetMap']]);
    const drive = screen({ state: 'far', way: { ...way, away: '1851 km N', limit: '300 km' } });
    expect([lines(drive, 'labels'), lines(drive, 'values')]).toEqual([['Away', 'Limit', ' ', ' '], ['1851 km N', '300 km', ' ', ' ']]);
  });

  it('the footer: Ask in Ready, Retry after a failure, and the double tap alone where a tap does nothing', () => {
    expect(footParts(screen({ state: 'ready' }))).toEqual([WORDS.tapAsk, WORDS.toHome]);
    for (const state of ['no-position', 'offline', 'none', 'busy', 'setup', 'failed']) expect([state, footParts(screen({ state }))]).toEqual([state, [WORDS.tapRetry, WORDS.toHome]]);
    for (const state of ['asking', 'here', 'far', 'arrived']) expect([state, footParts(screen({ state }))]).toEqual([state, [WORDS.toHome]]);
    // In the seconds after a request a tap would ask nothing: no tap is offered.
    for (const state of ['ready', 'no-position', 'offline', 'none', 'busy', 'setup', 'failed']) expect([state, footParts(screen({ state, more: { askable: false } }))]).toEqual([state, [WORDS.toHome]]);
    expect(footParts(screen({ state: 'off', more: { askable: false } }))).toEqual([WORDS.swipeSteps, WORDS.toHome, 'Page 1 of 2']);
    expect(footParts(screen({ state: 'off', more: { askable: true } }))).toEqual([WORDS.swipeSteps, WORDS.tapAsk, WORDS.toHome, 'Page 1 of 2']);
    // Over another page of the day the double tap is Back.
    const hud = seasonAt('2027-02-09', '10:05', { date: '2027-02-11' });
    const other = routeScreen(hud, { ...VIEW, facts: factsOf(hud, hud.rows[2].key), page: 0, under: 0, route: { state: 'ready', pages: 1, route: null, prog: null } }, fakeMeasure, DRAWN);
    expect(footParts(other)).toEqual([WORDS.tapAsk, WORDS.back]);
  });
});

describe('the first page of a route', () => {
  it('is headed Route with the stop, and shows the turn, its distance and what is left', () => {
    const spec = screen({ fix: fixAt(120, 4) });
    expect(headParts(spec)).toEqual(['Route', 'Matsumoto Castle']);
    expect(lines(spec, 'turn')).toEqual(['Right', '180 m']);
    expect(lines(spec, 'labels')).toEqual(['Head', 'Onto', 'To go']);
    expect(lines(spec, 'values')).toEqual(['N', 'Mill Lane', '380 m   6 min']);
    expect(footParts(spec)).toEqual([WORDS.swipeSteps, WORDS.tapNext, WORDS.toHome, 'Page 1 of 2']);
  });

  it('the arrow is the picture of the coming manoeuvre and changes only with its kind', () => {
    const before = JSON.stringify(picture(screen({ fix: fixAt(100, 0) }), 'arrow').ops);
    expect(JSON.stringify(picture(screen({ fix: fixAt(200, 0) }), 'arrow').ops)).toBe(before);
    expect(JSON.stringify(picture(screen({ fix: fixAt(300, 60) }), 'arrow').ops)).not.toBe(before);
  });

  it('the map is drawn from what the plugin hands it, not from every reading', () => {
    const route = built(ellRoute());
    const old = { prog: progress(route, fixAt(0, 0), null), fix: fixAt(0, 0) };
    const kept = JSON.stringify(picture(screen({ route, fix: fixAt(100, 0), more: { map: old } }), 'map').ops);
    expect(JSON.stringify(picture(screen({ route, fix: fixAt(140, 0), more: { map: old } }), 'map').ops)).toBe(kept);
    expect(picture(screen(), 'map').ops.some((op) => op.part === 'credit')).toBe(true);
  });

  it('stale: No position stands for the distance and As of says since when', () => {
    const spec = screen({ route: built(chattyRoute()), fix: fixAt(250, 0), more: { stale: true, asOf: '14:02' } });
    expect(lines(spec, 'turn')).toEqual(['Right', 'No position']);
    expect(lines(spec, 'labels').at(-1)).toBe('As of');
    expect(lines(spec, 'values').at(-1)).toBe('14:02');
  });

  it('off route: the words say so, the stop in a straight line, and the tap asks again', () => {
    const spec = screen({ state: 'off', fix: fixAt(150, 90) });
    expect(lines(spec, 'turn')).toEqual(['Off route', ' ']);
    expect(lines(spec, 'labels')).toEqual(['Stop', ' ', ' ']);
    expect(lines(spec, 'values')).toEqual(['About 500 m NE', ' ', ' ']);
    expect(footParts(spec)).toEqual([WORDS.swipeSteps, WORDS.tapAsk, WORDS.toHome, 'Page 1 of 2']);
    expect(JSON.stringify(picture(spec, 'arrow').ops)).not.toBe(JSON.stringify(picture(screen(), 'arrow').ops));
  });

  it('with the map switched off the arrow, the logo and the status stay', () => {
    expect(screen({ more: { mapOff: true } }).images.map((entry) => entry.name)).toEqual(['logo', 'status', 'arrow']);
  });

  it('a name the font cannot draw is absent, never question marks', () => {
    const spec = screen({ route: built(chattyRoute()), fix: fixAt(300, 64) });
    expect(lines(spec, 'turn')[0]).toBe('Slight right');
    expect(lines(spec, 'labels')).not.toContain('Onto');
    expect(spec.containers.map((entry) => entry.content).join('\n')).not.toContain('?');
  });
});

describe('the Steps pages', () => {
  it('are headed Steps with the count, and list number, word, distance and name in columns', () => {
    const spec = screen({ route: built(chattyRoute()), fix: fixAt(250, 0), page: 1 });
    expect(headParts(spec)).toEqual(['Steps 6', 'Matsumoto Castle']);
    expect(lines(spec, 'number')).toEqual(['1', '2', '3', '4', '5', '6', ' ', ' ']);
    expect(lines(spec, 'word')).toEqual(['Start', 'Straight', 'Right', 'Left', 'Slight right', 'Arrive', ' ', ' ']);
    expect(lines(spec, 'distance')).toEqual(['210 m', '90 m', '60 m', '10 m', '130 m', ' ', ' ', ' ']);
    expect(lines(spec, 'name')).toEqual(['Quay Street', 'Tanner Row', 'おおどおり', ' ', ' ', ' ', ' ', ' ']);
    expect(lines(spec, 'focus')).toEqual([' ', ICON.focus, ' ', ' ', ' ', ' ', ' ', ' ']);
    expect(['focus', 'number', 'word', 'distance', 'name'].map((name) => [box(spec, name).x, box(spec, name).w, box(spec, name).y, box(spec, name).h])).toEqual([[4, 24, 30, 216], [29, 40, 30, 216], [72, 112, 30, 216], [188, 70, 30, 216], [262, 310, 30, 216]]);
  });

  it('eight rows a page; the last page has no tap hint, since a tap there does nothing', () => {
    const route = manySteps(20);
    expect(screen({ route }).pages).toBe(4);
    expect(lines(screen({ route, page: 3 }), 'number').filter((line) => line.trim())).toEqual(['17', '18', '19', '20']);
    expect(footParts(screen({ route, page: 1 }))).toEqual([WORDS.swipeSteps, WORDS.tapNext, WORDS.toHome, 'Page 2 of 4']);
    expect(footParts(screen({ route, page: 3 }))).toEqual([WORDS.swipeSteps, WORDS.toHome, 'Page 4 of 4']);
    expect(footParts(screen({ route, page: 3, state: 'off' }))).toEqual([WORDS.swipeSteps, WORDS.tapAsk, WORDS.toHome, 'Page 4 of 4']);
  });

  it('a long street name is cut at a whole word, and a page past the end is the last', () => {
    const route = manySteps(20);
    const names = lines(screen({ route, page: 1, measure: shapedMeasure }), 'name').filter((line) => line.trim());
    expect(names.every((name) => shapedMeasure.width(name) <= 302 && !name.endsWith(' of'))).toBe(true);
    expect(names[0]).toMatch(/^Nishi 1-chome Dori Avenue East/);
    expect(screen({ route, page: 99 }).page).toBe(3);
    expect(screen({ route, page: -4 }).page).toBe(0);
  });

  it('the page that holds the step being walked', () => {
    expect([stepsPageOf(null), stepsPageOf({ step: 0 }), stepsPageOf({ step: 7 }), stepsPageOf({ step: 8 }), stepsPageOf({ step: 23 })]).toEqual([1, 1, 1, 2, 3]);
  });

  it('every label of the route pages is a word of the model', () => {
    expect([R.route, R.steps, R.toGo]).toEqual(['Route', 'Steps', 'To go']);
  });
});
