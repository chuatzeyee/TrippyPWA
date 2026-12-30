// The rides of a theme park stop in the running plugin, under the fake bridge: how the page is
// reached, what is sent and when, each state, the list and its cursor, the walk to a ride, the
// steps back, and how long the rides are held. An invented park with invented rides.
import { describe, it, expect } from 'vitest';
import { TAP, DOUBLE_TAP, SWIPE_DOWN, SWIPE_UP, TOKEN } from './test-kit.js';
import { screenOf, footOf, headOf, rowsOf, heroOf, focusOf } from './test-feed.js';
import { routed, CLOSED, named, STREAM } from './test-routed.js';
import { located, LATE_MORNING, SECRETS } from './test-located.js';
import { WORDS } from './words.js';
import { PLACES } from '../../js/lib/hud-test-kit.js';
import { parkTrip, withPark, openRides, taps, NEAR, PARK, PARK_TITLE, PARK_VENUE, RIDES, parkAnswer, refusal, manyRides, routePosts, awayOf } from './test-park.js';

const BUS = { mode: 'bus', label: 'Bus 96 from Mill Lane to Harbour St', duration: '12 min', cost: '$3' };
const TAXI = { mode: 'taxi', label: 'Taxi from Elm Park Station to the park', duration: '8 min', cost: '$12' };
const LIST = ['Comet Coaster  5 min', 'River Rapids  15 min', 'Sky Wheel  40 min', 'Ghost Manor', 'Tea Cups  Down', 'Log Flume  Closed'];
const withAway = (rides = RIDES) => rides.map((ride, i) => [LIST[i], awayOf(ride)].join('  '));
const table = (made) => { const words = made.bridge.words(); return [words.labels ?? '', words.values ?? ''].map((column) => column.split('\n').map((line) => line.trim()).filter(Boolean)); };
const walkTo = (to) => ({ v: 1, linked: true, ok: true, route: { metres: 420, seconds: 330, line: [[NEAR.latitude, NEAR.longitude], [to.lat, NEAR.longitude], [to.lat, to.lng]], steps: [{ kind: 'start', at: 0, metres: 200, name: 'Lantern Walk' }, { kind: 'right', at: 1, metres: 220, name: 'Carousel Way' }, { kind: 'arrive', at: 2, metres: 0, name: '' }] } });
const park = (given = {}) => routed({ edit: parkTrip(), reading: NEAR, ...given }).then((made) => withPark(made));
const plain = (given = {}) => located({ location: false, at: LATE_MORNING, edit: parkTrip(), reading: NEAR, ...given }).then((made) => withPark(made));

describe('reaching the Rides page', () => {
  it('a stop at a theme park lists Rides first in its Options, over what its tap did before, the focus on that', async () => {
    const made = await park();
    await made.openStop(PARK_TITLE);
    expect(footOf(made.bridge)).toContain(WORDS.tapOptions);
    await taps(made, TAP);
    expect([screenOf(made.bridge), headOf(made.bridge)]).toEqual(['options', `Options 0   ${PARK_TITLE}`]);
    expect([rowsOf(made.bridge), focusOf(made.bridge)]).toEqual([['Rides  Queue times', 'Transit  From here', 'Walk  From here'], 2]);
    // Tap, tap is still the Route page of the stop, which sends nothing until its own tap.
    await taps(made, TAP);
    expect([headOf(made.bridge).startsWith('Route'), heroOf(made), footOf(made.bridge)]).toEqual([true, 'Ready', [WORDS.tapAsk, WORDS.back]]);
    await taps(made, DOUBLE_TAP);
    expect(screenOf(made.bridge)).toBe('options');
    expect([made.server.parks, made.server.posts]).toEqual([[], []]);
  });

  it('with planned ways the list is as it was under the row Rides, and still opens on the recommended way', async () => {
    const made = withPark(await routed({ edit: parkTrip({ transport_mode: 'bus', transport_options: [BUS, TAXI] }), reading: NEAR }));
    await made.openStop(PARK_TITLE);
    await taps(made, TAP);
    expect(headOf(made.bridge)).toBe(`Options 2   ${PARK_TITLE}`);
    expect([rowsOf(made.bridge), focusOf(made.bridge)]).toEqual([['Rides  Queue times', 'Transit  From here', 'Bus  96 from Mill Lane  12 min', 'Taxi  from Elm Park Station  8 min'], 2]);
    expect(footOf(made.bridge)).toContain(WORDS.tapStart);
    await taps(made, SWIPE_UP, SWIPE_UP);
    expect(footOf(made.bridge)).toEqual([WORDS.swipeMove, WORDS.tapRides, WORDS.back]);
    expect(made.server.parks).toEqual([]);
  });

  it('no other stop has the row, and its tap does what it did', async () => {
    const made = await park();
    await made.openStop('Ramen lunch');
    expect(footOf(made.bridge)).toContain(WORDS.tapRoute);
    await taps(made, TAP);
    expect([screenOf(made.bridge), headOf(made.bridge).startsWith('Route')]).toEqual(['detail', true]);
    const planned = withPark(await routed({ edit: (trip) => parkTrip()({ ...trip, itinerary_days: trip.itinerary_days.map((day) => ({ ...day, activities: day.activities.map((stop) => (stop.title === 'Ramen lunch' ? { ...stop, transport_mode: 'bus', transport_options: [BUS, TAXI] } : stop)) })) }), reading: NEAR }));
    await planned.openStop('Ramen lunch');
    await taps(planned, TAP);
    expect(rowsOf(planned.bridge).some((row) => row.startsWith('Rides'))).toBe(false);
    expect(planned.server.parks).toEqual([]);
  });

  it('with Location and Directions off the list is the one row Rides, and the rides come all the same', async () => {
    const made = await plain();
    await made.openStop(PARK_TITLE);
    expect(footOf(made.bridge)).toContain(WORDS.tapOptions);
    await taps(made, TAP);
    expect([rowsOf(made.bridge), footOf(made.bridge)]).toEqual([['Rides  Queue times'], [WORDS.swipeMove, WORDS.tapRides, WORDS.back]]);
    await taps(made, TAP);
    expect([screenOf(made.bridge), rowsOf(made.bridge)]).toEqual(['rides', LIST]);
    expect(made.asks()).toEqual([]);
  });
});

describe('what is sent, and when', () => {
  it('opening the page asks once: the link and the stop as the plan has it, and nothing of the phone', async () => {
    const made = await park();
    await made.openStop(PARK_TITLE);
    await taps(made, TAP, SWIPE_UP, SWIPE_UP);
    expect(made.server.parks).toEqual([]);
    await taps(made, TAP);
    expect(made.server.parks).toHaveLength(1);
    const [{ url, body, init }] = made.server.parks;
    expect(body).toEqual({ v: 1, t: TOKEN, stop: { title: PARK_TITLE, venue: PARK_VENUE, lat: PARK.lat, lng: PARK.lng } });
    expect([url.endsWith('/functions/v1/trip-park'), init.headers]).toEqual([true, undefined]);
    // The phone holds a reading (the list shows distances from it): no figure of it is in the request.
    expect(rowsOf(made.bridge)).toEqual(withAway());
    for (const secret of [String(NEAR.latitude), String(NEAR.longitude), '32.7886', '130.7315', 'accuracy', 'from']) expect([secret, init.body.includes(secret)]).toEqual([secret, false]);
    // Nothing of the rides reaches the storage, the status or the phone page.
    const kept = JSON.stringify([[...made.bridge.items], made.backup.writes, made.seen.at(-1)]);
    for (const secret of ['Comet', 'River Rapids', 'Queue', ...SECRETS]) expect([secret, kept.includes(secret)]).toEqual([secret, false]);
    expect(made.server.posts).toEqual([]);
  });

  it('says Asking with what the request holds while the answer is on its way', async () => {
    const made = await park();
    let release;
    made.server.park = () => new Promise((resolve) => { release = () => resolve(parkAnswer()); });
    await openRides(made);
    expect([screenOf(made.bridge), headOf(made.bridge), heroOf(made)]).toEqual(['rides', `Rides   ${PARK_TITLE}`, 'Asking']);
    expect(table(made)).toEqual([['Sends', 'To', 'Times'], ['Stop name and place', 'Trippy', 'ThemeParks.wiki']]);
    expect(footOf(made.bridge)).toEqual([WORDS.back]);
    await taps(made, TAP, SWIPE_DOWN);
    expect(made.server.parks).toHaveLength(1);
    release();
    await made.flush();
    expect([headOf(made.bridge), rowsOf(made.bridge)]).toEqual([`Rides 6   Open   ${PARK_TITLE}`, withAway()]);
  });

  it('asks again on the tick once the list is a minute old, while the page is up, and keeps the cursor on its ride', async () => {
    const made = await park();
    await openRides(made);
    await taps(made, SWIPE_DOWN);
    expect([focusOf(made.bridge), made.server.parks.length]).toEqual([1, 1]);
    for (let i = 0; i < 3; i += 1) { made.clock.ms += 15000; await made.app.tick(); await made.flush(); }
    expect(made.server.parks).toHaveLength(1);
    // The next answer has another order: River Rapids, where the cursor stands, is now the shortest queue.
    made.server.park = parkAnswer([{ ...RIDES[1], wait: 0 }, RIDES[0], ...RIDES.slice(2)]);
    made.clock.ms += 15000;
    await made.app.tick();
    await made.flush();
    expect(made.server.parks).toHaveLength(2);
    expect([rowsOf(made.bridge)[0].startsWith('River Rapids  0 min'), focusOf(made.bridge)]).toEqual([true, 0]);
    // A swipe goes on from where the cursor now stands.
    await taps(made, SWIPE_DOWN);
    expect([focusOf(made.bridge), rowsOf(made.bridge)[1].startsWith('Comet Coaster')]).toEqual([1, true]);
    // Left: no tick asks. Opened again when old: it asks.
    await taps(made, DOUBLE_TAP);
    expect(screenOf(made.bridge)).toBe('detail');
    for (let i = 0; i < 8; i += 1) { made.clock.ms += 15000; await made.app.tick(); await made.flush(); }
    expect(made.server.parks).toHaveLength(2);
    await taps(made, TAP, SWIPE_UP, SWIPE_UP, TAP);
    expect([screenOf(made.bridge), made.server.parks.length]).toEqual(['rides', 3]);
    expect(made.server.posts).toEqual([]);
  });
});

describe('each state and its pause', () => {
  const STATES = [[refusal('none'), 'No rides', []], ['offline', 'Offline', []], ['down', 'Failed', ['Service', 'No answer']], [{ nonsense: true }, 'Failed', ['Service', 'No answer']], [refusal('service'), 'Failed', ['Service', 'No answer']], [refusal('setup'), 'Not set up', []]];

  it('says the state, waits 15 seconds before a tap asks again, and then asks on the tap alone', async () => {
    for (const [answer, word, row] of STATES) {
      const made = await park();
      made.server.park = answer;
      await openRides(made);
      expect([word, screenOf(made.bridge), heroOf(made)]).toEqual([word, 'rides', word]);
      // In the pause: no Retry in the footer, the page says how long, and a tap asks nothing.
      expect(footOf(made.bridge)).toEqual([WORDS.back]);
      expect(table(made)).toEqual([[...row.slice(0, 1), 'Retry'], [...row.slice(1), 'After 15 s']]);
      await taps(made, TAP, TAP);
      expect(made.server.parks).toHaveLength(1);
      // After it, the tick brings the hint back and asks nothing by itself; the tap asks.
      made.clock.ms += 15000;
      await made.app.tick();
      await made.flush();
      expect([footOf(made.bridge), made.server.parks.length]).toEqual([[WORDS.tapRetry, WORDS.back], 1]);
      made.server.park = parkAnswer();
      await taps(made, TAP);
      expect([made.server.parks.length, screenOf(made.bridge), rowsOf(made.bridge).length]).toEqual([2, 'rides', 6]);
    }
  });

  it('a page left and opened again within the pause shows the same failure and asks nothing', async () => {
    const made = await park();
    made.server.park = 'offline';
    await openRides(made);
    await taps(made, DOUBLE_TAP, TAP, SWIPE_UP, SWIPE_UP, TAP);
    expect([heroOf(made), made.server.parks.length]).toEqual(['Offline', 1]);
  });

  it('a link the function no longer knows reads Failed and has the feed read again', async () => {
    const made = await park();
    made.server.park = { v: 1, linked: false };
    const reads = made.server.urls.length;
    await openRides(made);
    expect(heroOf(made)).toBe('Failed');
    expect(made.server.urls.length).toBeGreaterThan(reads);
  });
});

describe('the list and its cursor', () => {
  it('pages by eight as the cursor walks, and stops at the ends', async () => {
    const made = await park();
    made.server.park = parkAnswer(manyRides());
    await openRides(made);
    expect([headOf(made.bridge), rowsOf(made.bridge).length, focusOf(made.bridge), footOf(made.bridge).at(-1)]).toEqual([`Rides 20   Open   ${PARK_TITLE}`, 8, 0, 'Page 1 of 3']);
    expect(rowsOf(made.bridge)[0].startsWith('Ride number 1  5 min')).toBe(true);
    await taps(made, SWIPE_UP);
    expect(focusOf(made.bridge)).toBe(0);
    for (let i = 0; i < 8; i += 1) await taps(made, SWIPE_DOWN);
    expect([rowsOf(made.bridge)[0].startsWith('Ride number 9  45 min'), focusOf(made.bridge), footOf(made.bridge).at(-1)]).toEqual([true, 0, 'Page 2 of 3']);
    for (let i = 0; i < 14; i += 1) await taps(made, SWIPE_DOWN);
    expect([rowsOf(made.bridge).length, focusOf(made.bridge), footOf(made.bridge).at(-1)]).toEqual([4, 3, 'Page 3 of 3']);
    expect(made.server.parks).toHaveLength(1);
  });

  it('has the distance column with Location on and a reading, and none without', async () => {
    const near = await park();
    await openRides(near);
    expect(near.bridge.words().col2.split('\n').slice(0, 6)).toEqual(RIDES.map(awayOf));
    for (const made of [await plain(), await park({ reading: null }), withPark(await located({ location: true, directions: false, at: LATE_MORNING, edit: parkTrip(), reading: null }))]) {
      await made.openStop(PARK_TITLE);
      await taps(made, TAP, SWIPE_UP, SWIPE_UP, TAP);
      expect([rowsOf(made.bridge), made.bridge.words().col2]).toEqual([LIST, undefined]);
    }
    // Location on and Directions off: the distance is there, and a ride opens as facts.
    const half = withPark(await located({ location: true, directions: false, at: LATE_MORNING, edit: parkTrip(), reading: NEAR }));
    await half.openStop(PARK_TITLE);
    await taps(half, TAP, TAP);
    expect([rowsOf(half.bridge), footOf(half.bridge)]).toEqual([withAway(), [WORDS.swipeMove, WORDS.tapOpen, WORDS.back]]);
  });
});

describe('the walk to a ride', () => {
  it('a tap on a ride opens the Route page for that ride and sends nothing; the tap on Ask sends the reading and the place of the ride', async () => {
    const made = await park();
    await openRides(made);
    await taps(made, SWIPE_DOWN, TAP);
    expect([heroOf(made), made.bridge.words().what.split('\n').map((line) => line.trim()).filter(Boolean)]).toEqual(['Ready', ['River Rapids', 'Queue   15 min']]);
    expect(table(made)).toEqual([['Away', 'Sends', 'To', 'Map data'], [made.bridge.words().values.split('\n')[0], 'Position and stop', 'Trippy, then Geoapify', 'OpenStreetMap']]);
    expect(footOf(made.bridge)).toEqual([WORDS.tapAsk, WORDS.back]);
    // The stream of the Route page runs, as for a stop; nothing has been sent.
    expect(named(made.bridge, 'watch').at(-1)).toEqual(['watch', STREAM]);
    await taps(made, SWIPE_DOWN, SWIPE_UP);
    expect([made.server.posts, made.server.parks.length]).toEqual([[], 1]);
    made.server.route = walkTo(RIDES[1]);
    await taps(made, TAP);
    expect(made.server.posts).toHaveLength(1);
    expect(made.server.posts[0].url.endsWith('/functions/v1/trip-route')).toBe(true);
    expect(routePosts(made)[0]).toEqual({ v: 1, t: TOKEN, from: { lat: Math.round(NEAR.latitude * 1e5) / 1e5, lng: Math.round(NEAR.longitude * 1e5) / 1e5 }, to: { lat: RIDES[1].lat, lng: RIDES[1].lng } });
    expect(headOf(made.bridge)).toBe('Route   River Rapids');
    expect(made.server.parks).toHaveLength(1);
  });

  it('is judged on the phone as the walk to a stop is: from a phone beyond 3 km it starts from the stop before, and no position is sent', async () => {
    const far = { latitude: PARK.lat + 0.05, longitude: PARK.lng, accuracy: 9 };
    const made = await park({ reading: far });
    await made.openStop(PARK_TITLE);
    // The stop itself is beyond a walk from here, so its list holds no Walk row: Rides, and From here in focus.
    await taps(made, TAP);
    expect([rowsOf(made.bridge).map((row) => row.split('  ')[0]), focusOf(made.bridge)]).toEqual([['Rides', 'Transit'], 1]);
    await taps(made, SWIPE_UP, TAP, TAP, TAP);
    expect(made.server.posts).toHaveLength(1);
    expect(routePosts(made)[0]).toEqual({ v: 1, t: TOKEN, from: { lat: PLACES.b3.latitude, lng: PLACES.b3.longitude }, to: { lat: RIDES[0].lat, lng: RIDES[0].lng } });
    expect(made.server.posts[0].body).not.toContain(String(far.latitude).slice(0, 7));
    // With no stop before to start from either, nothing is sent and the page says the limit of a stop with no planned way.
    const alone = await park({ reading: far, edit: (trip) => { const made2 = parkTrip()(trip); return { ...made2, itinerary_days: made2.itinerary_days.map((day) => ({ ...day, activities: day.activities.filter((stop) => stop.title === PARK_TITLE || day.id !== 'd2') })) }; } });
    await alone.openStop(PARK_TITLE);
    await taps(alone, TAP, SWIPE_UP, TAP, TAP, TAP);
    expect([heroOf(alone), alone.server.posts, table(alone)[1].at(-1)]).toEqual(['Too far', [], '3 km']);
  });

  it('with a switch off the ride opens as facts that say which switch, and nothing is sent', async () => {
    for (const [given, why] of [[{ location: false }, ['Location off', 'Phone, this app, Location']], [{ location: true, directions: false }, ['Directions off', 'Phone, this app, Directions']]]) {
      const made = withPark(await located({ at: LATE_MORNING, edit: parkTrip(), reading: NEAR, ...given }));
      await made.openStop(PARK_TITLE);
      await taps(made, TAP, TAP, SWIPE_DOWN, SWIPE_DOWN);
      expect(footOf(made.bridge)).toContain(WORDS.tapOpen);
      await taps(made, TAP);
      expect([screenOf(made.bridge), headOf(made.bridge), heroOf(made)]).toEqual(['ride', `Ride   ${PARK_TITLE}`, '40 min']);
      expect(table(made)).toEqual([['Route', 'Switch'], why]);
      expect(footOf(made.bridge)).toEqual([WORDS.back]);
      await taps(made, TAP, SWIPE_DOWN);
      expect([screenOf(made.bridge), made.server.posts]).toEqual(['ride', []]);
      await taps(made, DOUBLE_TAP);
      expect([screenOf(made.bridge), focusOf(made.bridge)]).toEqual(['rides', 2]);
    }
  });

  it('a switch that goes off closes the route of a ride to the list, and the rides stay', async () => {
    const made = await park();
    await openRides(made);
    await taps(made, TAP);
    expect(heroOf(made)).toBe('Ready');
    await made.app.setSetting('directions', false);
    await made.flush();
    expect([screenOf(made.bridge), rowsOf(made.bridge).length, made.server.parks.length]).toEqual(['rides', 6, 1]);
    expect(named(made.bridge, 'unwatch').length).toBeGreaterThan(0);
  });
});

describe('the steps back, and how long the rides are held', () => {
  it('double tap goes from the route of a ride to the list where it was, and from the list to the stop', async () => {
    const made = await park();
    await openRides(made);
    await taps(made, SWIPE_DOWN, SWIPE_DOWN, TAP);
    expect(made.bridge.words().what).toContain('Sky Wheel');
    await taps(made, DOUBLE_TAP);
    expect([screenOf(made.bridge), focusOf(made.bridge), rowsOf(made.bridge)]).toEqual(['rides', 2, withAway()]);
    await taps(made, DOUBLE_TAP);
    expect([screenOf(made.bridge), headOf(made.bridge).startsWith('Stop ')]).toEqual(['detail', true]);
    await taps(made, DOUBLE_TAP);
    expect(screenOf(made.bridge)).toBe('day');
    expect([made.server.parks.length, made.server.posts]).toEqual([1, []]);
  });

  it('the rides are held while the plugin is up: the page opened again within a minute asks nothing', async () => {
    const made = await park();
    await openRides(made);
    await taps(made, DOUBLE_TAP, TAP, SWIPE_UP, SWIPE_UP, TAP);
    expect([rowsOf(made.bridge).length, made.server.parks.length]).toEqual([6, 1]);
  });

  it('closing the glasses page drops them: the page opened after it asks anew', async () => {
    const made = await park();
    await openRides(made);
    await made.bridge.emit(CLOSED);
    await made.flush();
    await made.app.reopen();
    await made.flush();
    if (screenOf(made.bridge) === 'menu') await taps(made, TAP);
    await openRides(made);
    expect([screenOf(made.bridge), made.server.parks.length]).toEqual(['rides', 2]);
  });

  it('Unlink drops them, and an answer that lands after it draws nothing of a ride', async () => {
    const made = await park();
    let release;
    made.server.park = () => new Promise((resolve) => { release = () => resolve(parkAnswer()); });
    await openRides(made);
    expect(heroOf(made)).toBe('Asking');
    await made.app.unlink();
    release();
    await made.flush();
    expect(screenOf(made.bridge)).toBe('fixed');
    expect(JSON.stringify(made.bridge.words())).not.toMatch(/Comet|Rides/);
  });
});
