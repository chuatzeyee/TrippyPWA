// The planned ways to a stop in the running plugin, under the fake bridge: the list needs no
// switch and sends nothing, and the one request for a boarding point carries its name, never the
// position of the stop. An invented stop and invented ways.
import { describe, it, expect } from 'vitest';
import { TAP, DOUBLE_TAP, SWIPE_DOWN } from './test-kit.js';
import { screenOf, footOf, headOf, rowsOf } from './test-feed.js';
import { located } from './test-located.js';
import { routed, WALK, named } from './test-routed.js';
import { WORDS } from './words.js';

const WAYS = [
  { mode: 'walk', label: 'Walk 450 m', duration: '6 min', cost: 'Free' },
  { mode: 'bus', label: 'Bus 96 from Mill Lane to Harbour St', duration: '12 min', cost: '$3' },
];
const edit = (trip) => ({ ...trip, itinerary_days: trip.itinerary_days.map((day) => ({ ...day, activities: day.activities.map((stop) => (stop.title === 'Ramen lunch' ? { ...stop, transport_mode: 'walk', transport_options: WAYS } : stop)) })) });

describe('the ways to a stop', () => {
  it('with Location off: the list and the facts of a way show, with where to switch on, and nothing is asked or sent', async () => {
    const made = await located({ location: false, edit });
    await made.openStop('Ramen lunch');
    expect(footOf(made.bridge)).toContain(WORDS.tapOptions);
    await made.press(TAP);
    expect(headOf(made.bridge)).toBe('Options 2   Ramen lunch');
    expect(rowsOf(made.bridge)).toEqual(['Walk  450 m  6 min', 'Bus  96 from Mill Lane  12 min']);
    expect(footOf(made.bridge)).toContain(WORDS.tapOpen);
    await made.press(SWIPE_DOWN);
    await made.press(TAP);
    expect(screenOf(made.bridge)).toBe('option');
    expect(made.bridge.words().values).toBe(['Mill Lane', 'Harbour St', WORDS.locationOff, WORDS.switchLocation].join('\n'));
    await made.press(TAP);
    await made.press(DOUBLE_TAP);
    expect(headOf(made.bridge)).toBe('Options 2   Ramen lunch');
    expect([made.server.posts, made.asks(), named(made.bridge, 'watch')]).toEqual([[], [], []]);
  });

  it('with both switches on: a pick opens Ready and sends nothing; Ask sends the position and the name of the boarding point', async () => {
    const made = await routed({ edit });
    made.server.route = { ...WALK, to: { lat: WALK.route.line[2][0], lng: WALK.route.line[2][1], name: 'Mill Lane North' } };
    await made.openStop('Ramen lunch');
    await made.press(TAP);
    await made.press(SWIPE_DOWN);
    expect(footOf(made.bridge)).toContain(WORDS.tapRoute);
    await made.press(TAP);
    await made.flush();
    expect(made.bridge.words().what).toContain('Mill Lane');
    expect(made.bridge.words().values).toContain('Position and stop name');
    expect(made.server.posts).toEqual([]);
    await made.press(TAP);
    await made.flush();
    expect(made.server.posts).toHaveLength(1);
    const body = JSON.parse(made.server.posts[0].body);
    expect(Object.keys(body).sort()).toEqual(['board', 'from', 't', 'v']);
    expect(body.board).toEqual({ name: 'Mill Lane', mode: 'bus' });
    // The route is headed by the name that was found.
    expect(headOf(made.bridge)).toBe('Route   Mill Lane North');
  });

  it('a boarding point no one finds reads Not found over the facts of the way', async () => {
    const made = await routed({ edit });
    made.server.route = { v: 1, linked: true, ok: false, reason: 'unfound' };
    await made.openStop('Ramen lunch');
    for (const event of [TAP, SWIPE_DOWN, TAP, TAP]) { await made.press(event); await made.flush(); }
    expect(made.painter.opsOf(made.bridge.pictures.get('hero')).find((op) => op.op === 'text').text).toBe('Not found');
    expect(made.bridge.words().what).toContain('Bus   96   12 min   $3');
  });
});
