// An invented trip in the shape of the glasses feed, for the hud tests. Nothing here is a real plan.
// Five days in Kyushu, 10 to 14 March 2027, in the zone Asia/Tokyo. Day 2 holds a stop of every kind.

export const TOKYO = 'Asia/Tokyo';
export const SINGAPORE = 'Asia/Singapore';

/** The moment a Tokyo wall clock shows on a day, as epoch ms (Tokyo is nine hours ahead all year). */
export function tokyo(date, time) {
  return Date.parse(`${date}T${time}:00+09:00`);
}

const stop = (id, sort_order, start_time, time_slot, title, more = {}) => ({ id, sort_order, start_time, time_slot, title, category: 'sightseeing', ...more });

export function sampleTrip(over = {}) {
  return {
    id: 'trip-1',
    title: 'Kyushu in spring',
    status: 'ready',
    start_date: '2027-03-10',
    end_date: '2027-03-14',
    timezone: TOKYO,
    wizard_state: { destination: { name: 'Fukuoka', country: 'Japan', timezone: TOKYO } },
    extras: {
      accommodation: [
        { name: 'Hakata Riverside Inn', address: '1-2-3 Nakasu, Fukuoka', checkIn: '2027-03-10', checkOut: '2027-03-11', booked: true, bookingRef: 'INN-100' },
        { name: 'Kumamoto Castle Hotel', area: 'Chuo', city: 'Kumamoto', checkIn: '2027-03-11', checkOut: '2027-03-14', bookingRef: 'KCH-200' },
        { name: 'Somewhere later', checkIn: '2027-03-14', checkOut: '2027-03-15' },
      ],
      luggage: [
        { from: 'Hakata Riverside Inn', to: 'Kumamoto Castle Hotel', carrier: 'Yamato', sendOn: '2027-03-11', sendBy: '08:00', arrives: '2027-03-12', cost: '2,400 yen', ref: 'LUG-300', note: 'Front desk' },
      ],
      bookingChecklist: [
        { group: 'Must book', items: [
          { label: 'Aso crater shuttle', by: '2027-03-10', day: 3, note: 'Seats are few' },
          { label: 'Kumamon square show', by: '2027-03-11', day: 4 },
          { label: 'Ticked already', by: '2027-03-10', day: 3 },
        ] },
      ],
      prep: { ticks: { checklist: { 'ticked-already': true } } },
    },
    itinerary_days: [
      { id: 'd1', day_number: 1, date: '2027-03-10', title: 'Arrive in Fukuoka', activities: [
        stop('a1', 0, '15:00', 'afternoon', 'Ohori Park'),
        stop('a2', 1, '19:00', 'evening', 'Yatai stalls'),
      ] },
      { id: 'd2', day_number: 2, date: '2027-03-11', title: 'South to Kumamoto', activities: [
        stop('b1', 0, '09:00', 'morning', 'Kushida Shrine', { venue_name: 'Kushida shrine' }),
        stop('b2', 1, '10:30', 'morning', 'JR Limited Express Hakata to Kumamoto', { category: 'transport', duration_minutes: 95, cost_amount: 4200, cost_currency: 'JPY', cost_note: 'Reserved seat' }),
        stop('b3', 2, '12:30', 'afternoon', 'Ramen lunch', {
          category: 'food', venue_name: 'Menya Kokoro', venue_address: '4-5 Shimotori, Kumamoto', duration_minutes: 90, getting_there: 'Tram to Torichosuji',
          tips: 'Cash only', notes: 'Ask for the counter', booking: { booked: true, time: '12:30', party: 2, ref: 'RM-77' },
        }),
        stop('b4', 3, '', 'afternoon', 'Suizenji Garden'),
        stop('b5', 4, '19:00', 'evening', 'Dinner at the hotel'),
      ] },
      { id: 'd3', day_number: 3, date: '2027-03-12', title: 'Mount Aso', activities: [] },
    ],
    ...over,
  };
}

export function sampleFeed(over = {}, tripOver = {}) {
  return { v: 1, linked: true, generatedAt: '2027-03-01T00:00:00.000Z', refs: false, trip: sampleTrip(tripOver), ...over };
}

// Four invented list entries of feed version 2, as the clock of the sample trip's second day sees
// them: one live, two upcoming, one ended. The live one is the sample trip under a uuid.
export const LIVE_ID = '11111111-1111-4111-8111-111111111111';
export const SEOUL_ID = '22222222-2222-4222-8222-222222222222';
export const LISBON_ID = '33333333-3333-4333-8333-333333333333';
export const TAIPEI_ID = '44444444-4444-4444-8444-444444444444';

export function sampleTripList() {
  return [
    { id: LIVE_ID, title: 'Kyushu in spring', start_date: '2027-03-10', end_date: '2027-03-14', timezone: TOKYO },
    { id: SEOUL_ID, title: 'Seoul long weekend', start_date: '2027-03-20', end_date: '2027-03-23', timezone: 'Asia/Seoul' },
    { id: LISBON_ID, title: 'Lisbon in May', start_date: '2027-05-03', end_date: '2027-05-09', timezone: 'Europe/Lisbon' },
    { id: TAIPEI_ID, title: 'Taipei food run', start_date: '2027-02-27', end_date: '2027-03-03', timezone: 'Asia/Taipei' },
  ];
}

/** A version 2 body: the list, the automatic id, and the sample trip as the one full trip. */
export function sampleFeed2(over = {}, tripOver = {}) {
  return {
    v: 2, linked: true, generatedAt: '2027-03-01T00:00:00.000Z', refs: false, auto: LIVE_ID, pick: 'auto',
    trips: sampleTripList(), trip: sampleTrip({ id: LIVE_ID, ...tripOver }), ...over,
  };
}

// The sample trip with what the glasses feed of version 2 adds, all invented: a typical weather on
// days 1 and 2 (day 3 has none), a place on three stops of day 2 (the train, b2, has none, and b5
// holds the 0,0 that stands for "unset") and on the second stay.
export const PLACES = Object.freeze({
  b1: { latitude: 33.5930, longitude: 130.4107 },
  b3: { latitude: 32.8031, longitude: 130.7079 },
  b4: { latitude: 32.7906, longitude: 130.7335 },
  b5: { latitude: 0, longitude: 0 },
  stay: { lat: 32.80612, lng: 130.70583 },
});
const WEATHER = Object.freeze({ d1: { lowC: 6, highC: 14, condition: 'partly cloudy' }, d2: { lowC: -1, highC: 9, condition: 'snow' } });

export function placedTrip(over = {}) {
  const base = sampleTrip();
  return {
    ...base,
    extras: { ...base.extras, accommodation: base.extras.accommodation.map((stay, n) => (n === 1 ? { ...stay, ...PLACES.stay } : stay)) },
    itinerary_days: base.itinerary_days.map((day) => ({
      ...day, ...(WEATHER[day.id] ? { weather: WEATHER[day.id] } : {}),
      activities: day.activities.map((entry) => ({ ...entry, ...(PLACES[entry.id] ?? {}) })),
    })),
    ...over,
  };
}

/** The placed trip as a feed; `over` and `tripOver` as sampleFeed takes them. */
export const placedFeed = (over = {}, tripOver = {}) => ({ v: 2, linked: true, generatedAt: '2027-03-01T00:00:00.000Z', refs: false, trip: placedTrip(tripOver), ...over });
