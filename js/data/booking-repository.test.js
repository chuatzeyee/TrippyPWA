// booking-repository.js: the pure builders (new extras, new activity rows, trip snapshots) and the
// writes, with the extras compare-and-swap and the activity writes injected. Invented data only.
import { describe, it, expect, vi } from 'vitest';

vi.mock('../lib/supabase.js', () => ({ supabase: {}, getUser: () => null }));
vi.mock('./chat-repository.js', () => ({ changeTripExtras: vi.fn() }));
vi.mock('./trip-repository.js', () => ({ updateActivityById: vi.fn(), addActivityToDay: vi.fn() }));

const repo = await import('./booking-repository.js');

const deepFreeze = (value) => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
};

const EXTRAS = () => deepFreeze({
  accommodation: [
    { name: 'Harbour Lodge', area: 'Docklands', city: 'Portvale', badge: 'Recommended' },
    { name: 'Hill Inn', area: 'Old Town', city: 'Portvale' },
  ],
  flights: {
    outbound: { route: 'AAA > BBB', airline: 'Sample Air', flightNumber: 'SA 12', duration: '7h' },
    inbound: { route: 'BBB > AAA', airline: 'Sample Air', flightNumber: 'SA 13' },
  },
  photoCredits: { a1: { creator: 'X' } },
});

const TRIP = () => deepFreeze({
  id: 't1', start_date: '2027-03-01', end_date: '2027-03-04', wizard_state: { transport: { mode: 'train' } },
  extras: EXTRAS(),
  itinerary_days: [
    { id: 'd1', day_number: 1, date: '2027-03-01', activities: [{ id: 'a1', title: 'Noodle Hall', start_time: '12:00', booking: {} }] },
    { id: 'd2', day_number: 2, date: '2027-03-02', activities: [] },
  ],
});

describe('cleanStayFields', () => {
  it('trims, caps and keeps only the stay fields; a bad link and a bad date become empty', () => {
    const out = repo.cleanStayFields({
      name: '  Harbour Lodge ', address: 'x'.repeat(400), checkIn: '2027-03-01', checkOut: 'soon',
      bookingRef: ' ABC123 ', url: 'javascript:alert(1)', booked: 'yes', other: 'drop me',
    });
    expect(out).toEqual({ name: 'Harbour Lodge', address: 'x'.repeat(300), checkIn: '2027-03-01', checkOut: '', bookingRef: 'ABC123', url: '', booked: true });
  });
  it('keeps an https link', () => {
    expect(repo.cleanStayFields({ url: 'https://example.com/b?x=1' }).url).toBe('https://example.com/b?x=1');
  });
});

describe('withStayBooked', () => {
  it('returns new extras with the one stay changed and the rest untouched', () => {
    const extras = EXTRAS();
    const out = repo.withStayBooked(extras, 1, { name: 'Hill Inn', bookingRef: 'R9', booked: true, checkIn: '2027-03-01', checkOut: '2027-03-04' });
    expect(out).not.toBe(extras);
    expect(out.accommodation[1]).toMatchObject({ name: 'Hill Inn', area: 'Old Town', city: 'Portvale', bookingRef: 'R9', booked: true, checkIn: '2027-03-01' });
    expect(out.accommodation[0]).toBe(extras.accommodation[0]);
    expect(out.photoCredits).toBe(extras.photoCredits);
    expect(extras.accommodation[1].booked).toBeUndefined();
  });
  it('unmarking keeps the details', () => {
    const booked = repo.withStayBooked(EXTRAS(), 0, { name: 'Harbour Lodge', bookingRef: 'R1', booked: true });
    const out = repo.withStayBooked(deepFreeze(booked), 0, { ...booked.accommodation[0], booked: false });
    expect(out.accommodation[0]).toMatchObject({ booked: false, bookingRef: 'R1', name: 'Harbour Lodge' });
  });
  it('returns null for a stay that is not there (the trip changed meanwhile)', () => {
    expect(repo.withStayBooked(EXTRAS(), 5, { booked: true })).toBeNull();
    expect(repo.withStayBooked({}, 0, { booked: true })).toBeNull();
  });
  it('keeps the old name when the form name is empty', () => {
    expect(repo.withStayBooked(EXTRAS(), 0, { name: '  ', booked: true }).accommodation[0].name).toBe('Harbour Lodge');
  });
});

describe('withNewStay', () => {
  it('adds a booked stay for the city, keeping the suggestions', () => {
    const extras = EXTRAS();
    const out = repo.withNewStay(extras, { name: 'Quay Rooms', address: '1 Quay St', checkIn: '2027-03-01', checkOut: '2027-03-04' }, { city: 'Portvale' });
    expect(out.accommodation).toHaveLength(3);
    expect(out.accommodation[2]).toEqual({ name: 'Quay Rooms', address: '1 Quay St', checkIn: '2027-03-01', checkOut: '2027-03-04', bookingRef: '', url: '', booked: true, city: 'Portvale' });
    expect(extras.accommodation).toHaveLength(2);
  });
  it('works on extras without stays', () => {
    expect(repo.withNewStay({}, { name: 'Quay Rooms' }).accommodation).toEqual([expect.objectContaining({ name: 'Quay Rooms', booked: true })]);
  });
  it('refuses a stay with no name', () => {
    expect(repo.withNewStay({}, { name: ' ' })).toBeNull();
  });
});

describe('withLegBooked', () => {
  it('books a flight leg with its details, keeping the rest of the leg', () => {
    const extras = EXTRAS();
    const out = repo.withLegBooked(extras, {
      kind: 'flight', way: 'outbound',
      fields: { airline: 'Sample Air', flightNumber: 'SA 14', depart: '2027-03-01T09:00, AAA', arrive: '2027-03-01T18:00, BBB', bookingRef: 'PNR1', seats: '12A', baggage: '23kg', manageUrl: 'https://example.com/m', booked: true },
    });
    expect(out.flights.outbound).toMatchObject({ route: 'AAA > BBB', duration: '7h', flightNumber: 'SA 14', depart: '2027-03-01T09:00, AAA', arrive: '2027-03-01T18:00, BBB', bookingRef: 'PNR1', seats: '12A', baggage: '23kg', manageUrl: 'https://example.com/m', booked: true });
    expect(out.flights.inbound).toBe(extras.flights.inbound);
    expect(extras.flights.outbound.booked).toBeUndefined();
  });
  it('sets the route from the airport codes when they differ from it', () => {
    const out = repo.withLegBooked(EXTRAS(), { kind: 'flight', way: 'outbound', fields: { depart: '2027-03-01T09:00, CCC', arrive: '2027-03-01T18:00, BBB', booked: true } });
    expect(out.flights.outbound.route).toBe('CCC > BBB');
  });
  it('keeps a connecting route whose ends match', () => {
    const extras = deepFreeze({ flights: { outbound: { route: 'AAA > DDD > BBB' } } });
    const out = repo.withLegBooked(extras, { kind: 'flight', way: 'outbound', fields: { depart: '2027-03-01T09:00, AAA', arrive: '2027-03-01T18:00, BBB', booked: true } });
    expect(out.flights.outbound.route).toBe('AAA > DDD > BBB');
  });
  it('creates a missing flight leg', () => {
    const out = repo.withLegBooked({}, { kind: 'flight', way: 'inbound', fields: { flightNumber: 'SA 1', booked: true } });
    expect(out.flights.inbound).toMatchObject({ flightNumber: 'SA 1', booked: true });
  });
  it('books a ground leg in extras.transport', () => {
    const extras = deepFreeze({ transport: { outbound: { mode: 'bus', operator: 'Old Coach' } } });
    const out = repo.withLegBooked(extras, { kind: 'ground', way: 'outbound', fields: { mode: 'train', operator: 'Rail Co', service: 'IC 5', from: 'Portvale', to: 'Hillford', depart: '2027-03-04T09:00, Portvale', arrive: '2027-03-04T11:00, Hillford', bookingRef: 'T7', booked: true } });
    expect(out.transport.outbound).toEqual({ mode: 'train', operator: 'Rail Co', service: 'IC 5', from: 'Portvale', to: 'Hillford', depart: '2027-03-04T09:00, Portvale', arrive: '2027-03-04T11:00, Hillford', bookingRef: 'T7', booked: true });
  });
  it('moves ground legs stored as flights to transport before booking', () => {
    const extras = deepFreeze({ flights: { outbound: { airline: 'Coachline', route: 'Portvale > Hillford' } } });
    const out = repo.withLegBooked(extras, { kind: 'ground', way: 'outbound', mode: 'bus', fields: { bookingRef: 'B1', booked: true } });
    expect(out.flights).toBeUndefined();
    expect(out.transport.outbound).toMatchObject({ mode: 'bus', operator: 'Coachline', bookingRef: 'B1', booked: true });
  });
  it('refuses an unknown kind or way', () => {
    expect(repo.withLegBooked(EXTRAS(), { kind: 'boat', way: 'outbound', fields: {} })).toBeNull();
    expect(repo.withLegBooked(EXTRAS(), { kind: 'flight', way: 'sideways', fields: {} })).toBeNull();
  });
});

describe('stop bookings', () => {
  it('cleans a booking: time HH:MM, party a whole number, link safe', () => {
    expect(repo.cleanStopBooking({ booked: true, time: '7:30', party: '4', ref: ' Q1 ', url: 'ftp://x', name: ' Table ' }))
      .toEqual({ booked: true, time: '07:30', party: 4, ref: 'Q1', url: '', name: 'Table' });
    expect(repo.cleanStopBooking({ time: '25:00', party: 'many' })).toEqual({ booked: false, time: '', party: null, ref: '', url: '', name: '' });
  });
  it('the update fixes the start time to the booked time and marks the stop as the user\'s', () => {
    expect(repo.stopBookingUpdates({ booked: true, time: '19:30', ref: 'Q1' })).toEqual({
      booking: { booked: true, time: '19:30', party: null, ref: 'Q1', url: '', name: '' }, startTime: '19:30', origin: 'user',
    });
  });
  it('unmarking leaves the time alone', () => {
    expect(repo.stopBookingUpdates({ booked: false, time: '19:30' })).not.toHaveProperty('startTime');
  });
  it('the time slot follows the time', () => {
    expect(repo.slotForTime('09:00')).toBe('morning');
    expect(repo.slotForTime('13:00')).toBe('afternoon');
    expect(repo.slotForTime('19:30')).toBe('evening');
    expect(repo.slotForTime('')).toBe('afternoon');
  });
});

describe('trip snapshots', () => {
  it('keeps only the parts the re-plan needs', () => {
    const trip = TRIP();
    expect(repo.tripSnapshot(trip)).toEqual({ start_date: '2027-03-01', end_date: '2027-03-04', extras: trip.extras, itinerary_days: trip.itinerary_days });
  });
  it('withActivityChanged returns a new trip with one activity patched', () => {
    const trip = TRIP();
    const out = repo.withActivityChanged(trip, 'a1', { start_time: '13:00', booking: { booked: true } });
    expect(out.itinerary_days[0].activities[0]).toMatchObject({ id: 'a1', title: 'Noodle Hall', start_time: '13:00', booking: { booked: true } });
    expect(out.itinerary_days[1]).toBe(trip.itinerary_days[1]);
    expect(trip.itinerary_days[0].activities[0].start_time).toBe('12:00');
  });
  it('withActivityAdded appends to the day', () => {
    const trip = TRIP();
    const out = repo.withActivityAdded(trip, 'd2', { id: 'n1', title: 'Show' });
    expect(out.itinerary_days[1].activities).toEqual([{ id: 'n1', title: 'Show' }]);
    expect(trip.itinerary_days[1].activities).toEqual([]);
  });
});

describe('saveStay', () => {
  const fakeCas = (fresh) => {
    const calls = [];
    const changeExtras = vi.fn(async (tripId, change) => {
      const next = change(fresh);
      calls.push({ tripId, next });
      return { error: next ? null : 'stale' };
    });
    return { changeExtras, calls };
  };

  it('writes through the compare-and-swap on the fresh extras and returns the trip after', async () => {
    const fresh = deepFreeze({ ...EXTRAS(), cover: { url: 'https://example.com/c.jpg' } });
    const { changeExtras, calls } = fakeCas(fresh);
    const trip = TRIP();
    const out = await repo.saveStay(trip, { index: 0, fields: { name: 'Harbour Lodge', bookingRef: 'R1', booked: true } }, { changeExtras });
    expect(out.error).toBeNull();
    expect(calls[0].tripId).toBe('t1');
    expect(calls[0].next.cover).toEqual({ url: 'https://example.com/c.jpg' });
    expect(out.trip.extras.accommodation[0]).toMatchObject({ booked: true, bookingRef: 'R1' });
    expect(out.trip.itinerary_days).toBe(trip.itinerary_days);
    expect(trip.extras.accommodation[0].booked).toBeUndefined();
  });
  it('adds a new stay when asked', async () => {
    const { changeExtras } = fakeCas(EXTRAS());
    const out = await repo.saveStay(TRIP(), { isNew: true, city: 'Portvale', fields: { name: 'Quay Rooms' } }, { changeExtras });
    expect(out.trip.extras.accommodation).toHaveLength(3);
  });
  it('passes on a failed write', async () => {
    const changeExtras = vi.fn(async () => ({ error: 'failed' }));
    expect(await repo.saveStay(TRIP(), { index: 0, fields: { booked: true } }, { changeExtras })).toEqual({ error: 'failed', trip: null });
  });
  it('a stay gone from the fresh extras reports stale', async () => {
    const { changeExtras } = fakeCas({});
    expect((await repo.saveStay(TRIP(), { index: 0, fields: { booked: true } }, { changeExtras })).error).toBe('stale');
  });
});

describe('saveLeg', () => {
  it('writes the leg and returns the trip after', async () => {
    const changeExtras = vi.fn(async (id, change) => ({ error: change(EXTRAS()) ? null : 'stale' }));
    const out = await repo.saveLeg(TRIP(), { kind: 'flight', way: 'inbound', fields: { bookingRef: 'P2', booked: true } }, { changeExtras });
    expect(out.error).toBeNull();
    expect(out.trip.extras.flights.inbound).toMatchObject({ bookingRef: 'P2', booked: true, flightNumber: 'SA 13' });
  });
  it('uses the trip\'s transport mode for older ground legs', async () => {
    let next;
    const changeExtras = vi.fn(async (id, change) => { next = change({ flights: { outbound: { airline: 'Coachline' } } }); return { error: null }; });
    await repo.saveLeg(TRIP(), { kind: 'ground', way: 'outbound', fields: { booked: true } }, { changeExtras });
    expect(next.transport.outbound.mode).toBe('train');
  });
});

describe('saveStopBooking', () => {
  it('updates the activity with the booking, the time and origin user', async () => {
    const updateActivity = vi.fn(async () => ({ error: null, photoReset: false }));
    const trip = TRIP();
    const out = await repo.saveStopBooking(trip, trip.itinerary_days[0].activities[0], { booked: true, time: '13:00', party: 2, ref: 'Q1' }, { updateActivity });
    expect(updateActivity).toHaveBeenCalledWith('a1', { booking: { booked: true, time: '13:00', party: 2, ref: 'Q1', url: '', name: '' }, startTime: '13:00', origin: 'user' });
    expect(out.error).toBeNull();
    expect(out.trip.itinerary_days[0].activities[0]).toMatchObject({ start_time: '13:00', origin: 'user', booking: { booked: true, ref: 'Q1' } });
  });
  it('reports a database without the booking column', async () => {
    const updateActivity = vi.fn(async () => ({ error: null, dropped: ['booking', 'origin'] }));
    const trip = TRIP();
    expect((await repo.saveStopBooking(trip, trip.itinerary_days[0].activities[0], { booked: true }, { updateActivity })).error).toBe('no_column');
  });
  it('passes on a failed write', async () => {
    const updateActivity = vi.fn(async () => ({ error: 'boom' }));
    const trip = TRIP();
    expect(await repo.saveStopBooking(trip, trip.itinerary_days[0].activities[0], { booked: true }, { updateActivity })).toEqual({ error: 'boom', trip: null });
  });
});

describe('addBookedStop', () => {
  it('creates a stop on the chosen day at the booked time, origin user', async () => {
    const addActivity = vi.fn(async (dayId, a) => ({ data: { id: 'n1', day_id: dayId, title: a.title, start_time: a.startTime, booking: a.booking, origin: a.origin }, error: null }));
    const out = await repo.addBookedStop(TRIP(), { dayNumber: 2, category: 'food', fields: { booked: true, name: 'Lamp Bistro', time: '19:30', party: 2 }, place: { address: '5 Lamp Rd', lat: 1, lng: 2, placeId: 'p1' } }, { addActivity });
    expect(addActivity).toHaveBeenCalledWith('d2', expect.objectContaining({
      title: 'Lamp Bistro', venueName: 'Lamp Bistro', venueAddress: '5 Lamp Rd', latitude: 1, longitude: 2, placeId: 'p1',
      startTime: '19:30', timeSlot: 'evening', category: 'food', origin: 'user',
      booking: { booked: true, time: '19:30', party: 2, ref: '', url: '', name: 'Lamp Bistro' },
    }));
    expect(out.error).toBeNull();
    expect(out.trip.itinerary_days[1].activities[0].id).toBe('n1');
  });
  it('refuses a day that is not in the trip, and a booking without a name', async () => {
    const addActivity = vi.fn();
    expect((await repo.addBookedStop(TRIP(), { dayNumber: 9, fields: { name: 'X' } }, { addActivity })).error).toBe('no_day');
    expect((await repo.addBookedStop(TRIP(), { dayNumber: 1, fields: { name: '' } }, { addActivity })).error).toBe('no_name');
    expect(addActivity).not.toHaveBeenCalled();
  });
});

describe('announceBookingSaved', () => {
  it('dispatches trippy:booking-saved with the trip id and both snapshots', () => {
    const target = { dispatchEvent: vi.fn() };
    const before = TRIP();
    const after = { ...before, start_date: '2027-03-02' };
    repo.announceBookingSaved('t1', before, after, target);
    const event = target.dispatchEvent.mock.calls[0][0];
    expect(event.type).toBe('trippy:booking-saved');
    expect(event.detail).toEqual({ tripId: 't1', before: repo.tripSnapshot(before), after: repo.tripSnapshot(after) });
  });
});
