// The guard of the monthly metro refresh (.github/workflows/metro-refresh.yml): reads a
// cn-metro.json fresh from scripts/build-cn-metro.mjs and says whether it may replace the one
// in Storage. Exit 1 with one line a problem when it may not, so the old file stays.
//   node scripts/check-cn-metro.mjs <cn-metro.json>
// It may when: the file is a timetable the planner takes, each city has its stops, Shanghai
// has lines 1 to 18, the box holds both cities and stays inside the reach the planner loads
// the file for, and journeys known by heart come out by the lines expected.
import { readFileSync } from 'node:fs';
import { inMetroArea, inMetroReach, isMetroData, planMetro } from '../supabase/functions/_shared/route-transit-metro.mjs';

// The fewest stops of a city, by the two letters its route ids begin with (425 and 235 in December 2026).
const CITIES = [['Shanghai', 'SH', 400], ['Suzhou', 'SU', 200]];
const SHANGHAI_LINES = 18;
// Far corners of both cities that the box must hold: Pudong Airport, Jinshan, Chongming's
// side of Baoshan, Suzhou's Mudu and Wujiang.
const CORNERS = [[31.15, 121.80], [30.74, 121.34], [31.40, 121.49], [31.26, 120.52], [31.00, 120.64]];
// A Wednesday that is no holiday. The calendars of the feeds have no end, so the date need not move.
const WHEN = Date.parse('2027-03-10T10:00:00+08:00');
// From a station to a station (English names of the file), the lines ridden in order, and the
// stops of the first ride where they are sure. More than one answer where two ways are within
// minutes of each other and the timetable of the month decides.
const JOURNEYS = [
  ['Lujiazui', 'Disney Resort', [['Line 2', 'Line 16', 'Line 11'], ['Line 2', 'Line 18', 'Line 11']]],
  ['Hongkou Football Stadium', "People's Square", [['Line 8']], 4],
  ['Suzhou Railway Station', "Humble Administrator's Garden Suzhou Museum", [['Line 2', 'Line 6'], ['Line 4', 'Line 6']]],
];

function problemsOf(data) {
  if (!isMetroData(data)) return ['the file is no timetable the planner takes'];
  const problems = [];
  const routesOf = (prefix) => data.lines.map((line, index) => (line[0].startsWith(prefix) ? index : -1)).filter((index) => index >= 0);
  for (const [city, prefix, least] of CITIES) {
    const routes = routesOf(prefix);
    const stops = new Set(data.patterns.filter((pattern) => routes.includes(pattern[0])).flatMap((pattern) => data.seqs[pattern[2]]));
    if (stops.size < least) problems.push(`${city} has ${stops.size} stops, fewer than ${least}`);
  }
  const names = new Set(routesOf('SH').map((index) => data.lines[index][1]));
  const missing = Array.from({ length: SHANGHAI_LINES }, (_, index) => `Line ${index + 1}`).filter((name) => !names.has(name));
  if (missing.length > 0) problems.push(`Shanghai is without ${missing.join(', ')}`);
  if (!CORNERS.every(([lat, lng]) => inMetroArea(data, { lat, lng }))) problems.push(`the box ${data.box.join(', ')} does not hold both cities`);
  // The function loads the file only for an ask inside METRO.reach of the planner.
  if (!inMetroReach({ lat: data.box[0], lng: data.box[1] }) || !inMetroReach({ lat: data.box[2], lng: data.box[3] })) problems.push(`the box ${data.box.join(', ')} passes METRO.reach of the planner`);

  for (const [from, to, answers, stops] of JOURNEYS) {
    const [a, b] = [from, to].map((name) => data.stops.find((stop) => stop[0] === name));
    if (!a || !b) {
      problems.push(`no station named ${a ? to : from}`);
      continue;
    }
    const rides = (planMetro(data, { lat: a[2], lng: a[3] }, { lat: b[2], lng: b[3] }, WHEN) ?? []).filter((step) => step.kind === 'ride');
    const got = rides.map((ride) => ride.lineName).join(', ');
    const right = answers.some((lines) => lines.join(', ') === got) && (stops === undefined || rides[0].stops === stops);
    if (!right) problems.push(`${from} to ${to} is by ${got || 'no journey'}${rides[0] ? ` (${rides[0].stops} stops first)` : ''}, not ${answers.map((lines) => lines.join(', ')).join(' or ')}${stops === undefined ? '' : ` (${stops} stops first)`}`);
  }
  return problems;
}

const path = process.argv[2];
if (!path) {
  console.error('usage: node scripts/check-cn-metro.mjs <cn-metro.json>');
  process.exit(1);
}
let problems;
try {
  problems = problemsOf(JSON.parse(readFileSync(path, 'utf8')));
} catch (error) {
  problems = [`the file cannot be read: ${error.message}`];
}
if (problems.length > 0) {
  for (const problem of problems) console.error(`cn-metro: ${problem}`);
  process.exit(1);
}
console.log('cn-metro: fit to upload');
