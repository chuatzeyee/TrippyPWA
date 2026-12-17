// The pages of the journey by public transport against the limits of the display, in every look
// and both fonts, and what each says. The journeys are those of js/lib/hud-transit-test-kit.js.
import { describe, it, expect } from 'vitest';
import { fakeMeasure, shapedMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { transitScreen, optionsScreen, detailScreen } from './views.js';
import { WORDS } from './words.js';
import { seasonAt, factsOf, LOOKS, DRAWN, DOTS, VIEW, box, lines, picture, headParts, footParts, rowsOf } from './test-models.js';
import { stopOptions } from '../../js/lib/hud-options.js';
import { readTransit } from '../../js/lib/hud-transit.js';
import { TAMPINES, BUGIS, LISBON, CHANGI, SAPPORO, TOKYO } from '../../js/lib/hud-transit-test-kit.js';
import { faceWidth, wholeWords, verbOps, totalOps, legsOps, stripOps, tileOps, transitMark, TRANSIT_ART } from './art-transit.js';
import { digitMeasure } from './test-kit.js';
import { opsBox, textReach } from './art-hero.js';

const hud = seasonAt('2027-02-09', '13:20');
const WAYS = stopOptions({ transport_mode: 'bus', transport_options: [{ mode: 'bus', label: 'Bus 96 from Mill Lane to Harbour St', duration: '12 min', cost: '$3' }, { mode: 'taxi', label: 'Taxi to Mount Teal', duration: '45 min', cost: '$40' }] });
const facts = { ...factsOf(hud, 'stop:b4'), options: WAYS };
const up = (journey, since = 0) => ({ state: 'up', journey: readTransit(journey), since, askable: true, busy: null });
const off = (state, more = {}) => ({ state, journey: null, since: 0, askable: true, busy: null, ...more });
const page = (view, look = DRAWN, measure = fakeMeasure) => transitScreen(hud, { ...VIEW, facts, plan: WAYS[0], away: '', ...view }, measure, look);
const cells = (spec, name) => lines(spec, name).map((line) => line.trim()).filter(Boolean);
const LONG = { ...SAPPORO, minutes: 185, steps: SAPPORO.steps.map((step) => (step.kind === 'ride'
  ? { ...step, line: 'WWWW66', toward: 'Wwwwwwwwww Mmmmmmmmmm Wwwwwwwwww Mmmmmmmmmm Wwwwwwwwww Mmmmmmmmmm International', before: 'W'.repeat(80), board: { name: 'M'.repeat(60), local: '大'.repeat(20), code: 'WW99' }, alight: { name: 'W'.repeat(80), local: '', code: 'MM88' } }
  : { ...step, to: 'M'.repeat(80), metres: 99999, minutes: 1439 })) };

// A ride of over an hour with many stops, and one whose line has a name and no code.
const withRide = (journey, change) => ({ ...journey, steps: journey.steps.map((step) => (step.kind === 'ride' ? { ...step, ...change } : step)) });
const HOUR = { ...withRide(CHANGI, { arrives: '11:13', stops: 9 }), minutes: 70, arrive: '11:14' };
const NAMED = withRide(TAMPINES, { line: '', lineName: 'Airport Express via the East Coast' });

describe('the limits of the display', () => {
  it('hold for the Journey page and every step of every journey, in every look and both fonts', () => {
    for (const journey of [TAMPINES, BUGIS, LISBON, CHANGI, SAPPORO, TOKYO, LONG, HOUR, NAMED]) for (const look of LOOKS) for (const measure of [fakeMeasure, shapedMeasure]) {
      const transit = up(journey);
      const pages = page({ transit, over: true }, look, measure).pages;
      for (let at = 0; at < pages; at += 1) expect(['journey', at, look.rail, specProblems(page({ transit, over: true, page: at }, look, measure), measure)]).toEqual(['journey', at, look.rail, []]);
      journey.steps.forEach((unused, step) => expect(['step', step, look.rail, specProblems(page({ transit, over: false, step }, look, measure), measure)]).toEqual(['step', step, look.rail, []]));
    }
  });

  it('hold for every state, with and without a way of the plan', () => {
    const states = [off('ready'), off('asking', { askable: false }), off('here'), off('far'), off('no-position'), off('offline'), off('none'), off('none', { askable: false }), off('setup'), off('failed', { askable: false }),
      off('busy', { askable: false, busy: { limit: '30 an hour', again: '14:32' } }), off('busy')];
    for (const transit of states) for (const plan of [WAYS[0], null]) for (const look of LOOKS) for (const measure of [fakeMeasure, shapedMeasure]) {
      expect([transit.state, look.rail, specProblems(page({ transit, plan, away: '5.2 km NE' }, look, measure), measure)]).toEqual([transit.state, look.rail, []]);
    }
  });

  it('a picture keeps inside its frame, whatever the line code and the verb', () => {
    // A word reaches from its anchor as far as its fit (the painter holds it to that), else as far as the face draws it.
    const wordBox = (op) => { const w = op.fit ?? faceWidth(op.text, op.size); const x0 = op.anchor[0] === 'm' ? op.x - w / 2 : op.anchor[0] === 'r' ? op.x - w : op.x; const high = textReach(op); return { op: 'rect', x: x0, y: high.y0, w, h: high.y1 - high.y0 }; };
    const inside = (ops, frame) => { const reach = opsBox(ops.map((op) => (op.op === 'text' ? wordBox(op) : op))); return reach.x0 >= 0 && reach.y0 >= 0 && reach.x1 <= frame.w && reach.y1 <= frame.h; };
    for (const code of ['N', '27', '133', 'DT', 'NS12', 'WWWW66']) for (const verb of ['Walk', 'Ride', 'Change']) for (const face of [true, false]) {
      expect([code, verb, inside(verbOps({ verb, badge: { label: 'Subway', code, words: '' }, face }), TRANSIT_ART.verb)]).toEqual([code, verb, true]);
      expect([code, inside(legsOps([{ kind: 'ride', mode: 'bus', line: code }, { kind: 'walk', mode: '', line: '' }, { kind: 'wait', mode: '', line: '' }, { kind: 'change', mode: '', line: '' }], face), TRANSIT_ART.legs)]).toEqual([code, true]);
    }
    for (const words of ['190 m', '99.9 km', 'Ferry', '']) expect(inside(verbOps({ verb: 'Walk', badge: { label: '', code: '', words } }), TRANSIT_ART.verb)).toBe(true);
    // The name of a line with no code, in the rows and beside the verb.
    for (const name of ['Airport Express', 'Hosp. Sta. Maria', 'Supercalifragilistic', 'W']) for (const face of [true, false]) {
      expect([name, inside(legsOps([{ kind: 'ride', mode: 'bus', line: '', name }], face), TRANSIT_ART.legs)]).toEqual([name, true]);
      for (const verb of ['Ride', 'Change']) expect([name, verb, inside(verbOps({ verb, badge: { label: 'Subway', code: '', words: name }, face }), TRANSIT_ART.verb)]).toEqual([name, verb, true]);
    }
    for (const [total, unit] of [['5', 'min'], ['46', 'min'], ['99', 'min'], ['1:45', 'h'], ['47:59', 'h']]) expect([total, inside(totalOps({ total, unit, face: true }), TRANSIT_ART.total)]).toEqual([total, true]);
    const strip = { leave: '10:01', arrive: '10:47', pieces: Array.from({ length: 8 }, (unused, i) => ({ kind: i % 2 ? 'ride' : 'walk', minutes: i === 3 ? 600 : 1, here: i === 7 })) };
    expect(inside(stripOps(strip, true), TRANSIT_ART.strip)).toBe(true);
    expect(inside(stripOps({ ...strip, pieces: [{ kind: 'ride', minutes: 0, here: true }] }), TRANSIT_ART.strip)).toBe(true);
  });
});

describe('the pictures', () => {
  it('name the display face only once it has loaded and for words it holds, and the box of a code grows with it', () => {
    expect(verbOps({ verb: 'Ride', badge: { label: 'Bus', code: '27', words: '' }, face: true }).filter((op) => op.op === 'text').map((op) => op.font)).toEqual(['display', 'display', 'display']);
    expect(verbOps({ verb: 'Ride', badge: { label: 'Bus', code: '27', words: '' }, face: false }).filter((op) => op.op === 'text').every((op) => op.font === 'narrow' && op.bold)).toBe(true);
    expect(tileOps('東西', 0, 30, 28, true).ops[1].font).toBe('narrow');
    expect(tileOps('133', 0, 30, 28, true).w).toBeGreaterThan(tileOps('N', 0, 30, 28, true).w);
    expect([faceWidth('', 38), faceWidth('Change', 38)]).toEqual([0, 136]);
  });

  it('say the name of a line that has no code in plain words by whole words: after the mark of its row, and under its vehicle beside the verb', () => {
    const texts = (ops) => ops.filter((op) => op.op === 'text').map((op) => op.text);
    expect(texts(legsOps([{ kind: 'ride', mode: 'bus', line: '', name: 'Airport Express' }, { kind: 'ride', mode: 'bus', line: '27', name: '' }, { kind: 'ride', mode: 'bus', line: '', name: '' }], true))).toEqual(['Airport Express', '27']);
    expect(texts(legsOps([{ kind: 'ride', mode: 'bus', line: '', name: 'Tsukuba Express Line' }], true))).toEqual(['Tsukuba Express']);
    expect(legsOps([{ kind: 'ride', mode: 'bus', line: '', name: 'Airport Express' }], true).some((op) => op.op === 'rect' && op.outline && op.w > 30)).toBe(false);
    expect(texts(verbOps({ verb: 'Ride', badge: { label: 'Bus', code: '', words: 'Airport Express' }, face: true }))).toEqual(['Ride', 'Bus', 'Airport Express']);
    expect(texts(verbOps({ verb: 'Change', badge: { label: 'Bus', code: '', words: 'Airport Express' }, face: true }))).toEqual(['Change', 'Bus', 'Airport']);
    expect(texts(verbOps({ verb: 'Ride', badge: { label: '', code: '', words: 'Ferry' }, face: true }))).toEqual(['Ride', 'Ferry']);
    expect([wholeWords('Airport Express', 15, 1000), wholeWords('Airport Express', 15, 60), wholeWords('Airport Express', 15, 5), wholeWords('', 15, 60)]).toEqual(['Airport Express', 'Airport', 'Airport', '']);
  });

  it('mark a walk, a bus, another ride, a change and a wait each with its own drawing', () => {
    const marks = [transitMark('walk', '', 0, 0), transitMark('ride', 'bus', 0, 0), transitMark('ride', 'subway', 0, 0), transitMark('change', '', 0, 0), transitMark('wait', '', 0, 0)].map((ops) => JSON.stringify(ops));
    expect(new Set(marks).size).toBe(5);
    expect(JSON.stringify(transitMark('ride', 'ferry', 0, 0))).toBe(marks[2]);
  });
});

describe('the header and the footer', () => {
  it('have no plane: the page word stands at the far left, and no logo picture is sent', () => {
    for (const view of [{ transit: off('ready') }, { transit: up(TAMPINES), over: true }, { transit: up(TAMPINES), over: false, step: 1 }]) {
      const spec = page(view);
      expect(box(spec, 'head').x).toBe(4);
      expect(spec.images.map((entry) => entry.name)).not.toContain('logo');
      expect(headParts(page(view, DOTS))[0]).not.toBe(WORDS.app);
    }
    expect([headParts(page({ transit: off('ready') }))[0], headParts(page({ transit: up(TAMPINES), over: true }))[0], headParts(page({ transit: up(TAMPINES), over: false, step: 1 }))[0]]).toEqual(['Transit', 'Journey', 'Step 2 of 3']);
  });

  it('say that the times are a timetable, and offer only the gestures that do something', () => {
    expect(footParts(page({ transit: up(TAMPINES), over: true }))).toEqual([WORDS.tapStep, WORDS.back, 'Timetable']);
    expect(footParts(page({ transit: up(SAPPORO), over: true, page: 1 }))).toEqual([WORDS.swipePages, WORDS.tapStep, WORDS.back, 'Timetable', 'Page 2 of 2']);
    expect(footParts(page({ transit: up(TAMPINES), over: false, step: 0 }))).toEqual([WORDS.swipeSteps, WORDS.tapJourney, WORDS.back, 'First step', 'Timetable']);
    expect(footParts(page({ transit: up({ ...BUGIS, steps: [BUGIS.steps[0]] }), over: false, step: 0 }))).toEqual([WORDS.tapJourney, WORDS.back, 'Timetable']);
    expect(footParts(page({ transit: off('ready') }))).toEqual([WORDS.tapAsk, WORDS.back, WORDS.sendsPosition]);
    expect(footParts(page({ transit: off('asking', { askable: false }) }))).toEqual([WORDS.back]);
    expect(footParts(page({ transit: off('offline') }))).toEqual([WORDS.tapRetry, WORDS.back]);
    expect(footParts(page({ transit: off('here') }))).toEqual([WORDS.back]);
  });
});

describe('what the pages say', () => {
  it('before a request: what is sent and to whom, in both looks; and how far off the stop lies when the page has it', () => {
    for (const look of [DRAWN, DOTS]) {
      const spec = page({ transit: off('ready'), away: '5.2 km NE' }, look);
      expect([cells(spec, 'labels'), cells(spec, 'values')]).toEqual([['Away', 'Sends', 'To', 'Times'], ['5.2 km NE', 'Position and stop', 'Trippy, then Google or Transitous', 'Timetable']]);
    }
    expect(picture(page({ transit: off('none') }), 'hero').ops.find((op) => op.op === 'text').text).toBe('No route');
    expect(cells(page({ transit: off('none'), plan: null }), 'labels')).toEqual([]);
  });

  it('the Journey page in pictures and in words alone says the same facts', () => {
    const drawn = page({ transit: up(SAPPORO, 1), over: true });
    expect(drawn.images.map((entry) => entry.name)).toEqual(['total', 'legs', 'status']);
    expect(picture(drawn, 'total').ops.map((op) => op.text)).toEqual(['46', 'min']);
    expect([cells(drawn, 'labels'), cells(drawn, 'values')]).toEqual([['Leave', 'Arrive', 'Rides'], ['10:01   In 4 min', '10:47', '2   1 change']]);
    expect(picture(drawn, 'legs').ops.filter((op) => op.op === 'text').map((op) => op.text)).toEqual(['H', 'T']);
    const dots = page({ transit: up(SAPPORO, 1), over: true }, DOTS);
    expect(dots.images).toEqual([]);
    expect([cells(dots, 'when'), cells(dots, 'what'), cells(dots, 'kinds')]).toEqual([['46 min'], ['Leave 10:01   In 4 min', 'Arrive 10:47', 'Rides 2   1 change'], ['8 min   Walk', '2 min   Subway H', '2 min   Change', '5 min   Subway T']]);
    expect(cells(dots, 'ends')).toEqual(cells(drawn, 'ends'));
  });

  it('a Step page holds its step to those there are and says which one is up', () => {
    expect([page({ transit: up(TAMPINES), over: false, step: 9 }).step, page({ transit: up(TAMPINES), over: false, step: -1 }).step, page({ transit: up(TAMPINES), over: true }).step]).toEqual([2, 0, undefined]);
    const spec = page({ transit: up(TAMPINES), over: false, step: 1 });
    expect(spec.images.map((entry) => entry.name)).toEqual(['verb', 'strip', 'status']);
    expect(box(spec, 'what').content).toBe('Leaves 15:21   18 min   5 stops');
    expect(cells(page({ transit: up(TAMPINES), over: false, step: 1 }, DOTS), 'when')).toEqual(['Ride', 'Bus 27']);
  });

  it('a name the font cannot draw is left to its Latin form: no question marks', () => {
    const noKanji = { ...fakeMeasure, hasGlyph: (codePoint) => codePoint < 0x3000 };
    const spec = page({ transit: up(SAPPORO), over: false, step: 1 }, DRAWN, noKanji);
    expect(cells(spec, 'values')).toEqual(['Sapporo', 'Fukuzumi', 'Odori', '10:11']);
    expect(cells(page({ transit: up(SAPPORO), over: false, step: 1 }), 'values')).toEqual(['Sapporo さっぽろ', 'Fukuzumi', 'Odori 大通', '10:11']);
  });

  it('the last walk ends at the stop of the page: its title stands on the Journey row and as To on the Step page', () => {
    expect(facts.title).toBeTruthy();
    for (const look of [DRAWN, DOTS]) {
      for (const journey of [TAMPINES, BUGIS]) {
        const rows = cells(page({ transit: up(journey), over: true }, look), 'ends');
        expect([rows.length, rows.at(-1)]).toEqual([journey.steps.length, facts.title]);
        const last = page({ transit: up(journey), over: false, step: journey.steps.length - 1 }, look);
        expect([cells(last, 'labels'), cells(last, 'values')]).toEqual([['To', 'Arrive'], [facts.title, journey.arrive]]);
      }
    }
  });

  it('a journey from Google reads whole with no codes, no local names and no Before: no empty row, no empty cell', () => {
    for (const look of [DRAWN, DOTS]) {
      const ride = page({ transit: up(TAMPINES), over: false, step: 1 }, look);
      expect([cells(ride, 'labels'), cells(ride, 'values')]).toEqual([['Board', 'Toward', 'Alight', 'Arrives'], ['Opp Tampines Stn/Int', 'Hougang Ctrl Int', 'Changi Airport Ter 3', '15:39']]);
      const journey = page({ transit: up(LISBON), over: true }, look);
      expect([cells(journey, 'ends'), journey.pages]).toEqual([['Rossio', 'Hosp. Egas Moniz', 'Hosp. Egas Moniz', 'Lg. Princesa'], 2]);
      expect(cells(page({ transit: up(LISBON), over: true, page: 1 }, look), 'ends')).toEqual([facts.title]);
    }
    expect(cells(page({ transit: up(LISBON), over: true, page: 1 }), 'much')).toEqual(['8 min']);
  });

  it('a line of facts is never cut inside a fact: a ride of an hour or more keeps the word stops, in every font', () => {
    for (const measure of [fakeMeasure, shapedMeasure, digitMeasure]) {
      for (const [arrives, stops] of [['11:13', 9], ['11:22', 14], ['12:56', 28], ['20:33', 120]]) {
        const journey = withRide(CHANGI, { arrives, stops });
        for (const look of [DRAWN, DOTS]) {
          const what = box(page({ transit: up(journey), over: false, step: 1 }, look, measure), 'what').content.split('\n').at(-1).trim();
          // Each fact is whole: the time to leave, how long with its unit, the stops with their word.
          expect(what).toMatch(/^(Leaves )?10:08   (\d+ h \d+ min|\d+:\d\d h)   \d+ stops$/);
          const much = cells(page({ transit: up(journey), over: true }, look, measure), look === DRAWN ? 'much' : 'kinds')[1];
          expect(much).toMatch(look === DRAWN ? /^(\d+ h \d+ min|\d+:\d\d h)$/ : /^(\d+ h \d+ min|\d+:\d\d h)(   Bus( 27)?)?$/);
        }
      }
    }
    // Under the shaped font the long form is too wide for the line of a drawn Step page: the short one stands whole.
    expect(box(page({ transit: up(HOUR), over: false, step: 1 }, DRAWN, shapedMeasure), 'what').content).toBe('Leaves 10:08   1:05 h   9 stops');
  });

  it('a ride with no line code says the name of its line: in its row, beside the verb, and on the walk that leads to it', () => {
    const journey = page({ transit: up(NAMED), over: true });
    expect(picture(journey, 'legs').ops.filter((op) => op.op === 'text').map((op) => op.text)).toEqual(['Airport Express']);
    expect(cells(page({ transit: up(NAMED), over: true }, DOTS), 'kinds')[1]).toBe('18 min   Bus Airport');
    const ride = page({ transit: up(NAMED), over: false, step: 1 });
    expect(picture(ride, 'verb').ops.filter((op) => op.op === 'text').map((op) => op.text)).toEqual(['Ride', 'Bus', 'Airport Express']);
    expect(cells(page({ transit: up(NAMED), over: false, step: 1 }, DOTS), 'when')).toEqual(['Ride', 'Bus Airport']);
    expect(cells(page({ transit: up(NAMED), over: false, step: 0 }), 'values')[1]).toBe('Bus Airport Express   Leaves 15:21');
  });

  it('the row that says when a tap asks again is kept when the page is full: the plan gives way from its end', () => {
    for (const look of [DRAWN, DOTS]) {
      const failed = page({ transit: off('failed', { askable: false }) }, look);
      expect([cells(failed, 'labels'), cells(failed, 'values').at(-1), footParts(failed)]).toEqual([['Service', 'Plan', 'From', 'Retry'], 'After 15 s', [WORDS.back]]);
      // Once a tap asks again the footer says so, and the plan is whole.
      expect(cells(page({ transit: off('failed') }, look), 'labels')).toEqual(['Service', 'Plan', 'From', 'To']);
      for (const state of ['offline', 'no-position', 'none', 'setup']) expect([state, cells(page({ transit: off(state, { askable: false }) }, look), 'labels')]).toEqual([state, ['Plan', 'From', 'To', 'Retry']]);
      expect(cells(page({ transit: off('failed', { askable: false }), plan: null }, look), 'labels')).toEqual(['Service', 'Retry']);
    }
  });
});

describe('the pages that lead there', () => {
  it('the Options list has the row From here first only when asked to, opens on the recommended way, and counts the planned ways alone', () => {
    const with_ = optionsScreen(hud, { ...VIEW, facts, here: true, startOpts: [0] }, fakeMeasure, DRAWN);
    expect([rowsOf(with_)[0], with_.picks, with_.focus, headParts(with_)[0]]).toEqual(['Transit  From here', ['here', 0, 1], 1, 'Options 2']);
    expect(footParts(optionsScreen(hud, { ...VIEW, facts, here: true, focus: 0 }, fakeMeasure, DRAWN))[1]).toBe(WORDS.tapTransit);
    const without = optionsScreen(hud, { ...VIEW, facts, startOpts: [0] }, fakeMeasure, DRAWN);
    expect([without.picks, without.focus, rowsOf(without).length]).toEqual([[0, 1], 0, 2]);
    for (const look of LOOKS) for (const measure of [fakeMeasure, shapedMeasure]) expect(specProblems(optionsScreen(hud, { ...VIEW, facts, here: true }, measure, look), measure)).toEqual([]);
  });

  it('a Stop page says Transit for its tap only when that opens the journey, and Route comes first', () => {
    const bare = { ...facts, options: [] };
    const tapOf = (view) => footParts(detailScreen(hud, { ...VIEW, facts: bare, ...view }, fakeMeasure, DRAWN))[1];
    expect([tapOf({ transitable: true }), tapOf({ transitable: true, routable: true }), tapOf({})]).toEqual([WORDS.tapTransit, WORDS.tapRoute, WORDS.tapNext]);
  });
});
