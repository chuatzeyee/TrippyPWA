import { describe, it, expect } from 'vitest';
import { zonedInstant, calendarTrips, tripEvents, calendarIcs, eventIcs, eventHash } from './trip-calendar.mjs';
import { checklistKey } from './trip-calendar-text.mjs';
import { sampleTrip, TRIP_ID, REFS, BANNED, parseIcs } from './trip-calendar.test-kit.mjs';

const utc = (...parts) => Date.UTC(...parts);
const ofKind = (events, kind) => events.filter((e) => e.kind === kind);
const byUid = (events, uid) => events.find((e) => e.uid === uid);

describe('zonedInstant', () => {
  it('reads a wall time in zones without summer time', () => {
    expect(zonedInstant('2027-01-13', '09:00', 'Asia/Tokyo')).toBe(utc(2027, 0, 13, 0, 0));
    expect(zonedInstant('2027-01-13', '08:00', 'Asia/Singapore')).toBe(utc(2027, 0, 13, 0, 0));
    expect(zonedInstant('2027-01-13', '7:05', 'Asia/Singapore')).toBe(utc(2027, 0, 12, 23, 5));
  });
  it('follows summer time in Helsinki and New York', () => {
    expect(zonedInstant('2027-01-15', '12:00', 'Europe/Helsinki')).toBe(utc(2027, 0, 15, 10, 0));
    expect(zonedInstant('2027-07-01', '12:00', 'Europe/Helsinki')).toBe(utc(2027, 6, 1, 9, 0));
    expect(zonedInstant('2027-01-15', '09:00', 'America/New_York')).toBe(utc(2027, 0, 15, 14, 0));
    expect(zonedInstant('2027-06-01', '09:00', 'America/New_York')).toBe(utc(2027, 5, 1, 13, 0));
  });
  it('a local time that does not exist moves forward by the gap (the offset before the change is used)', () => {
    // Helsinki 28 Mar 2027: 03:00 jumps to 04:00, so 03:30 is read as 04:30 summer time.
    expect(zonedInstant('2027-03-28', '03:30', 'Europe/Helsinki')).toBe(utc(2027, 2, 28, 1, 30));
    // New York 14 Mar 2027: 02:00 jumps to 03:00, so 02:30 is read as 03:30 summer time.
    expect(zonedInstant('2027-03-14', '02:30', 'America/New_York')).toBe(utc(2027, 2, 14, 7, 30));
  });
  it('a local time that happens twice is the first one (still summer time)', () => {
    // Helsinki 31 Oct 2027: 04:00 goes back to 03:00, so 03:30 happens at 00:30Z and at 01:30Z.
    expect(zonedInstant('2027-10-31', '03:30', 'Europe/Helsinki')).toBe(utc(2027, 9, 31, 0, 30));
    // New York 7 Nov 2027: 02:00 goes back to 01:00, so 01:30 happens at 05:30Z and at 06:30Z.
    expect(zonedInstant('2027-11-07', '01:30', 'America/New_York')).toBe(utc(2027, 10, 7, 5, 30));
  });
  it('is null for a date, time or zone that is not real', () => {
    expect(zonedInstant('2027-02-30', '09:00', 'Asia/Tokyo')).toBeNull();
    expect(zonedInstant('13 Jan', '09:00', 'Asia/Tokyo')).toBeNull();
    expect(zonedInstant('2027-01-13', '24:00', 'Asia/Tokyo')).toBeNull();
    expect(zonedInstant('2027-01-13', '9am', 'Asia/Tokyo')).toBeNull();
    expect(zonedInstant('2027-01-13', '09:00', 'Mars/Phobos')).toBeNull();
    expect(zonedInstant('2027-01-13', '09:00', '')).toBeNull();
    expect(zonedInstant(null, undefined, null)).toBeNull();
  });
});

describe('calendarTrips', () => {
  const row = (id, start, end, over = {}) => ({ id, start_date: start, end_date: end, status: 'generated', extras: {}, wizard_state: {}, ...over });
  const today = '2027-01-10';
  it('keeps dated, finished plans that have not ended before yesterday, in start order', () => {
    const trips = [
      row('later', '2027-03-01', '2027-03-05'),
      row('ended-yesterday', '2027-01-05', '2027-01-09'),
      row('ended-before', '2027-01-01', '2027-01-08'),
      row('live', '2027-01-08', '2027-01-12'),
      row('undated', null, null),
      row('half-dated', '2027-02-01', null),
      row('bad-date', '2027-02-30', '2027-03-02'),
      row('generating', '2027-02-01', '2027-02-03', { status: 'generating' }),
      row('failed', '2027-02-01', '2027-02-03', { status: 'failed' }),
      row('pending', '2027-02-01', '2027-02-03', { extras: { importPending: true } }),
      row('comparison', '2027-02-01', '2027-02-03', { wizard_state: { compareOf: 'later' } }),
      row('planning', '2027-02-01', '2027-02-03', { status: 'planning' }),
    ];
    expect(calendarTrips(trips, { today }).map((t) => t.id)).toEqual(['ended-yesterday', 'live', 'planning', 'later']);
  });
  it('returns a new list, leaves the input alone and takes no clock', () => {
    const trips = Object.freeze([row('b', '2027-03-01', '2027-03-02'), row('a', '2027-02-01', '2027-02-02')]);
    expect(calendarTrips(trips, { today }).map((t) => t.id)).toEqual(['a', 'b']);
    expect(calendarTrips(null, { today })).toEqual([]);
    expect(() => calendarTrips(trips, {})).toThrow(TypeError);
    expect(() => calendarTrips(trips, { today: 'tomorrow' })).toThrow(TypeError);
  });
});

describe('tripEvents: days and stops', () => {
  const events = tripEvents(sampleTrip(), { appUrl: 'https://example.test/app/', refs: true });
  it('makes one all-day event per dated day, with the stops in display order', () => {
    const days = ofKind(events, 'day');
    expect(days.map((d) => d.uid)).toEqual(['day-day-a', 'day-day-b']);
    expect(days[0]).toMatchObject({ allDay: true, start: '2027-01-13', end: '2027-01-14', summary: 'Day 1: Arrival, old town', alarmMinutes: null, geo: null });
    expect(days[0].description).toBe('Afternoon  Free time\n15:00  Airport train\n19:30  Evening stroll\n19:30  Crab dinner');
    expect(days[1].description).toBe('Morning  Lake walk\nEvening  Hot spring');
    expect(days[0].stamp).toBe(Date.parse('2026-12-01T08:30:00Z'));
  });
  it('a day with no title is just its number, and a day with no stops has no description', () => {
    const [day] = tripEvents(sampleTrip({ extras: {}, itinerary_days: [{ id: 'd9', day_number: 4, date: '2027-01-16', title: ' ', activities: [] }] }));
    expect(day).toMatchObject({ kind: 'day', summary: 'Day 4', description: '', url: '' });
  });
  it('times a stop from the start of its start_time, in the zone of the trip', () => {
    const train = byUid(events, 'stop-act-1');
    expect(train).toMatchObject({ kind: 'stop', allDay: false, start: utc(2027, 0, 13, 6, 0), end: utc(2027, 0, 13, 6, 40), summary: 'Airport train', location: 'Platform 1', alarmMinutes: 30, description: '' });
    const stroll = byUid(events, 'stop-act-3');
    expect(stroll).toMatchObject({ start: utc(2027, 0, 13, 10, 30), end: null, alarmMinutes: null, location: '', geo: null });
    expect(ofKind(events, 'stop').map((e) => e.uid).sort()).toEqual(['stop-act-1', 'stop-act-2', 'stop-act-3']);
  });
  it('writes the booked stop with its labelled facts, place, pin, link and alarm', () => {
    const dinner = byUid(events, 'stop-act-2');
    expect(dinner).toMatchObject({
      start: utc(2027, 0, 13, 10, 30), end: utc(2027, 0, 13, 12, 0), location: 'Kani House, 2 Harbour Street', geo: { lat: 43.0621, lng: 141.3544 },
      url: `https://example.test/app/#/trip/${TRIP_ID}`, alarmMinutes: 30,
    });
    expect(dinner.description).toBe('Booked 19:30 for 2 people\nReference TABLEREF11\nGetting there: Tram 3, stop 5\nTips: Ask for the counter; cash only\nNotes: Bring the voucher\nand a coat');
  });
  it('says only Booked when the booking has no time or party, and nothing when it is not booked', () => {
    const one = (booking) => tripEvents(sampleTrip({ extras: {}, itinerary_days: [{ id: 'd', day_number: 1, date: '2027-01-13', activities: [{ id: 'a', title: 'Show', start_time: '20:00', booking }] }] }))[1];
    expect(one({ booked: true })).toMatchObject({ description: 'Booked', alarmMinutes: 30 });
    expect(one({ booked: true, party: 1 }).description).toBe('Booked for 1 person');
    expect(one({ booked: false, time: '20:00', ref: 'NOPE' })).toMatchObject({ description: '', alarmMinutes: null });
  });
  it('with no zone a stop is a floating local time, and a zone Intl rejects is no zone', () => {
    for (const over of [{ timezone: null, wizard_state: {} }, { timezone: 'Not/AZone', wizard_state: { destination: { timezone: 'x' } } }]) {
      const floating = tripEvents(sampleTrip(over));
      expect(byUid(floating, 'stop-act-1')).toMatchObject({ allDay: false, start: '2027-01-13T15:00', end: '2027-01-13T15:40' });
      expect(byUid(floating, 'stop-act-3')).toMatchObject({ start: '2027-01-13T19:30', end: null });
      expect(floating.find((e) => e.summary.startsWith('Send luggage by'))).toMatchObject({ start: '2027-01-13T17:00', end: null, alarmMinutes: 60 });
    }
    const late = tripEvents(sampleTrip({ timezone: null, wizard_state: {}, extras: {}, itinerary_days: [{ id: 'd', day_number: 1, date: '2027-01-31', activities: [{ id: 'a', title: 'Night bus', start_time: '23:30', duration_minutes: 90 }] }] }));
    expect(byUid(late, 'stop-a')).toMatchObject({ start: '2027-01-31T23:30', end: '2027-02-01T01:00' });
  });
  it('falls back to the zone of the first destination', () => {
    const single = tripEvents(sampleTrip({ timezone: null, wizard_state: { destination: { timezone: 'Asia/Singapore' } } }));
    expect(byUid(single, 'stop-act-1').start).toBe(utc(2027, 0, 13, 7, 0));
    const multi = tripEvents(sampleTrip({ timezone: '', wizard_state: { multiCity: true, destination: { timezone: 'Asia/Tokyo' }, destinations: [{ timezone: 'Europe/Helsinki' }, { timezone: 'Asia/Singapore' }] } }));
    expect(byUid(multi, 'stop-act-1').start).toBe(utc(2027, 0, 13, 13, 0));
  });
  it('an untimed-only day and a garbage start_time give no stop events', () => {
    expect(events.some((e) => ['stop-act-4', 'stop-act-5', 'stop-act-6', 'stop-act-7'].includes(e.uid))).toBe(false);
  });
});

describe('tripEvents: stays, luggage, bookings and legs', () => {
  const events = tripEvents(sampleTrip(), { refs: true });
  it('makes check in and check out all-day events from valid dates only', () => {
    const ins = ofKind(events, 'checkin');
    const outs = ofKind(events, 'checkout');
    expect(ins.map((e) => [e.start, e.end, e.summary, e.location, e.description])).toEqual([
      ['2027-01-13', '2027-01-14', 'Check in: Hotel Snowline', '1 Ice Road, Northtown', 'Reference STAYREF42'],
      ['2027-01-14', '2027-01-15', 'Check in: Lakeside Inn', 'Old Quay, Lakeside', ''],
    ]);
    expect(outs.map((e) => [e.start, e.summary, e.allDay])).toEqual([['2027-01-15', 'Check out: Hotel Snowline', true]]);
    expect(ins[0].uid).toMatch(new RegExp(`^checkin-${TRIP_ID}-[a-z0-9]+$`));
    expect(outs[0].uid).toMatch(new RegExp(`^checkout-${TRIP_ID}-[a-z0-9]+$`));
  });
  it('makes a timed send-by event with an alarm, an all-day one without a clock time, and an arrival', () => {
    const names = ['Send luggage by 17:00: Hotel Snowline to Lakeside Inn', 'Luggage arrives: Lakeside Inn', 'Send luggage: Lakeside Inn to Airport counter'];
    const bags = names.map((summary) => ofKind(events, 'luggage').find((e) => e.summary === summary));
    expect(ofKind(events, 'luggage')).toHaveLength(3);
    expect(bags.every(Boolean)).toBe(true);
    expect(bags[0]).toMatchObject({ allDay: false, start: utc(2027, 0, 13, 8, 0), end: null, alarmMinutes: 60, description: 'Carrier: Parcel Cat\nArrives: 2027-01-14\nReference BAGREF99\nNotes: Front desk takes it' });
    expect(bags[1]).toMatchObject({ allDay: true, start: '2027-01-14', end: '2027-01-15', alarmMinutes: null });
    expect(bags[2]).toMatchObject({ allDay: true, start: '2027-01-14', alarmMinutes: null, description: 'Arrives: next day' });
  });
  it('makes a book-by event for each dated item that is not ticked, under either key', () => {
    const due = ofKind(events, 'bookby');
    expect(due.map((e) => [e.start, e.summary, e.description])).toEqual([
      ['2026-12-20', 'Book by today: Crab dinner', 'Opens 30 days ahead'],
      ['2026-12-22', 'Book by today: Soup curry', ''],
    ]);
    const key = checklistKey('Food', { label: 'Crab dinner', by: '2026-12-20' });
    expect(due[0].uid).toBe(`bookby-${TRIP_ID}-${key}`);
    const trip = sampleTrip();
    const ticked = { ...trip, extras: { ...trip.extras, prep: { ticks: { checklist: { [key]: true, 'soup-curry': true, 'old-style-tick': false, [checklistKey('Food', { label: 'Soup curry', by: '2026-12-22' })]: false } } } } };
    // The new key wins over the legacy one: Soup curry is unticked again, Old style tick is no longer ticked.
    expect(ofKind(tripEvents(ticked), 'bookby').map((e) => e.summary)).toEqual(['Book by today: Soup curry', 'Book by today: Old style tick']);
  });
  it('makes floating local events for legs that have a departure date and time', () => {
    const legs = ofKind(events, 'leg');
    expect(legs.map((e) => [e.uid, e.start, e.end, e.summary, e.alarmMinutes])).toEqual([
      [`leg-${TRIP_ID}-flights-outbound`, '2027-01-13T06:10', '2027-01-13T14:05', 'Flight ZZ 101: AAA to BBB', 120],
      [`leg-${TRIP_ID}-transport-outbound`, '2027-01-14T08:00', '2027-01-14T09:30', 'Train: Northtown to Lakeside', 30],
      [`leg-${TRIP_ID}-flights-inbound`, '2027-01-15T21:40', null, 'Flight: Northtown to Hometown', 120],
    ]);
    expect(legs[0].description).toBe('Reference FLYREF77\nSeats: 31A, 31B\nBaggage: 2 x 23 kg');
    // An arrival written as a time alone has no day of its own: it is a line, not the end.
    expect(legs[2].description).toBe('Arrives: 04:15');
    expect(legs.every((e) => e.allDay === false)).toBe(true);
  });
  it('a leg with no arrival, or one that is not later, ends nowhere; bare legs keep what they have', () => {
    const legs = (flights, transport) => ofKind(tripEvents(sampleTrip({ itinerary_days: [], extras: { flights, transport } })), 'leg');
    expect(legs({ outbound: { depart: '2027-01-13T06:10' } })[0]).toMatchObject({ end: null, summary: 'Flight', description: '' });
    expect(legs({ outbound: { depart: '2027-01-13T06:10', arrive: '2027-01-13T06:10' } })[0]).toMatchObject({ end: null, description: 'Arrives: 2027-01-13 06:10' });
    expect(legs({ outbound: { depart: '2027-01-13' } })).toEqual([]);
    expect(legs({ outbound: { depart: '06:10' } })).toEqual([]);
    expect(legs(null, { inbound: { depart: '2027-01-15T10:00', route: 'Lakeside to Northtown' } })[0].summary).toBe('Lakeside to Northtown');
    expect(legs(null, { inbound: { depart: '2027-01-15T10:00', mode: 'ferry', to: 'Harbour' } })[0].summary).toBe('Ferry: to Harbour');
  });
});

describe('tripEvents: the whole list', () => {
  const trip = sampleTrip();
  const events = tripEvents(trip, { refs: true });
  it('holds every kind, sorted by start then uid, with unique ASCII uids', () => {
    const count = (kind) => ofKind(events, kind).length;
    expect(['day', 'stop', 'checkin', 'checkout', 'luggage', 'bookby', 'leg'].map(count)).toEqual([2, 3, 2, 1, 3, 2, 3]);
    expect(events.map((e) => e.start).slice(0, 4)).toEqual(['2026-12-20', '2026-12-22', '2027-01-13', '2027-01-13']);
    // On the 13th: all-day events first, then 06:10 (floating), 15:00, 17:00, 19:30, 19:30 (zoned, read in the trip zone).
    const day13 = events.filter((e) => !e.allDay).slice(0, 5).map((e) => e.uid.split('-')[0]);
    expect(day13).toEqual(['leg', 'stop', 'luggage', 'stop', 'stop']);
    expect(new Set(events.map((e) => e.uid)).size).toBe(events.length);
    for (const e of events) expect(e.uid).toMatch(/^[\x21-\x7e]{1,200}$/);
  });
  it('keeps uids apart when two entries would share one, and keeps them when other fields change', () => {
    const stay = { name: 'Twin Hotel', checkIn: '2027-01-13' };
    const twins = tripEvents(sampleTrip({ itinerary_days: [], extras: { accommodation: [stay, stay], bookingChecklist: [{ group: 'G', items: [{ label: 'Same', by: '2027-01-01' }, { label: 'Same', by: '2027-01-01' }] }] } }));
    expect(twins).toHaveLength(4);
    expect(new Set(twins.map((e) => e.uid)).size).toBe(4);
    const changed = tripEvents({ ...trip, title: 'Renamed', updated_at: '2027-01-01T00:00:00Z', itinerary_days: trip.itinerary_days.map((d) => ({ ...d, title: 'New title' })) }, { refs: false, appUrl: 'https://example.test' });
    expect(changed.map((e) => e.uid).sort()).toEqual(events.map((e) => e.uid).sort());
    const odd = tripEvents(sampleTrip({ extras: {}, itinerary_days: [{ id: '\u65e5 one', day_number: 1, date: '2027-01-13', activities: [{ id: 'x'.repeat(300), title: 'Long id', start_time: '09:00' }] }] }));
    for (const e of odd) expect(e.uid).toMatch(/^[\x21-\x7e]{1,200}$/);
  });
  it('shows no reference anywhere when refs is off', () => {
    const quiet = tripEvents(trip, { appUrl: 'https://example.test/' });
    const out = [JSON.stringify(quiet), calendarIcs(quiet), ...quiet.map((e) => eventIcs(e)), ...quiet.map(eventHash)].join('\n');
    for (const ref of REFS) expect(out).not.toContain(ref);
    expect(out).not.toMatch(/Reference/);
    const loud = JSON.stringify(events);
    for (const ref of REFS) expect(loud).toContain(ref);
  });
  it('cleans every text field of the banned glyphs and trims it', () => {
    const dirty = sampleTrip({ extras: { accommodation: [{ name: ' Hotel Sosei \u2013 Grand ', address: 'North 1 \u00b7 West 2', checkIn: '2027-01-13' }], luggage: [{ from: 'A \u2192 B', to: 'C\u2026', sendOn: '2027-01-13', note: '\u2022 first\n\u2022 second' }] },
      itinerary_days: [{ id: 'd', day_number: 1, date: '2027-01-13', title: '21\u201323 Jan \u2014 snow', activities: [{ id: 'a', title: 'SIN\u2013CTS flight', start_time: '09:00', tips: 'Go early \u2014 queues' }] }] });
    const list = tripEvents(dirty);
    expect(JSON.stringify(list)).not.toMatch(BANNED);
    expect(calendarIcs(list)).not.toMatch(BANNED);
    expect(byUid(list, 'day-d').summary).toBe('Day 1: 21 to 23 Jan, snow');
    expect(byUid(list, 'stop-a')).toMatchObject({ summary: 'SIN to CTS flight', description: 'Tips: Go early, queues' });
    expect(ofKind(list, 'checkin')[0]).toMatchObject({ summary: 'Check in: Hotel Sosei, Grand', location: 'North 1, West 2' });
    expect(ofKind(list, 'luggage')[0]).toMatchObject({ summary: 'Send luggage: A to B to C...', description: 'Notes: first\nsecond' });
  });
  it('caps a description at 1500 characters on a line boundary', () => {
    const stops = Array.from({ length: 80 }, (_, i) => ({ id: `s${i}`, title: `Stop number ${i} with a fairly long title to fill space`, time_slot: 'morning', sort_order: i }));
    const [day] = tripEvents(sampleTrip({ extras: {}, itinerary_days: [{ id: 'd', day_number: 1, date: '2027-01-13', activities: stops }] }));
    expect(day.description.length).toBeLessThanOrEqual(1500);
    expect(day.description.length).toBeGreaterThan(1400);
    expect(day.description.split('\n').every((line) => /^Morning {2}Stop number \d+ with a fairly long title to fill space$/.test(line))).toBe(true);
    const [, stop] = tripEvents(sampleTrip({ extras: {}, itinerary_days: [{ id: 'd', day_number: 1, date: '2027-01-13', activities: [{ id: 'a', title: 'T', start_time: '09:00', notes: 'word '.repeat(700) }] }] }));
    expect(stop.description.length).toBeLessThanOrEqual(1500);
    expect(stop.description.endsWith('word')).toBe(true);
  });
  it('survives rows with nothing in them and never changes its input', () => {
    expect(tripEvents(null)).toEqual([]);
    expect(tripEvents({ id: 't' })).toEqual([]);
    expect(tripEvents({ id: 't', extras: 'x', itinerary_days: [null, { id: 'd', date: '2027-01-13', activities: [null, {}] }] }).map((e) => e.kind)).toEqual(['day']);
    expect(tripEvents({ id: 't', updated_at: 'never', itinerary_days: [{ id: 'd', date: '2027-01-13' }] })[0].stamp).toBe(0);
    const frozen = JSON.parse(JSON.stringify(trip));
    tripEvents(trip, { refs: true, appUrl: 'x' });
    expect(trip).toEqual(frozen);
  });
  it('gives the same list and the same bytes for the same data, and a feed that parses', () => {
    const again = tripEvents(JSON.parse(JSON.stringify(trip)), { refs: true });
    expect(again).toEqual(events);
    expect(calendarIcs(again)).toBe(calendarIcs(events));
    const [calendar] = parseIcs(calendarIcs(events));
    expect(calendar.children.filter((c) => c.name === 'VEVENT')).toHaveLength(events.length);
  });
});
