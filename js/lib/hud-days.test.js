import { describe, it, expect, afterAll } from 'vitest';
import { buildHud, countdownWords, stateWord, stopFacts, menuFor } from './hud-model.js';
import { sampleFeed, sampleTrip, placedFeed, PLACES, tokyo, TOKYO, SINGAPORE } from './hud-test-kit.js';

// The machine is in UTC for the whole file; the model never reads its zone.
const MACHINE_ZONE = process.env.TZ;
process.env.TZ = 'UTC';
afterAll(() => {
  if (MACHINE_ZONE === undefined) delete process.env.TZ; else process.env.TZ = MACHINE_ZONE;
});

const hud = (now, over = {}, feed = sampleFeed()) => buildHud({ feed, now, deviceZone: TOKYO, ...over });
const atHome = (now, over = {}, feed = sampleFeed()) => hud(now, { deviceZone: SINGAPORE, ...over }, feed);
const DAY2_NOON = tokyo('2027-03-11', '12:00');
const keys = (model) => model.rows.map((row) => row.key);
const menuOf = (model) => model.menu.map((item) => `${item.id}:${item.label}`);

describe('today', () => {
  const model = hud(DAY2_NOON);

  it('describes the day, with the neighbours a menu can open', () => {
    expect(model.v).toBe(2);
    expect(model.day).toEqual({
      date: '2027-03-11', dateLine: 'Thu 11 Mar', dayNumber: 2, dayCount: 5, dayOf: 'Day 2 of 5', title: 'South to Kumamoto',
      offset: 0, stateWord: 'Today', isToday: true, isHome: true, homeDate: '2027-03-11', nextDate: '2027-03-12', prevDate: '2027-03-10', weather: null,
    });
    expect(model.trip).toMatchObject({ phase: 'live', dayLine: 'Day 2 of 5', date: '2027-03-11', start: '2027-03-10', end: '2027-03-14', zone: TOKYO });
  });

  it('counts down to the next row and counts what is ahead and earlier', () => {
    expect(model).toMatchObject({ nextIndex: 5, nowMinutes: 720, countdown: 'In 30 min', ahead: 5, earlier: 4 });
    expect(model.rows.map((row) => row.next)).toEqual([false, false, false, false, false, true, false, false, false]);
  });

  it('words the countdown around the hour and under a minute', () => {
    expect(hud(tokyo('2027-03-11', '10:48')).countdown).toBe('In 1h 42m');
    expect(hud(tokyo('2027-03-11', '11:30')).countdown).toBe('In 1h');
    expect(hud(tokyo('2027-03-11', '11:31')).countdown).toBe('In 59 min');
    expect(hud(tokyo('2027-03-11', '12:29')).countdown).toBe('In 1 min');
    expect(hud(Date.parse('2027-03-11T12:29:40+09:00')).countdown).toBe('In 1 min');
    expect(hud(tokyo('2027-03-11', '12:30')).countdown).toBe('Now');
    expect(hud(tokyo('2027-03-11', '12:31')).countdown).toBe('In 6h 29m');
    expect(hud(tokyo('2027-03-11', '19:01'))).toMatchObject({ nextIndex: -1, countdown: '' });
  });

  it('marks each row with its picture', () => {
    expect(model.rows.map((row) => row.mark)).toEqual(['bookby', 'stay', 'luggage', 'place', 'ride', 'food', 'place', 'place', 'stay']);
  });

  it('on Home offers All days and Trips: the stops are selected on the day page itself', () => {
    expect(menuOf(model)).toEqual(['days:All days', 'trips:Trips']);
    expect(menuOf(hud(tokyo('2027-03-11', '19:30')))).toEqual(['days:All days', 'trips:Trips']);
    expect(menuOf(hud(tokyo('2027-03-13', '09:00')))).toEqual(['days:All days', 'trips:Trips']);
  });

  it('on a page of today that is not Home offers Home first, as on any other day', () => {
    const items = (home) => menuFor(model, home).map((item) => `${item.id}:${item.label}`);
    expect(items(true)).toEqual(menuOf(model));
    expect(items(false)).toEqual(['home:Home', 'days:All days', 'trips:Trips']);
    expect(menuFor(hud(DAY2_NOON, {}, null), true)).toEqual([]);
  });

  it('sums the day up for the menu card', () => {
    expect(model.summary).toEqual([['Trip', 'Kyushu in spring'], ['Day', '2 of 5   Thu 11 Mar'], ['Next', '12:30   In 30 min'], ['', 'Ramen lunch'], ['Ahead', '5']]);
    expect(hud(tokyo('2027-03-11', '19:30')).summary).toEqual([['Trip', 'Kyushu in spring'], ['Day', '2 of 5   Thu 11 Mar'], ['Ahead', '2']]);
  });

  it('is the Tokyo date at 00:30 and at 08:30, on a machine in UTC with the phone on Singapore time', () => {
    expect(new Date(0).getTimezoneOffset()).toBe(0);
    const night = atHome(tokyo('2027-03-11', '00:30'));
    expect(night.day).toMatchObject({ date: '2027-03-11', dayOf: 'Day 2 of 5', stateWord: 'Today', isToday: true, isHome: true });
    // The phone still reads 23:30 on the 10th, so the 08:00 row is eight and a half hours off on its clock.
    expect(night).toMatchObject({ clock: '23:30', nowMinutes: -30, nextIndex: 2, countdown: 'In 8h 30m' });
    const morning = atHome(tokyo('2027-03-11', '08:30'));
    expect(morning.day).toMatchObject({ date: '2027-03-11', dayOf: 'Day 2 of 5', stateWord: 'Today', isToday: true });
    expect(morning).toMatchObject({ clock: '07:30', nowMinutes: 450, countdown: 'In 30 min' });
    expect(atHome(tokyo('2027-03-11', '08:30'), { date: '2027-03-12' }).day).toMatchObject({ stateWord: 'Tomorrow', offset: 1 });
    expect(atHome(tokyo('2027-03-10', '23:59')).day).toMatchObject({ date: '2027-03-10', dayOf: 'Day 1 of 5' });
  });
});

describe('a chosen day of a live trip', () => {
  it('a day ahead: nothing passed, no next row, no countdown, the state word in the header', () => {
    const model = hud(DAY2_NOON, { date: '2027-03-14' });
    expect(model.day).toEqual({
      date: '2027-03-14', dateLine: 'Sun 14 Mar', dayNumber: 5, dayCount: 5, dayOf: 'Day 5 of 5', title: '',
      offset: 3, stateWord: 'In 3 days', isToday: false, isHome: false, homeDate: '2027-03-11', nextDate: '', prevDate: '2027-03-13', weather: null,
    });
    expect(keys(model)).toEqual(['checkout:1', 'checkin:2']);
    expect(model).toMatchObject({ state: 'ready', nextIndex: -1, countdown: '', nowMinutes: null, ahead: 2, earlier: 0, clock: '12:00' });
    expect(model.rows.some((row) => row.passed || row.next)).toBe(false);
    // The trip line still says where the trip stands; the date fields follow the day on screen.
    expect(model.trip).toMatchObject({ dayLine: 'Day 2 of 5', date: '2027-03-14', dateLine: 'Sun 14 Mar', dayTitle: '' });
    expect(hud(DAY2_NOON, { date: '2027-03-13' }).day).toMatchObject({ stateWord: 'In 2 days', dayOf: 'Day 4 of 5' });
  });

  it('tomorrow: its own rows, without the deadline of today', () => {
    const model = hud(DAY2_NOON, { date: '2027-03-12' });
    expect(model.day).toMatchObject({ stateWord: 'Tomorrow', offset: 1, dayOf: 'Day 3 of 5', title: 'Mount Aso', isToday: false });
    expect(keys(model)).toEqual(['arrive:0']);
    expect(model.summary).toEqual([['Trip', 'Kyushu in spring'], ['Day', '3 of 5   Fri 12 Mar']]);
  });

  it('a past day: the whole day in order, nothing dimmed', () => {
    const model = hud(DAY2_NOON, { date: '2027-03-10' });
    expect(model.day).toMatchObject({ stateWord: 'Yesterday', offset: -1, dayOf: 'Day 1 of 5', prevDate: '', nextDate: '2027-03-11' });
    expect(keys(model)).toEqual(['stop:a1', 'stop:a2', 'checkin:0']);
    expect(model.rows.some((row) => row.passed)).toBe(false);
    expect(hud(tokyo('2027-03-14', '09:00'), { date: '2027-03-11' }).day.stateWord).toBe('3 days ago');
  });

  it('opens its menu on Home, the last day too, and never on Tomorrow or Next day', () => {
    const other = ['home:Home', 'days:All days', 'trips:Trips'];
    expect(menuOf(hud(DAY2_NOON, { date: '2027-03-12' }))).toEqual(other);
    expect(menuOf(hud(DAY2_NOON, { date: '2027-03-13' }))).toEqual(other);
    expect(menuOf(hud(DAY2_NOON, { date: '2027-03-10' }))).toEqual(other);
    expect(menuOf(hud(DAY2_NOON, { date: '2027-03-14' }))).toEqual(other);
    const every = ['2027-03-10', '2027-03-11', '2027-03-12', '2027-03-13', '2027-03-14'].flatMap((date) => menuOf(hud(DAY2_NOON, { date })));
    expect(every.filter((item) => /Tomorrow|Next day|nextDay|Next stop|Stops/.test(item))).toEqual([]);
  });

  it('back to today: the date of today is the same model as no date', () => {
    expect(hud(DAY2_NOON, { date: '2027-03-11' })).toEqual(hud(DAY2_NOON));
  });

  it('reads a date outside the trip, or one that is no date, as no date', () => {
    for (const date of ['2027-03-09', '2027-03-15', '2027-02-30', '11 March', '', 5, {}, undefined]) expect(hud(DAY2_NOON, { date }), String(date)).toEqual(hud(DAY2_NOON));
  });
});

describe('before the trip starts', () => {
  const now = Date.parse('2027-02-07T04:00:00Z');

  it('the root is day 1, counted from the date on the phone', () => {
    const model = atHome(now);
    expect(model.day).toEqual({
      date: '2027-03-10', dateLine: 'Wed 10 Mar', dayNumber: 1, dayCount: 5, dayOf: 'Day 1 of 5', title: 'Arrive in Fukuoka',
      offset: 31, stateWord: 'In 31 days', isToday: false, isHome: true, homeDate: '2027-03-10', nextDate: '2027-03-11', prevDate: '', weather: null,
    });
    expect(model).toMatchObject({ nextIndex: -1, countdown: '', nowMinutes: null, pips: { count: 5, shown: 0, today: -1 } });
    expect(menuOf(model)).toEqual(['days:All days', 'trips:Trips']);
    expect(menuOf(atHome(now, { date: '2027-03-11' }))[0]).toBe('home:Home');
    expect(model.days.map((day) => day.lead)).toEqual(['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5']);
    expect(model.days.map((day) => day.offset)).toEqual([31, 32, 33, 34, 35]);
  });

  it('another day of it keeps the count and is not home', () => {
    const model = atHome(now, { date: '2027-03-11' });
    expect(model.day).toMatchObject({ dayOf: 'Day 2 of 5', offset: 32, stateWord: 'In 32 days', isHome: false, homeDate: '2027-03-10' });
    expect(model.trip.dayLine).toBe('In 31 days');
    // The book-by rows belong to the home day only (a phone in Kiritimati is on the 10th, a deadline day, before the trip is live).
    const early = { feed: sampleFeed(), now: tokyo('2027-03-09', '23:30'), deviceZone: 'Pacific/Kiritimati' };
    expect(buildHud(early).rows.filter((row) => row.kind === 'bookby').map((row) => row.facts)).toEqual([['Aso crater shuttle']]);
    expect(buildHud({ ...early, date: '2027-03-11' }).rows.some((row) => row.kind === 'bookby')).toBe(false);
    expect(hud(DAY2_NOON, { date: '2027-03-12' }).rows.some((row) => row.kind === 'bookby')).toBe(false);
  });

  it('says Tomorrow the day before, and Today on a phone already on the start date', () => {
    expect(atHome(Date.parse('2027-03-09T04:00:00Z')).day).toMatchObject({ offset: 1, stateWord: 'Tomorrow' });
    const early = buildHud({ feed: sampleFeed(), now: tokyo('2027-03-09', '23:30'), deviceZone: 'Pacific/Kiritimati' });
    expect(early.trip).toMatchObject({ phase: 'upcoming', dayLine: 'Starts today' });
    expect(early.day).toMatchObject({ offset: 0, stateWord: 'Today', isToday: false });
    expect(menuOf(early)[0]).toBe('days:All days');
    expect(early.rows.some((row) => row.passed)).toBe(false);
  });
});

describe('a trip that has ended', () => {
  const now = tokyo('2027-03-17', '10:00');

  it('is no trip unless it was asked for', () => {
    expect(hud(now)).toMatchObject({ state: 'no-trip', day: null, pips: null, days: [], menu: [], summary: [], countdown: '', nowMinutes: null });
    expect(hud(now, { showEnded: 'yes' }).state).toBe('no-trip');
  });

  it('opens on its last day when asked for', () => {
    const model = hud(now, { showEnded: true });
    expect(model.trip).toMatchObject({ phase: 'past', dayLine: 'Past plan', date: '2027-03-14' });
    expect(model.day).toMatchObject({ date: '2027-03-14', dayOf: 'Day 5 of 5', offset: -3, stateWord: '3 days ago', isToday: false, isHome: true, nextDate: '' });
    expect(model).toMatchObject({ state: 'ready', nextIndex: -1, countdown: '', pips: { count: 5, shown: 4, today: -1 } });
    expect(model.rows.some((row) => row.passed)).toBe(false);
    expect(menuOf(model)).toEqual(['days:All days', 'trips:Trips']);
    expect(model.days.map((day) => day.lead)).toEqual(['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5']);
    expect(hud(now, { showEnded: true, date: '2027-03-11' }).day).toMatchObject({ dayOf: 'Day 2 of 5', stateWord: '6 days ago', isHome: false });
  });
});

describe('the pips and the list of days', () => {
  it('pips: the shown day and today by index', () => {
    expect(hud(DAY2_NOON).pips).toEqual({ count: 5, shown: 1, today: 1 });
    expect(hud(DAY2_NOON, { date: '2027-03-13' }).pips).toEqual({ count: 5, shown: 3, today: 1 });
  });

  it('no pips for a trip of one day or of more than 13', () => {
    const one = sampleFeed({}, { end_date: '2027-03-10' });
    expect(hud(tokyo('2027-03-10', '12:00'), {}, one).pips).toBe(null);
    expect(hud(DAY2_NOON, {}, sampleFeed({}, { end_date: '2027-03-22' })).pips).toEqual({ count: 13, shown: 1, today: 1 });
    expect(hud(DAY2_NOON, {}, sampleFeed({}, { end_date: '2027-03-23' })).pips).toBe(null);
  });

  it('lists the days in plain order from day 1, the row of today leading with Today', () => {
    const model = hud(tokyo('2027-03-12', '09:00'), { date: '2027-03-14' });
    expect(model.days).toEqual([
      { date: '2027-03-10', dayNumber: 1, lead: 'Day 1', dateLine: 'Wed 10 Mar', title: 'Arrive in Fukuoka', weather: '', isToday: false, isShown: false, offset: -2 },
      { date: '2027-03-11', dayNumber: 2, lead: 'Day 2', dateLine: 'Thu 11 Mar', title: 'South to Kumamoto', weather: '', isToday: false, isShown: false, offset: -1 },
      { date: '2027-03-12', dayNumber: 3, lead: 'Today', dateLine: 'Fri 12 Mar', title: 'Mount Aso', weather: '', isToday: true, isShown: false, offset: 0 },
      { date: '2027-03-13', dayNumber: 4, lead: 'Day 4', dateLine: 'Sat 13 Mar', title: '', weather: '', isToday: false, isShown: false, offset: 1 },
      { date: '2027-03-14', dayNumber: 5, lead: 'Day 5', dateLine: 'Sun 14 Mar', title: '', weather: '', isToday: false, isShown: true, offset: 2 },
    ]);
  });

  it('keeps at most 20 days: the window that holds today', () => {
    const long = sampleFeed({}, { end_date: '2027-04-08' });
    const days = hud(tokyo('2027-03-21', '09:00'), {}, long).days;
    expect(days.map((day) => day.dayNumber)).toEqual(Array.from({ length: 20 }, (unused, i) => i + 11));
    expect(days[1]).toMatchObject({ date: '2027-03-21', lead: 'Today', dayNumber: 12 });
    expect(atHome(Date.parse('2027-02-07T04:00:00Z'), {}, long).days.map((day) => day.dayNumber)).toEqual(Array.from({ length: 20 }, (unused, i) => i + 1));
    // A 25-day trip on day 22: the last 20 days, today among them.
    const days25 = hud(tokyo('2027-03-31', '09:00'), {}, sampleFeed({}, { end_date: '2027-04-03' })).days;
    expect(days25.map((day) => day.dayNumber)).toEqual(Array.from({ length: 20 }, (unused, i) => i + 6));
    expect(days25.find((day) => day.isToday)).toMatchObject({ dayNumber: 22, lead: 'Today' });
    // Day 3 of 30: the window starts at today.
    expect(hud(tokyo('2027-03-12', '09:00'), {}, long).days[0]).toMatchObject({ dayNumber: 3, lead: 'Today' });
    const past = hud(tokyo('2027-04-20', '09:00'), { showEnded: true }, long).days;
    expect(past.map((day) => day.dayNumber)).toEqual(Array.from({ length: 20 }, (unused, i) => i + 1));
  });

  it('finds the row of a day by its date, else by its number when the row has no date', () => {
    const undated = sampleFeed({}, { extras: {}, itinerary_days: [
      { day_number: 1, title: 'First', activities: [{ id: 'u1', start_time: '10:00', title: 'One' }] },
      { day_number: 2, title: 'Second', activities: [{ id: 'u2', start_time: '10:00', title: 'Two' }] },
      { day_number: 3, date: '2027-03-14', title: 'Dated the last day', activities: [{ id: 'u3', title: 'Three' }] },
    ] });
    expect(hud(DAY2_NOON, {}, undated).day.title).toBe('Second');
    expect(keys(hud(DAY2_NOON, { date: '2027-03-10' }, undated))).toEqual(['stop:u1']);
    // Day 3 by number is dated another day: the 12th has no row, the 14th has that one.
    expect(hud(DAY2_NOON, { date: '2027-03-12' }, undated)).toMatchObject({ rows: [], day: { title: '' } });
    expect(keys(hud(DAY2_NOON, { date: '2027-03-14' }, undated))).toEqual(['stop:u3']);
    expect(hud(DAY2_NOON, {}, undated).days.map((day) => day.title)).toEqual(['First', 'Second', '', '', 'Dated the last day']);
  });
});

describe('countdownWords and stateWord', () => {
  it('counts minutes, then hours and minutes', () => {
    expect([0, 1, 35, 59, 60, 61, 102, 120, 1500].map(countdownWords)).toEqual(['Now', 'In 1 min', 'In 35 min', 'In 59 min', 'In 1h', 'In 1h 1m', 'In 1h 42m', 'In 2h', 'In 25h']);
  });
  it('says nothing for a time that has gone or is no number', () => {
    for (const none of [-1, -0.5, NaN, Infinity, null, undefined, '35', {}]) expect(countdownWords(none), String(none)).toBe('');
  });
  it('words a day by its distance', () => {
    expect([0, 1, 2, 31, -1, -2, -9].map(stateWord)).toEqual(['Today', 'Tomorrow', 'In 2 days', 'In 31 days', 'Yesterday', '2 days ago', '9 days ago']);
    for (const none of [0.5, NaN, null, undefined, '1']) expect(stateWord(none), String(none)).toBe('');
  });
});

describe('stopFacts', () => {
  const model = hud(DAY2_NOON);

  it('the next stop: its time large, the countdown as the pill, its place in the day', () => {
    const facts = stopFacts(model, 'stop:b3');
    expect(facts).toEqual({
      key: 'stop:b3', rowIndex: 5, mark: 'food', big: '12:30', pill: 'In 30 min', title: 'Ramen lunch', facts: ['Booked 12:30 for 2'],
      where: '', point: null, pairs: model.rows[5].detail, position: { n: 6, of: 9 }, nextKey: 'stop:b4', prevKey: 'train:b2',
      length: 'About 1h 30m', passed: false, word: '', options: model.rows[5].options, walkable: true, before: null, journey: false, prior: null, park: null,
    });
    expect(facts.pairs[0]).toEqual({ key: 'time', label: 'Time', value: '12:30, About 1h 30m' });
  });

  it('a row without a time says its day in a word: Today, Earlier once it has passed, the day word on another day', () => {
    expect(stopFacts(model, 'stop:b3').word).toBe('');
    expect(stopFacts(model, 'stop:b4')).toMatchObject({ big: '', word: 'Today', passed: false });
    expect(stopFacts(model, 'checkout:0')).toMatchObject({ big: '', word: 'Earlier', passed: true });
    expect(stopFacts(hud(DAY2_NOON, { date: '2027-03-12' }), 'arrive:0')).toMatchObject({ word: 'Tomorrow', passed: false });
    expect(stopFacts(hud(DAY2_NOON, { date: '2027-03-10' }), 'stop:a1')).toMatchObject({ big: '15:00', word: '', pill: 'Yesterday' });
    // Before the trip the first day is some days off, and nothing is today.
    const ahead = atHome(Date.parse('2027-02-07T04:00:00Z'));
    const untimed = ahead.rows.filter((entry) => !entry.time);
    expect(untimed.length).toBeGreaterThan(0);
    for (const row of untimed) expect(stopFacts(ahead, row.key).word).toBe('In 31 days');
  });

  it('a row has passed when its day lies before today, or when today says so; never ahead', () => {
    expect(stopFacts(model, 'stop:b1').passed).toBe(true);
    expect(stopFacts(model, 'stop:b5').passed).toBe(false);
    const yesterday = hud(DAY2_NOON, { date: '2027-03-10' });
    for (const row of yesterday.rows) expect([row.key, stopFacts(yesterday, row.key).passed]).toEqual([row.key, true]);
    const tomorrow = hud(DAY2_NOON, { date: '2027-03-12' });
    for (const row of tomorrow.rows) expect([row.key, stopFacts(tomorrow, row.key).passed]).toEqual([row.key, false]);
    const before = atHome(Date.parse('2027-02-07T04:00:00Z'));
    expect(stopFacts(before, 'stop:a2').passed).toBe(false);
  });

  it('carries how long the row takes', () => {
    expect(stopFacts(model, 'train:b2').length).toBe(model.rows.find((row) => row.key === 'train:b2').length);
    expect(stopFacts(model, 'train:b2').length).toMatch(/^About /);
    expect(stopFacts(model, 'checkout:0').length).toBe('');
    expect(stopFacts({ rows: [{ key: 'x' }], day: null }, 'x')).toMatchObject({ length: '', passed: false, word: '' });
  });

  it('a later timed stop counts down too, a passed one says Earlier, an untimed open one says nothing', () => {
    expect(stopFacts(model, 'stop:b5')).toMatchObject({ big: '19:00', pill: 'In 7h', position: { n: 8, of: 9 }, nextKey: 'checkin:1', prevKey: 'stop:b4' });
    expect(stopFacts(model, 'stop:b1')).toMatchObject({ big: '09:00', pill: 'Earlier', position: { n: 4, of: 9 }, nextKey: 'train:b2', prevKey: 'send:0' });
    expect(stopFacts(model, 'checkout:0')).toMatchObject({ big: '', pill: 'Earlier', mark: 'stay' });
    expect(stopFacts(model, 'stop:b4')).toMatchObject({ big: '', pill: '' });
    expect(stopFacts(model, 'train:b2')).toMatchObject({ mark: 'ride', position: { n: 5, of: 9 }, nextKey: 'stop:b3', prevKey: 'stop:b1' });
    // The ends of the day: nothing before the first row, nothing after the last.
    expect(stopFacts(model, model.rows[0].key)).toMatchObject({ position: { n: 1, of: 9 }, prevKey: '', nextKey: model.rows[1].key });
    expect(stopFacts(model, model.rows[8].key)).toMatchObject({ position: { n: 9, of: 9 }, prevKey: model.rows[7].key, nextKey: '' });
  });

  it('on another day the pill is the state word of the day', () => {
    expect(stopFacts(hud(DAY2_NOON, { date: '2027-03-12' }), 'arrive:0')).toMatchObject({ big: '', pill: 'Tomorrow', mark: 'luggage', position: { n: 1, of: 1 }, nextKey: '', prevKey: '' });
    expect(stopFacts(hud(DAY2_NOON, { date: '2027-03-10' }), 'stop:a1')).toMatchObject({ big: '15:00', pill: 'Yesterday', nextKey: 'stop:a2' });
    expect(stopFacts(atHome(Date.parse('2027-02-07T04:00:00Z')), 'stop:a2')).toMatchObject({ big: '19:00', pill: 'In 31 days' });
  });

  it('is null for a key that is not on the day, and never throws', () => {
    expect(stopFacts(model, 'stop:a1')).toBe(null);
    expect(stopFacts(model, null)).toBe(null);
    expect(stopFacts(hud(DAY2_NOON, {}, null), 'stop:b3')).toBe(null);
    for (const none of [null, undefined, 'x', {}, { rows: 'x' }]) expect(stopFacts(none, 'stop:b3')).toBe(null);
  });

  it('a row the Stops list of 20 dropped still has its place in the day', () => {
    const activities = Array.from({ length: 26 }, (unused, i) => ({ id: `s${i}`, sort_order: i, start_time: `${String(i % 24).padStart(2, '0')}:${i >= 24 ? '30' : '00'}`, title: `Stop ${i}` }));
    const many = hud(DAY2_NOON, {}, sampleFeed({}, { extras: {}, itinerary_days: [{ day_number: 2, date: '2027-03-11', activities }] }));
    expect(stopFacts(many, 'stop:s0')).toMatchObject({ pill: 'Earlier', position: { n: 1, of: 26 }, nextKey: many.rows[1].key, prevKey: '' });
    expect(many).toMatchObject({ ahead: 12, earlier: 14 });
  });
});

describe('stopFacts: the place the plan has the traveller at before a stop', () => {
  // The second day of the placed trip: the shrine, the train, the lunch (b3) and the garden (b4), which has planned ways.
  const WAYS = [{ mode: 'bus', label: 'Bus 96 from Mill Lane to Harbour St', duration: '12 min', cost: '$3' }];
  const GARDEN = { lat: PLACES.b4.latitude, lng: PLACES.b4.longitude };
  // 220 m north of the garden: a walk from it.
  const DOOR = { latitude: PLACES.b4.latitude + 0.002, longitude: PLACES.b4.longitude };
  const onDay2 = (changes) => {
    const trip = placedFeed().trip;
    const days = trip.itinerary_days.map((day) => (day.id === 'd2' ? { ...day, activities: day.activities.flatMap((stop) => (changes[stop.id] === null ? [] : [{ ...stop, ...(changes[stop.id] ?? {}) }])) } : day));
    return hud(DAY2_NOON, {}, placedFeed({}, { itinerary_days: days }));
  };
  const rowOf = (model, key) => model.rows.find((row) => row.key === key);

  it('after a transfer that stores a place within a walk of the stop is that place, under the name of the transfer', () => {
    const model = onDay2({ b3: { category: 'transport', title: 'Airport transfer to the inn', ...DOOR }, b4: { transport_options: WAYS } });
    // The rows as they are built: the transfer is a journey, and the garden says where the plan has the traveller.
    expect(rowOf(model, 'stop:b3')).toMatchObject({ journey: true, point: { lat: DOOR.latitude, lng: DOOR.longitude } });
    expect(rowOf(model, 'stop:b4').before).toEqual({ lat: DOOR.latitude, lng: DOOR.longitude });
    expect(stopFacts(model, 'stop:b4').prior).toEqual({ lat: DOOR.latitude, lng: DOOR.longitude, name: 'Airport transfer to the inn' });
  });

  it('after a transfer whose place is beyond a walk of the stop, or that stores none, is not known', () => {
    // The place of the shrine, in another city: where the transfer set out, not where it ends.
    const far = onDay2({ b3: { category: 'transport', title: 'Airport transfer to the inn', ...PLACES.b1 }, b4: { transport_options: WAYS } });
    expect(rowOf(far, 'stop:b3')).toMatchObject({ journey: true, point: { lat: PLACES.b1.latitude, lng: PLACES.b1.longitude } });
    expect([rowOf(far, 'stop:b4').before, stopFacts(far, 'stop:b4').prior]).toEqual([undefined, null]);
    const unplaced = onDay2({ b3: { category: 'transport', title: 'Airport transfer to the inn', latitude: 0, longitude: 0 }, b4: { transport_options: WAYS } });
    expect(stopFacts(unplaced, 'stop:b4').prior).toBe(null);
  });

  it('after a flight stays unknown, however near the stop its place is stored', () => {
    const model = onDay2({ b3: { category: 'flight', title: 'KX12 to Brook', ...DOOR }, b4: { transport_options: WAYS } });
    expect(rowOf(model, 'stop:b3')).toMatchObject({ journey: true, point: { lat: DOOR.latitude, lng: DOOR.longitude } });
    expect(stopFacts(model, 'stop:b4')).toMatchObject({ before: null, prior: null });
  });

  it('after a train stays unknown: its row holds where it is boarded', () => {
    // The lunch is gone, so the garden follows the train, whose stop stores a place beside it.
    const model = onDay2({ b2: DOOR, b3: null, b4: { transport_options: WAYS } });
    expect(stopFacts(model, 'stop:b4')).toMatchObject({ prevKey: 'train:b2', before: null, prior: null });
    expect(rowOf(model, 'train:b2').point).toEqual({ lat: DOOR.latitude, lng: DOOR.longitude });
  });

  it('is the stop above when that is a place, with or without planned ways on the row, and a transfer further up changes nothing', () => {
    const LUNCH = { lat: PLACES.b3.latitude, lng: PLACES.b3.longitude, name: 'Ramen lunch' };
    expect(stopFacts(onDay2({ b4: { transport_options: WAYS } }), 'stop:b4').prior).toEqual(LUNCH);
    expect(stopFacts(onDay2({}), 'stop:b4').prior).toEqual(LUNCH);
    const model = onDay2({ b1: { category: 'transport', title: 'Airport transfer to the inn', ...DOOR }, b2: null, b4: { transport_options: WAYS } });
    expect(rowOf(model, 'stop:b1').journey).toBe(true);
    expect(stopFacts(model, 'stop:b4').prior).toEqual(LUNCH);
    // The garden itself is the place before the dinner, which stores none.
    expect(stopFacts(model, 'stop:b5').prior).toEqual({ ...GARDEN, name: 'Suizenji Garden' });
  });
});

describe('long names and names with macrons', () => {
  const title = 'Tōkyō Sukaitsurī kara Shōdoshima no Ōkina Kōen made aruku nagai sanpo';
  const trip = sampleTrip({ title: `${title} ${title}`, extras: {}, itinerary_days: [{ day_number: 2, date: '2027-03-11', title, activities: [{ id: 'm', start_time: '13:00', title, category: 'Cafe' }] }] });
  const model = hud(DAY2_NOON, {}, sampleFeed({ trip }));

  it('are kept whole in the model, for the screens to fit', () => {
    expect(model.trip.title).toBe(`${title} ${title}`);
    expect(model.day.title).toBe(title);
    expect(model.days[1].title).toBe(title);
    expect(model.summary).toEqual([['Trip', `${title} ${title}`], ['Day', '2 of 5   Thu 11 Mar'], ['Next', '13:00   In 1h'], ['', title], ['Ahead', '1']]);
    expect(stopFacts(model, 'stop:m')).toMatchObject({ title, mark: 'food', big: '13:00', pill: 'In 1h' });
  });
});
