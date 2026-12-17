// The glasses follow the plan: a ride option shows its facts and asks for no route, and a stop
// with no planned way that is a ride or too far for a walk offers no route. Invented stops.
import { describe, it, expect } from 'vitest';
import { TAP } from './test-kit.js';
import { screenOf, footOf } from './test-feed.js';
import { routed } from './test-routed.js';
import { WORDS } from './words.js';
import { dayRows, HUD_WORDS as H } from '../../js/lib/hud-rows.js';

const onStop = (change) => (trip) => ({ ...trip, itinerary_days: trip.itinerary_days.map((day) => ({ ...day, activities: day.activities.map((stop) => (stop.title === 'Ramen lunch' ? { ...stop, ...change } : stop)) })) });

describe('the plan on the glasses', () => {
  it('a ride option with no named pick-up opens as facts, and a tap sends nothing', async () => {
    const made = await routed({ edit: onStop({ transport_mode: 'taxi', transport_options: [{ mode: 'taxi', label: 'Taxi to Harbour St', duration: '9 min', cost: '$12-15' }] }) });
    await made.openStop('Ramen lunch');
    // With Directions and Location on the one way is listed under From here, in focus: a second tap opens it.
    expect(footOf(made.bridge)).toContain(WORDS.tapOptions);
    await made.press(TAP);
    await made.flush();
    expect(screenOf(made.bridge)).toBe('options');
    await made.press(TAP);
    expect(screenOf(made.bridge)).toBe('option');
    const words = made.bridge.words();
    expect(words.values.trim()).toBe('Harbour St');
    await made.press(TAP);
    await made.flush();
    expect(made.server.posts).toEqual([]);
  });

  it('a stop that is itself a journey, with no plan, is not routable and says so', async () => {
    const made = await routed({ edit: onStop({ category: 'transport', title: 'Taxi to the ramen street', transport_options: [], getting_there: '' }) });
    await made.openStop('Taxi to the ramen street');
    expect(footOf(made.bridge)).not.toContain(WORDS.tapRoute);
    expect(JSON.stringify(made.bridge.words())).toContain(H.notPlanned);
    await made.press(TAP);
    await made.flush();
    expect(screenOf(made.bridge)).not.toBe('route');
    expect(made.server.posts).toEqual([]);
  });

  it('a stop far from the one before it is not walkable; a near one is', () => {
    const stop = (id, sort_order, latitude) => ({ id, sort_order, start_time: `1${sort_order}:00`, title: `Stop ${id}`, category: 'sightseeing', latitude, longitude: 20 });
    const rows = dayRows({ trip: { extras: {} }, day: { activities: [stop('a', 0, 10), stop('b', 1, 10.01), stop('c', 2, 10.3)] }, date: '2027-05-01', deviceToday: '2027-04-01', nowMinutes: null, refs: false });
    expect(rows.map((row) => row.walkable)).toEqual([true, true, false]);
    expect(rows[2].detail.at(-1)).toEqual({ key: 'transport', label: H.transport, value: H.notPlanned });
    expect(rows[1].detail.some((pair) => pair.key === 'transport')).toBe(false);
  });
});
