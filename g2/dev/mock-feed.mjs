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
const SHOT_STOP = { id: 'd10', venue_address: 'Shibu Onsen, Yamanouchi', duration_minutes: 45, tips: 'Wooden geta at the door of the ryokan', notes: 'Nine lanterns mark the nine baths', latitude: 36.7336, longitude: 138.4318 };
function withFacts(trip) {
  const filled = (stop) => (stop.id === SHOT_STOP.id ? { ...stop, ...SHOT_STOP } : stop);
  return { ...trip, itinerary_days: trip.itinerary_days.map((day) => ({ ...day, activities: day.activities.map(filled) })) };
}

function tripsFor(letter, nowMs) {
  if (letter === 'f') return [];
  const spring = sampleTrip({ id: SEOUL_ID, title: 'Kyushu in spring' });
  if (letter === 'd') return [placed(spring, spring.start_date, 31, nowMs)];
  const winter = letter === '8' ? withFacts(winterSeason()) : letter === '2' ? winterFortnight() : winterSeason();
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

createServer(async (request, response) => {
  const url = `http://mock${request.url}`;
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
