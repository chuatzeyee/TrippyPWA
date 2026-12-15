// A local stand-in for the glasses feed, for the simulator: `npm run mock`, then start the dev
// server with G2_FEED_ORIGIN=http://127.0.0.1:8787. It serves three invented trips through the same
// code as the real function (version 2, or version 1 when asked without v=2): a winter trip moved
// so that today is its second day, a spring trip starting in 20 days and one that ended 3 days ago.
// The winter trip carries what version 2 adds, all invented: a typical weather for its days, a
// place for some stops and for one stay (test-winter.js), so the simulator shows the new lines.
// The first character of the code picks the answer:
//   a  the three trips              e  the same with booking references
//   d  one trip starting in 31 days f  linked, no trip
//   b  not linked                   c  the database is down (503)
//   1  the function before its deploy: it ignores v=2 and answers version 1
//   4  the three trips, today the fourth day of the winter trip (its long day)
//   2  the winter trip drawn out to a fortnight (no pips in its header, so the typical range of
//      the day has room there), today its second day
//   9  the three trips, the account set to Fahrenheit
//   7  seventeen trips, a long title and a Japanese one among them; the feed lists nine of them
//      (one under way, five ahead, three ended), so the Trips list has a second page
//   8  the same seventeen trips, today the fourth day of the winter trip (for the store screenshots)
// A walking route is answered too, as the route function would (POST /functions/v1/trip-route, the
// code in the body): an invented walk from the place sent to the stop sent, three streets with
// invented names, one of them in Japanese script. Nothing is looked up anywhere. The same first
// character picks the answer (the feed of these four codes is the three trips):
//   3  too far                      5  no route
//   6  busy (the limit)             0  not set up (no key on the server)
//   b  not linked                   c  503, as above
// The winter trip also carries planned ways to four stops of its long day, all invented: three to
// the night walk (walk, bus, train), two to the brewery (one with a very long name), one to the
// dinner and one, to the ninth bath, whose boarding point no one can find. The function of today
// is answered too (a body with "v": 2). A find ("find" and "near") answers the place alone: an
// invented station of STARTS when it lies within 3 km of "near", else a place 200 m or so north
// east of "near" under the name asked for, and "unfound" for a name with the word Nowhere in it.
// A drive ("mode": "drive") is the invented walk at the pace of a car. Busy says its limit and
// when to ask again. A request with "board" (a plugin before 0.9.0) is answered as it was.
// A read that fails after a good one (the broken sync mark, a trip that is not stored): open
// http://127.0.0.1:8787/mock/down and every answer is 503 until /mock/up.
// The Dashboard card is served too, as the function serves it: /widget.json?t=<code>&trip=<id>&z=<zone>
// (the same letters; a missing or malformed code gets the Not linked card).
import { createServer } from 'node:http';
import { sampleTrip, SEOUL_ID, TAIPEI_ID } from '../../js/lib/hud-test-kit.js';
import { winterSeason, winterFortnight, TOKYO } from '../src/test-winter.js';
import { glassesAnswer, glassesAnswer2, NOT_LINKED_BODY, NOT_LINKED_BODY_2 } from '../../supabase/functions/_shared/trip-glasses.mjs';
import { widgetAnswer, widgetNotLinked } from '../../supabase/functions/_shared/trip-widget.mjs';
import { feedRequest, glassesQuery, widgetQuery, GLASSES_CORS, GLASSES_HEADERS, WIDGET_HEADERS } from '../../supabase/functions/trip-calendar/glasses.mjs';
import { etagOf, etagMatches } from '../../supabase/functions/trip-calendar/feed.mjs';

const PORT = Number(process.env.PORT) || 8787;
const ROUTE_PATH = '/functions/v1/trip-route';
const ROUTE_HEADERS = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Type': 'application/json; charset=utf-8' };
const ROUTE_REFUSALS = { 3: 'far', 5: 'none', 6: 'busy', 0: 'setup' };
const EARTH_M = 6371008.8;
const RAD = Math.PI / 180;
const DAY_MS = 86400000;
const utc = (iso) => Date.parse(`${iso}T00:00:00Z`);

// Every date of a trip moved by whole days.
function moved(trip, days) {
  const move = (iso) => new Date(utc(iso) + days * DAY_MS).toISOString().slice(0, 10);
  return JSON.parse(JSON.stringify(trip).replace(/\b\d{4}-\d{2}-\d{2}\b/g, move));
}
// A trip moved so that `date` falls `offset` days after today in Tokyo.
function placed(trip, date, offset, nowMs) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: TOKYO }).format(new Date(nowMs));
  return moved(trip, Math.round((utc(today) - utc(date)) / DAY_MS) + offset);
}

// For the store screenshots: the evening stop of the long day with a place, a length and a tip, so
// the Stop screen has its labelled rows filled. Invented, as the rest of the trip.
// The dinner before it has a place too, so the start of a planned ride is looked for round the plan.
const SHOT_STOPS = {
  d9: { latitude: 36.7327, longitude: 138.4079 },
  d10: { venue_address: 'Shibu Onsen, Yamanouchi', duration_minutes: 45, tips: 'Wooden geta at the door of the ryokan', notes: 'Nine lanterns mark the nine baths', latitude: 36.7336, longitude: 138.4318 },
};
// Invented places of the starts the planned ways name (never looked up).
const STARTS = { 'Yudanaka Station': { lat: 36.7419, lng: 138.4147 }, 'Yudanaka Ekimae': { lat: 36.7416, lng: 138.4151 } };
const WAYS = {
  d10: { transport_mode: 'walk', transport_options: [
    { mode: 'walk', label: 'Walk 2.2 km', duration: '29 min', cost: 'Free' },
    { mode: 'bus', label: 'Bus 12 from Yudanaka Ekimae to Shibu Onsen', duration: '4 min', cost: '210 yen' },
    { mode: 'train', label: 'Yukiguni Line from Yudanaka Station to Shibu', duration: '3 min', cost: '190 yen' }] },
  d9: { transport_mode: 'bus', transport_options: [{ mode: 'bus', label: 'Bus 12 from Shibu Onsen to Kanbayashi', duration: '8 min', cost: '260 yen' }] },
  d8: { transport_mode: 'bus', transport_options: [
    { mode: 'bus', label: 'Shiga Highland Snow Liner Limited Express from Yudanaka Onsen Bus Terminal North Gate to Kanbayashi Onsen', duration: '12 min', cost: '480 yen' },
    { mode: 'taxi', label: 'Taxi from the ryokan', duration: '5 min', cost: 'About 1200 yen' }] },
  d7: { transport_mode: 'bus', transport_options: [{ mode: 'bus', label: 'Bus 3 from Nowhere Lane to Shibu', duration: '5 min', cost: '210 yen' }] },
};
const withWays = (trip) => ({ ...trip, itinerary_days: trip.itinerary_days.map((day) => ({ ...day, activities: day.activities.map((stop) => ({ ...stop, ...(WAYS[stop.id] ?? {}) })) })) });
function withFacts(trip) {
  const filled = (stop) => ({ ...stop, ...(SHOT_STOPS[stop.id] ?? {}) });
  return { ...trip, itinerary_days: trip.itinerary_days.map((day) => ({ ...day, activities: day.activities.map(filled) })) };
}

function tripsFor(letter, nowMs) {
  if (letter === 'f') return [];
  const spring = sampleTrip({ id: SEOUL_ID, title: 'Kyushu in spring' });
  if (letter === 'd') return [placed(spring, spring.start_date, 31, nowMs)];
  const winter = withWays(letter === '8' ? withFacts(winterSeason()) : letter === '2' ? winterFortnight() : winterSeason());
  const ended = sampleTrip({ id: TAIPEI_ID, title: 'Taipei food run', timezone: 'Asia/Taipei' });
  const three = [placed(winter, winter.start_date, letter === '4' || letter === '8' ? -3 : -1, nowMs), placed(spring, spring.start_date, 20, nowMs), placed(ended, ended.end_date, -3, nowMs)];
  return letter === '7' || letter === '8' ? [...three, ...MORE.map((title, i) => (i < 11 ? placed(sampleTrip({ id: moreId(i), title }), spring.start_date, 40 + 23 * i, nowMs) : placed(sampleTrip({ id: moreId(i), title }), spring.end_date, 7 - i, nowMs)))] : three;
}
// ponytail: the fourteen further trips are one sample trip under other titles and dates.
const MORE = ['Grand tour of the Seto Inland Sea islands by ferry and bicycle', '\u5317\u6d77\u9053 \u51ac\u306e\u65c5', 'Lisbon', 'Hanoi and Ha Long Bay',
  'Perth', 'Jeju', 'Bangkok markets', 'Tasmania loop', 'Penang', 'Busan', 'Hong Kong', 'Osaka', 'Sapporo', 'Da Nang'];
const moreId = (i) => `66666666-6666-4666-8666-${String(i).padStart(12, '0')}`;
let down = false;

function answerFor(token, url, nowMs) {
  const query = glassesQuery(url);
  const version = token[0] === '1' ? 1 : query.version;
  if (!token || token[0] === 'b') { const body = version === 2 ? NOT_LINKED_BODY_2 : NOT_LINKED_BODY; return { body, tagged: body }; }
  const given = { nowMs, refs: token[0] === 'e' };
  const trips = tripsFor(token[0], nowMs);
  return version === 2 ? glassesAnswer2(trips, { ...given, tripId: query.tripId, tempUnit: token[0] === '9' ? 'F' : 'C' }) : glassesAnswer(trips, given);
}

// The card, as index.ts answers it: GET and HEAD alone, 200 for any link, 503 when the database is down.
function widgetReply(request, response, token, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') { response.writeHead(405, { Allow: 'GET, HEAD' }).end(); return; }
  if (token[0] === 'c') { response.writeHead(503, { 'Retry-After': '600', 'Content-Type': 'text/plain' }).end('Unavailable'); return; }
  const { tripId, zone } = widgetQuery(url);
  const nowMs = Date.now();
  const card = !token || token[0] === 'b' ? widgetNotLinked({ nowMs, zone }) : widgetAnswer(tripsFor(token[0], nowMs), { nowMs, tripId, zone });
  response.writeHead(200, WIDGET_HEADERS).end(request.method === 'HEAD' ? undefined : JSON.stringify(card));
}

// An invented walk between two points, in the shape the route function answers: half the way
// north or south, all the way east or west, then the rest, with a point every 40 m or so.
const five = (value) => Math.round(value * 1e5) / 1e5;
function metresBetween(a, b) {
  const h = Math.sin(((b[0] - a[0]) * RAD) / 2) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(((b[1] - a[1]) * RAD) / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}
function inventedRoute(from, to, pace = 1.3) {
  const middle = (from.lat + to.lat) / 2;
  const corners = [[from.lat, from.lng], [middle, from.lng], [middle, to.lng], [to.lat, to.lng]];
  const line = [corners[0].map(five)];
  const at = [0];
  for (let i = 1; i < corners.length; i += 1) {
    const parts = Math.max(1, Math.round(metresBetween(corners[i - 1], corners[i]) / 40));
    for (let n = 1; n <= parts; n += 1) line.push(corners[i - 1].map((value, axis) => five(value + ((corners[i][axis] - value) * n) / parts)));
    at.push(line.length - 1);
  }
  const length = (a, b) => Math.round(line.slice(a + 1, b + 1).reduce((sum, point, i) => sum + metresBetween(line[a + i], point), 0));
  const north = to.lat >= from.lat;
  const east = to.lng >= from.lng;
  const metres = Math.max(1, length(0, line.length - 1));
  return { metres, seconds: Math.round(metres / pace), line, steps: [
    { kind: 'start', at: 0, metres: length(at[0], at[1]), name: 'Ekimae Dori' },
    { kind: north === east ? 'right' : 'left', at: at[1], metres: length(at[1], at[2]), name: '\u4e2d\u592e\u901a\u308a' },
    { kind: north === east ? 'left' : 'right', at: at[2], metres: length(at[2], at[3]), name: 'Sakura Lane' },
    { kind: 'arrive', at: at[3], metres: 0, name: '' },
  ] };
}
const isPlace = (value) => Boolean(value) && Number.isFinite(value.lat) && Number.isFinite(value.lng) && Math.abs(value.lat) <= 90 && Math.abs(value.lng) <= 180;

// The route function, as far as the simulator needs it. The body is read as text whatever its type.
async function routeReply(request, response) {
  if (request.method === 'OPTIONS') { response.writeHead(204, { ...ROUTE_HEADERS, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'content-type' }).end(); return; }
  if (request.method !== 'POST') { response.writeHead(405, { ...ROUTE_HEADERS, Allow: 'POST, OPTIONS' }).end(); return; }
  let text = '';
  for await (const chunk of request) text += chunk;
  const answer = (status, body) => response.writeHead(status, ROUTE_HEADERS).end(JSON.stringify(body));
  let body = null;
  try { body = JSON.parse(text); } catch { body = null; }
  const board = typeof body?.board?.name === 'string' && body.board.name.length > 0 && body.board.name.length <= 80 && body.to === undefined;
  const find = body?.v === 2 && typeof body.find?.name === 'string' && body.find.name.length > 0 && body.find.name.length <= 80 && isPlace(body.near);
  const drive = body?.v === 2 && body.mode === 'drive' && isPlace(body.from) && isPlace(body.to);
  const walk = body?.v === 1 && isPlace(body.from) && (board || (isPlace(body.to) && body.board === undefined));
  if (text.length > 1024 || !(find || drive || walk)) { answer(400, { v: 1, ok: false, reason: 'request' }); return; }
  const code = typeof body.t === 'string' && /^[0-9a-f]{64}$/.test(body.t) ? body.t : '';
  if (!code || code[0] === 'b') { answer(200, { v: 1, linked: false }); return; }
  if (down || code[0] === 'c') { response.writeHead(503, { ...ROUTE_HEADERS, 'Content-Type': 'text/plain' }).end('Unavailable'); return; }
  const name = find ? body.find.name : board ? body.board.name : '';
  const reason = ROUTE_REFUSALS[code[0]] ?? (/nowhere/i.test(name) ? 'unfound' : null);
  if (reason) { answer(200, { v: 1, linked: true, ok: false, reason, ...(reason === 'busy' ? { again: 840, limit: 'hour' } : {}) }); return; }
  if (find) { answer(200, { v: 1, linked: true, ok: true, to: { ...startNear(name, body.near), name } }); return; }
  const to = board ? { ...startNear(name, body.from), name } : null;
  answer(200, { v: 1, linked: true, ok: true, ...(to ? { to } : {}), route: inventedRoute(body.from, to ?? body.to, drive ? 8 : 1.3) });
}
// Where a start "is": its invented station when that lies within 3 km, else 200 m or so north east.
function startNear(name, near) {
  const known = STARTS[name];
  return known && metresBetween([near.lat, near.lng], [known.lat, known.lng]) <= 3000 ? known : { lat: five(near.lat + 0.0016), lng: five(near.lng + 0.0012) };
}

createServer(async (request, response) => {
  const url = `http://mock${request.url}`;
  if (request.url === ROUTE_PATH) { await routeReply(request, response); return; }
  if (request.url === '/mock/down' || request.url === '/mock/up') { down = request.url === '/mock/down'; response.writeHead(200).end(down ? 'down' : 'up'); return; }
  const { kind, token: asked } = feedRequest(url);
  const token = down && asked ? `c${asked}` : asked;
  if (kind === 'widget') { widgetReply(request, response, token, url); return; }
  if (kind !== 'json') { response.writeHead(404).end(); return; }
  if (request.method === 'OPTIONS') { response.writeHead(204, GLASSES_CORS).end(); return; }
  if (token[0] === 'c') { response.writeHead(503, { ...GLASSES_CORS, 'Content-Type': 'text/plain' }).end('Unavailable'); return; }
  const answer = answerFor(token, url, Date.now());
  const etag = await etagOf(answer.tagged);
  const headers = { ...GLASSES_HEADERS, ETag: etag };
  if (etagMatches(request.headers['if-none-match'] ?? null, etag)) { response.writeHead(304, headers).end(); return; }
  response.writeHead(200, headers).end(answer.body);
}).listen(PORT, '127.0.0.1', () => { console.log(`Mock glasses feed on http://127.0.0.1:${PORT}`); });
