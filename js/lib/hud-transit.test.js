// The journey by public transport: the answer read with care, and what its pages say.
import { describe, it, expect } from 'vitest';
import { readTransit, readTransitAnswer, journeyRows, journeyView, stepView, stopName, rideWords, rideName, transitTime, transitShort, planRows, TRANSIT_WORDS as W, TRANSIT_STATES } from './hud-transit.js';
import { TAMPINES, BUGIS, LISBON, CHANGI, SAPPORO, TOKYO, answerOf } from './hud-transit-test-kit.js';
import { defaultHasGlyph } from './hud-text.js';
import { BANNED_GLYPH } from './plain-text.js';

const all = () => true;
const latin = (cp) => cp < 0x250;
const KIT = [TAMPINES, BUGIS, LISBON, CHANGI, SAPPORO, TOKYO];
const withStep = (journey, at, change) => ({ ...journey, steps: journey.steps.map((step, i) => (i === at ? { ...step, ...change } : step)) });

describe('readTransitAnswer', () => {
  it('reads a journey, the unlinked answer and each refusal, with what a busy function says', () => {
    expect(readTransitAnswer(answerOf(TAMPINES))).toEqual({ kind: 'transit', transit: TAMPINES });
    expect(readTransitAnswer({ v: 1, linked: false })).toEqual({ kind: 'unlinked' });
    for (const reason of ['none', 'busy', 'service', 'setup', 'far']) expect(readTransitAnswer({ v: 1, linked: true, ok: false, reason })).toEqual({ kind: 'refused', reason });
    expect(readTransitAnswer({ v: 1, linked: true, ok: false, reason: 'busy', again: 600, limit: 'day' })).toEqual({ kind: 'refused', reason: 'busy', again: 600, limit: 'day' });
  });

  it('is null for anything else: another version, an unknown reason, a walking route, no body', () => {
    for (const body of [null, 'x', [], { v: 3, linked: true, ok: true, transit: TAMPINES }, { v: 1, linked: 'yes' }, { v: 1, linked: true, ok: false, reason: 'unfound' },
      { v: 1, linked: true, ok: true }, { v: 1, linked: true, ok: true, route: { metres: 1, seconds: 1, line: [], steps: [] } }, { v: 1, linked: true, transit: TAMPINES }]) expect(readTransitAnswer(body)).toBeNull();
  });
});

describe('readTransit', () => {
  it('keeps the agreed fields alone and changes nothing it was given', () => {
    const given = { ...structuredClone(SAPPORO), extra: 'x', steps: SAPPORO.steps.map((step) => ({ ...step, trip: '4820311' })) };
    const before = JSON.stringify(given);
    expect(readTransit(given)).toEqual(SAPPORO);
    expect(JSON.stringify(given)).toBe(before);
  });

  it('is null when any field is malformed', () => {
    const bad = [
      { source: 'bing' }, { minutes: 0 }, { minutes: 3.5 }, { leave: '9:05' }, { arrive: '24:00' }, { wait: -1 }, { steps: [] }, { steps: 'x' },
      { steps: Array.from({ length: 9 }, () => TAMPINES.steps[0]) }, { steps: [null] }, { steps: [{ kind: 'fly', metres: 1, minutes: 1, to: 'x' }] },
    ].map((change) => ({ ...TAMPINES, ...change }));
    const badSteps = [
      [0, { metres: -1 }], [0, { minutes: '3' }], [0, { to: 7 }], [0, { to: 'x'.repeat(81) }], [0, { to: 'a\u0007b' }],
      [1, { mode: 'rocket' }], [1, { line: '1234567' }], [1, { lineName: null }], [1, { board: 'Tampines' }], [1, { board: { name: '', local: '', code: '' } }],
      [1, { alight: { name: 'x', local: '' } }], [1, { toward: undefined }], [1, { stops: 0 }], [1, { leaves: '15.22' }], [1, { arrives: '' }], [1, { before: 3 }],
    ].map(([at, change]) => withStep(TAMPINES, at, change));
    for (const journey of [...bad, ...badSteps, null, [], 'x']) expect(readTransit(journey)).toBeNull();
  });

  it('closes up white space and takes the dashes out as the app does, so no text needs cleaning on a page', () => {
    const read = readTransit(withStep(TAMPINES, 0, { to: '  Opp  Tampines – Stn ' }));
    expect(read.steps[0].to).toBe('Opp Tampines, Stn');
    expect(BANNED_GLYPH.test(JSON.stringify(read))).toBe(false);
  });
});

describe('the words', () => {
  it('are labelled facts, never a sentence, and the states are those of a route', () => {
    const bad = Object.entries(W).filter(([key, words]) => typeof words !== 'string' || (key !== 'other' && !words) || BANNED_GLYPH.test(words) || /[.!?;:→]|\s{2,}|^\s|\s$/.test(words) || words.split(' ').length > 5);
    expect(bad).toEqual([]);
    expect(TRANSIT_STATES.none).toBe('No route');
    expect(Object.keys(TRANSIT_STATES)).toEqual(['ready', 'asking', 'here', 'far', 'no-position', 'weak', 'offline', 'none', 'busy', 'setup', 'failed']);
  });

  it('say a time in minutes and from an hour on in hours, and a ride by its vehicle and line', () => {
    expect([0, 5, 59, 60, 65, 120].map(transitTime)).toEqual(['0 min', '5 min', '59 min', '1 h', '1 h 5 min', '2 h']);
    expect([transitTime(-1), transitTime(1.5)]).toEqual(['', '']);
    expect([0, 59, 60, 65, 85, 625].map(transitShort)).toEqual(['0 min', '59 min', '1:00 h', '1:05 h', '1:25 h', '10:25 h']);
    expect(rideWords(TAMPINES.steps[1])).toBe('Bus 27');
    expect(rideWords({ mode: 'other', line: '' })).toBe('Ride');
    expect(rideWords({ mode: 'ferry', line: '' })).toBe('Ferry');
  });

  it('name a ride with no line code by the name of its line, cut to whole words where a code would stand', () => {
    const named = (lineName, more = {}) => ({ mode: 'bus', line: '', lineName, ...more });
    expect(rideWords(named('Airport Express'))).toBe('Bus Airport Express');
    expect(rideWords(named('Airport Express', { mode: 'other' }))).toBe('Airport Express');
    expect(['Airport Express', 'Hosp. Sta. Maria - Caselas', 'Tsukuba Express Line', 'Line of the East Coast', 'Belém - Alfândega (Terminal Cruzeiros)', 'Supercalifragilistic Line', ''].map((name) => rideName(named(name))))
      .toEqual(['Airport Express', 'Hosp. Sta. Maria', 'Tsukuba Express', 'Line of the East', 'Belém', 'Supercalifragilistic', '']);
    // A ride that has a code is named by it alone.
    expect([rideName(LISBON.steps[1]), rideWords(LISBON.steps[1])]).toEqual(['', 'Bus 732']);
  });

  it('name a stop in Latin script, with the local name beside it only when the font draws it whole, and its code', () => {
    const odori = SAPPORO.steps[1].alight;
    const akihabara = TOKYO.steps[0].alight;
    expect([stopName(odori, all), stopName(odori, latin)]).toEqual(['Odori 大通', 'Odori']);
    expect(stopName(akihabara, all)).toBe('Akihabara   JY03');
    expect(stopName({ ...odori, code: 'T09' }, all)).toBe('Odori 大通   T09');
    expect(stopName({ ...odori, code: 'T09' }, all, { code: false })).toBe('Odori 大通');
    expect(stopName({ name: 'Odori', local: 'Odori', code: '' }, all)).toBe('Odori');
    expect(stopName({ ...odori, code: 'T09' }, () => { throw new Error('no font'); })).toBe('Odori   T09');
  });
});

describe('the Journey page', () => {
  it('lists every walk and ride and the wait before a ride, and the rows add up to the total', () => {
    const view = journeyView(LISBON, { hasGlyph: defaultHasGlyph, place: 'Belem Tower' });
    expect([view.total, view.unit]).toEqual(['40', 'min']);
    expect(view.rows.map((row) => [row.words, row.time, row.to])).toEqual([
      ['Walk', '1 min', 'Rossio'], ['Bus 732', '17 min', 'Hosp. Egas Moniz'], ['Wait', '4 min', 'Hosp. Egas Moniz'], ['Tram 15E', '10 min', 'Lg. Princesa'], ['Walk', '8 min', 'Belem Tower'],
    ]);
    expect(view.rows.map((row) => row.step)).toEqual([0, 1, null, 2, 3]);
    expect(view.adds).toBe(true);
    for (const journey of KIT) {
      const { rows, adds } = journeyRows(journey, all, 'The stop');
      expect([adds, rows.reduce((sum, row) => sum + row.minutes, 0)]).toEqual([true, journey.minutes]);
    }
  });

  it('never ends on a wait: minutes left over join the last walk, and a journey that ends on a ride has the folded walk to the place as its last row', () => {
    for (const journey of KIT) {
      const { rows } = journeyRows(journey, all, 'The stop');
      expect([rows.at(-1).kind, rows.at(-1).to]).toEqual(['walk', 'The stop']);
      expect(rows.every((row) => row.to !== '')).toBe(true);
    }
    // Lisbon: the last walk is 7 minutes on the wire and the times leave 1 over.
    expect([LISBON.steps.at(-1).minutes, journeyRows(LISBON, all, 'Belem Tower').rows.at(-1)]).toEqual([7, { kind: 'walk', step: 3, mode: '', line: '', name: '', words: 'Walk', minutes: 8, to: 'Belem Tower' }]);
    // Tampines by Transitous ends on bus 27 (10:08 to 10:43) and arrives 10:44: the ride keeps its timetable.
    const changi = journeyRows(CHANGI, all, 'Changi Airport');
    expect(changi.rows.map((row) => [row.words, row.minutes, row.to, row.step])).toEqual([['Walk', 4, 'Opp Tampines Stn/Int', 0], ['Bus 27', 35, 'Changi Airport PTB3', 1], ['Walk', 1, 'Changi Airport', null]]);
    const over = journeyRows({ ...BUGIS, minutes: 25 }, all, 'Gardens by the Bay');
    expect([over.adds, over.rows.map((row) => [row.kind, row.minutes])]).toEqual([true, [['ride', 13], ['walk', 12]]]);
  });

  it('says when walks outrun the timetable', () => {
    const slow = journeyRows(withStep(TAMPINES, 0, { minutes: 6 }), all);
    expect([slow.adds, slow.rows.map((row) => row.kind)]).toEqual([false, ['walk', 'ride', 'walk']]);
  });

  it('ends the last walk at the stop itself, by the title handed in, and names a boarding stop as its ride does', () => {
    expect(TAMPINES.steps.at(-1).to).toBe('');
    expect(journeyView(TAMPINES, { hasGlyph: all, place: 'Changi Airport' }).rows.map((row) => [row.words, row.time, row.to])).toEqual([
      ['Walk', '3 min', 'Opp Tampines Stn/Int'], ['Bus 27', '18 min', 'Changi Airport Ter 3'], ['Walk', '2 min', 'Changi Airport'],
    ]);
    expect(journeyView(BUGIS, { hasGlyph: all, place: 'Gardens by the Bay' }).rows.at(-1)).toMatchObject({ words: 'Walk', time: '9 min', to: 'Gardens by the Bay' });
    // Without a title the row has no place, as before.
    expect(journeyView(BUGIS, { hasGlyph: all }).rows.at(-1).to).toBe('');
    const sapporo = journeyView(SAPPORO, { hasGlyph: all, place: 'Maruyama Zoo' }).rows;
    expect(sapporo.map((row) => row.to)).toEqual(['Sapporo さっぽろ', 'Odori 大通', 'Odori 大通', 'Maruyamakoen 円山公園', 'Maruyama Zoo']);
  });

  it('shows a ride by its two times, the rule of the function, whatever minutes the answer carries', () => {
    const odd = withStep(TAMPINES, 1, { minutes: 3 });
    expect(journeyView(odd, { hasGlyph: all }).rows[1]).toMatchObject({ words: 'Bus 27', time: '18 min' });
    expect(stepView(odd, 1, { hasGlyph: all }).line).toBe('Leaves 15:21   18 min   5 stops');
    for (const journey of KIT) for (const step of journey.steps.filter((entry) => entry.kind === 'ride')) expect(step.minutes).toBe(Number(step.arrives.slice(0, 2)) * 60 + Number(step.arrives.slice(3)) - Number(step.leaves.slice(0, 2)) * 60 - Number(step.leaves.slice(3)));
  });

  it('gives every row its time in a long and a short form, and a ride with no code the name of its line', () => {
    const long = journeyView({ ...BUGIS, minutes: 107, arrive: '17:02', steps: [{ ...BUGIS.steps[0], line: '', lineName: 'Airport Express', arrives: '16:40' }, BUGIS.steps[1]] }, { hasGlyph: all, place: 'Gardens' });
    expect(long.rows.map((row) => [row.words, row.name, row.time, row.short])).toEqual([['Bus Airport Express', 'Airport Express', '1 h 25 min', '1:25 h'], ['Walk', '', '22 min', '22 min']]);
    expect(journeyView(TAMPINES, { hasGlyph: all }).rows[1]).toMatchObject({ line: '27', name: '' });
  });

  it('says Leave with the wait until then, Arrive, and the rides with their changes', () => {
    expect(journeyView(TAMPINES, { hasGlyph: all }).facts).toEqual([{ label: 'Leave', value: '15:18   In 1 min' }, { label: 'Arrive', value: '15:41' }, { label: 'Rides', value: '1   No change' }]);
    expect(journeyView(SAPPORO, { hasGlyph: all }).facts[2].value).toBe('2   1 change');
    const three = { ...SAPPORO, steps: [...SAPPORO.steps.slice(0, 4), SAPPORO.steps[2], SAPPORO.steps[3]] };
    expect(journeyView(three, { hasGlyph: all }).facts[2].value).toBe('3   2 changes');
  });

  it('counts the wait down from the minutes since the answer: In 40 min, Now, then the time alone', () => {
    const later = { ...TAMPINES, wait: 40 };
    const leave = (since) => journeyView(later, { hasGlyph: all, since }).facts[0].value;
    expect([leave(0), leave(39), leave(40), leave(41), leave(-5)]).toEqual(['15:18   In 40 min', '15:18   In 1 min', '15:18   Now', '15:18', '15:18   In 40 min']);
    expect(journeyView({ ...TAMPINES, wait: 75 }, { hasGlyph: all }).facts[0].value).toBe('15:18   In 1 h 15 min');
  });

  it('turns to hours from 100 minutes, pages its rows by four, and names where its times are from', () => {
    expect(journeyView({ ...TAMPINES, minutes: 105 }, { hasGlyph: all }).total).toBe('1:45');
    expect(journeyView({ ...TAMPINES, minutes: 105 }, { hasGlyph: all }).unit).toBe('h');
    const sapporo = journeyView(SAPPORO, { hasGlyph: all });
    expect([sapporo.rows.length, sapporo.pages, sapporo.source]).toEqual([5, 2, 'Transitous']);
    expect(sapporo.rows[1]).toMatchObject({ kind: 'ride', mode: 'subway', line: 'H', words: 'Subway H', to: 'Odori 大通' });
    expect(journeyView(TAMPINES, { hasGlyph: all }).source).toBe('Google');
    // A metro journey worked out by Trippy from a timetable file (mainland China) is read and named.
    const metro = readTransit({ ...TAMPINES, source: 'metro' });
    expect([metro.source, journeyView(metro, { hasGlyph: all }).source]).toEqual(['metro', 'Metro']);
  });

  it('adds up over midnight', () => {
    const night = { ...TAMPINES, leave: '23:55', arrive: '00:18', steps: [TAMPINES.steps[0], { ...TAMPINES.steps[1], leaves: '23:59', arrives: '00:16' }, TAMPINES.steps[2]] };
    const { rows, adds } = journeyRows(night, all);
    expect([adds, rows.map((row) => row.minutes)]).toEqual([true, [3, 1, 17, 2]]);
  });
});

describe('a Step page', () => {
  it('of a walk says how far, when to leave, where to and the ride that follows', () => {
    const view = stepView(CHANGI, 0, { hasGlyph: all });
    expect(view).toMatchObject({ n: 1, of: 2, kind: 'walk', verb: 'Walk', badge: { label: '', code: '', words: '210 m' }, line: 'Leave 10:04   4 min', end: 'First step' });
    expect(view.rows).toEqual([{ label: 'To', value: 'Opp Tampines Stn/Int   76149' }, { label: 'Then', value: 'Bus 27   Leaves 10:08' }]);
  });

  it('of a ride says its line in a badge, its timetable facts with their units, and Board, Toward, Alight, Before', () => {
    const view = stepView(CHANGI, 1, { hasGlyph: all });
    expect(view).toMatchObject({ n: 2, kind: 'ride', verb: 'Ride', badge: { label: 'Bus', code: '27', words: '' }, line: 'Leaves 10:08   35 min   5 stops' });
    expect(view.rows).toEqual([
      { label: 'Board', value: 'Opp Tampines Stn/Int   76149' }, { label: 'Toward', value: 'Hougang Ctrl Int' },
      { label: 'Alight', value: 'Changi Airport PTB3   95109' }, { label: 'Before', value: 'Bef Changi Airport PTB3' },
    ]);
  });

  it('of a ride from Google reads whole with no codes, no local names and no stop before the last: Arrives stands in that row', () => {
    const view = stepView(TAMPINES, 1, { hasGlyph: all });
    expect(view).toMatchObject({ badge: { label: 'Bus', code: '27', words: '' }, line: 'Leaves 15:21   18 min   5 stops' });
    expect(view.rows).toEqual([
      { label: 'Board', value: 'Opp Tampines Stn/Int' }, { label: 'Toward', value: 'Hougang Ctrl Int' }, { label: 'Alight', value: 'Changi Airport Ter 3' }, { label: 'Arrives', value: '15:39' },
    ]);
    expect(stepView(TAMPINES, 0, { hasGlyph: all }).rows).toEqual([{ label: 'To', value: 'Opp Tampines Stn/Int' }, { label: 'Then', value: 'Bus 27   Leaves 15:21' }]);
  });

  it('says when a ride arrives in place of Before on a ride of one stop or with no name for it, and says 1 stop', () => {
    const one = stepView(SAPPORO, 1, { hasGlyph: all });
    expect(one.line).toBe('Leaves 10:09   2 min   1 stop');
    expect(one.rows.map((row) => row.label)).toEqual(['Board', 'Toward', 'Alight', 'Arrives']);
    expect(one.rows[3].value).toBe('10:11');
    expect(one.rows[0].value).toBe('Sapporo さっぽろ');
    expect(stepView(withStep(CHANGI, 1, { before: '' }), 1, { hasGlyph: all }).rows.map((row) => row.label)).toEqual(['Board', 'Toward', 'Alight', 'Arrives']);
    expect(stepView(withStep(CHANGI, 1, { stops: 1 }), 1, { hasGlyph: all }).rows.at(-1)).toEqual({ label: 'Arrives', value: '10:43' });
  });

  it('of a change says where, the ride to board with its time, and its direction', () => {
    const view = stepView(TOKYO, 1, { hasGlyph: latin });
    expect(view).toMatchObject({ kind: 'change', verb: 'Change', badge: { label: 'Train', code: 'TX', words: '' }, line: 'Leave 10:06   2 min   140 m' });
    expect(view.rows).toEqual([{ label: 'At', value: 'Akihabara   JY03' }, { label: 'To', value: 'Akihabara   TX01' }, { label: 'Board', value: 'Train TX   Leaves 10:09' }, { label: 'Toward', value: 'Moriya' }]);
    // With no station codes the two names are one: the page says At alone, and no distance for a change on the spot.
    const odori = stepView(SAPPORO, 2, { hasGlyph: all });
    expect([odori.line, odori.rows]).toEqual(['Leave 10:11   2 min', [{ label: 'At', value: 'Odori 大通' }, { label: 'Board', value: 'Subway T   Leaves 10:13' }, { label: 'Toward', value: 'Miyanosawa' }]]);
  });

  it('of the last walk ends at the stop itself and arrives when the journey does, with the minutes left over', () => {
    const last = stepView(SAPPORO, 4, { hasGlyph: all, place: 'Maruyama Zoo' });
    expect(last).toMatchObject({ verb: 'Walk', badge: { words: '2.1 km' }, line: 'Leave 10:18   29 min', end: 'Last step' });
    expect(last.rows).toEqual([{ label: 'To', value: 'Maruyama Zoo' }, { label: 'Arrive', value: '10:47' }]);
    // Lisbon: the walk is 7 minutes on the wire, the journey arrives 08:04 and the Journey row says 8 min.
    const lisbon = stepView(LISBON, 3, { hasGlyph: all, place: 'Belem Tower' });
    expect([lisbon.line, lisbon.rows, lisbon.strip.arrive]).toEqual(['Leave 07:56   8 min', [{ label: 'To', value: 'Belem Tower' }, { label: 'Arrive', value: '08:04' }], '08:04']);
    expect(lisbon.strip.pieces.map((piece) => piece.minutes)).toEqual([1, 17, 10, 8]);
    for (const journey of KIT.filter((entry) => entry.steps.at(-1).kind === 'walk')) {
      const view = stepView(journey, journey.steps.length - 1, { hasGlyph: all, place: 'The stop' });
      expect(view.rows).toEqual([{ label: 'To', value: 'The stop' }, { label: 'Arrive', value: journey.arrive }]);
    }
    // Without a title the To row is left out, never empty.
    expect(stepView(BUGIS, 1, { hasGlyph: all }).rows).toEqual([{ label: 'Arrive', value: '15:37' }]);
  });

  it('of a ride with no line code has the name of its line under its vehicle, and with no name its vehicle in words', () => {
    const named = stepView(withStep(TAMPINES, 1, { line: '', lineName: 'Airport Express' }), 1, { hasGlyph: all });
    expect(named.badge).toEqual({ label: 'Bus', code: '', words: 'Airport Express' });
    expect(stepView(withStep(TAMPINES, 1, { line: '', lineName: 'Airport Express' }), 0, { hasGlyph: all }).rows[1]).toEqual({ label: 'Then', value: 'Bus Airport Express   Leaves 15:21' });
    expect(stepView(withStep(TAMPINES, 1, { line: '', lineName: '', mode: 'ferry' }), 1, { hasGlyph: all }).badge).toEqual({ label: '', code: '', words: 'Ferry' });
    expect(stepView(withStep(TAMPINES, 1, { line: '', lineName: '', mode: 'other' }), 1, { hasGlyph: all }).badge).toEqual({ label: '', code: '', words: '' });
  });

  it('has its line of facts in a short form too, for a ride of an hour or more', () => {
    const long = stepView(withStep(CHANGI, 1, { arrives: '11:13', stops: 9 }), 1, { hasGlyph: all });
    expect([long.line, long.tight]).toEqual(['Leaves 10:08   1 h 5 min   9 stops', 'Leaves 10:08   1:05 h   9 stops']);
    const short = stepView(CHANGI, 1, { hasGlyph: all });
    expect(short.tight).toBe(short.line);
  });

  it('has the whole journey as a strip with the step in hand marked, and holds the step to those there are', () => {
    const view = stepView(SAPPORO, 3, { hasGlyph: all });
    expect(view.strip).toEqual({ leave: '10:01', arrive: '10:47', pieces: [
      { kind: 'walk', minutes: 8, here: false }, { kind: 'ride', minutes: 2, here: false }, { kind: 'change', minutes: 2, here: false }, { kind: 'ride', minutes: 5, here: true }, { kind: 'walk', minutes: 29, here: false },
    ] });
    expect([stepView(SAPPORO, 99, { hasGlyph: all }).n, stepView(SAPPORO, -3, { hasGlyph: all }).n, stepView(SAPPORO, null, { hasGlyph: all }).n]).toEqual([5, 1, 1]);
    expect(stepView({ ...BUGIS, steps: [BUGIS.steps[0]] }, 0, { hasGlyph: all }).end).toBe('');
  });

  it('never has two bare numbers side by side: every figure of a line has its unit or its label', () => {
    for (const journey of KIT) {
      journey.steps.forEach((unused, i) => {
        const view = stepView(journey, i, { hasGlyph: all, place: 'The stop' });
        for (const line of [view.line, view.tight]) expect(line).not.toMatch(/(^| {3})\d+( {3}|$)/);
        for (const row of view.rows) expect(row.value).not.toMatch(/\d {3}\d\d:\d\d/);
        expect(view.rows.length).toBeLessThanOrEqual(4);
        expect(view.rows.every((row) => row.value !== '')).toBe(true);
      });
    }
  });
});

describe('planRows', () => {
  it('says the plan’s own way as Plan, From and To, and nothing without one'.replace('’', ' '), () => {
    expect(planRows({ word: 'Bus', line: '96', duration: '12 min', from: 'Mill Lane', to: 'Harbour St' })).toEqual([{ label: 'Plan', value: 'Bus 96   12 min' }, { label: 'From', value: 'Mill Lane' }, { label: 'To', value: 'Harbour St' }]);
    expect(planRows({ word: 'Walk', line: '', duration: '', from: '', to: '' })).toEqual([{ label: 'Plan', value: 'Walk' }]);
    expect([planRows(null), planRows(undefined), planRows('bus')]).toEqual([[], [], []]);
  });
});

describe('the bare form of a step line', () => {
  it('leaves the label off its first fact and keeps every fact, for a line too wide with it', async () => {
    const kit = await import('./hud-transit-test-kit.js');
    const { stepView } = await import('./hud-transit.js');
    const journeys = Object.values(kit).filter((made) => made && Array.isArray(made.steps));
    const rides = journeys.flatMap((journey) => journey.steps.map((step, i) => (step.kind === 'ride' ? stepView(journey, i, { hasGlyph: () => true, place: 'Stop' }) : null))).filter(Boolean);
    expect(rides.length).toBeGreaterThan(0);
    for (const made of rides) {
      expect(made.bare).not.toMatch(/^Leaves /);
      expect(made.bare.split('   ')).toHaveLength(made.tight.split('   ').length);
    }
  });
});

describe('the From fact of a journey that starts elsewhere', () => {
  it('stands in place of Rides: the last position with its age, or the stop before by name', async () => {
    const kit = await import('./hud-transit-test-kit.js');
    const { journeyView } = await import('./hud-transit.js');
    const journey = Object.values(kit).find((made) => made && Array.isArray(made.steps));
    const third = (from) => journeyView(journey, { hasGlyph: () => true, from }).facts[2];
    expect(third(null).label).toBe('Rides');
    expect(third({ kind: 'last', ago: 12 })).toEqual({ label: 'From', value: 'Last position   12 min ago' });
    expect(third({ kind: 'prior', name: 'Mill Lane Market' })).toEqual({ label: 'From', value: 'Mill Lane Market' });
    expect(third({ kind: 'prior', name: '' })).toEqual({ label: 'From', value: 'Stop before' });
  });
});
