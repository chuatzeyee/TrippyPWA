// The edges of trip-calendar.mjs: the limits of each fact, travel stops against legs, uids that
// would clash, hostile options and long text. Invented data only.
import { describe, it, expect } from 'vitest';
import { calendarTrips, tripEvents, calendarIcs } from './trip-calendar.mjs';
import { capLines, line } from './trip-calendar-text.mjs';
import { sampleTrip, TRIP_ID, BANNED, parseIcs } from './trip-calendar.test-kit.mjs';

const utc = (...parts) => Date.UTC(...parts);
const ofKind = (events, kind) => events.filter((e) => e.kind === kind);
const byUid = (events, uid) => events.find((e) => e.uid === uid);
const DAY = '2027-01-13';
/** A one-day trip holding the given activities (and extras), in Asia/Tokyo unless `over` says otherwise. */
const dayTrip = (activities, extras = {}, over = {}) => sampleTrip({ extras, itinerary_days: [{ id: 'd', day_number: 1, date: DAY, activities }], ...over });
/** The stop event of one activity. */
const stopOf = (fields, options) => byUid(tripEvents(dayTrip([{ id: 'a', title: 'Show', start_time: '20:00', ...fields }]), options), 'stop-a');

describe('calendarTrips: edges', () => {
  const row = (id, over = {}) => ({ id, start_date: '2027-02-01', end_date: '2027-02-03', status: 'generated', extras: {}, wizard_state: {}, ...over });
  const today = '2027-01-10';
  const ids = (trips) => calendarTrips(trips, { today }).map((t) => t.id);
  it('orders trips that start on one day by id, the same way on every runtime', () => {
    expect(ids([row('b'), row('a'), row('B'), row('a10'), row('a9'), row('\u00e9')])).toEqual(['B', 'a', 'a10', 'a9', 'b', '\u00e9']);
    expect(ids([row('z', { start_date: '2027-01-20' }), row('a')])).toEqual(['z', 'a']);
  });
  it('reads the status whatever its case or padding, and the list form of the import mark', () => {
    expect(ids([row('a', { status: 'GENERATING' }), row('b', { status: ' failed ' }), row('c', { status: null }), row('d', { status: 'Generated' })])).toEqual(['c', 'd']);
    expect(ids([row('a', { import_pending: true }), row('b', { import_pending: false }), row('c', { import_pending: null })])).toEqual(['b', 'c']);
  });
  it('takes null for its options as it takes none: today is required', () => {
    expect(() => calendarTrips([], null)).toThrow(TypeError);
  });
});

describe('tripEvents: the limits of a stop', () => {
  it('ends a stop only for a duration of 5 to 1440 minutes given as a number', () => {
    const start = utc(2027, 0, 13, 11, 0);
    expect(stopOf({ duration_minutes: 5 }).end).toBe(start + 5 * 60_000);
    expect(stopOf({ duration_minutes: 1440 }).end).toBe(start + 1440 * 60_000);
    for (const duration_minutes of [3, 4, 0, -30, 1441, '60', NaN, null]) expect(stopOf({ duration_minutes }).end).toBeNull();
  });
  it('pins a stop only on a real pair of coordinates, as numbers or as numeric text', () => {
    expect(stopOf({ latitude: '1.5', longitude: ' 103.8 ' }).geo).toEqual({ lat: 1.5, lng: 103.8 });
    expect(stopOf({ latitude: -90, longitude: 180 }).geo).toEqual({ lat: -90, lng: 180 });
    expect(stopOf({ latitude: 0, longitude: 103.8 }).geo).toEqual({ lat: 0, lng: 103.8 });
    for (const [latitude, longitude] of [[95, 10], [-90.5, 10], [10, 181], [10, -180.5], [0, 0], ['', ''], [' ', '10'], [null, 10], [10, undefined], ['north', 'east'], [true, true]]) {
      expect(stopOf({ latitude, longitude }).geo, JSON.stringify([latitude, longitude])).toBeNull();
    }
  });
  it('names an untitled stop after its venue, and leaves out one with neither', () => {
    expect(stopOf({ title: ' ', venue_name: 'Kani House', venue_address: '2 Harbour Street' })).toMatchObject({ summary: 'Kani House', location: '2 Harbour Street' });
    expect(stopOf({ title: null, venue_name: '' })).toBeUndefined();
  });
  it('writes a reference only for a booked stop with refs on, under either name', () => {
    const refs = { refs: true };
    expect(stopOf({ booking: { booked: true, bookingRef: 'OTHERREF8' } }, refs).description).toBe('Booked\nReference OTHERREF8');
    expect(stopOf({ booking: { booked: true, ref: 'TABLEREF1', bookingRef: 'OTHERREF8' } }, refs).description).toBe('Booked\nReference TABLEREF1');
    for (const booked of [false, 'true', 1, undefined]) {
      expect(stopOf({ booking: { booked, ref: 'TABLEREF1', bookingRef: 'OTHERREF8', time: '20:00', party: 2 } }, refs)).toMatchObject({ description: '', alarmMinutes: null });
    }
    for (const on of ['true', 1, 'yes', {}, null, undefined]) expect(stopOf({ booking: { booked: true, ref: 'TABLEREF1' } }, { refs: on }).description).toBe('Booked');
  });
  it('counts a party only as a whole number from 1 to 99', () => {
    const said = (party) => stopOf({ booking: { booked: true, party } }).description;
    expect(said(99)).toBe('Booked for 99 people');
    expect(said('4')).toBe('Booked for 4 people');
    for (const party of [true, 100, 0, -2, 2.5, 'many', null]) expect(said(party), String(party)).toBe('Booked');
  });
  it('sets the alarm for travel under any spelling of the category, and for nothing else unbooked', () => {
    for (const category of ['transport', 'Transport', ' travel ', 'Flight', 'arrival', 'Departure', 'Inter-city Transport']) expect(stopOf({ category }).alarmMinutes, category).toBe(30);
    for (const category of ['food', 'sightseeing', 'Transportation museum', 'travelling show', '', null, 42]) expect(stopOf({ category }).alarmMinutes, String(category)).toBeNull();
  });
});

describe('tripEvents: a travel stop and the leg it repeats', () => {
  // Home is an hour behind the trip zone: the flight out leaves home at 23:10 local time.
  const flights = {
    outbound: { flightNumber: 'ZZ 101', depart: `${DAY}T23:10, AAA`, arrive: '2027-01-14T07:00, BBB' },
    inbound: { flightNumber: 'ZZ 102', depart: '2027-01-14T22:00, BBB', arrive: '20:30, AAA' },
  };
  const days = [
    { id: 'd1', day_number: 1, date: DAY, activities: [
      { id: 'fly', title: 'Flight ZZ 101 to Northtown', start_time: '23:10', category: 'Flight' },
      { id: 'supper', title: 'Supper at the gate', start_time: '23:10', category: 'food' },
      { id: 'cab', title: 'Taxi to the airport', start_time: '20:00', category: 'transport' },
    ] },
    { id: 'd2', day_number: 2, date: '2027-01-14', activities: [
      { id: 'land', title: 'Land at BBB', start_time: '7:00 am', category: 'arrival' },
      { id: 'home', title: 'Fly home', start_time: '22:00', category: 'departure' },
      { id: 'back', title: 'Back at AAA', start_time: '20:30', category: 'arrival' },
    ] },
  ];
  const events = tripEvents(sampleTrip({ timezone: 'Asia/Tokyo', extras: { flights }, itinerary_days: days }));
  it('leaves out a travel stop at the moment a leg event starts or ends, so the flight shows once', () => {
    expect(ofKind(events, 'stop').map((e) => e.uid).sort()).toEqual(['stop-back', 'stop-cab', 'stop-supper']);
    const [out] = ofKind(events, 'leg');
    expect(out).toMatchObject({ start: `${DAY}T23:10`, end: '2027-01-14T07:00', summary: 'Flight ZZ 101' });
    // Nothing on the calendar puts the 23:10 departure at 23:10 in the zone of the trip (an hour early at home).
    expect(events.filter((e) => e.start === utc(2027, 0, 13, 14, 10)).map((e) => e.uid)).toEqual(['stop-supper']);
  });
  it('still lists the stop in the day, and keeps a stop that matches no leg event', () => {
    expect(byUid(events, 'day-d1').description).toBe('20:00  Taxi to the airport\n23:10  Flight ZZ 101 to Northtown\n23:10  Supper at the gate');
    // The arrival home is a time alone, so it is not the end of the leg event and its stop stays.
    expect(ofKind(events, 'leg')[1]).toMatchObject({ start: '2027-01-14T22:00', end: null, description: 'Arrives: 20:30' });
    expect(byUid(events, 'stop-back')).toBeTruthy();
  });
  it('keeps the stop when the leg has no event of its own', () => {
    const noLeg = tripEvents(sampleTrip({ extras: { flights: { outbound: { depart: '23:10' } } }, itinerary_days: days }));
    expect(byUid(noLeg, 'stop-fly')).toMatchObject({ start: utc(2027, 0, 13, 14, 10) });
  });
});

describe('tripEvents: the end of a leg', () => {
  const leg = (transport) => ofKind(tripEvents(sampleTrip({ itinerary_days: [], extras: { transport: { outbound: { mode: 'train', ...transport } } } })), 'leg')[0];
  it('never guesses the day of an arrival written as a time alone', () => {
    expect(leg({ depart: '2027-03-30T10:00', arrive: '09:00' })).toMatchObject({ start: '2027-03-30T10:00', end: null, description: 'Arrives: 09:00' });
    expect(leg({ depart: '2027-03-30T10:00', arrive: '11:00, Lakeside' })).toMatchObject({ end: null, description: 'Arrives: 11:00' });
  });
  it('gives an arrival that is not later than the departure as a line, with the seats and bags first', () => {
    expect(leg({ depart: '2027-03-30T22:00', arrive: '2027-03-30T20:30', seats: '4A', baggage: '1 bag', bookingRef: 'RAILREF55' }))
      .toMatchObject({ end: null, description: 'Seats: 4A\nBaggage: 1 bag\nArrives: 2027-03-30 20:30' });
    expect(leg({ depart: '2027-03-30T22:00', arrive: '2027-03-31' })).toMatchObject({ end: null, description: 'Arrives: 2027-03-31' });
    expect(leg({ depart: '2027-03-30T22:00', arrive: '2027-03-31T06:00' })).toMatchObject({ end: '2027-03-31T06:00', description: '' });
    expect(leg({ depart: '2027-03-30T22:00', arrive: '2027-02-30T06:00' })).toMatchObject({ end: null, description: 'Arrives: 06:00' });
  });
  it('makes no event for a departure on a date that is not real', () => {
    expect(leg({ depart: '2027-02-30T10:00', arrive: '2027-03-01T12:00' })).toBeUndefined();
  });
});

describe('tripEvents: luggage and book-by edges', () => {
  it('reads a send-by time written as a date and time', () => {
    const [send] = tripEvents(sampleTrip({ itinerary_days: [], extras: { luggage: [{ from: 'A', to: 'B', sendOn: DAY, sendBy: `${DAY}T17:00` }] } }));
    expect(send).toMatchObject({ allDay: false, start: utc(2027, 0, 13, 8, 0), summary: 'Send luggage by 17:00: A to B', alarmMinutes: 60 });
  });
  it('makes no book-by event for an item with no label, or with a date that is not real', () => {
    const items = [{ by: '2026-12-20', note: 'no label' }, { label: ' ', by: '2026-12-20' }, { label: 'Bad date', by: '2026-02-30' }, { label: 'Lead time only', note: 'Book 30 days ahead' }, { label: 'Kept', by: '2026-12-21' }];
    const due = ofKind(tripEvents(sampleTrip({ itinerary_days: [], extras: { bookingChecklist: [{ group: 'G', items }] } })), 'bookby');
    expect(due.map((e) => e.summary)).toEqual(['Book by today: Kept']);
  });
});

describe('tripEvents: uids', () => {
  const uidsOf = (ids) => tripEvents(dayTrip(ids.map((id) => ({ id, title: 'Twin', start_time: '09:00' })))).map((e) => e.uid);
  it('numbers a repeated uid past every uid another event already has', () => {
    for (const ids of [['a', 'a', 'a-2'], ['a-2', 'a', 'a'], ['a', 'a', 'a', 'a-2', 'a-3'], ['a', 'a-2', 'a-2', 'a']]) {
      const uids = uidsOf(ids);
      expect(new Set(uids).size, ids.join()).toBe(ids.length + 1);
    }
    expect(uidsOf(['a', 'a', 'a-2']).sort()).toEqual(['day-d', 'stop-a', 'stop-a-2', 'stop-a-3']);
  });
  it('keeps a numbered uid within 200 printable ASCII characters', () => {
    const long = 'x'.repeat(195);
    const uids = uidsOf([long, long, long]);
    expect(new Set(uids).size).toBe(4);
    for (const uid of uids) expect(uid).toMatch(/^[\x21-\x7e]{1,200}$/);
  });
  it('gives no events for a trip with no id, whose uids could not be told from those of another trip', () => {
    const days = [{ day_number: 1, date: DAY, activities: [{ title: 'Stop', start_time: '09:00' }] }];
    for (const id of [undefined, null, '']) expect(tripEvents(sampleTrip({ id, itinerary_days: days }))).toEqual([]);
    const feed = [...tripEvents(sampleTrip({ id: 't1', extras: {}, itinerary_days: days })), ...tripEvents(sampleTrip({ id: 't2', extras: {}, itinerary_days: days }))];
    expect(new Set(feed.map((e) => e.uid)).size).toBe(4);
    expect(() => parseIcs(calendarIcs(feed))).not.toThrow();
  });
});

describe('tripEvents: options', () => {
  const urlOf = (appUrl, id = TRIP_ID) => tripEvents(dayTrip([], {}, { id }), { appUrl })[0].url;
  it('builds the link only on an http or https address, and drops a fragment it already has', () => {
    expect(urlOf('https://app.test/x/')).toBe(`https://app.test/x/#/trip/${TRIP_ID}`);
    expect(urlOf(' HTTP://app.test ')).toBe(`HTTP://app.test#/trip/${TRIP_ID}`);
    expect(urlOf('https://app.test/x#/old')).toBe(`https://app.test/x#/trip/${TRIP_ID}`);
    for (const appUrl of ['javascript:alert(1)//', 'data:text/html,x', 'app.test', '//app.test', 'ftp://app.test', 'https://', 'https://app.test/a b', 'https://app.test/caf\u00e9', '#/x', '', null, 42, {}]) {
      expect(urlOf(appUrl), String(appUrl)).toBe('');
    }
  });
  it('encodes the id of the trip in the link', () => {
    expect(urlOf('https://app.test/', 'trip 1/\u96ea#x')).toBe('https://app.test/#/trip/trip%201%2F%E9%9B%AA%23x');
  });
  it('takes null for its options', () => {
    expect(tripEvents(sampleTrip(), null)).toEqual(tripEvents(sampleTrip()));
  });
});

describe('text: glyphs and long lines', () => {
  it('reads every other shape of a bullet as a bullet, and any arrow but a right one as a space', () => {
    for (const glyph of ['\u2027', '\u2219', '\u25cf', '\u25e6', '\u2023', '\u2043']) {
      expect(line(`One ${glyph} two`), glyph.codePointAt(0).toString(16)).toBe('One, two');
      expect(line(`${glyph} First`)).toBe('First');
    }
    expect(line('A \u2190 B')).toBe('A B');
    expect(line('A\u2194B \u2191 C')).toBe('A B C');
    expect(line('A \u2192 B')).toBe('A to B');
    const dirty = dayTrip([{ id: 'a', title: 'One \u25cf two \u2043 three', start_time: '09:00', notes: '\u2023 first\n\u25e6 second \u2219 third\u2027' }]);
    const list = tripEvents(dirty);
    expect(JSON.stringify(list)).not.toMatch(BANNED);
    expect(calendarIcs(list)).not.toMatch(BANNED);
    expect(byUid(list, 'stop-a')).toMatchObject({ summary: 'One, two, three', description: 'Notes: first\nsecond, third' });
  });
  it('the scan of the tests sees every glyph the project bans', () => {
    for (const code of [0x2014, 0x2013, 0x00b7, 0x2022, 0x2192, 0x2026, 0x2027, 0x2219, 0x25cf, 0x25e6, 0x2023, 0x2043]) expect(BANNED.test(String.fromCodePoint(code)), code.toString(16)).toBe(true);
  });
  it('cuts a long note with no spaces at the limit, not down to its label', () => {
    const snow = '\u96ea';
    const cjk = stopOf({ notes: snow.repeat(1600) }).description;
    expect(cjk).toBe(`Notes: ${snow.repeat(1493)}`);
    const sushi = '\ud83c\udf63';
    const emoji = stopOf({ notes: sushi.repeat(1000) }).description;
    // 7 characters of label leave 1493, which would split the 747th pair: it is dropped whole.
    expect(emoji).toBe(`Notes: ${sushi.repeat(746)}`);
    expect(Buffer.from(emoji, 'utf8').toString('utf8')).toBe(emoji);
    expect(calendarIcs(tripEvents(dayTrip([{ id: 'a', title: 'T', start_time: '09:00', notes: sushi.repeat(1000) }])))).not.toContain('\ufffd');
  });
  it('still cuts at a word when that keeps most of the text', () => {
    expect(capLines(`${'word '.repeat(400)}`.trim(), 1500)).toBe('word '.repeat(300).trim());
    expect(capLines(`ab ${'x'.repeat(40)}`, 20)).toBe(`ab ${'x'.repeat(17)}`);
    expect(capLines(`${'x'.repeat(12)} ${'y'.repeat(40)}`, 20)).toBe('x'.repeat(12));
    expect(capLines('short', 20)).toBe('short');
  });
});
