// What each planned way to a stop leads to in the running plugin, under the fake bridge, in the
// shapes a planner really stored (an audit of a filled trip, 0.10.0): a ride with a named pick-up,
// a way whose mode is the name of a line, a walk on a flight and on another journey, a walk to a
// place that was reached by a ride, a walk far from the wearer, a start asked for twice, and a
// function at its limit. Invented stops, invented names.
import { describe, it, expect } from 'vitest';
import { TAP, DOUBLE_TAP, SWIPE_DOWN, SWIPE_UP } from './test-kit.js';
import { screenOf, footOf, headOf, rowsOf, heroOf } from './test-feed.js';
import { routed, WALK } from './test-routed.js';
import { WORDS } from './words.js';
import { PLACES } from '../../js/lib/hud-test-kit.js';
import { located, LATE_MORNING } from './test-located.js';
import { TAMPINES, answerOf } from '../../js/lib/hud-transit-test-kit.js';

const onStop = (title, change) => (trip) => ({ ...trip, itinerary_days: trip.itinerary_days.map((day) => ({ ...day, activities: day.activities.map((stop) => (stop.title === title ? { ...stop, ...change } : stop)) })) });
const both = (...edits) => (trip) => edits.reduce((made, edit) => edit(made), trip);
const TAXI = { mode: 'taxi', label: 'Taxi from Elm Park Station to Suizenji Garden', duration: '8 min', cost: '¥1,200-1,500' };
const LINE = { mode: 'wren', label: 'Wren Line from Elm Park Station to Pine Court Station', duration: '2 min', cost: '¥210' };
const BUS = { mode: 'bus', label: 'Bus 96 from Mill Lane to Harbour St', duration: '12 min', cost: '$3' };
const GATE = { mode: 'walk', label: 'Walk to departure gate', duration: '5 min', cost: 'Free' };
const STROLL = { mode: 'walk', label: 'Walk to Suizenji Garden', duration: '12 min', cost: 'Free' };
const FOUND = { v: 1, linked: true, ok: true, to: { lat: 32.8171, lng: 130.7035, name: 'Elm Park' } };
const UNFOUND = { v: 1, linked: true, ok: false, reason: 'unfound' };
const TRAM = { ...BUS, mode: 'tram', label: 'Tram 4 from Old Market to Harbour St', duration: '9 min', cost: '$2' };
const GARDEN = { lat: PLACES.b4.latitude, lng: PLACES.b4.longitude };
const bodies = (made) => made.server.posts.map((post) => JSON.parse(post.body));
const table = (made) => { const words = made.bridge.words(); return [words.labels ?? '', words.values ?? ''].map((column) => column.split('\n').map((line) => line.trim()).filter(Boolean)); };
async function taps(made, ...events) { for (const event of events) { await made.press(event); await made.flush(); } }

describe('a ride', () => {
  it('with a named pick-up opens its facts with Pick up: no Start page, no find, nothing sent, however it is pressed', async () => {
    const made = await routed({ edit: onStop('Suizenji Garden', { transport_mode: 'taxi', transport_options: [TAXI] }) });
    await made.openStop('Suizenji Garden');
    // The one way is listed under From here (Directions and Location are on), in focus: the second tap opens it.
    expect(footOf(made.bridge)).toContain(WORDS.tapOptions);
    await taps(made, TAP);
    expect([screenOf(made.bridge), footOf(made.bridge).includes(WORDS.tapOpen)]).toEqual(['options', true]);
    await taps(made, TAP);
    expect(screenOf(made.bridge)).toBe('option');
    expect(heroOf(made)).toBe('Taxi');
    expect(table(made)).toEqual([[WORDS.pickUp, 'To'], ['Elm Park Station', 'Suizenji Garden']]);
    await taps(made, TAP, SWIPE_DOWN, TAP);
    expect(screenOf(made.bridge)).toBe('option');
    expect(made.server.posts).toEqual([]);
  });
});

describe('a way whose mode is the name of a line', () => {
  it('lists as Train with the line beside it, and its Start page looks for the station as a train', async () => {
    const made = await routed({ edit: onStop('Suizenji Garden', { transport_mode: 'wren', transport_options: [LINE, TAXI] }) });
    made.server.route = FOUND;
    await made.openStop('Suizenji Garden');
    await taps(made, TAP);
    // The row From here stands first; the list opens on the recommended way under it.
    expect(rowsOf(made.bridge).slice(0, 2)).toEqual(['Transit  From here', 'Train  Wren Line  2 min']);
    expect(footOf(made.bridge)).toContain(WORDS.tapStart);
    await taps(made, TAP);
    expect(headOf(made.bridge)).toBe('Start   Suizenji Garden');
    expect(bodies(made)).toEqual([{ v: 2, t: expect.any(String), find: { name: 'Elm Park Station', mode: 'train' }, near: { lat: PLACES.b3.latitude, lng: PLACES.b3.longitude } }]);
  });
});

describe('a walk', () => {
  it('stored on a flight is no way at all: the stop offers neither Options nor Route, and the tap goes on', async () => {
    const made = await routed({ edit: onStop('Suizenji Garden', { category: 'flight', title: 'KX12 to Northfield', transport_mode: 'walk', transport_options: [GATE] }) });
    await made.openStop('KX12 to Northfield');
    const foot = footOf(made.bridge);
    for (const word of [WORDS.tapOptions, WORDS.tapRoute, WORDS.tapOpen, WORDS.tapStart]) expect(foot).not.toContain(word);
    expect(JSON.stringify(made.bridge.words())).not.toContain('Not planned');
    await taps(made, TAP);
    expect(['option', 'options', 'route', 'start']).not.toContain(screenOf(made.bridge));
    expect(made.server.posts).toEqual([]);
  });

  it('planned for a stop that is itself a journey is facts with no reason given: never Directions off while it is on', async () => {
    const made = await routed({ edit: onStop('Suizenji Garden', { category: 'transport', title: 'Airport bus to Harbour Terminal', transport_mode: 'walk', transport_options: [{ ...STROLL, label: 'Walk to the bus bay' }] }) });
    await made.openStop('Airport bus to Harbour Terminal');
    expect(footOf(made.bridge)).toContain(WORDS.tapOptions);
    await taps(made, TAP);
    expect(footOf(made.bridge)).toContain(WORDS.tapOpen);
    await taps(made, TAP);
    expect(screenOf(made.bridge)).toBe('option');
    expect(heroOf(made)).toBe('Walk');
    const [labels, values] = table(made);
    expect([labels, values]).toEqual([['To'], ['the bus bay']]);
    expect(JSON.stringify(made.bridge.words())).not.toContain(WORDS.directionsOff);
    expect(made.server.posts).toEqual([]);
  });

  it('planned for an errand filed under transport is routed like a walk to any place', async () => {
    const made = await routed({ edit: onStop('Suizenji Garden', { category: 'transport', title: 'Leave bags at the inn', transport_mode: 'walk', transport_options: [{ ...STROLL, label: 'Walk to the inn' }] }) });
    await made.openStop('Leave bags at the inn');
    expect(made.bridge.words().what).toContain('Leave bags at the inn');
    expect(JSON.stringify(made.bridge.words())).not.toContain('Not planned');
    expect(footOf(made.bridge)).toContain(WORDS.tapOptions);
    await taps(made, TAP);
    expect(footOf(made.bridge)).toContain(WORDS.tapRoute);
    await taps(made, TAP);
    expect(headOf(made.bridge).startsWith('Route')).toBe(true);
    expect(heroOf(made)).toBe('Ready');
    expect(made.server.posts).toEqual([]);
  });

  it('to a place that was reached by a ride is routed, and so is the walk to the stop after it', async () => {
    // Both stops store how they are reached, as a filled plan does: neither is a journey.
    const made = await routed({ edit: both(onStop('Ramen lunch', { transport_mode: 'train' }), onStop('Suizenji Garden', { transport_mode: 'metro', transport_options: [STROLL, BUS] })) });
    await made.openStop('Suizenji Garden');
    await taps(made, TAP);
    expect(footOf(made.bridge)).toContain(WORDS.tapRoute);
    await taps(made, TAP);
    expect(headOf(made.bridge).startsWith('Route')).toBe(true);
    expect(heroOf(made)).toBe('Ready');
    // How far off it lies stands on the page before anything is asked.
    const [labels, values] = table(made);
    expect(labels).toEqual(['Away', 'Sends', 'To', 'Map data']);
    expect(values[0]).toMatch(/^\d+(\.\d)? km [NESW]{1,2}$/);
    expect(made.server.posts).toEqual([]);
    made.server.route = WALK;
    await taps(made, TAP);
    expect(bodies(made)).toHaveLength(1);
    expect(bodies(made)[0].to).toEqual({ lat: PLACES.b4.latitude, lng: PLACES.b4.longitude });
  });

  it('far from where the wearer stands says how far before it is asked for', async () => {
    // The wearer is in another city: the walk of 12 minutes is hours away, and the page says so.
    const made = await routed({ reading: { latitude: 33.59, longitude: 130.41, accuracy: 9 }, edit: onStop('Suizenji Garden', { transport_mode: 'walk', transport_options: [STROLL] }) });
    await made.openStop('Suizenji Garden');
    await taps(made, TAP, TAP);
    expect(heroOf(made)).toBe('Ready');
    const [labels, values] = table(made);
    expect(labels[0]).toBe('Away');
    expect(Number(values[0].split(' ')[0])).toBeGreaterThan(80);
    expect(made.server.posts).toEqual([]);
  });
});

describe('a start', () => {
  const edit = onStop('Suizenji Garden', { transport_mode: 'bus', transport_options: [BUS, { ...BUS, mode: 'tram', label: 'Tram 4 from Old Market to Harbour St' }, TAXI] });

  it('is asked for once in a sitting: going back and forth between two ways sends two finds, not three', async () => {
    const made = await routed({ edit });
    made.server.route = FOUND;
    await made.openStop('Suizenji Garden');
    await taps(made, TAP, TAP);
    expect(heroOf(made)).toBe('2.0 km');
    made.server.route = { v: 1, linked: true, ok: false, reason: 'unfound' };
    await taps(made, DOUBLE_TAP, SWIPE_DOWN, TAP);
    // Not found: the journey to the stop stands in its place.
    expect(headOf(made.bridge)).toBe('Transit   Suizenji Garden');
    // Back to the first way, and to the second again: both remembered, found and not found alike.
    await taps(made, DOUBLE_TAP, SWIPE_UP, TAP);
    expect(heroOf(made)).toBe('2.0 km');
    await taps(made, DOUBLE_TAP, SWIPE_DOWN, TAP);
    expect(headOf(made.bridge)).toBe('Transit   Suizenji Garden');
    expect(bodies(made).map((body) => body.find.name)).toEqual(['Mill Lane', 'Old Market']);
  });

  it('that is not on the map gives way to the journey to the stop itself, which asks on its own tap alone', async () => {
    const made = await routed({ edit });
    made.server.route = { v: 1, linked: true, ok: false, reason: 'unfound' };
    await made.openStop('Suizenji Garden');
    await taps(made, TAP, TAP);
    expect(headOf(made.bridge)).toBe('Transit   Suizenji Garden');
    expect(heroOf(made)).toBe('Ready');
    expect(bodies(made)).toHaveLength(1);
  });

  it('for a stop that follows a flight is not looked for from another country: the page says how far off the stop lies and offers no tap', async () => {
    const flight = onStop('Ramen lunch', { category: 'flight', title: 'KX12 to Brook' });
    const far = (trip) => ({ ...trip, itinerary_days: trip.itinerary_days.map((day) => ({ ...day, activities: day.activities.map((stop) => (stop.title === 'Suizenji Garden' ? { ...stop, latitude: stop.latitude + 9 } : stop)) })) });
    const made = await routed({ edit: both(edit, flight, far) });
    made.server.route = FOUND;
    await made.openStop('Suizenji Garden');
    await taps(made, TAP, TAP);
    expect(headOf(made.bridge).startsWith('Start')).toBe(true);
    expect(heroOf(made)).toBe('1000 km');
    expect(table(made)[0]).toEqual(['Away', 'To']);
    expect(footOf(made.bridge)).toEqual([WORDS.back]);
    await taps(made, TAP, TAP);
    expect(made.server.posts).toEqual([]);
  });

  it('at the limit says which limit and when to ask again, and offers Retry', async () => {
    const made = await routed({ edit });
    made.server.route = { v: 1, linked: true, ok: false, reason: 'busy', again: 840, limit: 'hour' };
    await made.openStop('Suizenji Garden');
    await taps(made, TAP, TAP);
    expect(heroOf(made)).toBe('Busy');
    const [labels, values] = table(made);
    expect(labels).toEqual(['Limit', 'Again', 'To']);
    // 11:00 on the phone and 840 seconds to wait.
    expect(values).toEqual(['30 an hour', '11:14', 'Harbour St']);
    // Until that time nothing is asked: no Retry, and a tap sends nothing, here or on another way.
    expect(footOf(made.bridge)).toEqual([WORDS.back]);
    made.clock.ms += 60000;
    await taps(made, TAP, DOUBLE_TAP, SWIPE_DOWN, TAP);
    expect(heroOf(made)).toBe('Busy');
    expect(made.server.posts).toHaveLength(1);
    // After it, the tap asks again.
    made.clock.ms += 840000;
    made.server.route = FOUND;
    await taps(made, TAP);
    expect(heroOf(made)).toBe('2.0 km');
    expect(made.server.posts).toHaveLength(2);
  });
});

describe('a start that no one finds, of a stop that has a place', () => {
  const edit = onStop('Suizenji Garden', { transport_mode: 'bus', transport_options: [BUS, TRAM, TAXI] });
  // The Options of the garden, the focus on the bus; the tram is one row down.
  async function lost(given = {}) {
    const made = await routed({ edit, ...given });
    made.server.route = UNFOUND;
    await made.openStop('Suizenji Garden');
    await taps(made, TAP, SWIPE_DOWN, TAP);
    return made;
  }

  it('sends nothing for another way when it is tapped again: the find of that tap has no Start page to look for', async () => {
    const made = await lost();
    expect([headOf(made.bridge), made.server.posts.length]).toEqual(['Transit   Suizenji Garden', 1]);
    // The bus is looked for while the function is down, and may be looked for again after 15 seconds.
    made.server.route = 'down';
    await taps(made, DOUBLE_TAP, SWIPE_UP, TAP);
    expect([headOf(made.bridge), heroOf(made), made.server.posts.length]).toEqual(['Start   Suizenji Garden', 'Failed', 2]);
    made.clock.ms += 20000;
    // Back, and the tram again: its journey stands in the same draw, and the bus is not asked for behind it.
    await taps(made, DOUBLE_TAP, SWIPE_DOWN, TAP);
    expect(headOf(made.bridge)).toBe('Transit   Suizenji Garden');
    expect(bodies(made).map((body) => body.find.name)).toEqual(['Old Market', 'Mill Lane']);
    expect(made.server.posts).toHaveLength(2);
  });

  it('asks for the journey on the tap of that page alone: one body of version 3 to the stop itself, and no draw sends any', async () => {
    const made = await lost();
    // The find sent the name and the place of the plan, no position; the draws that follow send nothing.
    expect(bodies(made)).toEqual([{ v: 2, t: expect.any(String), find: { name: 'Old Market', mode: 'tram' }, near: { lat: PLACES.b3.latitude, lng: PLACES.b3.longitude } }]);
    made.clock.ms += 60000;
    await made.app.tick();
    await made.flush();
    await taps(made, SWIPE_DOWN, SWIPE_UP);
    expect([headOf(made.bridge), heroOf(made), made.server.posts.length]).toEqual(['Transit   Suizenji Garden', 'Ready', 1]);
    expect(footOf(made.bridge)).toEqual([WORDS.tapAsk, WORDS.back, WORDS.sendsPosition]);
    made.server.route = answerOf(TAMPINES);
    await taps(made, TAP);
    expect(bodies(made).slice(1)).toEqual([{ v: 3, t: expect.any(String), from: { lat: 32.79912, lng: 130.70346 }, to: GARDEN, mode: 'transit' }]);
    expect(headOf(made.bridge)).toBe('Journey   Suizenji Garden');
  });

  it('keeps the way it was opened from: the plan under No route is that way, not the first of the list', async () => {
    const made = await lost();
    made.server.route = { v: 1, linked: true, ok: false, reason: 'none' };
    await taps(made, TAP);
    expect(heroOf(made)).toBe('No route');
    expect(table(made)).toEqual([['Plan', 'From', 'To', 'Retry'], ['Tram 4   9 min', 'Old Market', 'Harbour St', 'After 15 s']]);
  });

  it('goes back to the Options of the stop, not to a Start page', async () => {
    const made = await lost();
    expect([screenOf(made.bridge), headOf(made.bridge)]).toEqual(['transit', 'Transit   Suizenji Garden']);
    await taps(made, DOUBLE_TAP);
    expect([screenOf(made.bridge), headOf(made.bridge)]).toEqual(['options', 'Options 3   Suizenji Garden']);
    expect(rowsOf(made.bridge)).toEqual(['Transit  From here', 'Bus  96 from Mill Lane  12 min', 'Tram  4 from Old Market  9 min', 'Taxi  from Elm Park Station  8 min']);
    expect(made.server.posts).toHaveLength(1);
  });

  it('of a stop with no place stays Not found: there is no journey to stand in its place', async () => {
    // The 0,0 of a stop whose place was never set.
    const made = await lost({ edit: both(edit, onStop('Suizenji Garden', { latitude: 0, longitude: 0 })) });
    expect([headOf(made.bridge), heroOf(made), made.server.posts.length]).toEqual(['Start   Suizenji Garden', 'Not found', 1]);
    expect(made.bridge.words().what).toContain('Old Market');
    expect(footOf(made.bridge)).not.toContain(WORDS.tapTransit);
  });

  it('with Directions or Location off the Start page of the way stays, and nothing is asked', async () => {
    for (const switches of [{ location: true, directions: false }, { location: false, directions: true }, { location: false, directions: false }]) {
      const made = await located({ ...switches, at: LATE_MORNING, edit });
      made.server.route = UNFOUND;
      await made.openStop('Suizenji Garden');
      await taps(made, TAP, SWIPE_DOWN, TAP);
      expect([headOf(made.bridge), made.server.posts]).toEqual(['Start   Suizenji Garden', []]);
      expect(made.bridge.words().what).toContain('Old Market');
    }
  });

  it('gives way to the Options when a switch goes off while its journey is up, and the way opens its Start page again', async () => {
    const made = await lost();
    await made.app.setSetting('directions', false);
    await made.flush();
    expect(headOf(made.bridge)).toBe('Options 3   Suizenji Garden');
    await taps(made, TAP);
    expect([headOf(made.bridge), made.server.posts.length]).toEqual(['Start   Suizenji Garden', 1]);
  });
});

describe('a route at the limit', () => {
  it('says which limit and when to ask again under Busy', async () => {
    const made = await routed({});
    made.server.route = { v: 1, linked: true, ok: false, reason: 'busy', again: 7200, limit: 'day' };
    await made.openStop('Ramen lunch');
    await taps(made, TAP, TAP);
    expect(heroOf(made)).toBe('Busy');
    const [labels, values] = table(made);
    expect([labels.slice(0, 2), values.slice(0, 2)]).toEqual([['Limit', 'Again'], ['60 a day', '13:00']]);
  });
});
