// day-sky-rows.js: the sunrise, sunset and temperature shift rows of an open day's stop list.
import { describe, it, expect, afterEach } from 'vitest';
import { daySkyRows, mergeSkyRows, skyRowHtml, daySkySlots } from './day-sky-rows.js';
import { setDisplayPrefs } from '../../lib/locale.js';
import { parseHtml, all, textOf, classesOf, isElement } from '../fixtures/checks/html-tree.js';

const BANNED = /[–—·•…→]/;
const SAPPORO = { latitude: 43.0618, longitude: 141.3545 };
const stop = (start_time, place = {}) => ({ id: `s-${start_time}`, title: 'Stop', start_time, ...place });
const TRIP = { timezone: 'Asia/Tokyo', wizard_state: { destination: { lat: 43.0618, lng: 141.3545, timezone: 'Asia/Tokyo' } } };
const WINTER_DAY = {
  date: '2027-01-14', weather: { lowC: -12, highC: -4, condition: 'snow' },
  activities: [stop('09:30', SAPPORO), stop('12:15'), stop('19:00', SAPPORO)],
};
const kinds = (rows) => rows.map((row) => row.kind);

afterEach(() => setDisplayPrefs({ timeFormat: '12h', temperatureUnit: 'C' }));

describe('daySkyRows', () => {
  it('gives sunrise, the shifts and sunset in time order, with the estimate at each', () => {
    const rows = daySkyRows(WINTER_DAY, TRIP);
    expect(rows.map((row) => [row.kind, row.time])).toEqual([['sunrise', '07:04'], ['warmer', rows[1].time], ['sunset', '16:23']]);
    expect(rows[0].tempC).toBe(-12);
    expect(rows[1].time > '09:30' && rows[1].time < '14:30').toBe(true);
    expect(rows[2].tempC).toBeGreaterThan(-12);
    expect(rows[2].tempC).toBeLessThanOrEqual(-4);
    expect(Object.isFrozen(rows)).toBe(true);
  });
  it('measures shifts from the first stop with a time', () => {
    const late = { ...WINTER_DAY, activities: [stop('14:00', SAPPORO)] };
    expect(kinds(daySkyRows(late, TRIP))).toEqual(['sunrise', 'sunset']);
  });
  it('reads the place from the first stop with coordinates, else from the destination of the trip', () => {
    const singapore = { latitude: 1.3521, longitude: 103.8198 };
    const day = { date: '2027-03-20', activities: [stop('09:00'), stop('10:00', singapore)] };
    const zone = { timezone: 'Asia/Singapore' };
    expect(daySkyRows(day, zone).map((row) => row.time)).toEqual(['07:09', '19:16']);
    const noPlace = { ...day, activities: [stop('09:00')] };
    expect(daySkyRows(noPlace, zone)).toEqual([]);
    expect(daySkyRows(noPlace, { ...zone, wizard_state: { destination: { lat: 1.3521, lng: 103.8198 } } }).map((row) => row.time)).toEqual(['07:09', '19:16']);
    expect(daySkyRows(noPlace, { ...zone, wizard_state: { multiCity: true, destinations: [{ lat: '1.3521', lng: '103.8198' }] } })).toHaveLength(2);
  });
  it('takes a stop at 0, 0 or with one coordinate as a stop with no place', () => {
    const day = { date: '2027-03-20', activities: [stop('09:00', { latitude: 0, longitude: 0 }), stop('10:00', { latitude: 1.35, longitude: null })] };
    expect(daySkyRows(day, { timezone: 'Asia/Singapore' })).toEqual([]);
  });
  it('has no sun rows without a date, a place or a zone of the trip, and keeps the shifts when a stop has a time', () => {
    const weather = { lowC: 5, highC: 20 };
    const acts = [stop('08:00', SAPPORO), stop('18:00')];
    for (const [day, trip] of [
      [{ weather, activities: acts }, TRIP],
      [{ date: 'soon', weather, activities: acts }, TRIP],
      [{ date: '2027-01-14', weather, activities: [stop('08:00'), stop('18:00')] }, { timezone: 'Asia/Tokyo' }],
      [{ date: '2027-01-14', weather, activities: acts }, {}],
      [{ date: '2027-01-14', weather, activities: acts }, { timezone: 'Not/AZone' }],
    ]) {
      const rows = daySkyRows(day, trip);
      expect(rows.length).toBeGreaterThan(0);
      expect(kinds(rows).every((kind) => kind === 'warmer' || kind === 'colder')).toBe(true);
    }
    expect(daySkyRows({ weather, activities: [stop(''), stop(null)] }, TRIP)).toEqual([]);
  });
  it('has sun rows with no figure when the day has no weather', () => {
    const rows = daySkyRows({ ...WINTER_DAY, weather: null }, TRIP);
    expect(rows).toEqual([{ kind: 'sunrise', time: '07:04', tempC: null }, { kind: 'sunset', time: '16:23', tempC: null }]);
  });
  it('has no shift on a day whose spread is under 5 degrees', () => {
    expect(kinds(daySkyRows({ ...WINTER_DAY, weather: { lowC: -6, highC: -3 } }, TRIP))).toEqual(['sunrise', 'sunset']);
  });
  it('has no sun rows in the polar night', () => {
    const tromso = { latitude: 69.6492, longitude: 18.9553 };
    const day = { date: '2026-12-21', weather: { lowC: -6, highC: -3 }, activities: [stop('10:00', tromso)] };
    expect(daySkyRows(day, { timezone: 'Europe/Oslo' })).toEqual([]);
  });
  it('sets a sunset after midnight last, after the sunrise it follows (Reykjavik, 21 June)', () => {
    const reykjavik = { latitude: 64.1466, longitude: -21.9426 };
    const day = { date: '2027-06-21', weather: { lowC: 8, highC: 14 }, activities: [stop('09:00', reykjavik), stop('18:00')] };
    const rows = daySkyRows(day, { timezone: 'Atlantic/Reykjavik' });
    expect(rows[0].kind).toBe('sunrise');
    expect(rows[0].time > '02:30' && rows[0].time < '03:20').toBe(true);
    expect(rows[rows.length - 1].kind).toBe('sunset');
    expect(rows[rows.length - 1].time < '00:30').toBe(true);
    expect(rows[0].tempC).toBeCloseTo(8, 5);
    const slots = mergeSkyRows(day.activities, rows);
    expect(kinds(slots[0])).toEqual(['sunrise']);
    expect(kinds(slots[2]).at(-1)).toBe('sunset');
  });
  it('ends the shifts with the later of the last stop and the sunset', () => {
    const wide = { ...WINTER_DAY, weather: { lowC: 5, highC: 25 }, activities: [stop('09:00', SAPPORO), stop('12:00'), stop('19:00')] };
    const rows = daySkyRows(wide, TRIP);
    expect(kinds(rows)).toEqual(['sunrise', 'warmer', 'warmer', 'warmer', 'sunset']);
    const early = { ...wide, activities: [stop('09:00', SAPPORO), stop('12:00')] };
    expect(daySkyRows(early, TRIP).every((row) => row.time <= '16:23')).toBe(true);
    const lateNight = { ...wide, activities: [stop('09:00', SAPPORO), stop('23:30')] };
    expect(kinds(daySkyRows(lateNight, TRIP)).filter((kind) => kind === 'colder').length).toBeGreaterThan(0);
    expect(daySkyRows(lateNight, TRIP).every((row) => row.time <= '23:30')).toBe(true);
  });
  it('keeps the evening shifts when the stops run past midnight', () => {
    const night = { ...WINTER_DAY, weather: { lowC: 5, highC: 25 }, activities: [stop('18:00', SAPPORO), stop('22:00'), stop('00:30'), stop('01:30')] };
    const rows = daySkyRows(night, TRIP);
    expect(kinds(rows).filter((kind) => kind === 'colder')).toHaveLength(2);
    const slots = mergeSkyRows(night.activities, rows).map(kinds);
    expect(slots).toEqual([['sunrise', 'sunset'], ['colder'], ['colder'], [], []]);
  });
  it.each([
    ['nothing', undefined, undefined], ['null', null, null], ['text', 'day', 'trip'], ['an empty day', {}, {}],
    ['odd fields', { date: 5, weather: 'cold', activities: 'none' }, { timezone: 7, wizard_state: 'x' }],
    ['odd stops', { date: '2027-01-14', weather: { lowC: 'a', highC: {} }, activities: [null, 3, { start_time: {} }, { latitude: 'x', longitude: [] }] }, TRIP],
  ])('never throws on %s', (_, day, trip) => {
    expect(() => daySkyRows(day, trip)).not.toThrow();
    expect(Array.isArray(daySkyRows(day, trip))).toBe(true);
  });
  it('gives no row at all for a day with no date, no place and no weather', () => {
    expect(daySkyRows({ activities: [stop('09:00'), stop('12:00')] }, {})).toEqual([]);
  });
});

describe('mergeSkyRows', () => {
  const row = (kind, time) => ({ kind, time, tempC: 1 });
  const slotKinds = (slots) => slots.map(kinds);
  it('returns one list per stop and one for the end', () => {
    expect(mergeSkyRows([stop('09:00'), stop('10:00')], [])).toEqual([[], [], []]);
    expect(mergeSkyRows([], [])).toEqual([[]]);
  });
  it('puts sunrise before the first stop and sunset after the last', () => {
    const slots = mergeSkyRows([stop('09:30'), stop('12:00')], [row('sunrise', '07:04'), row('sunset', '16:23')]);
    expect(slotKinds(slots)).toEqual([['sunrise'], [], ['sunset']]);
  });
  it('puts a shift between the two stops it falls between', () => {
    const slots = mergeSkyRows([stop('09:30'), stop('12:00'), stop('19:00')], [row('sunrise', '07:04'), row('warmer', '11:23'), row('sunset', '16:23')]);
    expect(slotKinds(slots)).toEqual([['sunrise'], ['warmer'], ['sunset'], []]);
  });
  it('keeps a stop with no time in its place: a row goes before the first stop with a later time', () => {
    const slots = mergeSkyRows([stop(''), stop('09:30'), stop(null), stop('19:00')], [row('sunrise', '07:04'), row('warmer', '11:23'), row('sunset', '19:30')]);
    expect(slotKinds(slots)).toEqual([[], ['sunrise'], [], ['warmer'], ['sunset']]);
  });
  it('puts a row at the time of a stop after that stop', () => {
    expect(slotKinds(mergeSkyRows([stop('07:04'), stop('09:00')], [row('sunrise', '07:04')]))).toEqual([[], ['sunrise'], []]);
  });
  it('keeps rows of one gap in time order', () => {
    const slots = mergeSkyRows([stop('06:00'), stop('20:00')], [row('sunrise', '07:04'), row('warmer', '11:23'), row('sunset', '16:23')]);
    expect(slotKinds(slots)).toEqual([[], ['sunrise', 'warmer', 'sunset'], []]);
  });
  it('counts stops after midnight as the next day: a late evening row goes before them', () => {
    const stops = [stop('18:00'), stop('22:00'), stop('00:30'), stop('01:30')];
    const slots = mergeSkyRows(stops, [row('sunrise', '07:04'), row('sunset', '16:23'), row('colder', '21:11'), row('colder', '23:51')]);
    expect(slotKinds(slots)).toEqual([['sunrise', 'sunset'], ['colder'], ['colder'], [], []]);
    expect(slotKinds(mergeSkyRows([stop('00:30'), stop('09:00')], [row('sunrise', '07:04')]))).toEqual([[], ['sunrise'], []]);
    expect(slotKinds(mergeSkyRows([stop('10:00'), stop('09:00'), stop('16:00')], [row('warmer', '11:00')]))).toEqual([[], [], ['warmer'], []]);
  });
  it('sets a sunset whose clock is before the sunrise after the stops of the day', () => {
    const slots = mergeSkyRows([stop('09:00'), stop('18:00')], [row('sunset', '00:04'), row('sunrise', '02:55')]);
    expect(slots.map((list) => list.map((entry) => entry.kind))).toEqual([['sunrise'], [], ['sunset']]);
    const late = mergeSkyRows([stop('23:00'), stop('00:30')], [row('sunrise', '02:55'), row('sunset', '00:04')]);
    expect(slotKinds(late)).toEqual([['sunrise'], ['sunset'], []]);
  });
  it('reads stop times with seconds, one digit hours and AM or PM', () => {
    const slots = mergeSkyRows([stop('9:30:00'), stop('1:00 PM')], [row('sunrise', '07:04'), row('warmer', '11:23'), row('sunset', '16:23')]);
    expect(slotKinds(slots)).toEqual([['sunrise'], ['warmer'], ['sunset']]);
  });
  it('with no stop time at all, leads with the morning rows and ends with the rest', () => {
    const slots = mergeSkyRows([stop(''), stop('')], [row('sunrise', '07:04'), row('sunset', '16:23')]);
    expect(slotKinds(slots)).toEqual([['sunrise'], [], ['sunset']]);
  });
  it('does not change what it is given and survives odd input', () => {
    const stops = Object.freeze([Object.freeze(stop('09:00'))]);
    const rows = Object.freeze([Object.freeze(row('sunrise', '07:00'))]);
    expect(() => mergeSkyRows(stops, rows)).not.toThrow();
    expect(mergeSkyRows(null, null)).toEqual([[]]);
    expect(mergeSkyRows([null, 4], [null, { kind: 'sunrise' }, row('sunset', '16:00')])).toEqual([[], [], [row('sunset', '16:00')]]);
  });
});

describe('skyRowHtml', () => {
  const tree = (html) => {
    const { root, errors } = parseHtml(html);
    expect(errors).toEqual([]);
    return root;
  };
  it('is one slim row: the time, the rail, then icon, label and figure', () => {
    const root = tree(skyRowHtml({ kind: 'sunrise', time: '07:04', tempC: -9.2 }));
    const top = root.children.filter(isElement);
    expect(top).toHaveLength(1);
    expect(classesOf(top[0])).toEqual(['tv-sky']);
    expect(top[0].attrs['data-sky']).toBe('sunrise');
    expect(textOf(all(root, '.tv-sky-time')[0]).replace(/\s+/g, ' ').trim()).toBe('7:04 AM');
    expect(textOf(all(root, '.tv-sky-label')[0])).toBe('Sunrise');
    expect(textOf(all(root, '.tv-sky-temp')[0])).toBe('-9°C');
    expect(all(root, '.tv-sky-rail')).toHaveLength(1);
    expect(all(root, 'svg')).toHaveLength(1);
  });
  it('says the row in words for a screen reader and hides the drawn parts from it', () => {
    const root = tree(skyRowHtml({ kind: 'colder', time: '20:35', tempC: 15 }));
    expect(textOf(all(root, '.ui-vh')[0])).toBe('8:35 PM, colder, about 15°C');
    for (const part of ['.tv-sky-time', '.tv-sky-rail', '.tv-sky-fact']) expect(all(root, part)[0].attrs['aria-hidden']).toBe('true');
    expect(textOf(all(tree(skyRowHtml({ kind: 'sunset', time: '16:23', tempC: null })), '.ui-vh')[0])).toBe('4:23 PM, sunset');
  });
  it.each([['sunrise', 'Sunrise'], ['sunset', 'Sunset'], ['warmer', 'Warmer'], ['colder', 'Colder']])('labels %s', (kind, label) => {
    const html = skyRowHtml({ kind, time: '10:00', tempC: 3 });
    expect(html).toContain(`>${label}<`);
    expect(BANNED.test(html)).toBe(false);
  });
  it('follows the time format and the temperature unit the user chose', () => {
    setDisplayPrefs({ timeFormat: '24h', temperatureUnit: 'F' });
    const root = tree(skyRowHtml({ kind: 'sunset', time: '16:23', tempC: -5 }));
    expect(textOf(all(root, '.tv-sky-time')[0]).trim()).toBe('16:23');
    expect(textOf(all(root, '.tv-sky-temp')[0])).toBe('23°F');
  });
  it('leaves the figure out when there is none, and is empty for a row it does not know', () => {
    expect(skyRowHtml({ kind: 'sunset', time: '16:23', tempC: null })).not.toContain('tv-sky-temp');
    expect(skyRowHtml({ kind: 'moonrise', time: '16:23', tempC: 1 })).toBe('');
    expect(skyRowHtml({ kind: 'sunset', time: 'late', tempC: 1 })).toBe('');
    expect(skyRowHtml(null)).toBe('');
  });
});

describe('daySkySlots', () => {
  it('gives the markup to put before each stop and after the last', () => {
    const slots = daySkySlots(WINTER_DAY, TRIP);
    expect(slots).toHaveLength(WINTER_DAY.activities.length + 1);
    expect(slots[0]).toContain('data-sky="sunrise"');
    expect(slots[1]).toBe('');
    expect(slots[2].indexOf('data-sky="warmer"')).toBeGreaterThan(-1);
    expect(slots[2].indexOf('data-sky="sunset"')).toBeGreaterThan(slots[2].indexOf('data-sky="warmer"'));
    expect(slots[3]).toBe('');
  });
  it('is all empty for a day with no coordinates, no date or no weather to show, and for no day', () => {
    expect(daySkySlots({ activities: [stop('09:00'), stop('10:00')] }, {})).toEqual(['', '', '']);
    expect(daySkySlots(null, null)).toEqual(['']);
  });
});

describe('the clock marker (kind now)', () => {
  const stops = [stop('09:30'), stop('12:00'), stop('15:00')];
  const now = (time) => ({ kind: 'now', time });
  const slotOf = (list, rows) => mergeSkyRows(list, rows).findIndex((slot) => slot.some((row) => row.kind === 'now'));
  const tree = (html) => {
    const { root, errors } = parseHtml(html);
    expect(errors).toEqual([]);
    return root;
  };
  it('sits between the stop that has begun and the next one', () => {
    expect(slotOf(stops, [now('13:40')])).toBe(2);
    expect(slotOf(stops, [now('12:00')])).toBe(2);
    expect(slotOf(stops, [now('11:59')])).toBe(1);
  });
  it('sits above the first stop before it begins and below the last one after it has', () => {
    expect(slotOf(stops, [now('00:00')])).toBe(0);
    expect(slotOf(stops, [now('09:29')])).toBe(0);
    expect(slotOf(stops, [now('15:00')])).toBe(3);
    expect(slotOf(stops, [now('23:59')])).toBe(3);
    expect(slotOf([], [now('13:40')])).toBe(0);
  });
  it('keeps its place by time among the sky rows of its gap', () => {
    const sky = [{ kind: 'sunrise', time: '07:04' }, { kind: 'warmer', time: '13:00' }, { kind: 'sunset', time: '14:10' }];
    const order = (time) => mergeSkyRows(stops, [...sky, now(time)]).map(kinds);
    expect(order('13:40')).toEqual([['sunrise'], [], ['warmer', 'now', 'sunset'], []]);
    expect(order('14:10')).toEqual([['sunrise'], [], ['warmer', 'sunset', 'now'], []]);
    expect(order('06:00')).toEqual([['now', 'sunrise'], [], ['warmer', 'sunset'], []]);
  });
  it('stays before a stop after midnight on an evening that runs on', () => {
    expect(slotOf([stop('19:00'), stop('22:00'), stop('00:30')], [now('23:10')])).toBe(2);
  });
  it('is drawn as a time in a box and a line, with one phrase for a screen reader and no other word', () => {
    const root = tree(skyRowHtml(now('13:40')));
    const top = root.children.filter(isElement);
    expect(top).toHaveLength(1);
    expect(classesOf(top[0])).toEqual(['tv-sky', 'tv-now']);
    expect(top[0].attrs['data-sky']).toBe('now');
    expect(textOf(all(root, '.tv-now-chip')[0])).toBe('1:40');
    expect(textOf(all(root, '.td-activity-meridiem')[0])).toBe('PM');
    expect(all(root, '.tv-sky-rail')).toHaveLength(1);
    expect(all(root, '.tv-now-line')).toHaveLength(1);
    for (const part of ['.tv-sky-time', '.tv-sky-rail', '.tv-now-line']) expect(all(root, part)[0].attrs['aria-hidden']).toBe('true');
    expect(textOf(all(root, '.ui-vh')[0])).toBe('Now, 1:40 PM');
    expect(all(root, '.ui-icon')).toHaveLength(0);
    expect(skyRowHtml(now('13:40'))).not.toMatch(BANNED);
    setDisplayPrefs({ timeFormat: '24h' });
    const day = tree(skyRowHtml(now('13:40')));
    expect(textOf(all(day, '.tv-sky-time')[0])).toBe('13:40');
    expect(all(day, '.td-activity-meridiem')).toHaveLength(0);
    expect(textOf(all(day, '.ui-vh')[0])).toBe('Now, 13:40');
    expect(skyRowHtml(now('late'))).toBe('');
  });
  it('joins the slots of a day only when a time is passed', () => {
    expect(daySkySlots(WINTER_DAY, TRIP).join('')).not.toContain('tv-now');
    expect(daySkySlots(WINTER_DAY, TRIP, '').join('')).not.toContain('tv-now');
    const slots = daySkySlots(WINTER_DAY, TRIP, '13:40');
    expect(slots).toHaveLength(4);
    expect(slots.map((html) => html.includes('data-sky="now"'))).toEqual([false, false, true, false]);
    expect(slots.join('').match(/data-sky="now"/g)).toHaveLength(1);
    expect(daySkySlots({ activities: [stop('09:00'), stop('10:00')] }, {}, '09:30')[1]).toContain('tv-now');
    expect(daySkySlots(null, null, '09:30')).toEqual([skyRowHtml(now('09:30'))]);
  });
});
