// The pages of the rides of a theme park against the limits of the display, in every look and
// font: the list with and without the distance column, each state, and one ride as facts.
import { describe, it, expect } from 'vitest';
import { fakeMeasure, shapedMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { ridesScreen, rideScreen, optionsScreen } from './views.js';
import { WORDS, ICON } from './words.js';
import { seasonAt, factsOf, LOOKS, DRAWN, DOTS, VIEW, lines, footParts, headParts, rowsOf, picture } from './test-models.js';
import { rideRows, readParkAnswer, PARK_WORDS as P } from '../../js/lib/hud-park.js';
import { parkAnswer, manyRides, RIDES, NEAR_POINT, ride } from './test-park.js';

const hud = seasonAt('2027-02-09', '13:20');
const facts = { ...factsOf(hud, 'stop:b4'), title: 'Hinokuni Theme Park', park: { title: 'Hinokuni Theme Park', venue: 'Hinokuni Bay Resort' } };
const rowsFor = (rides, from = null, measure = fakeMeasure) => rideRows(readParkAnswer(parkAnswer(rides)).rides, { hasGlyph: measure.hasGlyph, from });
const up = (more = {}, rides = RIDES, from = null) => ({ state: 'up', park: { name: 'Hinokuni Theme Park', tz: 'Asia/Tokyo' }, open: true, rows: rowsFor(rides, from), routed: true, stale: false, asOf: '', askable: true, ...more });
const page = (rides, more = {}, look = DRAWN, measure = fakeMeasure) => ridesScreen(hud, { ...VIEW, facts, rides, ...more }, measure, look);
const heroText = (spec) => picture(spec, 'hero').ops.find((op) => op.op === 'text').text;
const cells = (spec, name) => lines(spec, name).map((line) => line.trim());

describe('the list of rides', () => {
  it('heads with the count, Open or Closed and the name of the park, and rows of the name and the queue in aligned columns', () => {
    const spec = page(up());
    expect(headParts(spec)).toEqual(['Rides 6', 'Open', 'Hinokuni Theme Park']);
    expect(rowsOf(spec)).toEqual(['Comet Coaster  5 min', 'River Rapids  15 min', 'Sky Wheel  40 min', 'Ghost Manor', 'Tea Cups  Down', 'Log Flume  Closed']);
    expect(cells(spec, 'col1').slice(0, 6)).toEqual(['5 min', '15 min', '40 min', '', 'Down', 'Closed']);
    expect(headParts(page(up({ open: false })))[1]).toBe('Closed');
    expect(spec.containers.find((box) => box.name === 'col2')).toBeUndefined();
    expect([spec.name, spec.picks.length, spec.focus]).toEqual(['rides', 6, 0]);
  });

  it('marks the row under the cursor, the first row at first, and says Route or Open for the tap', () => {
    const first = page(up());
    expect(lines(first, 'focus')[0]).toBe(`${ICON.focus} Comet Coaster`);
    expect(footParts(first)).toEqual([WORDS.swipeMove, WORDS.tapRoute, WORDS.back]);
    const third = page(up({ routed: false }), { focus: 2 });
    expect(lines(third, 'focus').map((line) => line.trim())).toEqual(['', '', `${ICON.focus} Sky Wheel`, '', '', '', '', '']);
    expect(lines(third, 'col0')[2].trim()).toBe('');
    expect(footParts(third)).toEqual([WORDS.swipeMove, WORDS.tapOpen, WORDS.back]);
  });

  it('has a third column with the straight line to each ride when there is a reading, and no such column without one', () => {
    const near = page(up({}, RIDES, NEAR_POINT));
    expect(cells(near, 'col2').slice(0, 6).every((cell) => /^\d+ m$|^\d\.\d km$/.test(cell))).toBe(true);
    expect(near.containers.filter((box) => /^col/.test(box.name)).map((box) => [box.x, box.w])).toEqual([[29, 371], [404, 84], [492, 80]]);
    const none = page(up());
    expect(none.containers.filter((box) => /^col/.test(box.name)).map((box) => [box.x, box.w])).toEqual([[29, 455], [488, 84]]);
    expect(JSON.stringify(none.containers)).not.toMatch(/\d m\b|\d km\b/);
  });

  it('pages by eight rows as the other lists do, the first row the shortest queue', () => {
    const rides = up({}, manyRides());
    const first = page(rides);
    expect([rowsOf(first).length, rowsOf(first)[0], footParts(first).at(-1)]).toEqual([8, 'Ride number 1  5 min', 'Page 1 of 3']);
    const last = page(rides, { focus: 19 });
    expect([rowsOf(last), footParts(last).at(-1), last.focus]).toEqual([['Ride number 17  85 min', 'Ride number 18  90 min', 'Ride number 19  95 min', 'Ride number 20  100 min'], 'Page 3 of 3', 19]);
    expect(page(rides, { focus: 99 }).focus).toBe(19);
  });

  it('cuts a long name at a whole word, and shows a name the font cannot draw as the plain word, never as question marks', () => {
    const long = ride('The Extraordinarily Long Voyage Through The Caverns Of The Forgotten Mountain Kingdom Express', 25, 10, 10);
    const odd = ride('\u30b9\u30da\u30fc\u30b9', 10, 20, 20);
    const noKana = { ...fakeMeasure, hasGlyph: (code) => code < 0x2e80 };
    for (const measure of [noKana, { ...shapedMeasure, hasGlyph: noKana.hasGlyph }]) {
      const spec = ridesScreen(hud, { ...VIEW, facts, rides: up({ rows: rideRows([long, odd], { hasGlyph: measure.hasGlyph, from: NEAR_POINT }) }) }, measure, DRAWN);
      const [first, second] = rowsOf(spec);
      const name = first.split('  ')[0];
      expect(long.name.startsWith(name) && [' ', undefined].includes(long.name[name.length])).toBe(true);
      expect(second.split('  ')[0]).toBe(P.ride);
      expect(JSON.stringify(spec.containers)).not.toContain('?');
      expect(specProblems(spec, measure)).toEqual([]);
    }
  });

  it('says when its figures are from once they are stale, and the page count gives way last', () => {
    expect(footParts(page(up({ stale: true, asOf: '14:02' })))).toEqual([WORDS.swipeMove, WORDS.tapRoute, WORDS.back, 'As of 14:02']);
    expect(footParts(page(up({ stale: false, asOf: '14:02' })))).not.toContain('As of 14:02');
  });

  it('holds the limits of the display in every look and both fonts, with and without the distance, short and long', () => {
    for (const look of LOOKS) for (const measure of [fakeMeasure, shapedMeasure]) for (const rides of [[], RIDES, manyRides()]) for (const from of [null, NEAR_POINT]) for (const focus of [0, 9]) {
      expect(specProblems(page(up({ stale: true, asOf: '14:02' }, rides, from), { focus }, look, measure), measure)).toEqual([]);
    }
    expect(rowsOf(page(up({}, [])))).toEqual([WORDS.none]);
  });
});

describe('the state page', () => {
  const state = (name, more = {}, look = DRAWN) => page({ state: name, park: null, open: false, rows: [], routed: true, stale: false, asOf: '', askable: true, ...more }, {}, look);
  const table = (spec) => [cells(spec, 'labels').filter(Boolean), cells(spec, 'values').filter(Boolean)];

  it('while it asks says what the request holds, who answers and whose times they are, and offers no tap', () => {
    const spec = state('asking', { askable: false });
    expect([heroText(spec), headParts(spec)]).toEqual(['Asking', ['Rides', 'Hinokuni Theme Park']]);
    expect(table(spec)).toEqual([['Sends', 'To', 'Times'], ['Stop name and place', 'Trippy', 'ThemeParks.wiki']]);
    expect(footParts(spec)).toEqual([WORDS.back]);
    expect(JSON.stringify(spec.containers)).not.toMatch(/[Pp]osition/);
  });

  it('says each state in large words and offers Retry, or the wait for it', () => {
    expect(['none', 'offline', 'failed', 'setup'].map((name) => heroText(state(name)))).toEqual(['No rides', 'Offline', 'Failed', 'Not set up']);
    for (const name of ['none', 'offline', 'failed', 'setup']) {
      expect(footParts(state(name))).toEqual([WORDS.tapRetry, WORDS.back]);
      const waiting = state(name, { askable: false });
      expect(footParts(waiting)).toEqual([WORDS.back]);
      expect(table(waiting)[1].at(-1)).toBe('After 15 s');
      expect(table(waiting)[0].at(-1)).toBe('Retry');
    }
    expect(table(state('failed'))).toEqual([['Service'], ['No answer']]);
    expect(table(state('offline'))).toEqual([[], []]);
    expect(lines(state('offline', {}, DOTS), 'when')[0]).toBe('Offline');
  });

  it('holds the limits of the display in every state, look and font, and has no list to pick from', () => {
    for (const name of ['asking', 'none', 'offline', 'failed', 'setup', null]) for (const askable of [true, false]) for (const look of LOOKS) for (const measure of [fakeMeasure, shapedMeasure]) {
      const spec = ridesScreen(hud, { ...VIEW, facts, rides: { state: name, park: null, rows: [], askable } }, measure, look);
      expect([name, specProblems(spec, measure), spec.picks]).toEqual([name, [], []]);
    }
  });
});

describe('one ride with a switch off', () => {
  const why = { route: WORDS.locationOff, how: WORDS.switchLocation };
  const one = (more = {}, look = DRAWN, measure = fakeMeasure) => rideScreen(hud, { ...VIEW, facts, ride: { name: 'River Rapids', queue: '15 min', why, ...more } }, measure, look);

  it('says its queue large, its name, and which switch is off and where it is switched on', () => {
    const spec = one();
    expect([heroText(spec), headParts(spec), lines(spec, 'what').map((line) => line.trim()).filter(Boolean)]).toEqual(['15 min', ['Ride', 'Hinokuni Theme Park'], ['River Rapids']]);
    expect([cells(spec, 'labels').filter(Boolean), cells(spec, 'values').filter(Boolean)]).toEqual([['Route', 'Switch'], ['Location off', 'Phone, this app, Location']]);
    expect(footParts(spec)).toEqual([WORDS.back]);
    expect(heroText(one({ queue: '' }))).toBe('Ride');
  });

  it('holds the limits of the display in every look and font', () => {
    for (const look of LOOKS) for (const measure of [fakeMeasure, shapedMeasure]) for (const more of [{}, { queue: '', name: 'A Ride With A Very Long Name That Runs Past The Column Of The Title Twice Over' }, { why: { route: WORDS.directionsOff, how: WORDS.switchDirections } }]) expect(specProblems(one(more, look, measure), measure)).toEqual([]);
  });
});

describe('the list of a park stop', () => {
  const options = (view) => optionsScreen(hud, { ...VIEW, facts: { ...facts, options: view.ways ?? [] }, ...view }, fakeMeasure, DRAWN);

  it('has Rides as its first row, over From here and the walk the tap led to, and opens on the last of them', () => {
    const spec = options({ park: true, here: true, walk: true });
    expect([headParts(spec), rowsOf(spec), spec.picks, spec.focus]).toEqual([['Options 0', 'Hinokuni Theme Park'], ['Rides  Queue times', 'Transit  From here', 'Walk  From here'], ['rides', 'here', 'walk'], 2]);
    expect(footParts(spec)).toEqual([WORDS.swipeMove, WORDS.tapRoute, WORDS.back]);
    expect(footParts(options({ park: true, here: true, walk: true, focus: 0 }))).toEqual([WORDS.swipeMove, WORDS.tapRides, WORDS.back]);
    const alone = options({ park: true });
    expect([rowsOf(alone), alone.picks, alone.focus, footParts(alone)]).toEqual([['Rides  Queue times'], ['rides'], 0, [WORDS.swipeMove, WORDS.tapRides, WORDS.back]]);
    const journey = options({ park: true, here: true });
    expect([journey.picks, journey.focus]).toEqual([['rides', 'here'], 1]);
  });

  it('with planned ways still opens on the recommended way, and a stop that is no park has no such row', () => {
    const BUS = { word: 'Bus', line: '96', from: 'Mill Lane', to: 'Harbour St', duration: '12 min', cost: '$3', kind: 'public' };
    const spec = options({ park: true, here: true, ways: [BUS, { ...BUS, word: 'Taxi', line: '', kind: 'private' }] });
    expect([spec.picks, spec.focus, headParts(spec)[0]]).toEqual([['rides', 'here', 0, 1], 2, 'Options 2']);
    const plain = options({ here: true, ways: [BUS] });
    expect([plain.picks, plain.focus]).toEqual([['here', 0], 1]);
    expect(options({ ways: [BUS, BUS] }).picks).toEqual([0, 1]);
  });
});
