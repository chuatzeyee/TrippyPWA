import { describe, it, expect } from 'vitest';
import { tripEvents, zonedInstant } from './trip-calendar.mjs';
import { sampleTrip, REFS, TRIP_ID } from './trip-calendar.test-kit.mjs';
import { GLASSES_VERSION, NOT_LINKED_BODY, glassesAnswer, glassesTrip, trimTrip } from './trip-glasses.mjs';
import { isBookedLeg, isBookedStay, bookByDate } from '../../../js/lib/trip-extras.js';
import { tripStatus, tripZone } from '../../../js/lib/trip-status.js';
import { sortDayActivities } from '../../../js/lib/day-order.js';
import { trainLegs } from '../../../js/lib/trains.js';

const at = (date, time, zone = 'Asia/Tokyo') => zonedInstant(date, time, zone);
const keysDeep = (value, out = new Set()) => {
  if (Array.isArray(value)) value.forEach((entry) => keysDeep(entry, out));
  else if (value && typeof value === 'object') for (const [key, inner] of Object.entries(value)) { out.add(key); keysDeep(inner, out); }
  return out;
};

// A row as the database holds it: sampleTrip plus every kind of column and key the answer must not carry.
function fullRow(over = {}) {
  const base = sampleTrip();
  return {
    ...base,
    user_id: 'user-secret-id', subtitle: 'A subtitle', emoji: 'x', cover_image: 'https://example.test/cover.jpg', travelers: [{ name: 'Someone' }],
    budget_total: 1234, created_at: '2026-11-01T00:00:00Z',
    wizard_state: { ...base.wizard_state, destination: { name: 'Northtown', country: 'Japan', timezone: 'Asia/Tokyo', lat: 43, placeId: 'place-1' }, budget: { dailyAmount: 300 }, currentStep: 5 },
    extras: {
      ...base.extras,
      cover: { url: 'https://example.test/c.jpg' }, photoCredits: [{ name: 'Someone' }], savingsTips: ['Save'], connectivity: { plan: 'x' }, parkGuides: [{ id: 1 }],
      accommodation: base.extras.accommodation.map((stay) => ({ ...stay, url: 'https://example.test/stay', priceRange: '100 to 200', highlights: 'Near the lake' })),
      flights: { ...base.extras.flights, outbound: { ...base.extras.flights.outbound, manageUrl: 'https://example.test/manage', tips: 'Arrive early', priceRange: '500' } },
      bookingChecklist: base.extras.bookingChecklist.map((group) => ({ ...group, items: group.items.map((item) => ({ ...item, url: 'https://example.test/book' })) })),
    },
    itinerary_days: base.itinerary_days.map((day) => ({
      ...day, theme: 'Themeword', weather: { high: -3 }, trip_id: TRIP_ID, created_at: '2026-11-01T00:00:00Z',
      activities: day.activities.map((stop) => ({
        ...stop, description: 'A long description', photo_url: 'https://example.test/p.jpg', photo_source: 'web', place_id: 'place-2',
        booking_url: 'https://example.test/b', transport_options: [{ mode: 'bus' }], transport_cost: '500', transport_duration: '10 min', day_id: day.id, origin: 'import',
      })),
    })),
    ...over,
  };
}

describe('trimTrip', () => {
  const ALLOWED = new Set([
    'id', 'title', 'status', 'start_date', 'end_date', 'timezone', 'updated_at', 'wizard_state', 'extras', 'itinerary_days',
    'multiCity', 'destination', 'destinations', 'name', 'country',
    'flights', 'transport', 'outbound', 'inbound', 'mode', 'airline', 'flightNumber', 'route', 'from', 'to', 'depart', 'arrive', 'duration', 'seats', 'baggage', 'booked', 'bookingRef',
    'accommodation', 'type', 'area', 'city', 'address', 'checkIn', 'checkOut', 'badge',
    'luggage', 'carrier', 'sendOn', 'sendBy', 'arrives', 'cost', 'note', 'ref',
    'bookingChecklist', 'group', 'items', 'label', 'by', 'day', 'prep', 'ticks', 'checklist',
    'day_number', 'date', 'activities', 'sort_order', 'time_slot', 'start_time', 'venue_name', 'venue_address', 'category', 'duration_minutes',
    'latitude', 'longitude', 'tips', 'getting_there', 'notes', 'transport_mode', 'cost_amount', 'cost_currency', 'cost_note', 'booking', 'time', 'party',
  ]);

  it('carries only the listed keys, with references on', () => {
    const trimmed = trimTrip(fullRow(), { refs: true });
    const ticks = Object.keys(trimmed.extras.prep.ticks.checklist);
    const extra = [...keysDeep(trimmed)].filter((key) => !ALLOWED.has(key) && !ticks.includes(key));
    expect(extra).toEqual([]);
  });

  it('never carries the user id, a url, a cover, a budget or any other dropped fact', () => {
    const text = JSON.stringify(trimTrip(fullRow(), { refs: true }));
    for (const gone of ['user-secret-id', 'example.test', 'A subtitle', 'Someone', 'A long description', 'Themeword', 'place-', 'Near the lake', 'Arrive early', 'dailyAmount', 'created_at', 'transport_options', 'import']) {
      expect(text, gone).not.toContain(gone);
    }
  });

  it('keeps the facts the screens read, under the names the raw row uses', () => {
    const trimmed = trimTrip(fullRow(), { refs: false });
    expect(trimmed).toMatchObject({ id: TRIP_ID, title: 'Winter in Northtown', status: 'generated', start_date: '2027-01-13', end_date: '2027-01-15', timezone: 'Asia/Tokyo', updated_at: '2026-12-01T08:30:00Z' });
    expect(trimmed.wizard_state).toEqual({ destination: { name: 'Northtown', country: 'Japan', timezone: 'Asia/Tokyo' } });
    expect(trimmed.extras.luggage[0]).toEqual({ from: 'Hotel Snowline', to: 'Lakeside Inn', carrier: 'Parcel Cat', sendOn: '2027-01-13', sendBy: '17:00', arrives: '2027-01-14', note: 'Front desk takes it' });
    expect(trimmed.extras.bookingChecklist[0].items[0]).toEqual({ label: 'Crab dinner', by: '2026-12-20', note: 'Opens 30 days ahead' });
    expect(trimmed.extras.prep).toEqual({ ticks: { checklist: { 'old-style-tick': true } } });
    const day = trimmed.itinerary_days.find((row) => row.day_number === 1);
    expect(Object.keys(day).sort()).toEqual(['activities', 'date', 'day_number', 'id', 'title']);
    const dinner = day.activities.find((stop) => stop.id === 'act-2');
    expect(dinner).toEqual({
      id: 'act-2', sort_order: 3, time_slot: 'morning', start_time: '19:30', title: 'Crab dinner', venue_name: 'Kani House', venue_address: 'Kani House, 2 Harbour Street',
      category: 'food', duration_minutes: 90, latitude: 43.0621, longitude: 141.3544, tips: 'Ask for the counter; cash only', getting_there: 'Tram 3, stop 5',
      notes: 'Bring the voucher\nand a coat', booking: { booked: true, time: '19:30', party: 2, name: 'Kani House' },
    });
  });

  it('leaves out what is empty, and always writes sort_order', () => {
    const trimmed = trimTrip(fullRow(), { refs: false });
    const walk = trimmed.itinerary_days.find((row) => row.day_number === 2).activities[0];
    expect(walk).toEqual({ id: 'act-5', sort_order: 0, time_slot: 'morning', title: 'Lake walk', category: 'sightseeing' });
    const bare = trimTrip({ id: 'x', title: '', timezone: null, extras: { accommodation: [], flights: {}, luggage: [{}] }, wizard_state: {}, itinerary_days: [{ id: 'd', activities: [{ id: 'a', sort_order: null, booking: {} }] }] });
    expect(bare).toEqual({ id: 'x', itinerary_days: [{ id: 'd', activities: [{ id: 'a', sort_order: 0 }] }] });
  });

  it('copies a listed key only as a string, a number or a boolean', () => {
    const odd = trimTrip({ id: 'x', title: { secret: 'inside' }, itinerary_days: [{ id: ['d'], title: 'Day', activities: [{ id: 'a', tips: { secret: 'inside' }, latitude: NaN, booking: { name: ['n'], party: 2 } }] }] });
    expect(JSON.stringify(odd)).not.toContain('secret');
    expect(odd).toEqual({ id: 'x', itinerary_days: [{ title: 'Day', activities: [{ id: 'a', sort_order: 0, booking: { party: 2 } }] }] });
  });

  it('writes booking references only when refs is true', () => {
    const shown = JSON.stringify(trimTrip(fullRow(), { refs: true }));
    for (const ref of REFS) expect(shown, ref).toContain(ref);
    for (const refs of [false, undefined, 'yes', 1]) {
      const hidden = JSON.stringify(trimTrip(fullRow(), { refs }));
      for (const ref of REFS) expect(hidden, ref).not.toContain(ref);
      expect(hidden).not.toMatch(/"bookingRef"|"ref"/);
    }
  });

  it('says booked the same with references on or off: the flag is written before the reference goes', () => {
    const row = fullRow();
    row.extras.accommodation.push({ name: 'Badge House', badge: ' Pre-booked ', checkIn: '2027-01-15', checkOut: '2027-01-16' });
    for (const refs of [true, false]) {
      const trimmed = trimTrip(row, { refs });
      expect(trimmed.extras.accommodation.map(isBookedStay), String(refs)).toEqual(row.extras.accommodation.map(isBookedStay));
      expect(trimmed.extras.accommodation.map(isBookedStay)).toEqual([true, false, true]);
      for (const group of ['flights', 'transport']) for (const way of ['outbound', 'inbound']) {
        expect(isBookedLeg(trimmed.extras[group][way]), `${group} ${way} ${refs}`).toBe(isBookedLeg(row.extras[group][way]));
      }
      expect(trimmed.extras.transport.outbound.booked).toBe(true);
      expect(trimmed.extras.accommodation[1].booked).toBeUndefined();
    }
  });

  it('keeps every destination of a multi-city trip in place, so the first still names the zone', () => {
    const row = fullRow({ timezone: null, wizard_state: { multiCity: true, compareOf: '', destinations: [{ name: 'Lakeside', country: 'Japan', timezone: 'Asia/Tokyo', lat: 1 }, {}, { name: 'Far' }] } });
    const trimmed = trimTrip(row);
    expect(trimmed.wizard_state).toEqual({ multiCity: true, destinations: [{ name: 'Lakeside', country: 'Japan', timezone: 'Asia/Tokyo' }, {}, { name: 'Far' }] });
    expect(tripZone(trimmed, 'UTC')).toBe(tripZone(row, 'UTC'));
  });

  it('reads the same as the full row through the readers of the app and the calendar', () => {
    const row = fullRow();
    const now = new Date(at('2027-01-14', '08:30'));
    for (const refs of [true, false]) {
      const trimmed = trimTrip(row, { refs });
      expect(tripZone(trimmed, 'Asia/Singapore')).toBe(tripZone(row, 'Asia/Singapore'));
      expect(tripStatus(trimmed, trimmed.itinerary_days, now, 'Asia/Singapore')).toEqual(tripStatus(row, row.itinerary_days, now, 'Asia/Singapore'));
      expect(trainLegs(trimmed, { today: '2027-01-14' })).toEqual(refs ? trainLegs(row, { today: '2027-01-14' }) : trainLegs(row, { today: '2027-01-14' }).map((leg) => ({ ...leg, ref: '' })));
      row.itinerary_days.forEach((day, index) => {
        expect(sortDayActivities(trimmed.itinerary_days[index].activities).map((stop) => stop.id)).toEqual(sortDayActivities(day.activities).map((stop) => stop.id));
      });
      const dates = (trip) => trip.extras.bookingChecklist.flatMap((group) => group.items.map((item) => bookByDate(item, trip.start_date)));
      expect(dates(trimmed)).toEqual(dates(row));
      const events = (trip) => tripEvents(trip, { appUrl: 'https://example.test/app/', refs }).map((event) => [event.uid, event.title, event.start]);
      expect(events(trimmed)).toEqual(events(row));
    }
  });

  it('does not change the row it is given, and gives null for something that is not a row', () => {
    const row = fullRow();
    const before = JSON.stringify(row);
    trimTrip(row, { refs: true });
    expect(JSON.stringify(row)).toBe(before);
    for (const value of [null, undefined, 'trip', 7, []]) expect(trimTrip(value)).toBeNull();
  });
});

describe('glassesTrip', () => {
  const first = sampleTrip();
  const second = sampleTrip({ id: '99999999-2222-4333-8444-555555555555', start_date: '2027-02-01', end_date: '2027-02-03' });

  it('takes the trip going on in its own zone, from its first midnight to its last', () => {
    expect(glassesTrip([second, first], at('2027-01-13', '00:00'))).toBe(first);
    expect(glassesTrip([second, first], at('2027-01-15', '23:59'))).toBe(first);
    expect(glassesTrip([second, first], at('2027-01-16', '00:00'))).toBe(second);
    expect(glassesTrip([second, first], at('2027-02-02', '12:00'))).toBe(second);
  });

  it('takes the next trip when none is going on, and none when all are over', () => {
    expect(glassesTrip([second, first], at('2026-12-13', '09:00'))).toBe(first);
    expect(glassesTrip([second, first], at('2027-01-12', '23:59'))).toBe(first);
    expect(glassesTrip([second, first], at('2027-02-04', '00:00'))).toBeNull();
    expect(glassesTrip([], at('2027-01-14', '09:00'))).toBeNull();
    expect(glassesTrip(null, at('2027-01-14', '09:00'))).toBeNull();
  });

  it('prefers a trip going on over one that starts sooner in the list, and the earlier of two going on', () => {
    const long = sampleTrip({ id: '00000000-2222-4333-8444-555555555555', start_date: '2027-01-10', end_date: '2027-01-20' });
    expect(glassesTrip([first, long], at('2027-01-14', '09:00'))).toBe(long);
    expect(glassesTrip([first, long], at('2027-01-09', '09:00'))).toBe(long);
  });

  it('reads the days in the zone of the trip, and in UTC when it names none', () => {
    const far = sampleTrip({ timezone: 'Pacific/Auckland', wizard_state: {} });
    expect(glassesTrip([far, second], Date.parse('2027-01-12T11:30:00Z'))).toBe(far); // 00:30 on the 13th in Auckland
    expect(glassesTrip([far, second], Date.parse('2027-01-15T11:30:00Z'))).toBe(second); // 00:30 on the 16th there
    const none = sampleTrip({ timezone: null, wizard_state: {} });
    expect(glassesTrip([none, second], Date.parse('2027-01-15T23:59:00Z'))).toBe(none);
    expect(glassesTrip([none, second], Date.parse('2027-01-16T00:00:00Z'))).toBe(second);
  });

  it('never takes a plan a calendar would not hold', () => {
    const now = at('2027-01-14', '09:00');
    const not = [
      sampleTrip({ status: 'generating' }), sampleTrip({ status: 'failed' }), sampleTrip({ start_date: null }),
      sampleTrip({ extras: { importPending: true } }), sampleTrip({ wizard_state: { compareOf: TRIP_ID } }),
    ];
    for (const trip of not) expect(glassesTrip([trip], now)).toBeNull();
  });

  it('refuses something that is not an instant', () => {
    for (const value of [NaN, '2027-01-14', undefined, null]) expect(() => glassesTrip([first], value)).toThrow(TypeError);
  });
});

describe('glassesAnswer', () => {
  const nowMs = at('2027-01-14', '09:38');

  it('answers the version, linked, the instant, the references switch and the trimmed trip, in that order', () => {
    const { body } = glassesAnswer([fullRow()], { nowMs, refs: false });
    const parsed = JSON.parse(body);
    expect(Object.keys(parsed)).toEqual(['v', 'linked', 'generatedAt', 'refs', 'trip']);
    expect(parsed).toMatchObject({ v: GLASSES_VERSION, linked: true, generatedAt: '2027-01-14T00:38:00.000Z', refs: false });
    expect(parsed.trip).toEqual(trimTrip(fullRow(), { refs: false }));
  });

  it('answers a null trip when nothing is current or coming', () => {
    expect(JSON.parse(glassesAnswer([], { nowMs }).body)).toEqual({ v: 1, linked: true, generatedAt: '2027-01-14T00:38:00.000Z', refs: false, trip: null });
    expect(JSON.parse(glassesAnswer([sampleTrip()], { nowMs: at('2028-01-01', '00:00') }).body).trip).toBeNull();
  });

  it('shows references only for refs true', () => {
    for (const ref of REFS) expect(glassesAnswer([fullRow()], { nowMs, refs: true }).body).toContain(ref);
    for (const refs of [false, undefined, 'true', 1]) {
      const { body } = glassesAnswer([fullRow()], { nowMs, refs });
      expect(JSON.parse(body).refs).toBe(false);
      for (const ref of REFS) expect(body).not.toContain(ref);
    }
  });

  it('tags the answer without its instant: the same trip a minute later has the same tagged text', () => {
    const one = glassesAnswer([fullRow()], { nowMs, refs: false });
    const two = glassesAnswer([fullRow()], { nowMs: nowMs + 60_000, refs: false });
    expect(two.body).not.toBe(one.body);
    expect(two.tagged).toBe(one.tagged);
    expect(one.tagged).not.toContain('generatedAt');
    expect(JSON.parse(one.tagged)).toEqual({ v: 1, linked: true, refs: false, trip: JSON.parse(one.body).trip });
    expect(glassesAnswer([fullRow()], { nowMs, refs: true }).tagged).not.toBe(one.tagged);
    expect(glassesAnswer([fullRow({ title: 'Renamed' })], { nowMs, refs: false }).tagged).not.toBe(one.tagged);
  });

  it('never carries the user id', () => {
    expect(glassesAnswer([fullRow()], { nowMs, refs: true }).body).not.toContain('user-secret-id');
  });

  it('has one fixed body for a link that is not there', () => {
    expect(NOT_LINKED_BODY).toBe('{"v":1,"linked":false}');
  });
});
