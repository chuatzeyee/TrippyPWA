// Transitous for the glasses: the request, the choice among the journeys offered, and what is
// read from its answers. The fixtures are live answers between public places (Sapporo Station
// and its zoo, Tokyo Station and a temple, a station and an airport in Singapore, a station and
// a garden there, a square and a tower in Lisbon, two places in Shanghai for the empty one),
// trimmed of what is not read. The journeys made up for the choice use invented stops.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  CHOICE, LOCAL_TAGS, MOTIS_MODES, TRANSITOUS_AGENT, localTagOf, motisDrafts, rankItineraries, readTransitous, rideSlowerThanWalk, transitousLocals, transitousRequest,
} from './route-transit-motis.mjs';
import { SAPPORO_LINES, sapporoLine } from './route-transit-lines.mjs';
import { momentOf } from './route-transit.mjs';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/transit/motis-${name}.json`, import.meta.url), 'utf8'));
const at = (clock) => Date.parse(`2026-12-18T${clock}Z`);
const iso = (clock) => `2026-12-18T${clock}Z`;
const SAPPORO_CITY = '札幌市交通局';

describe('transitousRequest', () => {
  const request = transitousRequest({ lat: 12.5000749, lng: 34.5000351 }, { lat: 12.50183, lng: 34.50204 }, at('01:00:00') + 432);

  it('is one GET to the plan of version 5, from now, with 30 minutes on foot at either end', () => {
    expect(request.url).toBe('https://api.transitous.org/api/v5/plan?fromPlace=12.50007,34.50004&toPlace=12.50183,34.50204&time=2026-12-18T01%3A00%3A00Z&maxPreTransitTime=1800&maxPostTransitTime=1800&searchWindow=600&numItineraries=3&detailedLegs=false&language=en');
    expect(request.init.method).toBeUndefined();
  });

  it('says who asks, as the service wants it', () => {
    expect(request.init.headers).toEqual({ 'User-Agent': TRANSITOUS_AGENT, Accept: 'application/json' });
    expect(TRANSITOUS_AGENT).toBe('Trippy/1.0 (+https://chuatzeyee.github.io/TrippyPWA; Data Protection Officer, chuatzeyee@outlook.sg)');
  });

  it('asks in the language of the signs when told to, and in English for anything that is no tag', () => {
    const point = { lat: 1, lng: 2 };
    expect(transitousRequest(point, point, 0, 'ja').url).toMatch(/&language=ja$/);
    for (const tag of ['', 'JA', 'ja&x=1', 'japanese', undefined]) expect(transitousRequest(point, point, 0, tag).url).toMatch(/&language=en$/);
  });
});

describe('the choice among journeys', () => {
  const stop = (name, lat, lon) => ({ name, stopId: `x_${name}`, lat, lon, tz: 'Asia/Tokyo' });
  const A = stop('Larch Row', 12.5, 34.5);
  const NEAR = stop('Alder Gate', 12.5027, 34.5);
  const B = stop('Birch Lane', 12.56, 34.5);
  const walkLeg = (from, to, start, end, distance) => ({ mode: 'WALK', from, to, startTime: iso(start), endTime: iso(end), duration: (at(end) - at(start)) / 1000, distance });
  const rideLeg = (from, to, start, end, stops = 3, over = {}) => ({
    mode: 'BUS', from, to, startTime: iso(start), endTime: iso(end), duration: (at(end) - at(start)) / 1000, routeShortName: '9', tripTo: B,
    intermediateStops: Array.from({ length: stops - 1 }, (_, i) => stop(`S${i}`, 12.51, 34.5)), ...over,
  });
  const START = { name: 'START', lat: 12.499, lon: 34.5, tz: 'Asia/Tokyo' };
  const END = { name: 'END', lat: 12.561, lon: 34.5, tz: 'Asia/Tokyo' };
  const journey = (...legs) => ({ legs });
  const NOW = at('01:00:00');

  it('prefers the earlier arrival', () => {
    const late = journey(walkLeg(START, A, '01:05:00', '01:07:00', 120), rideLeg(A, B, '01:07:00', '01:30:00'));
    const early = journey(walkLeg(START, A, '01:02:00', '01:04:00', 120), rideLeg(A, B, '01:04:00', '01:27:00'));
    expect(rankItineraries([late, early], NOW)).toEqual([early, late]);
  });

  it('takes one ride over two unless the two save more than 8 minutes', () => {
    const direct = journey(rideLeg(A, B, '01:02:00', '01:40:00'));
    const changed = (end) => journey(rideLeg(A, NEAR, '01:02:00', '01:12:00'), walkLeg(NEAR, NEAR, '01:12:00', '01:12:00', 0), rideLeg(NEAR, B, '01:14:00', end));
    expect(CHOICE.change).toBe(8);
    expect(rankItineraries([changed('01:33:00'), direct], NOW)[0]).toBe(direct);
    expect(rankItineraries([direct, changed('01:31:00')], NOW)[0]).not.toBe(direct);
  });

  it('counts a minute on foot as more than a minute seated', () => {
    const seated = journey(walkLeg(START, A, '01:02:00', '01:04:00', 120), rideLeg(A, B, '01:04:00', '01:40:00'));
    const onFoot = journey(walkLeg(START, NEAR, '01:02:00', '01:26:00', 1700), rideLeg(NEAR, B, '01:26:00', '01:38:00'));
    expect(rankItineraries([onFoot, seated], NOW)[0]).toBe(seated);
  });

  it('never offers a ride of one stop that walking beats, and offers it when the ride is quicker', () => {
    // 300 m between the stops: about 5 minutes on foot against 6 minutes of waiting and 1 of riding.
    const idle = rideLeg(A, NEAR, '01:10:00', '01:11:00', 1);
    const reached = walkLeg(START, A, '01:02:00', '01:04:00', 120);
    expect(rideSlowerThanWalk(idle, reached)).toBe(true);
    expect(rankItineraries([journey(reached, idle, walkLeg(NEAR, END, '01:11:00', '01:20:00', 600))], NOW)).toEqual([]);
    const far = rideLeg(A, B, '01:10:00', '01:16:00', 1);
    expect(rideSlowerThanWalk(far, reached)).toBe(false);
    expect(rideSlowerThanWalk(rideLeg(A, NEAR, '01:10:00', '01:11:00', 2), reached)).toBe(false);
    expect(rideSlowerThanWalk(walkLeg(A, NEAR, '01:10:00', '01:11:00', 300), reached)).toBe(false);
    expect(rideSlowerThanWalk({ ...idle, from: { name: 'x' } }, reached)).toBe(false);
  });

  it('offers nothing that cannot be ridden: a bicycle, a plane, a cancelled ride, no ride, one that has left', () => {
    const good = journey(rideLeg(A, B, '01:02:00', '01:30:00'));
    const bad = [
      journey(rideLeg(A, B, '01:02:00', '01:30:00', 3, { mode: 'BIKE' })),
      journey(rideLeg(A, B, '01:02:00', '01:30:00', 3, { mode: 'AIRPLANE' })),
      journey(rideLeg(A, B, '01:02:00', '01:30:00', 3, { mode: 'constructor' })),
      journey(rideLeg(A, B, '01:02:00', '01:30:00', 3, { cancelled: true })),
      journey(walkLeg(START, END, '01:02:00', '01:30:00', 2000)),
      journey(rideLeg(A, B, '00:50:00', '01:20:00')),
      journey(rideLeg(A, B, '01:02:00', 'later')),
      journey(), { legs: 'x' }, { legs: [null] }, null, 7, journey(...Array.from({ length: 25 }, () => rideLeg(A, B, '01:02:00', '01:30:00'))),
    ];
    expect(rankItineraries([...bad, good], NOW)).toEqual([good]);
    for (const value of [null, undefined, {}, 'x']) expect(rankItineraries(value, NOW)).toEqual([]);
    expect(rankItineraries([good], NaN)).toEqual([]);
  });

  it('gives back the journeys as they were given', () => {
    const list = [journey(rideLeg(A, B, '01:02:00', '01:30:00'))];
    const before = JSON.stringify(list);
    expect(rankItineraries(list, NOW)[0]).toBe(list[0]);
    expect(JSON.stringify(list)).toBe(before);
  });
});

describe('the lines of the Sapporo subway', () => {
  it('names each line from either end of its run, in Latin script or as the signs write it', () => {
    expect(sapporoLine(SAPPORO_CITY, ['ASABU', 'MAKOMANAI'])).toEqual({ line: 'N', lineName: 'Namboku Line', mode: 'subway' });
    expect(sapporoLine(SAPPORO_CITY, ['MIYANOSAWA', 'SHINSAPPORO'])).toEqual({ line: 'T', lineName: 'Tozai Line', mode: 'subway' });
    expect(sapporoLine(SAPPORO_CITY, ['SAKAEMACHI', 'FUKUZUMI'])).toEqual({ line: 'H', lineName: 'Toho Line', mode: 'subway' });
    expect(sapporoLine(SAPPORO_CITY, ['Shin-Sapporo', undefined]).line).toBe('T');
    expect(sapporoLine(SAPPORO_CITY, ['栄町(北海道)', '福住']).line).toBe('H');
    expect(sapporoLine(SAPPORO_CITY, ['Jieitai-Mae', '麻生']).line).toBe('N');
    expect(SAPPORO_LINES.map((entry) => entry.line)).toEqual(['N', 'T', 'H']);
  });

  it('names no line for another operator, for ends it does not know, or for ends of two lines', () => {
    expect(sapporoLine('JR East', ['ASABU', 'MAKOMANAI'])).toBeNull();
    expect(sapporoLine(undefined, ['ASABU', 'MAKOMANAI'])).toBeNull();
    expect(sapporoLine(SAPPORO_CITY, ['Odori', 'Susukino'])).toBeNull();
    expect(sapporoLine(SAPPORO_CITY, ['ASABU', 'FUKUZUMI'])).toBeNull();
    expect(sapporoLine(SAPPORO_CITY, [])).toBeNull();
    expect(sapporoLine(SAPPORO_CITY, 'ASABU')).toBeNull();
  });
});

describe('readTransitous: the live answers', () => {
  it('Sapporo Station to Maruyama Zoo: the Toho line one stop, a change at Odori, the Tozai line three stops', () => {
    const data = fixture('sapporo-en');
    expect(data.itineraries[0].legs[1]).toMatchObject({ mode: 'REGIONAL_RAIL', routeShortName: '4820311', routeLongName: '', agencyName: SAPPORO_CITY });
    expect(readTransitous(data, at('01:00:00'))).toEqual({
      source: 'transitous', minutes: 46, leave: '10:01', arrive: '10:47', wait: 1,
      steps: [
        { kind: 'walk', metres: 468, minutes: 8, to: 'Sapporo' },
        {
          kind: 'ride', mode: 'subway', line: 'H', lineName: 'Toho Line', board: { name: 'Sapporo', local: '', code: '' }, alight: { name: 'Odori', local: '', code: '' },
          toward: 'Fukuzumi', stops: 1, minutes: 2, leaves: '10:09', arrives: '10:11', before: '',
        },
        { kind: 'change', metres: 0, minutes: 2, to: 'Odori' },
        {
          kind: 'ride', mode: 'subway', line: 'T', lineName: 'Tozai Line', board: { name: 'Odori', local: '', code: '' }, alight: { name: 'Maruyamakoen', local: '', code: '' },
          toward: 'Miyanosawa', stops: 3, minutes: 5, leaves: '10:13', arrives: '10:18', before: 'Nishijuhatchome',
        },
        { kind: 'walk', metres: 2069, minutes: 29, to: '' },
      ],
    });
  });

  it('Sapporo again with the names on the signs, from the same ask in Japanese', () => {
    const locals = transitousLocals(fixture('sapporo-ja'));
    const transit = readTransitous(fixture('sapporo-en'), at('01:00:00'), locals);
    expect(transit.steps[1].board).toEqual({ name: 'Sapporo', local: 'さっぽろ', code: '' });
    expect(transit.steps[1].alight).toEqual({ name: 'Odori', local: '大通', code: '' });
    expect(transit.steps[3].alight).toEqual({ name: 'Maruyamakoen', local: '円山公園', code: '' });
    expect(transit.steps[3]).toMatchObject({ line: 'T', toward: 'Miyanosawa' });
    expect(Object.getPrototypeOf(locals)).toBeNull();
    expect(localTagOf(fixture('sapporo-en'))).toBe('ja');
  });

  it('the Sapporo answer in Japanese alone reads to the same lines', () => {
    const transit = readTransitous(fixture('sapporo-ja'), at('01:00:00'));
    expect(transit.steps.filter((step) => step.kind === 'ride').map((ride) => [ride.line, ride.mode])).toEqual([['H', 'subway'], ['T', 'subway']]);
  });

  it('Tampines to Changi Airport: the one bus, though a train and a bus arrive 7 minutes sooner', () => {
    expect(readTransitous(fixture('sg-tampines-changi'), at('02:00:00'))).toEqual({
      source: 'transitous', minutes: 40, leave: '10:04', arrive: '10:44', wait: 4,
      steps: [
        { kind: 'walk', metres: 214, minutes: 4, to: 'Opp Tampines Stn/Int' },
        {
          kind: 'ride', mode: 'bus', line: '27', lineName: '', board: { name: 'Opp Tampines Stn/Int', local: '', code: '76149' }, alight: { name: 'Changi Airport PTB3', local: '', code: '95109' },
          toward: 'Hougang Ctrl Int', stops: 5, minutes: 35, leaves: '10:08', arrives: '10:43', before: 'Bef Changi Airport PTB3',
        },
      ],
    });
  });

  it('Bugis to Gardens by the Bay: the Downtown line two stops, names out of capitals, station codes, the run named by its last stop', () => {
    const data = fixture('sg-bugis-gardens');
    expect(data.itineraries[0].legs[1]).toMatchObject({ headsign: 'BUKIT PANJANG to EXPO', routeLongName: "('BUKIT PANJANG', 'EXPO')", from: { name: 'BUGIS' } });
    expect(readTransitous(data, at('02:00:00'))).toEqual({
      source: 'transitous', minutes: 15, leave: '10:04', arrive: '10:19', wait: 4,
      steps: [
        {
          kind: 'ride', mode: 'subway', line: 'DT', lineName: '', board: { name: 'Bugis', local: '', code: 'DT14' }, alight: { name: 'Bayfront', local: '', code: 'DT16' },
          toward: 'Expo', stops: 2, minutes: 4, leaves: '10:05', arrives: '10:09', before: 'Promenade',
        },
        { kind: 'walk', metres: 563, minutes: 10, to: '' },
      ],
    });
    expect(localTagOf(data)).toBeNull();
  });

  it('Tokyo Station to Sensoji: two trains with their line codes and station codes, the change measured in a straight line', () => {
    const transit = readTransitous(fixture('tokyo-en'), at('01:00:00'));
    expect(transit).toMatchObject({ minutes: 22, leave: '10:01', arrive: '10:23', wait: 1 });
    expect(transit.steps.map((step) => step.kind)).toEqual(['ride', 'change', 'ride', 'walk']);
    expect(transit.steps[0]).toMatchObject({ mode: 'train', line: 'JY', lineName: 'JR Yamanote Line', board: { name: 'Tōkyō', code: 'JY01' }, alight: { name: 'Akihabara', code: 'JY03' }, stops: 2, before: 'Kanda' });
    expect(transit.steps[1]).toEqual({ kind: 'change', metres: 139, minutes: 2, to: 'Akihabara' });
    expect(transit.steps[2]).toMatchObject({ line: 'TX', toward: 'Moriya', alight: { name: 'Asakusa', code: 'TX03' } });
  });

  it('Rossio to the Tower of Belem: seven legs fit the 8 steps, accents kept', () => {
    const transit = readTransitous(fixture('lisbon-belem'), at('10:00:00'));
    expect(transit.steps.map((step) => step.kind)).toEqual(['ride', 'change', 'ride', 'change', 'ride', 'walk']);
    expect(transit.steps.filter((step) => step.kind === 'ride').map((ride) => [ride.mode, ride.line, ride.toward])).toEqual([['subway', 'Vd', 'Cais do Sodré'], ['bus', '728', 'Mosteiro Jerónimos'], ['bus', '15E', 'Algés (Jardim)']]);
    expect(transit).toMatchObject({ leave: '10:01', arrive: '10:41', minutes: 40 });
  });

  it('Lisbon bus 728: a last stop with " - " in its name is written whole', () => {
    const data = fixture('lisbon-belem');
    const bus = data.itineraries.flatMap((itinerary) => itinerary.legs).find((leg) => leg.tripTo?.name === 'Restelo - Av. Descobertas');
    expect(bus).toMatchObject({ routeShortName: '728', headsign: 'Restelo - Av. Descobertas' });
    const stop = (name) => ({ name, stopId: `x_${name}`, lat: bus.from.lat, lon: bus.from.lon, tz: bus.from.tz });
    const transit = readTransitous({ itineraries: [{ legs: [{ ...bus, intermediateStops: [stop('One'), stop('Two')] }] }] }, momentOf(bus.startTime) - 60000);
    expect(transit.steps[0]).toMatchObject({ line: '728', toward: 'Restelo - Av. Descobertas' });
  });

  it('Tokyo bus 草41: the Latin headsign where the last stop has no Latin name', () => {
    const data = fixture('tokyo-en');
    const itinerary = data.itineraries.find((entry) => entry.legs.some((leg) => leg.tripTo?.name === '足立梅田町'));
    const bus = itinerary.legs.find((leg) => leg.tripTo?.name === '足立梅田町');
    expect(bus).toMatchObject({ mode: 'BUS', headsign: 'Adachi-Umedachō' });
    const ride = (over = {}) => motisDrafts({ legs: [{ ...bus, ...over }] })[0];
    expect(ride()).toMatchObject({ toward: '', headsign: 'Adachi-Umedachō' });
    expect(readTransitous({ itineraries: [itinerary] }, momentOf(itinerary.legs[0].startTime) - 60000).steps.find((step) => step.kind === 'ride' && step.mode === 'bus').toward).toBe('Adachi-Umedachō');
    // No Latin headsign either: the name of the last stop stays, in its own script.
    expect(ride({ headsign: '足立梅田町' })).toMatchObject({ toward: '足立梅田町', headsign: '' });
    expect(ride({ headsign: undefined })).toMatchObject({ toward: '足立梅田町', headsign: '' });
    // A Latin last stop is never given up for a headsign.
    expect(ride({ tripTo: { name: 'Road to Hana' }, headsign: 'Elsewhere' })).toMatchObject({ toward: 'Road to Hana', headsign: '' });
  });

  it('a short name too long for a code is the name of the line when the timetable has no long one', () => {
    const data = fixture('sg-tampines-changi');
    const change = (over) => ({ itineraries: data.itineraries.map((itinerary) => ({ ...itinerary, legs: itinerary.legs.map((leg) => (leg.mode === 'WALK' ? leg : { ...leg, ...over })) })) });
    const rideOf = (over) => readTransitous(change(over), at('02:00:00')).steps.find((step) => step.kind === 'ride');
    expect(rideOf({ routeShortName: 'Airport Express', routeLongName: '' })).toMatchObject({ line: '', lineName: 'Airport Express' });
    expect(rideOf({ routeShortName: 'Airport Express', routeLongName: 'Larch Loop' })).toMatchObject({ line: '', lineName: 'Larch Loop' });
    expect(rideOf({ routeShortName: 'Airport Express', tripShortName: 'Airport Express', routeLongName: '' })).toMatchObject({ line: '', lineName: '' });
  });

  it('Shanghai: no journey is null', () => {
    expect(fixture('empty').itineraries).toEqual([]);
    expect(readTransitous(fixture('empty'), at('02:00:00'))).toBeNull();
    expect(localTagOf(fixture('empty'))).toBeNull();
  });

  it('changes nothing it was given', () => {
    const data = fixture('sapporo-en');
    const before = JSON.stringify(data);
    readTransitous(data, at('01:00:00'), transitousLocals(fixture('sapporo-ja')));
    expect(JSON.stringify(data)).toBe(before);
  });
});

describe('readTransitous: answers that are not what was asked for', () => {
  const NOW = at('01:00:00');
  const real = () => fixture('sapporo-en');
  const withFirst = (change) => {
    const data = real();
    data.itineraries = [data.itineraries[0]];
    change(data.itineraries[0].legs, data.itineraries[0]);
    return data;
  };

  it('is null for anything that holds no journey', () => {
    for (const data of [null, undefined, '', 7, [], {}, { itineraries: null }, { itineraries: 'x' }, { itineraries: [null, 4, {}] }, { error: 'x' }]) expect(readTransitous(data, NOW), JSON.stringify(data)).toBeNull();
  });

  it('takes the next journey when the best one cannot be read', () => {
    const data = real();
    delete data.itineraries[0].legs[1].from.name;
    const transit = readTransitous(data, NOW);
    expect(transit).toMatchObject({ leave: '10:04', arrive: '10:54' });
    expect(transit.steps.map((step) => step.kind)).toEqual(['walk', 'ride', 'walk']);
  });

  it('is null when the one journey lacks a name, a time zone or a time', () => {
    const breaks = [
      (legs) => { legs[1].to.name = ''; },
      (legs) => { delete legs[1].from.tz; },
      (legs) => { legs[3].to.tz = 'Not/AZone'; },
      (legs) => { legs[3].startTime = 'soon'; },
      (legs) => { legs[1].endTime = legs[0].startTime; },
      (legs) => { legs[4].duration = -5; },
    ];
    breaks.forEach((change, index) => expect(readTransitous(withFirst(change), NOW), `break ${index}`).toBeNull());
  });

  it('writes a trip number as no line where no table knows the run', () => {
    const transit = readTransitous(withFirst((legs) => { legs[1].agencyName = 'Another Bureau'; legs[3].tripFrom.name = 'ODORI'; legs[3].tripTo.name = 'KOTONI'; }), NOW);
    expect(transit.steps[1]).toMatchObject({ mode: 'train', line: '', lineName: '' });
    expect(transit.steps[3]).toMatchObject({ mode: 'train', line: '', lineName: '', toward: 'Kotoni' });
  });

  it('never writes the number of the trip as the line, also when the timetable repeats it', () => {
    const transit = readTransitous(withFirst((legs) => { legs[1].agencyName = 'x'; legs[1].routeShortName = '1151M'; legs[1].tripShortName = '1151M'; }), NOW);
    expect(transit.steps[1].line).toBe('');
  });

  it('keeps hostile text plain and capped and takes a headsign when the run has no last stop', () => {
    const transit = readTransitous(withFirst((legs) => {
      legs[1].from.name = `SAPPORO\u202e\n<script>${'x'.repeat(200)}`;
      legs[1].from.stopCode = '../../etc';
      legs[3].routeLongName = { toString: () => 'x' };
      delete legs[3].tripTo;
      legs[3].headsign = 'ODORI to MIYANOSAWA';
      legs[3].intermediateStops = [null, { name: 7 }];
    }), NOW);
    expect(Array.from(transit.steps[1].board.name).length).toBe(80);
    expect(transit.steps[1].board.name).not.toMatch(/[\p{Cc}\u202e]/u);
    expect(transit.steps[1].board.code).toBe('');
    expect(transit.steps[3]).toMatchObject({ toward: 'Miyanosawa', stops: 3, before: '' });
  });

  it('reads the names on the signs only from stops, and never from a prototype', () => {
    const locals = transitousLocals({ itineraries: [{ legs: [{ from: { stopId: '__proto__', name: 'x' }, to: { stopId: 'a', name: '  大通 ' }, intermediateStops: [{ stopId: 'a', name: 'second' }, { name: 'no id' }, null] }, null] }, 4] });
    expect(Object.keys(locals).sort()).toEqual(['__proto__', 'a']);
    expect(locals.a).toBe('大通');
    expect(transitousLocals(null)).toEqual({});
    const transit = readTransitous(real(), NOW, { constructor: 'x' });
    expect(transit.steps[1].board.local).toBe('');
  });

  it('knows every ride mode as one of the modes of the wire and a zone for each language of signs', () => {
    for (const mode of Object.values(MOTIS_MODES)) expect(['subway', 'train', 'bus', 'tram', 'ferry', 'other']).toContain(mode);
    expect(MOTIS_MODES.WALK).toBeUndefined();
    expect(LOCAL_TAGS).toMatchObject({ 'Asia/Tokyo': 'ja', 'Asia/Shanghai': 'zh', 'Asia/Bangkok': 'th' });
    expect(localTagOf({ itineraries: [{ legs: [{ from: { tz: 'constructor' } }] }] })).toBeNull();
  });

  it('writes the draft of a journey without changing it', () => {
    const itinerary = real().itineraries[0];
    const before = JSON.stringify(itinerary);
    expect(motisDrafts(itinerary).map((draft) => draft.kind)).toEqual(['walk', 'ride', 'walk', 'ride', 'walk']);
    expect(JSON.stringify(itinerary)).toBe(before);
  });
});
