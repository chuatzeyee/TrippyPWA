// The phone page in front or out of sight, in the running plugin (1.1.9): a reading the moment the
// page is in front, the Phone fact of a page that has none, the page that judges again without
// sending, the Start page from the last good reading, and the two experiments of Diagnostics.
// Invented stops, an invented reading.
import { describe, it, expect } from 'vitest';
import { TAP, SWIPE_UP } from './test-kit.js';
import { screenOf, footOf, heroOf, headOf } from './test-feed.js';
import { routed, askRoute, openRoute, named, STREAM, CLOSED, ENTER, WALK } from './test-routed.js';
import { located, READING, SECRETS } from './test-located.js';
import { fakeSight } from './test-sight.js';
import { createSight, KEPT_STREAM } from './app-sight.js';
import { QUICK_GAP_MS } from './position.js';
import { WORDS } from './words.js';
import { ROUTE_WORDS as R } from '../../js/lib/hud-route.js';

const onStop = (title, change) => (trip) => ({ ...trip, itinerary_days: trip.itinerary_days.map((day) => ({ ...day, activities: day.activities.map((stop) => (stop.title === title ? { ...stop, ...change } : stop)) })) });
const both = (...edits) => (trip) => edits.reduce((made, edit) => edit(made), trip);
const BUS = { mode: 'bus', label: 'Bus 96 from Mill Lane to Harbour St', duration: '12 min', cost: '$3' };
// The garden is reached by a bus, and the stop before it is a flight: the plan gives no place to look round, nor a stop to start from.
const AFTER_FLIGHT = both(onStop('Suizenji Garden', { transport_mode: 'bus', transport_options: [BUS] }), onStop('Ramen lunch', { category: 'flight', title: 'KX12 to Brook' }));
const FOUND = { v: 1, linked: true, ok: true, to: { lat: 32.8171, lng: 130.7035, name: 'Mill Lane' } };
const PHONE = [[WORDS.phone], [WORDS.openEven]];
const column = (made, name) => (made.bridge.words()[name] ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
const table = (made) => [column(made, 'labels'), column(made, 'values')];
const bodies = (made) => made.server.posts.map((post) => JSON.parse(post.body));
async function taps(made, ...events) { for (const event of events) { await made.press(event); await made.flush(); } }
// A phone whose answer the test changes, and whose page the test turns.
function phone(visible, reading = null) {
  const held = { reading, sight: fakeSight(visible) };
  return { held, given: { sight: held.sight, reading: () => held.reading } };
}
async function turn(made, held, visible, reading = held.reading) {
  held.reading = reading;
  held.sight.turn(visible);
  await made.flush();
}

describe('a reading whenever the phone page is in front', () => {
  it('is asked for at launch on a screen that shows no distance, and not when the page is out of sight or not known', async () => {
    const front = await located({ sight: fakeSight(true) });
    const back = await located({ sight: fakeSight(false) });
    const unknown = await located();
    expect([front.asks().length, back.asks().length, unknown.asks().length]).toEqual([1, 0, 0]);
  });

  it('is asked for the moment the page comes to the front, on any screen, and a null taken out of sight does not delay it', async () => {
    const { held, given } = phone(false);
    const made = await routed(given);
    await made.openStop('Ramen lunch');
    const before = made.asks().length;
    expect(before).toBeGreaterThan(0);   // the Stop page asked out of sight, and got nothing
    await turn(made, held, true, READING);
    expect(made.asks().length).toBe(before + 1);
    expect(JSON.stringify(made.bridge.words())).toMatch(/About \d+ m/);
    // Going out of sight asks nothing.
    await turn(made, held, false);
    expect(made.asks().length).toBe(before + 1);
  });

  it('nothing changes with Location off: no reading, no stream, no fact, whatever the page does', async () => {
    const { held, given } = phone(true, READING);
    const made = await located({ ...given, location: false, stream: true });
    await made.app.setSetting('diagnostics', true);
    await turn(made, held, false);
    await turn(made, held, true);
    await made.openStop('Ramen lunch');
    expect([made.asks(), named(made.bridge, 'watch')]).toEqual([[], []]);
    expect(JSON.stringify(made.bridge.words())).not.toContain(WORDS.openEven);
  });
});

describe('a page with no reading while the phone page is out of sight', () => {
  it('Route: says Phone, Open Even app; in front it judges again by itself, reads Ready and sends nothing until the tap', async () => {
    const { held, given } = phone(false);
    const made = await routed(given);
    await askRoute(made);
    expect([heroOf(made), table(made)]).toEqual([R.noPosition, PHONE]);
    expect(made.server.posts).toEqual([]);
    await turn(made, held, true, READING);
    expect([heroOf(made), footOf(made.bridge).includes(WORDS.tapAsk)]).toEqual([R.ready, true]);
    expect(JSON.stringify(made.bridge.words())).not.toContain(WORDS.openEven);
    expect(made.server.posts).toEqual([]);
    await taps(made, TAP);
    expect(bodies(made)).toHaveLength(1);
    expect(bodies(made)[0].from).toEqual({ lat: 32.79912, lng: 130.70346 });
  });

  it('Route: in front with no reading the page has no such fact, and a page not known to be out of sight neither', async () => {
    for (const given of [phone(true).given, { reading: null }]) {
      const made = await routed(given);
      await askRoute(made);
      expect([heroOf(made), table(made)]).toEqual([R.noPosition, [[], []]]);
    }
  });

  it('Transit: the same fact first, over the wait, and Ready again once a reading came in front', async () => {
    const { held, given } = phone(false);
    const made = await routed({ ...given, edit: AFTER_FLIGHT });
    await made.openStop('Suizenji Garden');
    await taps(made, TAP, SWIPE_UP, TAP, TAP);
    expect([screenOf(made.bridge), heroOf(made)]).toEqual(['transit', R.noPosition]);
    expect(table(made).map((cells) => cells[0])).toEqual([WORDS.phone, WORDS.openEven]);
    await turn(made, held, true, READING);
    expect([heroOf(made), table(made)[0]]).toEqual([R.ready, ['Sends', 'To', 'Times']]);
    expect(made.server.posts).toEqual([]);
  });

  it('Start: the same fact, and in front the page offers Find again without sending', async () => {
    const { held, given } = phone(false);
    const made = await routed({ ...given, edit: AFTER_FLIGHT });
    made.server.route = FOUND;
    await made.openStop('Suizenji Garden');
    await taps(made, TAP, TAP);
    expect([headOf(made.bridge).startsWith('Start'), heroOf(made), footOf(made.bridge)]).toEqual([true, 'Start', [WORDS.tapFind, WORDS.back, WORDS.sendsPosition]]);
    await taps(made, TAP);
    expect([heroOf(made), table(made)]).toEqual([R.noPosition, [[WORDS.phone, 'To'], [WORDS.openEven, 'Harbour St']]]);
    await turn(made, held, true, READING);
    expect([heroOf(made), footOf(made.bridge)]).toEqual(['Start', [WORDS.tapFind, WORDS.back, WORDS.sendsPosition]]);
    expect(made.server.posts).toEqual([]);
    made.clock.ms += 15000;
    await taps(made, TAP);
    expect(bodies(made)).toEqual([{ v: 2, t: expect.any(String), find: { name: 'Mill Lane', mode: 'bus' }, near: { lat: 32.79912, lng: 130.70346 } }]);
  });
});

describe('the Start page with no fresh reading', () => {
  it('looks round the last good reading of the hour, says Sends last position, and measures from it', async () => {
    const { held, given } = phone(true, READING);
    const made = await routed({ ...given, edit: AFTER_FLIGHT });
    made.server.route = FOUND;
    // In a pocket for twenty minutes: the phone gives nothing more.
    await turn(made, held, false, null);
    made.clock.ms += 20 * 60000;
    await made.openStop('Suizenji Garden');
    await taps(made, TAP, TAP);
    expect(footOf(made.bridge)).toEqual([WORDS.tapFind, WORDS.back, WORDS.sendsLast]);
    await taps(made, TAP);
    expect(bodies(made)).toEqual([{ v: 2, t: expect.any(String), find: { name: 'Mill Lane', mode: 'bus' }, near: { lat: 32.79912, lng: 130.70346 } }]);
    // How far off the start lies is measured from that reading, every way is offered by it, and the footer says what a tap on one would send.
    expect(heroOf(made)).toBe('2.0 km');
    expect(footOf(made.bridge)).toEqual([WORDS.swipeMove, WORDS.tapRoute, WORDS.back, WORDS.sendsLast]);
    // Walk from there: the route starts from the last position, and its page says so.
    made.server.route = WALK;
    made.clock.ms += 15000;
    await taps(made, TAP);
    expect(bodies(made).at(-1).from).toEqual({ lat: 32.79912, lng: 130.70346 });
    expect(footOf(made.bridge)).toContain(R.fromLast);
    expect(JSON.stringify(made.bridge.words())).not.toContain(WORDS.openEven);
  });

  it('the footer goes by the rule of the find: a reading held for a minute, or a rough one, says Sends last position, and the distance is from the reading sent', async () => {
    // A good reading a minute old, the phone in a pocket since: the find would go by it as the last one.
    const pocket = phone(true, READING);
    const soon = await routed({ ...pocket.given, edit: AFTER_FLIGHT });
    await turn(soon, pocket.held, false, null);
    soon.clock.ms += 60000;
    await soon.openStop('Suizenji Garden');
    await taps(soon, TAP, TAP);
    expect(footOf(soon.bridge)).toEqual([WORDS.tapFind, WORDS.back, WORDS.sendsLast]);
    // A rough reading taken in front fifty minutes on, a kilometre away: the tap sends the good one of the hour, and the page says so and measures from it.
    const { held, given } = phone(true, READING);
    const made = await routed({ ...given, edit: AFTER_FLIGHT });
    made.server.route = FOUND;
    await turn(made, held, false, null);
    made.clock.ms += 50 * 60000;
    await turn(made, held, true, { latitude: 32.8101, longitude: 130.7101, accuracy: 800 });
    await turn(made, held, false, null);
    made.clock.ms += 60000;
    await made.openStop('Suizenji Garden');
    await taps(made, TAP, TAP);
    expect(footOf(made.bridge)).toEqual([WORDS.tapFind, WORDS.back, WORDS.sendsLast]);
    await taps(made, TAP);
    expect(bodies(made)).toEqual([{ v: 2, t: expect.any(String), find: { name: 'Mill Lane', mode: 'bus' }, near: { lat: 32.79912, lng: 130.70346 } }]);
    expect([heroOf(made), footOf(made.bridge).at(-1)]).toEqual(['2.0 km', WORDS.sendsLast]);
  });

  it('after the hour has no reading to go by: No position, nothing sent', async () => {
    const { held, given } = phone(true, READING);
    const made = await routed({ ...given, edit: AFTER_FLIGHT });
    await turn(made, held, false, null);
    made.clock.ms += 61 * 60000;
    await made.openStop('Suizenji Garden');
    await taps(made, TAP, TAP, TAP);
    expect([heroOf(made), table(made)[0], made.server.posts]).toEqual([R.noPosition, [WORDS.phone, 'To'], []]);
  });
});

describe('the experiments, only while Diagnostics is on', () => {
  it('with Diagnostics off no stream is started outside the Route page, in front or out of sight', async () => {
    const { held, given } = phone(true, READING);
    const made = await routed(given);
    await turn(made, held, false);
    await turn(made, held, true);
    await made.openStop('Ramen lunch');
    expect(named(made.bridge, 'watch')).toEqual([]);
  });

  it('a stream is held from a moment in front, stays out of sight, gives way to the Route page and ends with the glasses page', async () => {
    const { held, given } = phone(false, READING);
    const made = await routed(given);
    await made.app.setSetting('diagnostics', true);
    expect(named(made.bridge, 'watch')).toEqual([]);   // never in front yet
    await turn(made, held, true);
    expect(named(made.bridge, 'watch')).toEqual([['watch', KEPT_STREAM]]);
    expect(KEPT_STREAM).toEqual({ intervalMs: 15000, distanceFilter: 25 });
    await turn(made, held, false);
    expect(named(made.bridge, 'unwatch')).toEqual([]);
    // Its readings feed the plugin like any other.
    made.bridge.stream.listener({ latitude: READING.latitude, longitude: READING.longitude, accuracy: 9 });
    await made.flush();
    await openRoute(made);
    expect(made.bridge.calls.filter(([name]) => name === 'watch' || name === 'unwatch').slice(-2)).toEqual([['unwatch'], ['watch', STREAM]]);
    await made.bridge.emit(CLOSED);
    await made.flush();
    expect(made.bridge.calls.filter(([name]) => name === 'watch' || name === 'unwatch').at(-1)).toEqual(['unwatch']);
    expect(made.bridge.stream.listener).toBeNull();
    // Nothing of a reading reaches what is sent as Diagnostics.
    const sent = JSON.stringify(bodies(made));
    expect(SECRETS.filter((secret) => sent.includes(secret))).toEqual([]);
  });

  it('back at the front on a Route page the Route stream alone is started anew: the held one is not let in for the instant', async () => {
    const { given } = phone(true, READING);
    const made = await routed(given);
    await made.app.setSetting('diagnostics', true);
    await openRoute(made);
    const before = made.bridge.calls.length;
    await made.bridge.emit(ENTER);
    await made.flush();
    expect(made.bridge.calls.slice(before).filter(([name]) => name === 'watch' || name === 'unwatch')).toEqual([['unwatch'], ['watch', STREAM]]);
  });

  it('an opening from the phone page after the glasses page closed holds the stream again', async () => {
    const { given } = phone(true, READING);
    const made = await routed(given);
    await made.app.setSetting('diagnostics', true);
    await made.bridge.emit(CLOSED);
    await made.flush();
    expect(made.bridge.stream.listener).toBeNull();
    await made.app.refresh();
    await made.flush();
    expect(named(made.bridge, 'watch').at(-1)).toEqual(['watch', KEPT_STREAM]);
    expect(made.bridge.stream.listener).not.toBeNull();
  });

  it('switching Diagnostics off ends the held stream', async () => {
    const { given } = phone(true, READING);
    const made = await routed(given);
    await made.app.setSetting('diagnostics', true);
    expect(named(made.bridge, 'watch')).toHaveLength(1);
    await made.app.setSetting('diagnostics', false);
    expect(made.bridge.stream.listener).toBeNull();
  });
});

describe('app-sight.js under fakes', () => {
  function setup({ visible = false, settings = { location: true, diagnostics: true }, running = false } = {}) {
    const made = { visible, settings, closed: false, calls: [], waits: [], notes: [], flying: null, counts: { running, gentle: true, started: true, heard: 4, kept: 3 } };
    const position = {
      hold: (flag, options) => { made.calls.push(['hold', flag, ...(options ? [options] : [])]); },
      pending: () => made.flying ?? Promise.resolve(false),
      streamed: () => made.counts,
    };
    const listeners = [];
    made.turn = (next) => { made.visible = next; listeners.forEach((heard) => heard()); };
    made.answers = [true];
    made.sight = createSight({
      sight: { visible: () => made.visible, listen: (heard) => listeners.push(heard) }, position, settings: () => made.settings, closed: () => made.closed,
      ask: async () => { made.calls.push(['ask']); return made.answers.length > 1 ? made.answers.shift() : made.answers[0]; },
      wait: (ms) => new Promise((resolve) => { made.waits.push({ ms, resolve }); }), redraw: () => made.calls.push(['redraw']), note: (kind, data) => made.notes.push([kind, data]),
    });
    return made;
  }
  const settle = () => new Promise((resolve) => { setTimeout(resolve, 0); });

  it('a request still under way from out of sight is waited for, then the reading is asked for again', async () => {
    const made = setup({ settings: { location: true } });
    made.sight.start();
    let end = null;
    made.flying = new Promise((resolve) => { end = resolve; });
    made.answers = [false, true];
    made.turn(true);
    await settle();
    expect(made.calls.filter(([name]) => name === 'ask')).toHaveLength(1);
    end(true);
    await settle();
    expect(made.calls.filter(([name]) => name === 'ask')).toHaveLength(2);
    expect(made.notes).toEqual([['vis.change', { vis: 'visible' }]]);
    expect(made.calls.filter(([name]) => name === 'redraw')).toHaveLength(1);
    expect(QUICK_GAP_MS).toBe(5000);
  });

  it('the trial: out of sight and with no stream, the stream runs for the time given, is counted and stopped', async () => {
    const made = setup();
    const run = made.sight.trial(30000);
    expect(made.calls).toEqual([['hold', true, KEPT_STREAM]]);
    expect(made.waits.map((wait) => wait.ms)).toEqual([30000]);
    made.waits[0].resolve();
    expect(await run).toEqual({ started: true, heard: 4, kept: 3 });
    expect(made.calls.at(-1)).toEqual(['hold', false]);
  });

  it('a trial whose stream the Route page replaced tells no counts: they would be of that stream', async () => {
    const made = setup();
    const run = made.sight.trial(30000);
    made.counts = { running: true, gentle: false, started: true, heard: 9, kept: 9 };
    made.waits[0].resolve();
    expect(await run).toEqual({ replaced: true });
    expect(made.calls.at(-1)).toEqual(['hold', false]);
  });

  it('the trial is not made in front, beside a stream that runs, with Diagnostics or Location off, or once the glasses page closed', () => {
    for (const given of [{ visible: true }, { running: true }, { settings: { location: true, diagnostics: false } }, { settings: { location: false, diagnostics: true } }]) {
      const made = setup(given);
      expect(made.sight.trial(30000)).toBeNull();
      expect(made.calls).toEqual([]);
    }
    const shut = setup();
    shut.closed = true;
    expect(shut.sight.trial(30000)).toBeNull();
  });

  it('a trial that the page came to the front in is left running: it is the held stream from then on', async () => {
    const made = setup();
    made.sight.start();
    const run = made.sight.trial(30000);
    made.turn(true);
    await settle();
    made.waits[0].resolve();
    await run;
    expect(made.calls.filter(([name, flag]) => name === 'hold' && flag === false)).toEqual([]);
  });
});
