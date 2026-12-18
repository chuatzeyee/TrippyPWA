// The journey by public transport in the running plugin, under the fake bridge: the three ways in,
// what is sent and when, the Journey page and the steps, each state, and the flows that stay as
// they were. Invented stops; the journeys are those of js/lib/hud-transit-test-kit.js.
import { describe, it, expect } from 'vitest';
import { TAP, DOUBLE_TAP, SWIPE_DOWN, SWIPE_UP } from './test-kit.js';
import { screenOf, footOf, headOf, rowsOf, heroOf } from './test-feed.js';
import { routed, WALK } from './test-routed.js';
import { located, SECRETS, LATE_MORNING } from './test-located.js';
import { WORDS } from './words.js';
import { PLACES } from '../../js/lib/hud-test-kit.js';
import { TAMPINES, CHANGI, SAPPORO, answerOf } from '../../js/lib/hud-transit-test-kit.js';

const onStop = (title, change) => (trip) => ({ ...trip, itinerary_days: trip.itinerary_days.map((day) => ({ ...day, activities: day.activities.map((stop) => (stop.title === title ? { ...stop, ...change } : stop)) })) });
const BUS = { mode: 'bus', label: 'Bus 96 from Mill Lane to Harbour St', duration: '12 min', cost: '$3' };
const TAXI = { mode: 'taxi', label: 'Taxi from Elm Park Station to Suizenji Garden', duration: '8 min', cost: '$12' };
const planned = onStop('Suizenji Garden', { transport_mode: 'bus', transport_options: [BUS, TAXI] });
const GARDEN = { lat: PLACES.b4.latitude, lng: PLACES.b4.longitude };
const FOUND = { v: 1, linked: true, ok: true, to: { lat: 32.8171, lng: 130.7035, name: 'Mill Lane North' } };
const ELSEWHERE = { latitude: 33.59, longitude: 130.41, accuracy: 9 };
const bodies = (made) => made.server.posts.map((post) => JSON.parse(post.body));
const column = (made, name) => (made.bridge.words()[name] ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
const table = (made) => [column(made, 'labels'), column(made, 'values')];
async function taps(made, ...events) { for (const event of events) { await made.press(event); await made.flush(); } }
// The Options of the garden, the focus moved up to From here, and that row opened.
async function fromHere(made) {
  await made.openStop('Suizenji Garden');
  await taps(made, TAP, SWIPE_UP, TAP);
}

describe('From here, the first row of the Options of a stop that has a place', () => {
  it('is listed over the planned ways, and the list still opens on the recommended way', async () => {
    const made = await routed({ edit: planned });
    await made.openStop('Suizenji Garden');
    await taps(made, TAP);
    expect(headOf(made.bridge)).toBe('Options 2   Suizenji Garden');
    expect(rowsOf(made.bridge)).toEqual(['Transit  From here', 'Bus  96 from Mill Lane  12 min', 'Taxi  from Elm Park Station  8 min']);
    expect(footOf(made.bridge)).toContain(WORDS.tapStart);
    await taps(made, SWIPE_UP);
    expect(footOf(made.bridge)).toEqual([WORDS.swipeMove, WORDS.tapTransit, WORDS.back]);
    expect(made.server.posts).toEqual([]);
  });

  it('opens a page that says what would be sent and to whom, and sends nothing until its own tap', async () => {
    const made = await routed({ edit: planned });
    await fromHere(made);
    expect([screenOf(made.bridge), headOf(made.bridge), heroOf(made)]).toEqual(['transit', 'Transit   Suizenji Garden', 'Ready']);
    expect(table(made)).toEqual([['Sends', 'To', 'Times'], ['Position and stop', 'Trippy, then Google or Transitous', 'Timetable']]);
    expect(footOf(made.bridge)).toEqual([WORDS.tapAsk, WORDS.back, WORDS.sendsPosition]);
    await taps(made, SWIPE_DOWN, SWIPE_UP);
    expect(made.server.posts).toEqual([]);
    expect(made.bridge.calls.filter(([name]) => name === 'watch')).toEqual([]);
  });

  it('asks on the tap with a body of version 3: the link, the reading and the stop itself, and nothing else', async () => {
    const made = await routed({ edit: planned });
    made.server.route = answerOf(TAMPINES);
    await fromHere(made);
    await taps(made, TAP);
    const [body] = bodies(made);
    expect(made.server.posts).toHaveLength(1);
    expect(body).toEqual({ v: 3, t: body.t, from: { lat: 32.79912, lng: 130.70346 }, to: GARDEN, mode: 'transit' });
    expect(made.server.posts[0].url.endsWith('/functions/v1/trip-route')).toBe(true);
    // Nothing of the reading or of the journey reaches the storage, the status or the phone page.
    const kept = JSON.stringify([[...made.bridge.items], made.backup.writes, made.seen.at(-1)]);
    for (const secret of [...SECRETS, 'Hougang', 'Tampines']) expect(kept).not.toContain(secret);
  });

  it('shows the Journey page when the answer lands, then the steps: tap to a step and back, swipe through them, double tap back to the list', async () => {
    const made = await routed({ edit: planned });
    made.server.route = answerOf(TAMPINES);
    await fromHere(made);
    await taps(made, TAP);
    expect(headOf(made.bridge)).toBe('Journey   Suizenji Garden');
    expect(table(made)).toEqual([['Leave', 'Arrive', 'Rides'], ['15:18   In 1 min', '15:41', '1   No change']]);
    // The answer is Google's: the last walk names no place, and the row says the stop of the page.
    expect([column(made, 'much'), column(made, 'ends')]).toEqual([['3 min', '18 min', '2 min'], ['Opp Tampines Stn/Int', 'Changi Airport Ter 3', 'Suizenji Garden']]);
    expect(footOf(made.bridge)).toEqual([WORDS.tapStep, WORDS.back, 'Timetable']);
    // One page of rows: a swipe there does nothing.
    await taps(made, SWIPE_DOWN);
    expect(headOf(made.bridge)).toBe('Journey   Suizenji Garden');
    await taps(made, TAP);
    expect(headOf(made.bridge)).toBe('Step 1 of 3   Suizenji Garden');
    expect(made.bridge.words().what).toBe('Leave 15:18   3 min');
    expect(footOf(made.bridge)).toEqual([WORDS.swipeSteps, WORDS.tapJourney, WORDS.back, 'First step', 'Timetable']);
    await taps(made, SWIPE_UP, SWIPE_DOWN);
    expect(headOf(made.bridge)).toBe('Step 2 of 3   Suizenji Garden');
    expect(made.bridge.words().what).toBe('Leaves 15:21   18 min   5 stops');
    expect(table(made)).toEqual([['Board', 'Toward', 'Alight', 'Arrives'], ['Opp Tampines Stn/Int', 'Hougang Ctrl Int', 'Changi Airport Ter 3', '15:39']]);
    // To the Journey page and back to the same step.
    await taps(made, TAP);
    expect(headOf(made.bridge)).toBe('Journey   Suizenji Garden');
    await taps(made, TAP);
    expect(headOf(made.bridge)).toBe('Step 2 of 3   Suizenji Garden');
    await taps(made, SWIPE_DOWN, SWIPE_DOWN, SWIPE_DOWN);
    expect(headOf(made.bridge)).toBe('Step 3 of 3   Suizenji Garden');
    expect(footOf(made.bridge)).toContain('Last step');
    expect(table(made)).toEqual([['To', 'Arrive'], ['Suizenji Garden', '15:41']]);
    await taps(made, DOUBLE_TAP);
    expect(headOf(made.bridge)).toBe('Options 2   Suizenji Garden');
    await taps(made, DOUBLE_TAP);
    expect(screenOf(made.bridge)).toBe('detail');
    // One request in all: no gesture on the pages asked again.
    expect(made.server.posts).toHaveLength(1);
  });

  it('keeps the journey while it has not left, and asks anew once it has', async () => {
    const made = await routed({ edit: planned });
    made.server.route = answerOf({ ...TAMPINES, wait: 40 });
    await fromHere(made);
    await taps(made, TAP);
    expect(column(made, 'values')[0]).toBe('15:18   In 40 min');
    // The minute tick counts the wait down.
    made.clock.ms += 5 * 60000;
    await made.app.tick();
    await made.flush();
    expect(column(made, 'values')[0]).toBe('15:18   In 35 min');
    await taps(made, DOUBLE_TAP, TAP);
    expect(headOf(made.bridge)).toBe('Journey   Suizenji Garden');
    made.clock.ms += 45 * 60000;
    await taps(made, DOUBLE_TAP, TAP);
    expect(heroOf(made)).toBe('Ready');
    expect(made.server.posts).toHaveLength(1);
  });

  it('pages a journey of more than four rows, and shows a local name beside the Latin one', async () => {
    const made = await routed({ edit: planned });
    made.server.route = answerOf(SAPPORO);
    await fromHere(made);
    await taps(made, TAP);
    expect(footOf(made.bridge)).toEqual([WORDS.swipePages, WORDS.tapStep, WORDS.back, 'Timetable', 'Page 1 of 2']);
    expect(column(made, 'ends')[1]).toBe('Odori \u5927\u901a');
    await taps(made, SWIPE_DOWN);
    expect([column(made, 'much'), footOf(made.bridge).at(-1)]).toEqual([['29 min'], 'Page 2 of 2']);
    await taps(made, SWIPE_DOWN, TAP, SWIPE_DOWN);
    expect(headOf(made.bridge)).toBe('Step 2 of 5   Suizenji Garden');
    expect(column(made, 'values')[0]).toBe('Sapporo \u3055\u3063\u307d\u308d');
  });

  it('shows station codes and the stop before the last when the answer carries them, and no wait after the last ride', async () => {
    const made = await routed({ edit: planned });
    made.server.route = answerOf(CHANGI);
    await fromHere(made);
    await taps(made, TAP);
    // Transitous folded the last walk of a few steps into the total: it is the last row, to the stop of the page.
    expect([column(made, 'much'), column(made, 'ends')]).toEqual([['4 min', '35 min', '1 min'], ['Opp Tampines Stn/Int', 'Changi Airport PTB3', 'Suizenji Garden']]);
    expect(JSON.stringify(made.bridge.words())).not.toContain('Wait');
    await taps(made, TAP, SWIPE_DOWN);
    expect(table(made)).toEqual([['Board', 'Toward', 'Alight', 'Before'], ['Opp Tampines Stn/Int   76149', 'Hougang Ctrl Int', 'Changi Airport PTB3   95109', 'Bef Changi Airport PTB3']]);
  });
});

describe('the states of the Transit page', () => {
  const state = async (answer, given = {}) => {
    const made = await routed({ edit: planned, ...given });
    made.server.route = answer;
    await fromHere(made);
    await taps(made, TAP);
    return made;
  };

  it('No route falls back to the way of the plan, labelled Plan, and offers Retry after the pause', async () => {
    const made = await state({ v: 1, linked: true, ok: false, reason: 'none' });
    expect(heroOf(made)).toBe('No route');
    expect(table(made)).toEqual([['Plan', 'From', 'To', 'Retry'], ['Bus 96   12 min', 'Mill Lane', 'Harbour St', 'After 15 s']]);
    expect(footOf(made.bridge)).toEqual([WORDS.back]);
    await taps(made, TAP);
    expect(made.server.posts).toHaveLength(1);
    made.clock.ms += 15000;
    made.server.route = answerOf(TAMPINES);
    await made.app.tick();
    await made.flush();
    expect(footOf(made.bridge)).toEqual([WORDS.tapRetry, WORDS.back]);
    await taps(made, TAP);
    expect([made.server.posts.length, headOf(made.bridge)]).toEqual([2, 'Journey   Suizenji Garden']);
  });

  it('Offline and a service that gives no answer say so over the plan; an old function reads Failed', async () => {
    const offline = await state('offline');
    expect([heroOf(offline), table(offline)[0].slice(0, 3)]).toEqual(['Offline', ['Plan', 'From', 'To']]);
    const down = await state('down');
    expect([heroOf(down), table(down)[0][0], table(down)[1][0]]).toEqual(['Failed', 'Service', 'No answer']);
    // A walking route in answer to a body of version 3 is no journey.
    expect(heroOf(await state(WALK))).toBe('Failed');
    expect(heroOf(await state({ v: 1, linked: true, ok: false, reason: 'setup' }))).toBe('Not set up');
  });

  it('Busy says which limit and when to ask again', async () => {
    const made = await state({ v: 1, linked: true, ok: false, reason: 'busy', again: 840, limit: 'hour' });
    expect(heroOf(made)).toBe('Busy');
    expect(table(made)).toEqual([['Limit', 'Again', 'Retry'], ['30 an hour', '11:14', 'After 15 s']]);
  });

  it('with no reading the journey starts from the stop before in the plan, and says so; a reading still under way when Ask is tapped is waited for', async () => {
    const none = await state(answerOf(TAMPINES), { reading: null });
    expect([none.server.posts.length, headOf(none.bridge)]).toEqual([1, 'Journey   Suizenji Garden']);
    expect(table(none)[0]).toContain('From');
    expect(table(none)[0]).not.toContain('Rides');
    // The host answers only when let: the tap on Ask waits for that reading and then sends it.
    let answer = () => {};
    const slow = await routed({ edit: planned, reading: () => new Promise((resolve) => { answer = resolve; }) });
    slow.server.route = answerOf(TAMPINES);
    await fromHere(slow);
    const pressed = slow.press(TAP);
    await slow.flush();
    expect([heroOf(slow), slow.server.posts]).toEqual(['Asking', []]);
    answer({ latitude: 32.79912, longitude: 130.70346, accuracy: 9 });
    await pressed;
    await slow.flush();
    expect([slow.server.posts.length, headOf(slow.bridge)]).toEqual([1, 'Journey   Suizenji Garden']);
  });

  it('with no reading, after a transfer that ends within a walk of the stop, the journey starts from the place of the transfer and says From with its name', async () => {
    // The row above the garden is a transfer that stores a place 220 m from it: where the plan has the traveller.
    const INN = { lat: GARDEN.lat + 0.002, lng: GARDEN.lng };
    const transfer = onStop('Ramen lunch', { category: 'transport', title: 'Transfer to Elm Inn', latitude: INN.lat, longitude: INN.lng });
    const made = await state(answerOf(TAMPINES), { reading: null, edit: (trip) => transfer(planned(trip)) });
    expect(bodies(made)).toEqual([{ v: 3, t: expect.any(String), from: INN, to: GARDEN, mode: 'transit' }]);
    expect(headOf(made.bridge)).toBe('Journey   Suizenji Garden');
    const [labels, values] = table(made);
    expect([labels.at(-1), values.at(-1)]).toEqual(['From', 'Transfer to Elm Inn']);
  });

  it('a reading that comes after the wearer has left the page sends no position', async () => {
    let answer = () => {};
    const made = await routed({ edit: planned, reading: () => new Promise((resolve) => { answer = resolve; }) });
    made.server.route = answerOf(TAMPINES);
    await fromHere(made);
    const pressed = made.press(TAP);
    await made.flush();
    expect([heroOf(made), made.server.posts]).toEqual(['Asking', []]);
    // Back to the list, to the stop and to the day, while the phone is still reading.
    await taps(made, DOUBLE_TAP, DOUBLE_TAP, DOUBLE_TAP);
    expect(screenOf(made.bridge)).toBe('day');
    answer({ latitude: 32.79912, longitude: 130.70346, accuracy: 9 });
    await pressed;
    await made.flush();
    expect([screenOf(made.bridge), made.server.posts]).toEqual(['day', []]);
  });

  it('a wearer at the stop reads Here, and nothing is sent', async () => {
    const made = await state(answerOf(TAMPINES), { reading: { latitude: GARDEN.lat, longitude: GARDEN.lng, accuracy: 9 } });
    expect([heroOf(made), made.server.posts, footOf(made.bridge)]).toEqual(['Here', [], [WORDS.back]]);
  });

  it('a link that is no longer one reads Failed and has the feed read again', async () => {
    const made = await routed({ edit: planned });
    made.server.route = { v: 1, linked: false };
    await fromHere(made);
    const reads = made.server.urls.length;
    await taps(made, TAP);
    expect(made.server.urls.length).toBeGreaterThan(reads + 1);
  });
});

describe('the other ways in', () => {
  it('a stop with one planned way lists From here over it, so its journey can be asked for', async () => {
    for (const way of [{ transport_mode: 'taxi', transport_options: [TAXI] }, { transport_mode: 'walk', transport_options: [{ mode: 'walk', label: 'Walk to Suizenji Garden', duration: '12 min' }] }]) {
      const made = await routed({ reading: ELSEWHERE, edit: onStop('Suizenji Garden', way) });
      await made.openStop('Suizenji Garden');
      expect(footOf(made.bridge)).toContain(WORDS.tapOptions);
      await taps(made, TAP);
      expect([headOf(made.bridge), rowsOf(made.bridge).length, rowsOf(made.bridge)[0]]).toEqual(['Options 1   Suizenji Garden', 2, 'Transit  From here']);
      await taps(made, SWIPE_UP, TAP);
      expect([headOf(made.bridge), heroOf(made), made.server.posts]).toEqual(['Transit   Suizenji Garden', 'Ready', []]);
      made.server.route = answerOf(TAMPINES);
      await taps(made, TAP);
      expect(bodies(made)).toEqual([{ v: 3, t: expect.any(String), from: { lat: 33.59, lng: 130.41 }, to: GARDEN, mode: 'transit' }]);
      expect(headOf(made.bridge)).toBe('Journey   Suizenji Garden');
      await taps(made, DOUBLE_TAP);
      expect(headOf(made.bridge)).toBe('Options 1   Suizenji Garden');
    }
  });

  it('a stop whose one way opens a Start page lists it too: Transit stays in reach when the start is not found', async () => {
    const made = await routed({ edit: onStop('Suizenji Garden', { transport_mode: 'bus', transport_options: [BUS] }) });
    made.server.route = FOUND;
    await made.openStop('Suizenji Garden');
    await taps(made, TAP);
    expect(headOf(made.bridge)).toBe('Options 1   Suizenji Garden');
  });

  it('with a switch off a stop with one way opens that way at once, as before', async () => {
    const made = await located({ location: true, directions: false, at: LATE_MORNING, edit: onStop('Suizenji Garden', { transport_mode: 'taxi', transport_options: [TAXI] }) });
    await made.openStop('Suizenji Garden');
    expect(footOf(made.bridge)).toContain(WORDS.tapOpen);
    await taps(made, TAP);
    expect(screenOf(made.bridge)).toBe('option');
  });

  it('Transit on a Start page opens the journey to the stop itself, not to the start', async () => {
    const made = await routed({ edit: planned });
    made.server.route = FOUND;
    await made.openStop('Suizenji Garden');
    await taps(made, TAP, TAP, SWIPE_DOWN, TAP);
    expect([headOf(made.bridge), heroOf(made)]).toEqual(['Transit   Suizenji Garden', 'Ready']);
    made.server.route = answerOf(TAMPINES);
    await taps(made, TAP);
    expect(bodies(made).at(-1)).toMatchObject({ v: 3, to: GARDEN, mode: 'transit' });
    await taps(made, DOUBLE_TAP);
    expect(headOf(made.bridge)).toBe('Start   Suizenji Garden');
  });

  it('a stop with a place and no planned way that lies beyond a walk opens the journey on its tap; a double tap closes it to the day', async () => {
    const made = await routed({ reading: ELSEWHERE });
    await made.openStop('Ramen lunch');
    expect(footOf(made.bridge)).toContain(WORDS.tapTransit);
    await taps(made, TAP);
    expect([headOf(made.bridge), heroOf(made), made.server.posts]).toEqual(['Transit   Ramen lunch', 'Ready', []]);
    made.server.route = answerOf(TAMPINES);
    await taps(made, TAP);
    expect(bodies(made)).toEqual([{ v: 3, t: expect.any(String), from: { lat: 33.59, lng: 130.41 }, to: { lat: PLACES.b3.latitude, lng: PLACES.b3.longitude }, mode: 'transit' }]);
    await taps(made, DOUBLE_TAP);
    expect(screenOf(made.bridge)).toBe('day');
  });
});

describe('the flows that were there before', () => {
  it('a stop within a walk still opens its walking route, with a body of version 1', async () => {
    const made = await routed({});
    made.server.route = WALK;
    await made.openStop('Ramen lunch');
    expect(footOf(made.bridge)).toContain(WORDS.tapRoute);
    await taps(made, TAP, TAP);
    expect(bodies(made).map((body) => [body.v, body.mode])).toEqual([[1, undefined]]);
    expect(headOf(made.bridge).startsWith('Route')).toBe(true);
  });

  it('with Directions off, or Location off, no row From here is listed, the far stop has no Transit tap, and nothing is sent', async () => {
    for (const switches of [{ location: true, directions: false }, { location: false, directions: true }, { location: false, directions: false }]) {
      const made = await located({ ...switches, at: LATE_MORNING, reading: ELSEWHERE, edit: planned });
      await made.openStop('Suizenji Garden');
      await taps(made, TAP);
      expect(rowsOf(made.bridge)).toEqual(['Bus  96 from Mill Lane  12 min', 'Taxi  from Elm Park Station  8 min']);
      await taps(made, DOUBLE_TAP, SWIPE_UP);
      expect(footOf(made.bridge)).not.toContain(WORDS.tapTransit);
      await taps(made, TAP, TAP);
      expect(made.server.posts).toEqual([]);
    }
  });

  it('switching Directions off while the journey is up closes it and forgets it', async () => {
    const made = await routed({ edit: planned });
    made.server.route = answerOf(TAMPINES);
    await fromHere(made);
    await taps(made, TAP);
    await made.app.setSetting('directions', false);
    await made.flush();
    expect(headOf(made.bridge)).toBe('Options 2   Suizenji Garden');
    expect(rowsOf(made.bridge)).toHaveLength(2);
    await made.app.setSetting('directions', true);
    await made.flush();
    await taps(made, SWIPE_UP, SWIPE_UP, TAP);
    expect(heroOf(made)).toBe('Ready');
  });
});
