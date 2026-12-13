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
          venue_name: 'Menya Kokoro', venue_address: '4-5 Shimotori, Kumamoto', duration_minutes: 90, getting_there: 'Tram to Torichosuji',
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
