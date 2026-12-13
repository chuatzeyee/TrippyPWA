// A local stand-in for the glasses feed, for the simulator: `npm run mock`, then start the dev
// server with G2_FEED_ORIGIN=http://127.0.0.1:8787. It serves an invented trip (the one the tests
// use) moved so that today is its second day, through the same trimming code as the real function.
// The first character of the code picks the answer:
//   a  a trip under way            e  the same with booking references
//   d  a trip starting in 31 days  f  linked, no trip
//   b  not linked                  c  the database is down (503)
import { createServer } from 'node:http';
import { sampleTrip, TOKYO } from '../../js/lib/hud-test-kit.js';
import { glassesAnswer, NOT_LINKED_BODY } from '../../supabase/functions/_shared/trip-glasses.mjs';
import { feedRequest, GLASSES_CORS, GLASSES_HEADERS } from '../../supabase/functions/trip-calendar/glasses.mjs';

const PORT = Number(process.env.PORT) || 8787;
const DAY_MS = 86400000;
const SECOND_DAY = Date.UTC(2027, 2, 11);

// Every date of the sample trip moved by whole days.
function movedTrip(days) {
  const move = (iso) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
  return JSON.parse(JSON.stringify(sampleTrip()).replace(/2027-03-\d\d/g, move));
}

function answerFor(token, nowMs) {
  if (!token || token[0] === 'b') return NOT_LINKED_BODY;
  const todayThere = new Intl.DateTimeFormat('en-CA', { timeZone: TOKYO }).format(new Date(nowMs));
  const toToday = Math.round((Date.parse(`${todayThere}T00:00:00Z`) - SECOND_DAY) / DAY_MS);
  const trips = token[0] === 'f' ? [] : [movedTrip(token[0] === 'd' ? toToday + 32 : toToday)];
  return glassesAnswer(trips, { nowMs, refs: token[0] === 'e' }).body;
}

createServer((request, response) => {
  const { kind, token } = feedRequest(`http://mock${request.url}`);
  if (kind !== 'json') { response.writeHead(404).end(); return; }
  if (request.method === 'OPTIONS') { response.writeHead(204, GLASSES_CORS).end(); return; }
  if (token[0] === 'c') { response.writeHead(503, { ...GLASSES_CORS, 'Content-Type': 'text/plain' }).end('Unavailable'); return; }
  response.writeHead(200, GLASSES_HEADERS).end(answerFor(token, Date.now()));
}).listen(PORT, '127.0.0.1', () => { console.log(`Mock glasses feed on http://127.0.0.1:${PORT}`); });
