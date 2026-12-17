// The planned ways to a stop in the running plugin, under the fake bridge: the list needs no
// switch and sends nothing; a way that names where it starts opens its Start page, the find goes
// round the place of the plan (no position of the phone), and the tap on a way sends the position.
// An invented stop and invented ways.
import { describe, it, expect } from 'vitest';
import { TAP, DOUBLE_TAP, SWIPE_DOWN } from './test-kit.js';
import { footOf, headOf, rowsOf, heroOf } from './test-feed.js';
import { located, SECRETS } from './test-located.js';
import { routed, WALK, named } from './test-routed.js';
import { WORDS, ICON } from './words.js';
import { PLACES } from '../../js/lib/hud-test-kit.js';

const WAYS = [
  { mode: 'walk', label: 'Walk 450 m', duration: '6 min', cost: 'Free' },
  { mode: 'bus', label: 'Bus 96 from Mill Lane to Harbour St', duration: '12 min', cost: '$3' },
];
const edit = (trip) => ({ ...trip, itinerary_days: trip.itinerary_days.map((day) => ({ ...day, activities: day.activities.map((stop) => (stop.title === 'Suizenji Garden' ? { ...stop, transport_mode: 'walk', transport_options: WAYS } : stop)) })) });
// The start as the function would find it: 2 km north of the reading of the tests.
const FOUND = { v: 1, linked: true, ok: true, to: { lat: 32.8171, lng: 130.7035, name: 'Mill Lane North' } };
const linesOf = (made, name) => made.bridge.words()[name].split('\n').map((line) => line.trim()).filter(Boolean);

describe('the ways to a stop and where they start', () => {
  it('with Location off: the list and the Start page show the name and the facts, and nothing is asked or sent', async () => {
    const made = await located({ location: false, edit });
    await made.openStop('Suizenji Garden');
    expect(footOf(made.bridge)).toContain(WORDS.tapOptions);
    await made.press(TAP);
    expect(headOf(made.bridge)).toBe('Options 2   Suizenji Garden');
    expect(rowsOf(made.bridge)).toEqual(['Walk  450 m  6 min', 'Bus  96 from Mill Lane  12 min']);
    await made.press(SWIPE_DOWN);
    expect(footOf(made.bridge)).toContain(WORDS.tapStart);
    await made.press(TAP);
    await made.flush();
    expect(headOf(made.bridge)).toBe('Start   Suizenji Garden');
    expect(made.bridge.words().what).toContain('Mill Lane');
    expect(made.bridge.words().values).toBe(['Harbour St', WORDS.locationOff, WORDS.switchLocation, ' '].join('\n'));
    await made.press(TAP);
    await made.press(DOUBLE_TAP);
    expect(headOf(made.bridge)).toBe('Options 2   Suizenji Garden');
    expect([made.server.posts, made.asks(), named(made.bridge, 'watch')]).toEqual([[], [], []]);
  });

  it('with both switches on: the pick finds the start round the stop before, the ways are listed, and Drive sends the position', async () => {
    const made = await routed({ edit });
    made.server.route = FOUND;
    await made.openStop('Suizenji Garden');
    for (const event of [TAP, SWIPE_DOWN, TAP]) { await made.press(event); await made.flush(); }
    // The find: the name, the mode and the place of the stop before in the plan. No reading of the phone.
    expect(made.server.posts).toHaveLength(1);
    const find = JSON.parse(made.server.posts[0].body);
    expect(find).toEqual({ v: 2, t: find.t, find: { name: 'Mill Lane', mode: 'bus' }, near: { lat: PLACES.b3.latitude, lng: PLACES.b3.longitude } });
    for (const secret of SECRETS) expect(made.server.posts[0].body).not.toContain(secret);
    expect(headOf(made.bridge)).toBe('Start   Suizenji Garden');
    expect(heroOf(made)).toBe('2.0 km');
    expect(made.bridge.words().what).toContain('Mill Lane North');
    expect([...linesOf(made, 'focus'), ...linesOf(made, 'ways')]).toEqual([`${ICON.focus} Walk`, 'Transit', 'Drive']);
    expect(footOf(made.bridge)).toEqual([WORDS.swipeMove, WORDS.tapRoute, WORDS.back, WORDS.sendsPosition]);
    // Transit: the journey to the stop itself, which opens saying what it would send; nothing is sent.
    await made.press(SWIPE_DOWN);
    await made.press(TAP);
    expect(headOf(made.bridge)).toBe('Transit   Suizenji Garden');
    expect(heroOf(made)).toBe('Ready');
    expect(made.bridge.words().values).toContain('Trippy, then Google or Transitous');
    expect(made.server.posts).toHaveLength(1);
    await made.press(DOUBLE_TAP);
    // Drive: the tap asks at once, a body of version 2 with the reading and the start.
    made.server.route = WALK;
    await made.press(SWIPE_DOWN);
    await made.press(TAP);
    await made.flush();
    expect(made.server.posts).toHaveLength(2);
    const drive = JSON.parse(made.server.posts[1].body);
    expect([drive.v, drive.mode, drive.to, Object.keys(drive).sort()]).toEqual([2, 'drive', { lat: FOUND.to.lat, lng: FOUND.to.lng }, ['from', 'mode', 't', 'to', 'v']]);
    expect(headOf(made.bridge)).toBe('Route   Drive   Mill Lane North');
  });

  it('a function that does not know the find reads Failed with a retry, and a start no one finds Not found, over the facts of the way', async () => {
    const made = await routed({ edit });
    made.server.route = 'down';
    await made.openStop('Suizenji Garden');
    for (const event of [TAP, SWIPE_DOWN, TAP]) { await made.press(event); await made.flush(); }
    expect(heroOf(made)).toBe('Failed');
    expect(made.bridge.words().what).toContain('Bus   96   12 min   $3');
    // Within 15 seconds of the find the page says so, and a tap sends nothing.
    expect(footOf(made.bridge)).toEqual([WORDS.back]);
    expect(made.bridge.words().values).toContain('After 15 s');
    await made.press(TAP);
    await made.flush();
    expect(made.server.posts).toHaveLength(1);
    made.server.route = { v: 1, linked: true, ok: false, reason: 'unfound' };
    made.clock.ms += 15000;
    await made.press(TAP);
    await made.flush();
    expect(made.server.posts).toHaveLength(2);
    expect(heroOf(made)).toBe('Not found');
    expect(footOf(made.bridge)).toEqual([WORDS.back]);
    // Not found round the place of the plan: once the pause is over the tap looks round the wearer, and the footer says what that sends.
    made.clock.ms += 15000;
    await made.press(TAP);
    await made.flush();
    const sent = made.server.posts.map((post) => JSON.parse(post.body).near);
    expect(sent).toHaveLength(3);
    expect(sent[2]).not.toEqual(sent[1]);
    made.clock.ms += 60000;
    await made.app.tick();
    expect(footOf(made.bridge)).toEqual([WORDS.tapRetry, WORDS.back, WORDS.sendsPosition]);
  });
});
