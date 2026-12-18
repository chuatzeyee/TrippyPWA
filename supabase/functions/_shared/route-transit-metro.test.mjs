// Public transport for the glasses, the metro planned here from a timetable file: the service
// day, the walk to and from a station, the change times, the names of a ride, and that a file
// that is no timetable gives no journey and no error. An invented timetable of six lines; only
// the names the planner itself knows (Longyang Road, Maglev, the route of Suzhou Line 3, 唯亭)
// are real.
import { describe, it, expect } from 'vitest';
import { finishTransit } from './route-transit.mjs';
import { METRO, inMetroArea, inMetroReach, isMetroData, planMetro } from './route-transit-metro.mjs';

const STOPS = [
  ['Alder', '桤木', 31.0, 121.0], ['Birch', '桦', 31.0, 121.02], ['Longyang Road', '龙阳路', 31.0, 121.04], ['Dune', '沙丘', 31.0, 121.06],
  ['Elm', '榆', 31.02, 121.02], ['Fir', '冷杉', 30.98, 121.02], ['Pudong', '浦东', 31.0, 121.1],
  // 222 m north of Dune: another stop, reached on foot.
  ['Gate', '门', 31.002, 121.06], ['Hill', '山', 31.02, 121.06],
  ['West', '西', 31.2, 120.7], ['Weiting', '唯亭', 31.2, 120.78], ['East', '东', 31.2, 120.8],
  ['Jade', '玉', 31.1, 121.2], ['Kite', '鸢', 31.1, 121.205], ['Lime', '青柠', 31.105, 121.2025],
];
const at = (name) => ({ lat: STOPS.find((stop) => stop[0] === name)[2], lng: STOPS.find((stop) => stop[0] === name)[3] });
const DATA = Object.freeze({
  v: 1, built: '2026-12-18', zone: 'Asia/Shanghai', box: [30.9, 120.6, 31.3, 121.3], stops: STOPS,
  lines: [['SHMW01A', 'Line 1', 'To Dune'], ['SHMW02A', 'Line 2', 'To Fir'], ['SHMWCFA', 'Maglev', 'To Pudong'], ['SHMW09A', 'Line 9', 'To Hill'], ['SHMW04A', 'Line 4', 'Outer loop'], ['SUMW03A', 'Line 3', 'To East']],
  // Every day; Monday to Friday, and Saturday 19 December but not Monday 21 December.
  services: [['1111111', 20000101, 99991231, [], []], ['1111100', 20000101, 99991231, [20261219], [20261221]]],
  seqs: [[0, 1, 2, 3], [4, 1, 5], [2, 6], [7, 8], [12, 13, 14, 12], [9, 10, 11]],
  patterns: [
    // Line 1: 10:00, 10:10, 10:20, and 23:58, which is at Longyang Road at 00:04 and at Dune at 00:07.
    [0, 0, 0, [600, 610, 620, 1438], [0, 3, 6, 9]],
    // Line 2 on weekdays, at Birch at 10:05, 10:09 and 10:19; it waits a minute there.
    [1, 1, 1, [601, 605, 615], [0, 3, 8], [0, 4, 8]],
    [2, 0, 2, [610, 616], [0, 8]],
    [3, 0, 3, [612, 615, 618, 625, 630], [0, 5]],
    [4, 0, 4, [600, 630], [0, 2, 4, 6]],
    [5, 0, 5, [600, 610], [0, 5, 8]],
  ],
});
const ms = (local) => Date.parse(`${local}:00+08:00`);
// Two minutes before the trains of 10:00: the time from the street to the platform.
const FRIDAY_0958 = ms('2026-12-18T09:58');
const rides = (drafts) => drafts.filter((draft) => draft.kind === 'ride');
const clock = (value) => new Date(value + 8 * 3600000).toISOString().slice(11, 16);
const without = (key) => Object.fromEntries(Object.entries(DATA).filter(([name]) => name !== key));

describe('inMetroArea', () => {
  it('is the box of the file', () => {
    expect(inMetroArea(DATA, at('Alder'))).toBe(true);
    expect(inMetroArea(DATA, { lat: 30.9, lng: 121.3 })).toBe(true);
    for (const point of [{ lat: 30.89, lng: 121 }, { lat: 31.31, lng: 121 }, { lat: 31, lng: 120.59 }, { lat: 31, lng: 121.31 }, { lat: 1.3, lng: 103.8 }, { lat: NaN, lng: 121 }, null, {}]) {
      expect(inMetroArea(DATA, point), JSON.stringify(point)).toBe(false);
    }
    expect(inMetroArea(null, at('Alder'))).toBe(false);
    expect(inMetroArea({ box: [30, 120, 32, 122] }, at('Alder'))).toBe(false);
  });
});

describe('inMetroReach', () => {
  it('is a box around the two cities, known without the file', () => {
    for (const point of [{ lat: 31.23, lng: 121.47 }, { lat: 31.3, lng: 120.6 }, { lat: 30.7, lng: 121.34 }]) expect(inMetroReach(point)).toBe(true);
    for (const point of [{ lat: 35.68, lng: 139.77 }, { lat: 1.3, lng: 103.8 }, { lat: 39.9, lng: 116.4 }, { lat: 30.25, lng: 120.16 }, { lat: NaN, lng: 121 }, null]) expect(inMetroReach(point), JSON.stringify(point)).toBe(false);
  });
});

describe('planMetro: one ride', () => {
  it('rides one train through the stops between, and names it as the wire wants', () => {
    const drafts = planMetro(DATA, at('Alder'), at('Dune'), FRIDAY_0958);
    expect(drafts).toEqual([
      { kind: 'walk', metres: 0, seconds: 0, to: 'Alder' },
      {
        kind: 'ride', mode: 'subway', line: '1', lineName: 'Line 1', board: { name: 'Alder', local: '桤木', code: '' }, alight: { name: 'Dune', local: '沙丘', code: '' },
        toward: 'Dune', headsign: '', stops: 3, before: 'Longyang Road', leavesMs: ms('2026-12-18T10:00'), arrivesMs: ms('2026-12-18T10:09'), boardZone: 'Asia/Shanghai', alightZone: 'Asia/Shanghai',
      },
      { kind: 'walk', metres: 0, seconds: 0, to: '' },
    ]);
    expect(finishTransit('metro', drafts, FRIDAY_0958)).toMatchObject({ source: 'metro', minutes: 9, leave: '10:00', arrive: '10:09', wait: 2, steps: [{ kind: 'ride', line: '1', stops: 3, minutes: 9, before: 'Longyang Road' }] });
  });

  it('walks to and from a station, 1.3 times the straight line at 75 m a minute', () => {
    // 0.004 of a degree of latitude is 445 m: 578 m on foot, 463 s. The 10:00 is gone.
    const drafts = planMetro(DATA, { lat: 31.004, lng: 121.0 }, { lat: 30.997, lng: 121.02 }, FRIDAY_0958);
    expect(drafts.map((draft) => draft.kind)).toEqual(['walk', 'ride', 'walk']);
    expect(drafts[0]).toEqual({ kind: 'walk', metres: 578, seconds: 463, to: 'Alder' });
    expect(drafts[1]).toMatchObject({ board: { name: 'Alder' }, alight: { name: 'Birch' }, stops: 1, before: '', leavesMs: ms('2026-12-18T10:10') });
    expect(drafts[2]).toEqual({ kind: 'walk', metres: 434, seconds: 347, to: '' });
    expect(finishTransit('metro', drafts, FRIDAY_0958)).toMatchObject({ leave: '10:02', arrive: '10:19', wait: 4, steps: [{ kind: 'walk', to: 'Alder' }, { kind: 'ride' }, { kind: 'walk', to: '' }] });
  });

  it('has no journey more than 30 minutes on foot from a station, at either end', () => {
    // 1730 m in a straight line is the 30 minutes.
    expect(planMetro(DATA, { lat: 31.015, lng: 121.0 }, at('Dune'), ms('2026-12-18T09:30'))).not.toBeNull();
    expect(planMetro(DATA, { lat: 31.016, lng: 121.0 }, at('Dune'), ms('2026-12-18T09:30'))).toBeNull();
    expect(planMetro(DATA, at('Alder'), { lat: 31.0, lng: 121.079 }, FRIDAY_0958)).toBeNull();
  });

  it('gives 2 minutes from the street to the platform before the first train', () => {
    expect(rides(planMetro(DATA, at('Alder'), at('Dune'), ms('2026-12-18T09:58')))[0].leavesMs).toBe(ms('2026-12-18T10:00'));
    expect(rides(planMetro(DATA, at('Alder'), at('Dune'), ms('2026-12-18T09:59')))[0].leavesMs).toBe(ms('2026-12-18T10:10'));
    expect(METRO.entryMin).toBe(2);
  });

  it('boards an earlier train at a later stop of the same line', () => {
    // 1716 m from Alder (30 minutes on foot, the 10:10 there) and 190 m from Birch, where the 10:00 calls at 10:03.
    const drafts = planMetro(DATA, { lat: 31.0, lng: 121.018 }, at('Dune'), ms('2026-12-18T09:30'));
    expect(rides(drafts)).toHaveLength(1);
    expect(rides(drafts)[0]).toMatchObject({ board: { name: 'Birch' }, leavesMs: ms('2026-12-18T10:03'), arrivesMs: ms('2026-12-18T10:09') });
  });

  it('does not end with a walk from a stop reached on foot', () => {
    // 1754 m from Dune, too far, and 1645 m from Gate, which is a change on foot from Dune and no way out of it.
    expect(planMetro(DATA, at('Alder'), { lat: 31.0085, lng: 121.0755 }, FRIDAY_0958)).toBeNull();
  });

  it('has none where walking the whole way is no slower', () => {
    // Jade to Kite is 477 m: 8 minutes on foot. At 10:00 the train is there at 10:02; at 10:01 the next is the 10:30.
    expect(rides(planMetro(DATA, at('Jade'), at('Kite'), FRIDAY_0958))).toHaveLength(1);
    expect(planMetro(DATA, at('Jade'), at('Kite'), ms('2026-12-18T10:01'))).toBeNull();
    // 190 m past Kite, 12 minutes on foot the whole way: the 10:00 and a walk is there sooner, the 10:30 is not.
    const past = { lat: 31.1, lng: 121.207 };
    expect(rides(planMetro(DATA, at('Jade'), past, FRIDAY_0958))).toHaveLength(1);
    expect(planMetro(DATA, at('Jade'), past, ms('2026-12-18T10:01'))).toBeNull();
  });

  it('is given though walking the whole way would be there a little sooner: a ride was asked for', () => {
    // Alder to Birch is 2478 m on foot, 33 minutes. At 23:27 the walk is there at 00:00, the 23:58 at 00:01.
    const drafts = planMetro(DATA, at('Alder'), at('Birch'), ms('2026-12-18T23:27'));
    expect(drafts).not.toBeNull();
    expect(drafts.map((draft) => [draft.kind, draft.seconds ?? clock(draft.arrivesMs)])).toEqual([['walk', 0], ['ride', '00:01'], ['walk', 0]]);
    expect(finishTransit('metro', drafts, ms('2026-12-18T23:27'))).toMatchObject({ leave: '23:58', arrive: '00:01' });
    // With a walk at each end, too, the two shorter than the whole way: 578 m to Alder and 578 m from Birch, there at 00:09.
    const north = planMetro(DATA, { lat: 31.004, lng: 121.0 }, { lat: 31.004, lng: 121.02 }, ms('2026-12-18T23:27'));
    expect(north.map((draft) => [draft.kind, draft.seconds ?? clock(draft.arrivesMs)])).toEqual([['walk', 463], ['ride', '00:01'], ['walk', 463]]);
  });

  it('has none whose own walks add up to the walk of the whole way, or more', () => {
    // 1001 m north of Alder and of Birch: 17 minutes on foot at each end, 33 the whole way.
    const from = { lat: 31.009, lng: 121.0 };
    const to = { lat: 31.009, lng: 121.02 };
    expect(planMetro(DATA, from, to, FRIDAY_0958)).toBeNull();
    expect(planMetro(DATA, from, to, ms('2026-12-18T09:30'))).toBeNull();
    // A little nearer the stations the walks are the shorter, and the 10:20 is the journey.
    const drafts = planMetro(DATA, { lat: 31.008, lng: 121.0 }, { lat: 31.008, lng: 121.02 }, FRIDAY_0958);
    expect(drafts.map((draft) => draft.kind)).toEqual(['walk', 'ride', 'walk']);
    expect(rides(drafts)[0]).toMatchObject({ board: { name: 'Alder' }, alight: { name: 'Birch' }, leavesMs: ms('2026-12-18T10:20') });
  });

  it('names a loop by its direction, and a line with a name by the name', () => {
    expect(rides(planMetro(DATA, at('Jade'), at('Lime'), FRIDAY_0958))[0]).toMatchObject({ mode: 'subway', line: '4', lineName: 'Line 4', toward: 'Outer loop', stops: 2, before: 'Kite' });
    expect(rides(planMetro(DATA, at('Longyang Road'), at('Pudong'), FRIDAY_0958))[0]).toMatchObject({ mode: 'train', line: '', lineName: 'Maglev', toward: 'Pudong', stops: 1 });
    expect(METRO.trains).toEqual(['Maglev', 'Jinshan Railway', 'Airport Link Line']);
  });

  it('reads Suzhou Line 3 as Line 11 for a ride that boards at Weiting or east of it', () => {
    expect(rides(planMetro(DATA, at('West'), at('East'), FRIDAY_0958))[0]).toMatchObject({ line: '3', lineName: 'Line 3', toward: 'East', stops: 2 });
    expect(rides(planMetro(DATA, at('Weiting'), at('East'), FRIDAY_0958))[0]).toMatchObject({ line: '11', lineName: 'Line 11', toward: 'East', stops: 1 });
    const other = { ...DATA, lines: DATA.lines.map((line) => (line[0] === 'SUMW03A' ? ['SUMW05A', 'Line 5', 'To East'] : line)) };
    expect(rides(planMetro(other, at('Weiting'), at('East'), FRIDAY_0958))[0]).toMatchObject({ line: '5', lineName: 'Line 5' });
  });
});

describe('planMetro: changes', () => {
  it('gives a change in one station 4 minutes', () => {
    // At Birch at 10:03. Line 2 leaves at 10:05 (too soon) and 10:09.
    const drafts = planMetro(DATA, at('Alder'), at('Fir'), FRIDAY_0958);
    expect(drafts.map((draft) => draft.kind)).toEqual(['walk', 'ride', 'ride', 'walk']);
    expect(rides(drafts).map((ride) => [ride.lineName, ride.board.name, clock(ride.leavesMs), ride.alight.name, clock(ride.arrivesMs)])).toEqual([['Line 1', 'Alder', '10:00', 'Birch', '10:03'], ['Line 2', 'Birch', '10:09', 'Fir', '10:13']]);
    expect(METRO.changeMin).toBe(4);
  });

  it('gives a change out of the station the minutes of the table', () => {
    // At Longyang Road at 10:06. The Maglev leaves at 10:10 (4 minutes would do) and 10:16.
    const drafts = planMetro(DATA, at('Alder'), at('Pudong'), FRIDAY_0958);
    expect(rides(drafts).map((ride) => [ride.lineName, clock(ride.leavesMs)])).toEqual([['Line 1', '10:00'], ['Maglev', '10:16']]);
    // The same stop without the Maglev is a change like any other.
    const plain = { ...DATA, lines: DATA.lines.map((line) => (line[1] === 'Maglev' ? ['SHMW07A', 'Line 7', 'To Pudong'] : line)) };
    expect(rides(planMetro(plain, at('Alder'), at('Pudong'), FRIDAY_0958)).map((ride) => clock(ride.leavesMs))).toEqual(['10:00', '10:10']);
    expect(METRO.changes).toEqual(expect.arrayContaining([['Shanghai Railway Station', '', 8], ['Longyang Road', 'Maglev', 8], ['Hongqiao Airport Terminal 2', 'Airport Link Line', 8], ['Pudong Airport Terminal 1 & 2', 'Airport Link Line', 8]]));
  });

  it('walks between two stops no more than 500 m apart, and adds 4 minutes', () => {
    // At Dune at 10:09, 289 m and 231 s to Gate, 4 minutes more: 10:16:51. Line 9 leaves at 10:15 and 10:18.
    const drafts = planMetro(DATA, at('Alder'), at('Hill'), FRIDAY_0958);
    expect(drafts.map((draft) => draft.kind)).toEqual(['walk', 'ride', 'walk', 'ride', 'walk']);
    expect(drafts[2]).toEqual({ kind: 'walk', metres: 289, seconds: 231, to: 'Gate' });
    expect(drafts[3]).toMatchObject({ lineName: 'Line 9', board: { name: 'Gate', local: '门' }, leavesMs: ms('2026-12-18T10:18'), arrivesMs: ms('2026-12-18T10:23') });
    expect(finishTransit('metro', drafts, FRIDAY_0958).steps.map((step) => step.kind)).toEqual(['ride', 'change', 'ride']);
    expect(METRO.linkM).toBe(500);
  });
});

describe('planMetro: more rides', () => {
  // Alder to Dune in one ride of 20 minutes, or by Birch in two.
  const two = (leaves, minutes) => ({ ...DATA, seqs: [[0, 3], [0, 1], [1, 3]], patterns: [[0, 0, 0, [600], [0, 20]], [1, 0, 1, [600], [0, 3]], [3, 0, 2, [leaves], [0, minutes]]] });
  const linesOf = (data) => rides(planMetro(data, at('Alder'), at('Dune'), FRIDAY_0958)).map((ride) => ride.lineName);

  it('takes one ride more only to be there 3 minutes sooner', () => {
    // The second train leaves Birch at 10:08; there at 10:20 as the one ride, at 10:18, at 10:17.
    expect(linesOf(two(608, 12))).toEqual(['Line 1']);
    expect(linesOf(two(608, 10))).toEqual(['Line 1']);
    expect(linesOf(two(608, 9))).toEqual(['Line 2', 'Line 9']);
    expect(METRO.gainMin).toBe(3);
  });

  it('rides three trains, and five at most', () => {
    // Line 2 to Birch at 10:04, Line 1 on at 10:13, at Dune at 10:19, on foot to Gate, Line 9 at 10:30.
    const drafts = planMetro(DATA, at('Elm'), at('Hill'), FRIDAY_0958);
    expect(rides(drafts).map((ride) => [ride.lineName, clock(ride.leavesMs)])).toEqual([['Line 2', '10:01'], ['Line 1', '10:13'], ['Line 9', '10:30']]);
    expect(METRO.rides).toBe(5);
  });

  it('gives the long change to a train that came by the named line too', () => {
    // A Maglev from Pudong at Longyang Road at 10:00: Line 1 calls at 10:06 (4 minutes would do) and 10:16.
    const back = { ...DATA, seqs: [...DATA.seqs, [6, 2]], patterns: [...DATA.patterns, [2, 0, 6, [592], [0, 8]]] };
    expect(rides(planMetro(back, at('Pudong'), at('Dune'), ms('2026-12-18T09:50'))).map((ride) => [ride.lineName, clock(ride.leavesMs)])).toEqual([['Maglev', '09:52'], ['Line 1', '10:16']]);
  });
});

describe('planMetro: the service day', () => {
  it('reads the weekdays, the added and the removed dates', () => {
    const line2 = (local) => planMetro(DATA, at('Elm'), at('Fir'), ms(local));
    expect(line2('2026-12-18T10:00')).not.toBeNull();
    // Saturday 19 December is added, Sunday is no weekday, Monday 21 December is removed.
    expect(line2('2026-12-19T10:00')).not.toBeNull();
    expect(line2('2026-12-20T10:00')).toBeNull();
    expect(line2('2026-12-21T10:00')).toBeNull();
    expect(line2('2026-12-22T10:00')).not.toBeNull();
    const ended = { ...DATA, services: [DATA.services[0], ['1111100', 20000101, 20261217, [], []]] };
    expect(planMetro(ended, at('Elm'), at('Fir'), FRIDAY_0958)).toBeNull();
  });

  it('takes the day in the zone of the file, not in UTC', () => {
    // 01:00 on Saturday in Shanghai is still Friday in UTC: the trains of Saturday morning are far off.
    expect(planMetro(DATA, at('Alder'), at('Dune'), ms('2026-12-19T01:00'))).toBeNull();
    expect(rides(planMetro(DATA, at('Alder'), at('Dune'), ms('2026-12-19T09:30')))[0].leavesMs).toBe(ms('2026-12-19T10:00'));
  });

  it('rides a train of the day before that runs past midnight', () => {
    const drafts = planMetro(DATA, at('Longyang Road'), at('Dune'), ms('2026-12-19T00:00'));
    expect(rides(drafts)[0]).toMatchObject({ leavesMs: ms('2026-12-19T00:04'), arrivesMs: ms('2026-12-19T00:07'), stops: 1 });
    expect(finishTransit('metro', drafts, ms('2026-12-19T00:00'))).toMatchObject({ leave: '00:04', arrive: '00:07', wait: 4 });
    // Boarded before midnight, there after it.
    expect(rides(planMetro(DATA, at('Alder'), at('Dune'), ms('2026-12-18T23:50')))[0]).toMatchObject({ leavesMs: ms('2026-12-18T23:58'), arrivesMs: ms('2026-12-19T00:07') });
  });

  it('reads the day before by its own date: the last train of a Friday runs on Saturday morning only', () => {
    const fridays = { ...DATA, services: [...DATA.services, ['0000100', 20000101, 99991231, [], []]], patterns: [[0, 2, 0, [1438], [0, 3, 6, 9]]] };
    expect(rides(planMetro(fridays, at('Longyang Road'), at('Dune'), ms('2026-12-19T00:00')))[0].leavesMs).toBe(ms('2026-12-19T00:04'));
    expect(planMetro(fridays, at('Longyang Road'), at('Dune'), ms('2026-12-20T00:00'))).toBeNull();
    expect(planMetro(fridays, at('Longyang Road'), at('Dune'), ms('2026-12-18T00:00'))).toBeNull();
  });

  it('has no journey after the last train: it does not wait for the morning', () => {
    expect(planMetro(DATA, at('Alder'), at('Dune'), ms('2026-12-18T23:57'))).toBeNull();
    expect(planMetro(DATA, at('Longyang Road'), at('Dune'), ms('2026-12-19T00:03'))).toBeNull();
    // Two hours on the platform is the longest wait: at 07:58 the 10:00 is taken, at 07:57 it is not.
    expect(planMetro(DATA, at('Alder'), at('Pudong'), ms('2026-12-18T07:58'))).not.toBeNull();
    expect(planMetro(DATA, at('Alder'), at('Pudong'), ms('2026-12-18T07:57'))).toBeNull();
  });
});

describe('planMetro: what it is given', () => {
  it('has no journey outside what the lines reach, and none for a point or a moment that is none', () => {
    expect(planMetro(DATA, at('Alder'), at('West'), FRIDAY_0958)).toBeNull();
    for (const point of [null, {}, { lat: '31', lng: 121 }, { lat: NaN, lng: 121 }]) {
      expect(planMetro(DATA, point, at('Dune'), FRIDAY_0958)).toBeNull();
      expect(planMetro(DATA, at('Alder'), point, FRIDAY_0958)).toBeNull();
    }
    for (const now of [NaN, Infinity, '1', undefined, 9e15]) expect(planMetro(DATA, at('Alder'), at('Dune'), now)).toBeNull();
  });

  it('gives null, and never throws, for a file that is no timetable', () => {
    const swap = (key, value) => ({ ...DATA, [key]: value });
    const pattern = (value) => swap('patterns', [value]);
    const bad = [
      null, undefined, 7, 'x', [], {}, swap('v', 2), swap('zone', 'Mars/Olympus'), swap('zone', 7), swap('box', [30, 120, 32]), swap('box', [30, 120, 32, '122']),
      without('stops'), without('lines'), without('services'), without('seqs'), without('patterns'),
      swap('stops', []), swap('stops', [['Alder', '桤木', 31, '121']]), swap('stops', [['Alder', 31, 121]]), swap('stops', [null]), swap('stops', { length: 15 }), swap('stops', Array.from({ length: 5001 }, (_, index) => ['Alder', '桤木', index / 100, 121])),
      swap('lines', [['SHMW01A', 'Line 1']]), swap('lines', [null]),
      swap('services', [['11111', 20000101, 99991231, [], []]]), swap('services', [['1111111', 20000101, 99991231, [], null]]), swap('services', [['1111111', 20000101, 99991231, ['x'], []]]),
      swap('seqs', [[0, 99]]), swap('seqs', [[0]]), swap('seqs', [[0, 1.5]]), swap('seqs', [null]),
      pattern(null), pattern([0, 0, 0, [600]]), pattern([9, 0, 0, [600], [0, 3, 6, 9]]), pattern([0, 9, 0, [600], [0, 3, 6, 9]]), pattern([0, 0, 9, [600], [0, 3, 6, 9]]),
      pattern([0, 0, 0, [600], [0, 3, 6]]), pattern([0, 0, 0, ['600'], [0, 3, 6, 9]]), pattern([0, 0, 0, 600, [0, 3, 6, 9]]), pattern([0, 0, 0, [600], [0, 3, null, 9]]),
      pattern([0, 0, 0, [600], [0, 3, 6, 9], [0, 3, 6]]), pattern([0, 0, 0, [600], [0, 3, 6, 9], 'x']), pattern([0, 0, 0, [Infinity], [0, 3, 6, 9]]),
    ];
    for (const data of bad) {
      expect(isMetroData(data), JSON.stringify(data)?.slice(0, 80)).toBe(false);
      expect(planMetro(data, at('Alder'), at('Dune'), FRIDAY_0958)).toBeNull();
      expect(inMetroArea(data, at('Alder'))).toBe(false);
    }
    expect(isMetroData(DATA)).toBe(true);
  });

  it('ends on a timetable that is wrong but well formed', () => {
    // Times that run backwards, departures out of order, a run that is one stop again and again.
    const odd = { ...DATA, seqs: [[0, 1, 0, 1], ...DATA.seqs.slice(1)], patterns: [[0, 0, 0, [620, 600, -5, 1e9], [0, -3, 2, -9]], ...DATA.patterns.slice(1)] };
    expect(isMetroData(odd)).toBe(true);
    expect(() => planMetro(odd, at('Alder'), at('Birch'), FRIDAY_0958)).not.toThrow();
  });

  it('changes nothing it is given', () => {
    const data = JSON.parse(JSON.stringify(DATA));
    const from = Object.freeze(at('Alder'));
    planMetro(data, from, Object.freeze(at('Hill')), FRIDAY_0958);
    expect(data).toEqual(JSON.parse(JSON.stringify(DATA)));
  });
});
