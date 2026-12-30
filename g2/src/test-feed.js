// For the plugin tests and the local mock feed: a stand-in for the glasses feed (version 2, or
// version 1 as the function answers before its deploy) over three invented trips, and the plugin
// set up on the fakes of test-kit.js. Nothing here is a real trip or a real link.
import { sampleTrip, tokyo, TOKYO, LIVE_ID, SEOUL_ID, TAIPEI_ID } from '../../js/lib/hud-test-kit.js';
import { autoTripId } from '../../js/lib/hud-trips.js';
import { tripZone } from '../../js/lib/trip-status.js';
import { createApp } from './app.js';
import { fakeBridge, fakeMeasure, fakePainter, fakeTime, ORIGIN, TOKEN, TAP, DOUBLE_TAP, SWIPE_DOWN, SWIPE_UP, LONG_PRESS, LONG_RELEASE } from './test-kit.js';
import { ICON, SEP } from './words.js';
import { BRAND_GRIDS } from './art-brand.js';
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
export function feedBody(trips, url, nowMs, { version = 2, refs = false, tempUnit = 'C' } = {}) {
  const asked = new URL(url).searchParams.get('trip') ?? '';
  const list = trips.map(entryOf);
  const auto = autoTripId(list, nowMs, TOKYO);
  const byId = (id) => trips.find((trip) => trip.id === id) ?? null;
  if (version === 1) return { v: 1, linked: true, generatedAt: new Date(nowMs).toISOString(), refs, trip: byId(auto) };
  const picked = byId(asked);
  // As the function writes it: the unit is there for Fahrenheit alone.
  return { v: 2, linked: true, generatedAt: new Date(nowMs).toISOString(), refs, auto, pick: picked ? 'id' : 'auto', trips: list, trip: picked ?? byId(auto), ...(tempUnit === 'F' ? { tempUnit: 'F' } : {}) };
}

/**
 * A feed server over `trips`. Change `server.mode` ('ok', 'offline', 'down', 'unlinked'),
 * `server.version`, `server.refs`, `server.tempUnit` or `server.trips` between requests.
 */
export function fakeFeed2({ trips = threeTrips(), now, version = 2 } = {}) {
  const server = { trips, version, refs: false, tempUnit: 'C', mode: 'ok', urls: [], requests: [], posts: [], route: { v: 1, linked: true, ok: false, reason: 'none' } };
  server.fetch = async (url, init) => {
    server.urls.push(url);
    server.requests.push({ url, init });
    // A POST is a request for a walking route: answered with `server.route` (a body of the route
    // function, 'offline' or 'down'), whatever the mode of the feed.
    if (init?.method === 'POST') {
      server.posts.push({ url, body: init.body });
      if (server.route === 'offline') throw new TypeError('Load failed');
      return server.route === 'down' ? { status: 503, headers: new Headers({ 'content-type': 'text/plain' }), json: async () => { throw new Error('no body'); } } : json(server.route);
    }
    if (server.mode === 'offline') throw new TypeError('Load failed');
    if (server.mode === 'down') return { status: 503, headers: new Headers({ 'content-type': 'text/plain' }), json: async () => { throw new Error('no body'); } };
    if (server.mode === 'unlinked') return json({ v: server.version, linked: false });
    return json(feedBody(server.trips, url, now(), { version: server.version, refs: server.refs, tempUnit: server.tempUnit }));
  };
  return server;
}

/**
 * The plugin on a fake bridge, a fake feed and a clock that moves only when told.
 * `guard` is the wait that ends a reading of the position the host never answers: by default it
 * never ends, so no test waits on a real timer.
 * `press` sends one glasses event a second after the one before (a real second tap comes later
 * than the gap that folds two reports of one tap together); for a rowTap it swipes to the row first.
 * A launch opens on the Menu over Home. Most tests are about what follows from Home, so `start`
 * here closes that Menu with one double press once the launch has drawn; `launch: true` leaves the
 * plugin as a launch leaves it.
 */
export function setupApp({ launch = false, stored = {}, at = MORNING, trips, version, mode = 'ok', deviceZone = TOKYO, backup = null, bridgeOptions = {}, guard = () => new Promise(() => {}), measure = fakeMeasure, plugin = '', sight = null } = {}) {
  const clock = { ms: at };
  const time = fakeTime(0);
  const bridge = fakeBridge({ stored, time, ...bridgeOptions });
  const server = fakeFeed2({ trips, version, now: () => clock.ms });
  server.mode = mode;
  const painter = fakePainter();
  const seen = [];
  const raw = createApp({
    bridge, measure, painter, fetchImpl: (...args) => server.fetch.call(server, ...args), origin: ORIGIN, now: () => clock.ms, deviceZone, backup,
    pace: { wait: time.wait, clock: time.clock }, onChange: (status) => seen.push(status), guard, version: plugin, sight,
  });
  const start = async () => {
    const result = await raw.start();
    await raw.settled();
    if (screenOf(bridge) === 'menu') { await bridge.emit(TAP); await raw.settled(); }
    return result;
  };
  const app = launch ? raw : { ...raw, start };
  const send = async (event) => { clock.ms += 1000; await bridge.emit(event); await app.settled(); };
  // A rowTap walks the focus to its row with swipes, as a wearer does, then taps.
  const press = async (event) => {
    if (event?.row === undefined) return send(event);
    for (let from = focusOf(bridge); from !== event.row; from += Math.sign(event.row - from)) await send(event.row > from ? SWIPE_DOWN : SWIPE_UP);
    return send(TAP);
  };
  // A long press and its release, long enough after any tap to be the wearer's own (gate.js).
  const hold = async () => { clock.ms += 1000; await send(LONG_PRESS); await send(LONG_RELEASE); };
  return { app, bridge, server, clock, time, painter, seen, press, hold };
}

/** Which screen the fake bridge shows, read from the containers of the page. */
export function screenOf(bridge) {
  const words = bridge.words();
  if (words.snames !== undefined) return 'select';
  if (words.vals !== undefined) return 'tutorial';
  if (words.cardValues !== undefined) return 'menu';
  if (words.col0 !== undefined) return { Days: 'days', Trips: 'trips', Options: 'options', Rides: 'rides' }[['Days', 'Trips', 'Options', 'Rides'].find((name) => words.head.startsWith(`${name} `))] ?? 'other';
  if (bridge.page?.listObject || words.head?.startsWith('Test ')) return 'probe';
  // The Stop look (a rule under the top block): a stop or the state page of its route by the page
  // word, else a fixed page.
  if (words.rule !== undefined && /^(Trippy\s+)?Option\b/.test(words.head ?? '')) return 'option';
  // The rides of a theme park stop: the state page of the list, and one ride as facts.
  if (words.rule !== undefined && /^(Trippy\s+)?Rides?\b/.test(words.head ?? '')) return /^(Trippy\s+)?Rides\b/.test(words.head) ? 'rides' : 'ride';
  // The journey by public transport: its state page, the Journey page and a Step page.
  if (words.rule !== undefined && /^(Trippy\s+)?(Transit|Journey|Step \d)/.test(words.head ?? '')) return 'transit';
  if (words.rule !== undefined) return /^(Trippy\s+)?(Stop|Route)\b/.test(words.head ?? '') ? 'detail' : 'fixed';
  return words.anames !== undefined ? 'day' : 'other';
}

/** The header now on the glasses with its columns three spaces apart: "Home   Thu 11 Mar   Day 2 of 5". */
export const headOf = (bridge) => (bridge.words().head ?? '').split(/ {2,}/).join('   ');
/** The parts of the footer now on the glasses. */
export const footOf = (bridge) => (bridge.words().foot ?? '').split(SEP);

const linesOf = (bridge, name) => (bridge.words()[name] ?? '').split('\n');
/** The row of the list in focus on the page now up (the line with the focus mark). */
export const focusOf = (bridge) => Math.max(0, linesOf(bridge, 'focus').findIndex((line) => line.startsWith(ICON.focus)));
/** The rows of the list page now up, the cells of a row two spaces apart: "Seoul long weekend  20 Mar  In 9 days". */
export function rowsOf(bridge) {
  const first = linesOf(bridge, 'focus').map((line, i) => (line.startsWith(ICON.focus) ? line.slice(ICON.focus.length + 1) : linesOf(bridge, 'col0')[i] ?? ''));
  return first.map((cell, i) => [cell, linesOf(bridge, 'col1')[i], linesOf(bridge, 'col2')[i]].map((entry) => (entry ?? '').trim()).filter(Boolean).join('  ')).filter(Boolean);
}
/**
 * The sync mark now beside the clock: 'ok', 'broken' or 'none'. In text mode it is the glyph before
 * the time; in drawn mode the last grid of the status picture the fake painter made.
 */
export function syncMarkOf({ bridge, painter }) {
  const time = bridge.words().clock ?? '';
  if (time.startsWith(ICON.syncBroken)) return 'broken';
  if (time.startsWith(ICON.sync)) return 'ok';
  const ops = painter.opsOf(bridge.pictures.get('status'));
  if (!ops) return 'none';
  return ops.at(-1).rows === BRAND_GRIDS.syncBroken ? 'broken' : 'ok';
}
/** The large words now on the glasses: the text of the hero picture the fake painter made, null without one. */
export const heroOf = ({ bridge, painter }) => painter.opsOf(bridge.pictures.get('hero'))?.find((op) => op.op === 'text')?.text ?? null;
/** A tap on a row of a list the plugin draws: for `press`, which swipes the focus there first. */
export const rowTap = (index) => ({ row: index });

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

/** Long press for the menu, then move the focus to the item with this label and tap it. */
export async function chooseItem({ bridge, press, hold }, label) {
  await hold();
  await press(rowTap(rowsOf(bridge).indexOf(label)));
}

/** The row selected on the select page now up: its time and its lines, '' for none. */
export const selectedOf = (bridge) => [...linesOf(bridge, 'stimes'), ...linesOf(bridge, 'snames')].map((line) => line.trim()).filter(Boolean).join('   ');

/**
 * Tap into select mode, swipe the selection to the row whose words hold `words`, and tap it open.
 * The selection is walked down to the Menu row and back up, as far as it takes.
 */
export async function openStop({ bridge, press }, words) {
  await press(TAP);
  for (const swipe of [SWIPE_DOWN, SWIPE_UP]) {
    for (let i = 0; i < 30 && !selectedOf(bridge).includes(words); i += 1) await press(swipe);
  }
  await press(TAP);
}

export const readItem = (bridge, key) => JSON.parse(bridge.items.get(key));
export const callNames = (bridge, from) => bridge.calls.slice(from).map((call) => call.join(':'));
