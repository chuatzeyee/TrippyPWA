// booking-sheet-html.js: what the booking sheet shows and reads, and the entry buttons (spec 003).
// Focus, the place search and the writes are proven in a browser. Invented data only.
import { describe, it, expect } from 'vitest';
import {
  splitLegTime, joinLegTime, sheetModel, bookingSheetHtml, readSheetValues, datesOutsideTrip,
  bookingActionHtml, stopBookingHtml, prepRequest, SHEET_TITLES,
} from './booking-sheet-html.js';
import { parseHtml, all, attr, textOf } from '../views/fixtures/checks/html-tree.js';

const HOSTILE = `"><img src=x onerror=alert(1)>&'`;
const ARTEFACTS = /[\u2013\u2014\u00b7\u2022]/;
const tree = (html) => {
  const { root, errors } = parseHtml(html);
  expect(errors).toEqual([]);
  return root;
};

const TRIP = () => ({
  id: 't1', start_date: '2027-03-01', end_date: '2027-03-04', wizard_state: {},
  extras: {
    accommodation: [
      { name: 'Harbour Lodge', area: 'Docklands', city: 'Portvale', address: '2 Dock Rd' },
      { name: 'Hill Inn', city: 'Hillford', booked: true, bookingRef: 'R9', checkIn: '2027-03-03', checkOut: '2027-03-04' },
    ],
    flights: {
      outbound: { route: 'AAA > BBB', airline: 'Sample Air', flightNumber: 'SA 12' },
      inbound: { route: 'BBB > AAA', flightNumber: 'SA 13', depart: '2027-03-04T10:00, BBB', booked: true },
    },
    transport: { outbound: { mode: 'train', operator: 'Rail Co', from: 'Portvale', to: 'Hillford' } },
    bookingChecklist: [{ group: 'Must book', items: [{ label: 'Harbour cruise', day: 2 }] }],
  },
  itinerary_days: [
    { id: 'd1', day_number: 1, date: '2027-03-01', activities: [{ id: 'a1', title: 'Noodle Hall', venue_name: 'Noodle Hall', start_time: '12:00' }] },
    { id: 'd2', day_number: 2, date: '2027-03-02', activities: [{ id: 'a2', title: 'Lamp Bistro', booking: { booked: true, time: '19:30', party: 2, ref: 'Q1' } }] },
  ],
});

describe('leg times', () => {
  const trip = { start_date: '2027-01-13', end_date: '2027-01-26' };
  it('reads every stored form: forms, imports ("Wed 13 Jan 06:10, SIN T1"), the chat, ISO', () => {
    expect(splitLegTime('Wed 13 Jan 06:10, SIN T1', trip)).toEqual({ date: '2027-01-13', time: '06:10', place: 'SIN T1', raw: 'Wed 13 Jan 06:10, SIN T1' });
    expect(splitLegTime('2027-03-01T09:05, AAA', trip)).toMatchObject({ date: '2027-03-01', time: '09:05', place: 'AAA' });
    expect(splitLegTime('1 Dec 2026, 09:45', trip)).toMatchObject({ date: '2026-12-01', time: '09:45' });
    expect(splitLegTime(undefined)).toEqual({ date: '', time: '', place: '', raw: '' });
  });
  it('saves in the words the flight card shows, which the reader reads back', () => {
    expect(joinLegTime({ date: '2027-01-13', time: '06:10', place: 'SIN T1' })).toBe('Wed 13 Jan 06:10, SIN T1');
    expect(joinLegTime({ date: '2027-03-01', time: '', place: '' })).toBe('Mon 1 Mar');
    expect(splitLegTime(joinLegTime({ date: '2027-01-26', time: '04:00', place: 'SIN' }), trip)).toMatchObject({ date: '2027-01-26', time: '04:00', place: 'SIN' });
  });
  it('keeps free text it cannot read when nothing new is typed', () => {
    const parts = splitLegTime('in the morning', trip);
    expect(parts).toMatchObject({ date: '', time: '', place: '' });
    expect(joinLegTime({ date: '', time: '', place: '' }, parts.raw)).toBe('in the morning');
  });
  it('pre-fills an imported flight in full, the arrival on the departure day', () => {
    const t = { ...trip, extras: { flights: { outbound: { airline: 'Scoot', flightNumber: 'TR892', route: 'SIN → TPE → CTS', depart: 'Wed 13 Jan 06:10, SIN T1', arrive: '17:00, CTS International', booked: true } } } };
    expect(sheetModel(t, { kind: 'flight', way: 'outbound' }).values).toMatchObject({
      departDate: '2027-01-13', departTime: '06:10', departCode: 'SIN T1', arriveDate: '2027-01-13', arriveTime: '17:00', arriveCode: 'CTS International',
    });
  });
});

describe('sheetModel', () => {
  it('a suggested stay is pre-filled with its name and address (and the trip dates on a one-city trip), booked ticked', () => {
    const model = sheetModel(TRIP(), { kind: 'stay', index: 0 });
    expect(model).toMatchObject({ variant: 'stay', index: 0, isNew: false, title: SHEET_TITLES.stay });
    expect(model.values).toMatchObject({ name: 'Harbour Lodge', address: '2 Dock Rd', checkIn: '', checkOut: '', booked: true, city: 'Portvale' });
    const single = TRIP();
    single.extras.accommodation[1].city = 'Portvale';
    expect(sheetModel(single, { kind: 'stay', index: 0 }).values).toMatchObject({ checkIn: '2027-03-01', checkOut: '2027-03-04' });
  });
  it('a booked stay keeps its own dates and ref', () => {
    expect(sheetModel(TRIP(), { kind: 'stay', index: 1 }).values).toMatchObject({ checkIn: '2027-03-03', bookingRef: 'R9', booked: true });
  });
  it('"something else" is an empty stay for the same city', () => {
    const model = sheetModel(TRIP(), { kind: 'stay', isNew: true, city: 'Portvale' });
    expect(model).toMatchObject({ variant: 'stay', isNew: true });
    expect(model.values).toMatchObject({ name: '', city: 'Portvale', booked: true });
  });
  it('a flight leg takes its airports from the route and its date from the trip', () => {
    const model = sheetModel(TRIP(), { kind: 'flight', way: 'outbound' });
    expect(model.values).toMatchObject({ airline: 'Sample Air', flightNumber: 'SA 12', departCode: 'AAA', arriveCode: 'BBB', departDate: '2027-03-01', departTime: '', booked: true });
    expect(sheetModel(TRIP(), { kind: 'flight', way: 'inbound' }).values).toMatchObject({ departDate: '2027-03-04', departTime: '10:00', departCode: 'BBB' });
  });
  it('a ground leg is pre-filled from the plan', () => {
    expect(sheetModel(TRIP(), { kind: 'ground', way: 'outbound' }).values).toMatchObject({ mode: 'train', operator: 'Rail Co', from: 'Portvale', to: 'Hillford', departPlace: 'Portvale', arrivePlace: 'Hillford' });
  });
  it('a stop is pre-filled with its name and time, or its booking', () => {
    expect(sheetModel(TRIP(), { kind: 'stop', activityId: 'a1' }).values).toMatchObject({ name: 'Noodle Hall', time: '12:00', booked: true, day: 1 });
    expect(sheetModel(TRIP(), { kind: 'stop', activityId: 'a2' }).values).toMatchObject({ time: '19:30', party: 2, ref: 'Q1', booked: true, day: 2 });
  });
  it('a new booking from a checklist item takes its label and day', () => {
    const model = sheetModel(TRIP(), { kind: 'stop-new', label: 'Harbour cruise', day: 2 });
    expect(model).toMatchObject({ variant: 'stop', isNew: true });
    expect(model.values).toMatchObject({ name: 'Harbour cruise', day: 2, booked: true });
  });
  it('null for something that is not there', () => {
    expect(sheetModel(TRIP(), { kind: 'stay', index: 7 })).toBeNull();
    expect(sheetModel(TRIP(), { kind: 'stop', activityId: 'zz' })).toBeNull();
    expect(sheetModel(TRIP(), { kind: 'flight', way: 'up' })).toBeNull();
  });
});

describe('bookingSheetHtml', () => {
  const ids = (root) => all(root, 'input, select').map((el) => attr(el, 'name'));
  it('is a labelled modal dialog; every field has a label', () => {
    const root = tree(bookingSheetHtml(sheetModel(TRIP(), { kind: 'stay', index: 0 }), { id: 'bk-1', trip: TRIP() }));
    const [dialog] = all(root, '.modal');
    expect(attr(dialog, 'role')).toBe('dialog');
    expect(attr(dialog, 'aria-modal')).toBe('true');
    const [title] = all(dialog, '.modal-title');
    expect(attr(dialog, 'aria-labelledby')).toBe(attr(title, 'id'));
    const labelled = all(root, 'label').map((label) => attr(label, 'for'));
    for (const input of all(root, 'input, select')) expect(labelled).toContain(attr(input, 'id'));
    expect(ids(root)).toEqual(expect.arrayContaining(['name', 'address', 'checkIn', 'checkOut', 'bookingRef', 'url', 'booked']));
    expect(all(root, '[data-book-else]')).toHaveLength(1);
    expect(all(root, 'button[data-book-save]')).toHaveLength(1);
  });
  it('has the flight, ground and stop fields', () => {
    const flight = tree(bookingSheetHtml(sheetModel(TRIP(), { kind: 'flight', way: 'outbound' }), { id: 'f', trip: TRIP() }));
    expect(ids(flight)).toEqual(expect.arrayContaining(['airline', 'flightNumber', 'departDate', 'departTime', 'departCode', 'arriveDate', 'arriveTime', 'arriveCode', 'bookingRef', 'seats', 'baggage', 'manageUrl', 'booked']));
    const ground = tree(bookingSheetHtml(sheetModel(TRIP(), { kind: 'ground', way: 'outbound' }), { id: 'g', trip: TRIP() }));
    expect(ids(ground)).toEqual(expect.arrayContaining(['mode', 'operator', 'service', 'from', 'to', 'departDate', 'departTime', 'departPlace', 'arriveDate', 'arriveTime', 'arrivePlace', 'bookingRef', 'booked']));
    const stop = tree(bookingSheetHtml(sheetModel(TRIP(), { kind: 'stop', activityId: 'a1' }), { id: 's', trip: TRIP() }));
    expect(ids(stop)).toEqual(expect.arrayContaining(['name', 'time', 'party', 'ref', 'url', 'booked']));
    expect(ids(stop)).not.toContain('day');
    const fresh = tree(bookingSheetHtml(sheetModel(TRIP(), { kind: 'stop-new', label: 'Harbour cruise', day: 2 }), { id: 'n', trip: TRIP() }));
    expect(ids(fresh)).toEqual(expect.arrayContaining(['day', 'category', 'address']));
    const [day] = all(fresh, 'select[name="day"]');
    expect(all(day, 'option[selected]').map((o) => attr(o, 'value'))).toEqual(['2']);
  });
  it('escapes what the user typed', () => {
    const trip = TRIP();
    trip.extras.accommodation[0].name = HOSTILE;
    const html = bookingSheetHtml(sheetModel(trip, { kind: 'stay', index: 0 }), { id: 'x', trip });
    expect(html).not.toContain('<img');
    expect(all(tree(html), 'input[name="name"]')[0] && attr(all(tree(html), 'input[name="name"]')[0], 'value')).toBe(HOSTILE);
  });
  it('carries no dashes, middle dots or bullets', () => {
    for (const request of [{ kind: 'stay', index: 0 }, { kind: 'flight', way: 'outbound' }, { kind: 'ground', way: 'outbound' }, { kind: 'stop', activityId: 'a1' }, { kind: 'stop-new' }]) {
      expect(bookingSheetHtml(sheetModel(TRIP(), request), { id: 'x', trip: TRIP() })).not.toMatch(ARTEFACTS);
    }
  });
});

describe('readSheetValues', () => {
  const reader = (values) => (name) => values[name] ?? '';
  it('a stay', () => {
    expect(readSheetValues('stay', reader({ name: 'Quay', address: '1 Quay', checkIn: '2027-03-01', checkOut: '2027-03-04', bookingRef: 'R', url: 'https://example.com', booked: true })))
      .toEqual({ name: 'Quay', address: '1 Quay', checkIn: '2027-03-01', checkOut: '2027-03-04', bookingRef: 'R', url: 'https://example.com', booked: true });
  });
  it('a flight joins date, time and airport', () => {
    const out = readSheetValues('flight', reader({ airline: 'A', flightNumber: 'SA 1', departDate: '2027-03-01', departTime: '09:00', departCode: 'aaa', arriveDate: '2027-03-01', arriveTime: '18:00', arriveCode: 'BBB', booked: true }), { depart: '', arrive: '' });
    expect(out).toMatchObject({ airline: 'A', flightNumber: 'SA 1', depart: 'Mon 1 Mar 09:00, AAA', arrive: 'Mon 1 Mar 18:00, BBB', booked: true });
  });
  it('a ground leg joins date, time and place', () => {
    const out = readSheetValues('ground', reader({ mode: 'train', departDate: '2027-03-04', departTime: '09:00', departPlace: 'Portvale', booked: false }));
    expect(out).toMatchObject({ mode: 'train', depart: 'Thu 4 Mar 09:00, Portvale', booked: false });
  });
  it('a stop', () => {
    expect(readSheetValues('stop', reader({ name: 'Lamp', time: '19:30', party: '2', ref: 'Q', url: '', booked: true, day: '2', category: 'food' })))
      .toEqual({ name: 'Lamp', time: '19:30', party: '2', ref: 'Q', url: '', booked: true, day: 2, category: 'food' });
  });
});

describe('datesOutsideTrip', () => {
  it('names the dates before or after the trip, none when inside', () => {
    expect(datesOutsideTrip(TRIP(), ['2027-03-01', '2027-03-04'])).toEqual([]);
    expect(datesOutsideTrip(TRIP(), ['2027-02-28', '2027-03-02', '2027-03-05', ''])).toEqual(['2027-02-28', '2027-03-05']);
    expect(datesOutsideTrip({ start_date: null }, ['2027-02-28'])).toEqual([]);
  });
});

describe('entry buttons and badges', () => {
  it('a button names what it opens; the label says booked or not', () => {
    const root = tree(bookingActionHtml({ kind: 'stay', index: 2, booked: false }));
    const [button] = all(root, 'button');
    expect(attr(button, 'type')).toBe('button');
    expect(attr(button, 'data-book')).toBe('stay');
    expect(attr(button, 'data-book-index')).toBe('2');
    expect(textOf(button)).toBe('I booked this');
    expect(textOf(all(tree(bookingActionHtml({ kind: 'flight', way: 'inbound', booked: true })), 'button')[0])).toBe('Edit booking');
    expect(textOf(all(tree(bookingActionHtml({ kind: 'stop', activityId: 'a1' })), 'button')[0])).toBe('I booked this');
    const book = all(tree(bookingActionHtml({ kind: 'stop-new', label: HOSTILE, day: 2, checkKey: 'k1' })), 'button')[0];
    expect(attr(book, 'data-book-label')).toBe(HOSTILE);
    expect(attr(book, 'data-book-check')).toBe('k1');
    expect(textOf(book)).toBe('Book');
  });
  it('a booked stop shows the badge, its time and ref; an unbooked one nothing', () => {
    const root = tree(stopBookingHtml({ booking: { booked: true, time: '19:30', party: 2, ref: HOSTILE } }));
    expect(textOf(root)).toContain('Booked');
    expect(textOf(root)).toContain(HOSTILE);
    expect(textOf(root)).toMatch(/7:30|19:30/);
    expect(stopBookingHtml({ booking: { booked: false, ref: 'x' } })).toBe('');
    expect(stopBookingHtml({})).toBe('');
  });
});

describe('prepRequest', () => {
  it('Stay opens the first stay not booked, or the first one', () => {
    expect(prepRequest(TRIP(), 'stay')).toEqual({ kind: 'stay', index: 0 });
    const all = TRIP();
    all.extras.accommodation[0].booked = true;
    expect(prepRequest(all, 'stay')).toEqual({ kind: 'stay', index: 0 });
  });
  it('Flights opens the first leg not booked; Transport the ground leg', () => {
    expect(prepRequest(TRIP(), 'flights')).toEqual({ kind: 'flight', way: 'outbound' });
    expect(prepRequest(TRIP(), 'transport')).toEqual({ kind: 'ground', way: 'outbound' });
  });
  it('Reservations adds a booking', () => {
    expect(prepRequest(TRIP(), 'checklist')).toEqual({ kind: 'stop-new' });
  });
  it('a trip without stays offers a new one; other areas open nothing', () => {
    expect(prepRequest({ extras: {} }, 'stay')).toEqual({ kind: 'stay', isNew: true, city: '' });
    expect(prepRequest(TRIP(), 'entry')).toBeNull();
  });
});

describe('place search wiring (booking-sheet.js looks the list up from the input)', () => {
  it('the address input and its results list sit in the same .bk-field, so opening the sheet cannot fail', () => {
    for (const request of [{ kind: 'stay', index: 0 }, { kind: 'stay', isNew: true, city: 'Portvale' }]) {
      const root = tree(bookingSheetHtml(sheetModel(TRIP(), request), { id: 't', trip: TRIP() }));
      const fields = all(root, '.bk-field').filter((f) => all(f, '[data-place-search]').length);
      expect(fields.length).toBeGreaterThan(0);
      for (const field of fields) expect(all(field, '[data-place-results]')).toHaveLength(1);
    }
  });
});
