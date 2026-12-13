// For the plugin tests and the local mock feed: a stand-in for the glasses feed (version 2, or
// version 1 as the function answers before its deploy) over three invented trips, and the plugin
// set up on the fakes of test-kit.js. Nothing here is a real trip or a real link.
import { sampleTrip, tokyo, TOKYO, LIVE_ID, SEOUL_ID, TAIPEI_ID } from '../../js/lib/hud-test-kit.js';
import { autoTripId } from '../../js/lib/hud-trips.js';
import { tripZone } from '../../js/lib/trip-status.js';
import { createApp } from './app.js';
import { fakeBridge, fakeMeasure, fakePainter, fakeTime, ORIGIN, TOKEN, TAP, listTap } from './test-kit.js';
import { KEYS } from './store.js';

const DAY_MS = 86400000;
export const MORNING = tokyo('2027-03-11', '10:00');

/** A trip with every date in it moved by whole days. */
export function shifted(trip, days) {
  const move = (iso) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
  return JSON.parse(JSON.stringify(trip).replace(/\b\d{4}-\d{2}-\d{2}\b/g, move));
}

/** Kyushu (10 to 14 March, live on the 11th), Seoul (20 to 24 March) and Taipei (27 February to 3 March, ended). */
export function threeTrips() {
  return [
    sampleTrip({ id: LIVE_ID }),
    shifted(sampleTrip({ id: SEOUL_ID, title: 'Seoul long weekend', timezone: 'Asia/Seoul' }), 10),
    shifted(sampleTrip({ id: TAIPEI_ID, title: 'Taipei food run', timezone: 'Asia/Taipei' }), -11),
  ];
}

const entryOf = (trip) => ({ id: trip.id, title: trip.title, start_date: trip.start_date, end_date: trip.end_date, timezone: tripZone(trip, TOKYO) });
const json = (body) => ({ status: 200, headers: new Headers({ 'content-type': 'application/json; charset=utf-8' }), json: async () => structuredClone(body) });

/**
 * The body the feed gives for an address.
 * ponytail: every trip handed in is listed (the real function caps the list and drops trips that
 * ended more than 14 days ago); its own tests cover those rules.
 */
export function feedBody(trips, url, nowMs, { version = 2, refs = false } = {}) {
  const asked = new URL(url).searchParams.get('trip') ?? '';
  const list = trips.map(entryOf);
  const auto = autoTripId(list, nowMs, TOKYO);
  const byId = (id) => trips.find((trip) => trip.id === id) ?? null;
  if (version === 1) return { v: 1, linked: true, generatedAt: new Date(nowMs).toISOString(), refs, trip: byId(auto) };
  const picked = byId(asked);
  return { v: 2, linked: true, generatedAt: new Date(nowMs).toISOString(), refs, auto, pick: picked ? 'id' : 'auto', trips: list, trip: picked ?? byId(auto) };
}

/**
 * A feed server over `trips`. Change `server.mode` ('ok', 'offline', 'down', 'unlinked'),
 * `server.version`, `server.refs` or `server.trips` between requests.
 */
export function fakeFeed2({ trips = threeTrips(), now, version = 2 } = {}) {
  const server = { trips, version, refs: false, mode: 'ok', urls: [] };
  server.fetch = async (url) => {
    server.urls.push(url);
    if (server.mode === 'offline') throw new TypeError('Load failed');
    if (server.mode === 'down') return { status: 503, headers: new Headers({ 'content-type': 'text/plain' }), json: async () => { throw new Error('no body'); } };
    if (server.mode === 'unlinked') return json({ v: server.version, linked: false });
    return json(feedBody(server.trips, url, now(), { version: server.version, refs: server.refs }));
  };
  return server;
}

/**
 * The plugin on a fake bridge, a fake feed and a clock that moves only when told.
 * `press` sends one glasses event a second after the one before (a real second tap comes later
 * than the gap that folds two reports of one tap together).
 */
export function setupApp({ stored = {}, at = MORNING, trips, version, mode = 'ok', deviceZone = TOKYO, backup = null, bridgeOptions = {} } = {}) {
  const clock = { ms: at };
  const time = fakeTime(0);
  const bridge = fakeBridge({ stored, time, ...bridgeOptions });
  const server = fakeFeed2({ trips, version, now: () => clock.ms });
  server.mode = mode;
  const painter = fakePainter();
  const seen = [];
  const app = createApp({
    bridge, measure: fakeMeasure, painter, fetchImpl: (...args) => server.fetch.call(server, ...args), origin: ORIGIN, now: () => clock.ms, deviceZone, backup,
    pace: { wait: time.wait, clock: time.clock }, onChange: (status) => seen.push(status),
  });
  const press = async (event) => { clock.ms += 1000; await bridge.emit(event); await app.settled(); };
  return { app, bridge, server, clock, time, painter, seen, press };
}

/** Which screen the fake bridge shows, read from the containers of the page. */
export function screenOf(bridge) {
  const words = bridge.words();
  if (words.card !== undefined) return 'menu';
  if (bridge.page?.listObject) return { Stops: 'stops', Days: 'days', Trips: 'trips' }[['Stops', 'Days', 'Trips'].find((name) => words.head.startsWith(`${name} `))] ?? 'probe';
  if (words.head?.startsWith('Test ')) return 'probe';
  if (words.under !== undefined) return 'fixed';
  if (words.body !== undefined) return 'detail';
  return words.anames !== undefined ? 'day' : 'other';
}

/** The header now on the glasses with its columns three spaces apart: "Home   Thu 11 Mar   Day 2 of 5". */
export const headOf = (bridge) => (bridge.words().head ?? '').split(/ {2,}/).join('   ');
/** The parts of the footer now on the glasses. */
export const footOf = (bridge) => (bridge.words().foot ?? '').split('   ');

const texts = (values) => Object.fromEntries(Object.entries(values).map(([key, value]) => [key, JSON.stringify(value)]));
const LIST = threeTrips().map(entryOf);

/** Storage as a read a moment ago left it: the link, the list of the three trips and the live one in slot a. */
export const linkedStore = (over = {}) => texts({
  [KEYS.link]: { v: 2, link: TOKEN, refused: false },
  [KEYS.list]: { v: 1, syncedAt: MORNING, refs: false, auto: LIVE_ID, trips: LIST },
  [KEYS.a]: { v: 1, id: LIVE_ID, syncedAt: MORNING, refs: false, trip: sampleTrip({ id: LIVE_ID }) },
  ...over,
});

/**
 * The live trip with twelve timed stops on its second day (16 rows with the stays and the luggage):
 * at 10:00 that today is three pages, Home in the middle. Returns what readyApp takes.
 */
export function longToday() {
  const base = sampleTrip({ id: LIVE_ID });
  const stops = Array.from({ length: 12 }, (unused, i) => ({ id: `x${i}`, sort_order: i, start_time: `${String(7 + i).padStart(2, '0')}:00`, time_slot: 'morning', title: `Stop ${i}`, category: 'sightseeing' }));
  const trip = { ...base, itinerary_days: base.itinerary_days.map((day) => (day.id === 'd2' ? { ...day, activities: stops } : day)) };
  return { trips: [trip, ...threeTrips().slice(1)], stored: linkedStore({ [KEYS.a]: { v: 1, id: LIVE_ID, syncedAt: MORNING, refs: false, trip } }) };
}

/** The plugin started on that storage, with nothing on its way. */
export async function readyApp(given = {}) {
  const made = setupApp({ stored: linkedStore(), ...given });
  await made.app.start();
  await made.app.settled();
  return made;
}

/** Tap for the menu, then tap the item with this label (the focus moves are the firmware's own). */
export async function chooseItem({ bridge, press }, label) {
  await press(TAP);
  await press(listTap(bridge.words().list.indexOf(label)));
}

export const readItem = (bridge, key) => JSON.parse(bridge.items.get(key));
export const callNames = (bridge, from) => bridge.calls.slice(from).map((call) => call.join(':'));
