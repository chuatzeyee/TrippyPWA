// Public transport for the glasses, the part every source shares: how a name, a line, a code and
// a clock time are written, and how a draft of walks and rides is held to the contract.
// Invented stops; the real answers are read in the tests of each source.
import { describe, it, expect } from 'vitest';
import { TRANSIT_LIMITS, TRANSIT_MODES, clockAt, finishTransit, lineCode, momentOf, plainText, properName, rideMinutes, stopCode, towardOf, transitBody } from './route-transit.mjs';

const NOW = Date.parse('2026-03-02T01:00:00Z');
const at = (clock) => Date.parse(`2026-03-02T${clock}Z`);
const ZONE = 'Asia/Singapore';
const ride = (over = {}) => ({
  kind: 'ride', mode: 'bus', line: '27', lineName: 'Larch Loop', board: { name: 'Larch Row', local: '', code: '' }, alight: { name: 'Alder Gate', local: '', code: '' },
  toward: 'Alder Depot', stops: 4, before: 'Birch Lane', leavesMs: at('01:10:30'), arrivesMs: at('01:22:10'), boardZone: ZONE, alightZone: ZONE, ...over,
});
const walk = (metres, seconds, to = '') => ({ kind: 'walk', metres, seconds, to });

describe('the limits and the words', () => {
  it('holds the numbers of the contract and cannot be changed', () => {
    expect(TRANSIT_LIMITS).toMatchObject({ straightM: 300000, steps: 8, textChars: 80, lineChars: 6, foldM: 50 });
    expect(TRANSIT_MODES).toEqual(['subway', 'train', 'bus', 'tram', 'ferry', 'other']);
    expect(Object.isFrozen(TRANSIT_LIMITS) && Object.isFrozen(TRANSIT_MODES)).toBe(true);
  });

  it('keeps the three asks of one journey inside the 8 s of the function', () => {
    expect(TRANSIT_LIMITS.googleMs + TRANSIT_LIMITS.motisMs).toBeLessThanOrEqual(8000);
    expect(TRANSIT_LIMITS.namesSpareMs).toBeLessThanOrEqual(TRANSIT_LIMITS.namesMs);
  });
});

describe('plainText', () => {
  it('writes one plain line of at most 80 characters', () => {
    expect(plainText('  Larch\n Row\t\u0007 ')).toBe('Larch Row');
    expect(Array.from(plainText('x'.repeat(200))).length).toBe(80);
    expect(plainText('札幌'.repeat(60))).toBe('札幌'.repeat(40));
  });

  it('has no long dash, arrow, bullet, middle dot or hidden character', () => {
    expect(plainText('A \u2014 B \u2013 C')).toBe('A - B - C');
    expect(plainText('A \u2192 B \u00b7 C \u2022 D\u2026')).toBe('A B C D');
    expect(plainText('Lar\u200bch\u202e Row')).toBe('Lar ch Row');
  });

  it('is empty for anything that is no text', () => {
    for (const value of [undefined, null, 7, {}, [], true]) expect(plainText(value)).toBe('');
  });
});

describe('properName', () => {
  it('writes a name in capitals as a name', () => {
    expect(properName('TAMPINES EAST')).toBe('Tampines East');
    expect(properName('ONE-NORTH')).toBe('One-North');
    expect(properName('MARUYAMAKOEN')).toBe('Maruyamakoen');
    expect(properName("ST. JOHN'S / QUAY")).toBe("St. John's / Quay");
    expect(properName('ÉVORA NORTE')).toBe('Évora Norte');
  });

  it('leaves every other name as it is', () => {
    for (const name of ['Upp Changi Stn/Opp SUTD', 'Tōkyō', 'NUH', 'T3', '大通', 'Lg. Princesa', '']) expect(properName(name)).toBe(name);
  });
});

describe('lineCode, stopCode and towardOf', () => {
  it('keeps a short code and never the number of a trip', () => {
    for (const code of ['DT', '27', '15E', 'Vd', '4820', 'JY']) expect(lineCode(code)).toBe(code);
    for (const code of ['4820311', '48203', 'Downtown', '', undefined, 7]) expect(lineCode(code)).toBe('');
    expect(lineCode('草４１')).toBe('草41');
  });

  it('keeps the code of a stop as its sign shows it', () => {
    for (const code of ['DT32', '96041', 'G16', 'JY-01']) expect(stopCode(code)).toBe(code);
    for (const code of ['', 'DT 32', 'a/b', '123456789', undefined, 32]) expect(stopCode(code)).toBe('');
  });

  it('names the last stop of a run, also from a headsign that names both ends', () => {
    expect(towardOf('BUKIT PANJANG to EXPO')).toBe('Expo');
    expect(towardOf('Larch Row - Alder Depot')).toBe('Alder Depot');
    expect(towardOf('Algés (Jardim)')).toBe('Algés (Jardim)');
    expect(towardOf('Toride')).toBe('Toride');
    expect(towardOf(undefined)).toBe('');
    expect(towardOf('(Local) Toride')).toBe('Toride');
    expect(towardOf('（各停）Adachi-Umedachō')).toBe('Adachi-Umedachō');
    expect(towardOf('[Rapid] Larch Row to Alder Depot')).toBe('Alder Depot');
    expect(towardOf('(Jardim)')).toBe('(Jardim)');
  });
});

describe('clockAt and momentOf', () => {
  it('writes the clock of the place on 24 hours', () => {
    expect(clockAt(at('07:21:55'), 'Asia/Singapore')).toBe('15:21');
    expect(clockAt(at('16:00:00'), 'Asia/Tokyo')).toBe('01:00');
    expect(clockAt(at('15:00:00'), 'Asia/Tokyo')).toBe('00:00');
    expect(clockAt(Date.parse('2026-07-01T07:25:22Z'), 'Europe/Lisbon')).toBe('08:25');
  });

  it('is null without a moment or a zone', () => {
    for (const zone of ['', 'Mars/Olympus', undefined, 8, 'x'.repeat(80)]) expect(clockAt(NOW, zone)).toBeNull();
    for (const ms of [NaN, Infinity, undefined, '5']) expect(clockAt(ms, ZONE)).toBeNull();
  });

  it('reads an ISO time and nothing else', () => {
    expect(momentOf('2026-03-02T01:00:00Z')).toBe(NOW);
    for (const value of ['tomorrow', '', '12', 1770000000, null, `2026-03-02T01:00:00Z${' '.repeat(40)}`]) expect(Number.isNaN(momentOf(value))).toBe(true);
  });
});

describe('finishTransit', () => {
  it('writes a walk, a ride and a walk with the clocks of the place', () => {
    const transit = finishTransit('google', [walk(120, 100, 'Larch Row'), walk(80, 80, 'Larch Row'), ride(), walk(300, 240)], NOW);
    expect(transit).toEqual({
      source: 'google', minutes: 20, leave: '09:07', arrive: '09:27', wait: 7,
      steps: [
        { kind: 'walk', metres: 200, minutes: 3, to: 'Larch Row' },
        { kind: 'ride', mode: 'bus', line: '27', lineName: 'Larch Loop', board: { name: 'Larch Row', local: '', code: '' }, alight: { name: 'Alder Gate', local: '', code: '' }, toward: 'Alder Depot', stops: 4, minutes: 12, leaves: '09:10', arrives: '09:22', before: 'Birch Lane' },
        { kind: 'walk', metres: 300, minutes: 4, to: '' },
      ],
    });
  });

  it('does not list a walk under 50 m at either end, and still counts its time', () => {
    const transit = finishTransit('transitous', [walk(49, 60, 'Larch Row'), ride(), walk(11, 60)], NOW);
    expect(transit.steps.map((step) => step.kind)).toEqual(['ride']);
    expect(transit).toMatchObject({ leave: '09:09', arrive: '09:24', minutes: 15, wait: 9 });
    expect(finishTransit('transitous', [walk(50, 60, 'Larch Row'), ride()], NOW).steps.map((step) => step.kind)).toEqual(['walk', 'ride']);
  });

  it('calls a walk between two rides a change, however short', () => {
    const second = ride({ line: 'DT', mode: 'subway', leavesMs: at('01:30:00'), arrivesMs: at('01:40:00'), board: { name: 'ALDER GATE', local: '大通', code: 'DT32' } });
    const transit = finishTransit('transitous', [ride(), walk(16, 120, 'ALDER GATE'), second], NOW);
    expect(transit.steps.map((step) => step.kind)).toEqual(['ride', 'change', 'ride']);
    expect(transit.steps[1]).toEqual({ kind: 'change', metres: 16, minutes: 2, to: 'Alder Gate' });
    expect(transit.steps[2].board).toEqual({ name: 'Alder Gate', local: '大通', code: 'DT32' });
  });

  it('never cuts the name of the last stop of a run, and cuts a headsign only when there is no such name', () => {
    const toward = (over) => finishTransit('transitous', [ride(over)], NOW).steps[0].toward;
    expect(toward({ toward: 'Restelo - Av. Descobertas' })).toBe('Restelo - Av. Descobertas');
    expect(toward({ toward: 'Road to Hana' })).toBe('Road to Hana');
    expect(toward({ toward: 'ROAD TO HANA', headsign: 'Larch Row - Alder Depot' })).toBe('Road To Hana');
    expect(toward({ toward: '', headsign: 'Larch Row - Alder Depot' })).toBe('Alder Depot');
    expect(toward({ toward: undefined, headsign: '(Local) Larch Row to Alder Depot' })).toBe('Alder Depot');
    expect(toward({ toward: '', headsign: 7 })).toBe('');
  });

  it('says for the minutes of a ride the span of its two clocks, each cut to its minute', () => {
    const minutes = (leaves, arrives) => finishTransit('google', [ride({ leavesMs: at(leaves), arrivesMs: at(arrives) })], NOW).steps[0];
    expect(minutes('01:21:40', '01:39:10')).toMatchObject({ leaves: '09:21', arrives: '09:39', minutes: 18 });
    expect(minutes('01:21:05', '01:38:55')).toMatchObject({ leaves: '09:21', arrives: '09:38', minutes: 17 });
    expect(minutes('01:21:05', '01:21:50')).toMatchObject({ leaves: '09:21', arrives: '09:21', minutes: 0 });
    expect(minutes('15:50:30', '16:10:10')).toMatchObject({ leaves: '23:50', arrives: '00:10', minutes: 20 });
    expect(rideMinutes(at('01:10:30'), at('01:22:10'))).toBe(12);
  });

  it('fills the name of a line with no short code from a short name too long to be one', () => {
    const named = (over) => { const { line, lineName } = finishTransit('transitous', [ride(over)], NOW).steps[0]; return [line, lineName]; };
    expect(named({ line: 'Airport Express', lineName: '' })).toEqual(['', 'Airport Express']);
    expect(named({ line: 'Airport Express', lineName: undefined })).toEqual(['', 'Airport Express']);
    expect(named({ line: 'Airport Express', lineName: 'Larch Loop' })).toEqual(['', 'Larch Loop']);
    expect(named({ line: '4411502', lineName: '' })).toEqual(['', '']);
    expect(named({ line: '27', lineName: '' })).toEqual(['27', '']);
    expect(named({ line: `Airport\n${'x'.repeat(200)}`, lineName: '' })[1]).toHaveLength(80);
    expect(named({ line: 7, lineName: '' })).toEqual(['', '']);
  });

  it('writes no local name that is the name, no before on a ride of one stop, and no line name that is the line', () => {
    const transit = finishTransit('transitous', [ride({ stops: 1, lineName: '27', board: { name: 'Larch Row', local: 'larch row', code: 'x y' } })], NOW);
    expect(transit.steps[0]).toMatchObject({ before: '', lineName: '', board: { name: 'Larch Row', local: '', code: '' } });
  });

  it('reads an unknown mode as other and a trip number as no line', () => {
    const transit = finishTransit('transitous', [ride({ mode: 'rocket', line: '4820311' })], NOW);
    expect(transit.steps[0]).toMatchObject({ mode: 'other', line: '' });
  });

  it('has 8 steps at most', () => {
    const rides = (n) => Array.from({ length: n }, (_, i) => ride({ leavesMs: at(`0${1 + i}:10:00`), arrivesMs: at(`0${1 + i}:20:00`) }));
    expect(finishTransit('google', rides(8), NOW).steps.length).toBe(8);
    expect(finishTransit('google', rides(9), NOW)).toBeNull();
    expect(finishTransit('google', [walk(60, 60), ...rides(7), walk(60, 60)], NOW)).toBeNull();
  });

  it('is null without a ride, or with a ride that lacks a fact', () => {
    expect(finishTransit('google', [], NOW)).toBeNull();
    expect(finishTransit('google', [walk(500, 400)], NOW)).toBeNull();
    for (const over of [{ board: { name: '' } }, { alight: null }, { stops: 0 }, { stops: 2.5 }, { stops: undefined }, { stops: 301 }, { leavesMs: NaN }, { arrivesMs: at('01:00:00') }, { boardZone: 'Nowhere/None' }, { alightZone: undefined }]) {
      expect(finishTransit('google', [ride(over)], NOW), JSON.stringify(over)).toBeNull();
    }
  });

  it('is null for a draft that is no draft, an unknown source or no clock', () => {
    for (const drafts of [null, 'x', [null], [ride(), 'walk'], [ride(), { kind: 'fly' }], [ride(), walk(-5, 10)], [ride(), walk(NaN, 10)], [ride(), walk(10, Infinity)]]) expect(finishTransit('google', drafts, NOW)).toBeNull();
    expect(finishTransit('bing', [ride()], NOW)).toBeNull();
    for (const source of ['google', 'transitous', 'metro']) expect(finishTransit(source, [ride()], NOW).source).toBe(source);
    expect(finishTransit('google', [ride()], NaN)).toBeNull();
  });

  it('never waits a negative time and changes nothing it was given', () => {
    const drafts = [walk(120, 100, 'LARCH ROW'), ride()];
    const frozen = JSON.stringify(drafts);
    expect(finishTransit('google', drafts, at('01:30:00')).wait).toBe(0);
    expect(JSON.stringify(drafts)).toBe(frozen);
  });

  it('caps every text and keeps it plain, whatever the source sends', () => {
    const long = `Larch\u2014Row \u2192 ${'x'.repeat(300)}`;
    const transit = finishTransit('google', [walk(90, 60, long), ride({ lineName: long, toward: long, before: long, board: { name: long, local: long, code: long }, alight: { name: long } })], NOW);
    const texts = [transit.steps[0].to, ...['lineName', 'toward', 'before'].map((key) => transit.steps[1][key]), transit.steps[1].board.name, transit.steps[1].board.local, transit.steps[1].alight.name];
    for (const text of texts) {
      expect(Array.from(text).length).toBeLessThanOrEqual(80);
      expect(text).not.toMatch(/[\u2013\u2014\u2190-\u21ff\u00b7\u2022\p{Cc}]/u);
    }
    expect(transit.steps[1].board.code).toBe('');
  });
});

describe('transitBody', () => {
  it('writes the envelope of every answer and exactly the keys of the contract', () => {
    const transit = finishTransit('google', [walk(120, 100, 'Larch Row'), ride()], NOW);
    const body = transitBody({ ...transit, secret: 'x', steps: transit.steps.map((step) => ({ ...step, extra: 1 })) });
    expect(body).toBe('{"v":1,"linked":true,"ok":true,"transit":{"source":"google","minutes":15,"leave":"09:08","arrive":"09:23","wait":8,"steps":[{"kind":"walk","metres":120,"minutes":2,"to":"Larch Row"},{"kind":"ride","mode":"bus","line":"27","lineName":"Larch Loop","board":{"name":"Larch Row","local":"","code":""},"alight":{"name":"Alder Gate","local":"","code":""},"toward":"Alder Depot","stops":4,"minutes":12,"leaves":"09:10","arrives":"09:22","before":"Birch Lane"}]}}');
  });
});
