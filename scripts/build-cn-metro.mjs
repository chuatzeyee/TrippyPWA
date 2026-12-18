// Builds cn-metro.json, the compact timetable that supabase/functions/_shared/route-transit-metro.mjs
// plans from, out of GTFS feeds of the Shanghai and Suzhou metros as china_gtfs makes them
// (.github/workflows/metro-refresh.yml). The name of a line is read from its route id
// ("SHMW02A" is "Line 2", "SHMWCFB" is "Maglev"), since the feeds give the direction twice
// (route_short_name in Chinese, route_long_name "To Xinzhuang") and the line nowhere.
//   node scripts/build-cn-metro.mjs <out.json> <gtfs.zip>... [--date=YYYY-MM-DD]
// The file is NOT committed: it goes to the private Storage bucket "transit-data"
// (supabase/functions/trip-route/DEPLOY.md). The build date is the one given, or the newest
// change time of the feeds.
//
// The file: { v, built, zone, box: [south, west, north, east] (every stop, padded by 3 km),
//   stops: [[english, chinese, lat, lng]], lines: [[routeId, name, direction]],
//   services: [[days "1111100" from Monday, start, end, [added], [removed]]] (dates as 20261219),
//   seqs: [[stop, ...]] (the stops of a run, each once however many timetables share them),
//   patterns: [[line, service, seq, [first-stop departures, minutes of the service day, sorted],
//     [arrival of each stop, minutes after the first departure], [departure of each stop]]] }
// The departures of the stops are left out of a pattern when they are its arrivals (no dwell).
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { unzipSync } from 'fflate';

const VERSION = 1;
const ZONE = 'Asia/Shanghai';
const PAD_M = 3000;
const NEEDED = ['stops.txt', 'routes.txt', 'trips.txt', 'stop_times.txt', 'calendar.txt', 'calendar_dates.txt'];
const fixName = (text) => text.replaceAll('Zhonnanjie', 'Zhongnanjie');
// The lines that have a name and no number, by the code in their route id.
const NAMED = { CF: 'Maglev', JC: 'Airport Link Line', JS: 'Jinshan Railway', PJ: 'Pujiang Line' };
function lineOf(routeId) {
  const code = /^[A-Z]{2}MW(.+)[A-Z]$/.exec(routeId)?.[1];
  if (NAMED[code]) return NAMED[code];
  if (!/^\d+$/.test(code ?? '')) throw new Error(`a route id that names no line: ${routeId}`);
  return `Line ${Number(code)}`;
}

// ponytail: no quoted fields. These feeds have none; one that has stops the build.
function rows(bytes, name) {
  const text = new TextDecoder().decode(bytes).replace(/^﻿/, '');
  if (text.includes('"')) throw new Error(`${name}: a quoted field, which this reader does not read`);
  const [head, ...lines] = text.split(/\r?\n/).filter((line) => line !== '');
  const keys = head.split(',');
  return lines.map((line) => Object.fromEntries(line.split(',').map((value, index) => [keys[index], value])));
}

const minutesOf = (clock) => {
  const [h, m, s] = clock.split(':').map(Number);
  if (![h, m, s].every(Number.isInteger) || s !== 0) throw new Error(`a time that is no whole minute: ${clock}`);
  return h * 60 + m;
};

function build(zips, built) {
  const out = { v: VERSION, built, zone: ZONE, box: [], stops: [], lines: [], services: [], seqs: [], patterns: [] };
  const seqIndex = new Map();
  for (const zip of zips) {
    const files = unzipSync(readFileSync(zip), { filter: (file) => NEEDED.includes(file.name) });
    const read = (name) => rows(files[name], name);

    const stopIndex = new Map();
    const stops = new Map(read('stops.txt').map((stop) => [stop.stop_id, stop]));
    const stopOf = (id) => {
      if (!stopIndex.has(id)) {
        const stop = stops.get(id);
        stopIndex.set(id, out.stops.push([fixName(stop.stop_name), stop.stop_code, Number(Number(stop.stop_lat).toFixed(5)), Number(Number(stop.stop_lon).toFixed(5))]) - 1);
      }
      return stopIndex.get(id);
    };
    const lineIndex = new Map(read('routes.txt').map((route) => [route.route_id, out.lines.push([route.route_id, lineOf(route.route_id), fixName(route.route_long_name)]) - 1]));
    const dates = read('calendar_dates.txt');
    // A feed whose holidays and make-up working days have run out is planned by the plain week from then on.
    const lastDate = Math.max(0, ...dates.map((row) => Number(row.date)));
    if (lastDate < Number(built.replaceAll('-', ''))) console.warn(`${zip}: no holiday or make-up day after ${lastDate}, the plain weekday and weekend timetables from then on`);
    const datesOf = (id, type) => dates.filter((row) => row.service_id === id && row.exception_type === type).map((row) => Number(row.date)).sort((a, b) => a - b);
    const serviceIndex = new Map(read('calendar.txt').map((cal) => [cal.service_id, out.services.push([
      [cal.monday, cal.tuesday, cal.wednesday, cal.thursday, cal.friday, cal.saturday, cal.sunday].join(''),
      Number(cal.start_date), Number(cal.end_date), datesOf(cal.service_id, '1'), datesOf(cal.service_id, '2'),
    ]) - 1]));

    const calls = new Map();
    for (const row of read('stop_times.txt')) {
      if (!calls.has(row.trip_id)) calls.set(row.trip_id, []);
      calls.get(row.trip_id).push([Number(row.stop_sequence), row.stop_id, minutesOf(row.arrival_time), minutesOf(row.departure_time)]);
    }
    const patternIndex = new Map();
    for (const trip of read('trips.txt')) {
      const run = (calls.get(trip.trip_id) || []).sort((a, b) => a[0] - b[0]);
      if (run.length < 2) continue;
      const first = run[0][3];
      const seqKey = run.map((call) => stopOf(call[1])).join(',');
      if (!seqIndex.has(seqKey)) seqIndex.set(seqKey, out.seqs.push(seqKey.split(',').map(Number)) - 1);
      const arrives = run.map((call) => call[2] - first);
      const leaves = run.map((call) => call[3] - first);
      const same = arrives.every((minute, index) => minute === leaves[index] || index === 0);
      const key = [trip.route_id, trip.service_id, seqIndex.get(seqKey), arrives, leaves].join('|');
      if (!patternIndex.has(key)) {
        const pattern = [lineIndex.get(trip.route_id), serviceIndex.get(trip.service_id), seqIndex.get(seqKey), [], same ? leaves : arrives];
        if (pattern[0] === undefined || pattern[1] === undefined) throw new Error('a trip of no route or no service');
        patternIndex.set(key, out.patterns.push(same ? pattern : [...pattern, leaves]) - 1);
      }
      out.patterns[patternIndex.get(key)][3].push(first);
    }
  }
  for (const pattern of out.patterns) pattern[3].sort((a, b) => a - b);
  const lats = out.stops.map((stop) => stop[2]);
  const lngs = out.stops.map((stop) => stop[3]);
  const padLat = PAD_M / 111320;
  const padLng = padLat / Math.cos(((Math.min(...lats) + Math.max(...lats)) / 2) * (Math.PI / 180));
  const round = (value) => Number(value.toFixed(5));
  out.box = [round(Math.min(...lats) - padLat), round(Math.min(...lngs) - padLng), round(Math.max(...lats) + padLat), round(Math.max(...lngs) + padLng)];
  return out;
}

const args = process.argv.slice(2);
const date = args.find((arg) => /^--date=\d{4}-\d{2}-\d{2}$/.test(arg))?.slice(7);
const [target, ...zips] = args.filter((arg) => !arg.startsWith('--'));
if (!target || zips.length === 0) {
  console.error('usage: node scripts/build-cn-metro.mjs <out.json> <gtfs.zip>... [--date=YYYY-MM-DD]');
  process.exit(1);
}
const built = date ?? new Date(Math.max(...zips.map((zip) => statSync(zip).mtimeMs))).toISOString().slice(0, 10);
const data = build(zips, built);
const json = JSON.stringify(data);
writeFileSync(target, json);
console.log(`${target}: ${json.length} characters, ${data.stops.length} stops, ${data.lines.length} lines, ${data.seqs.length} runs, ${data.patterns.length} patterns, ${data.patterns.reduce((sum, pattern) => sum + pattern[3].length, 0)} trips, built ${built}`);
