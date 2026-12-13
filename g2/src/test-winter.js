// An invented winter trip for the screen tests and the simulator shots: six days in Nagano, 8 to
// 13 February 2027, in the zone Asia/Tokyo. Day 2 is an ordinary day with a stop of every kind;
// day 4 is longer than the screen, with names that need macron vowels, kana and kanji.
// Nothing here is a real plan.
export const TOKYO = 'Asia/Tokyo';
export const WINTER_ID = '55555555-5555-4555-8555-555555555555';

/** The moment a Tokyo wall clock shows on a day, as epoch ms. */
export const tokyo = (date, time) => Date.parse(`${date}T${time}:00+09:00`);

const stop = (id, sort_order, start_time, time_slot, title, more = {}) => ({ id, sort_order, start_time, time_slot, title, category: 'sightseeing', ...more });
const food = (more = {}) => ({ category: 'food', ...more });
const train = (more = {}) => ({ category: 'transport', ...more });

const DAYS = [
  { id: 'w1', day_number: 1, date: '2027-02-08', title: 'Arrive Nagano', activities: [
    stop('a1', 0, '15:30', 'afternoon', 'Tokyo to Nagano', train({ duration_minutes: 95, booking: { booked: true, ref: 'HK-5521' } })),
    stop('a2', 1, '19:00', 'evening', 'Oyaki dinner', food()),
  ] },
  { id: 'w2', day_number: 2, date: '2027-02-09', title: 'Nagano to Matsumoto', activities: [
    stop('b1', 0, '09:00', 'morning', 'Zenkō-ji morning visit', { venue_address: '491 Motoyoshicho, Nagano', tips: 'Shoes off in the inner hall' }),
    stop('b2', 1, '10:40', 'morning', 'JR Shinano Nagano to Matsumoto', train({ duration_minutes: 50, booking: { booked: true, ref: 'SN-0412' } })),
    stop('b3', 2, '12:30', 'afternoon', 'Soba lunch', food({ venue_name: 'Kobayashi Soba', booking: { booked: true, time: '12:30', party: 2, ref: 'SB-19' } })),
    stop('b4', 3, '14:00', 'afternoon', 'Matsumoto Castle', { duration_minutes: 90, notes: 'The steep stairs take about 40 minutes when it is busy, and bags larger than a day pack stay at the gate' }),
    stop('b5', 4, '16:00', 'afternoon', 'Nakamachi Kura Storehouse Street'),
  ] },
  { id: 'w3', day_number: 3, date: '2027-02-10', title: 'Kamikōchi gateway and Azumino', activities: [
    stop('c1', 0, '10:00', 'morning', 'Daio Wasabi Farm'),
    stop('c2', 1, '13:00', 'afternoon', 'Azumino Chihiro Art Museum'),
  ] },
  { id: 'w4', day_number: 4, date: '2027-02-11', title: 'Snow monkeys and Shibu Onsen', activities: [
    stop('d1', 0, '08:10', 'morning', 'Matsumoto to Nagano', train({ duration_minutes: 50 })),
    stop('d2', 1, '09:30', 'morning', 'Nagano to Yudanaka', train({ duration_minutes: 45 })),
    stop('d3', 2, '11:00', 'morning', 'Jigokudani Snow Monkey Park Visitor Centre and the long forest path to the pools'),
    stop('d4', 3, '13:30', 'afternoon', 'Oyaki lunch おやき 長野の郷土料理', food()),
    stop('d5', 4, '14:30', 'afternoon', 'Yudanaka 湯田中温泉 footbath'),
    stop('d6', 5, '15:00', 'afternoon', 'Shibu Onsen bath walk 渋温泉 九湯めぐり'),
    stop('d7', 6, '16:15', 'afternoon', 'Ōyu, the ninth bath'),
    stop('d8', 7, '17:00', 'afternoon', 'Tamamura Honten sake brewery'),
    stop('d9', 8, '18:30', 'evening', 'Kaiseki dinner', food({ booking: { booked: true, time: '18:30', party: 2 } })),
    stop('d10', 9, '20:30', 'evening', 'Night walk in yukata'),
    stop('d11', 10, '21:30', 'evening', 'Late bath'),
  ] },
  { id: 'w5', day_number: 5, date: '2027-02-12', title: 'Nozawa Onsen', activities: [stop('e1', 0, '10:00', 'morning', 'Nozawa Onsen village')] },
  { id: 'w6', day_number: 6, date: '2027-02-13', title: 'Back to Tokyo', activities: [stop('f1', 0, '11:00', 'morning', 'Nagano to Tokyo', train({ duration_minutes: 95 }))] },
];

export function winterTrip(over = {}) {
  return {
    id: WINTER_ID, title: 'Shinshū winter', status: 'ready', start_date: '2027-02-08', end_date: '2027-02-13', timezone: TOKYO,
    wizard_state: { destination: { name: 'Nagano', country: 'Japan', timezone: TOKYO } },
    extras: {
      accommodation: [
        { name: 'Nagano Station Inn', checkIn: '2027-02-08', checkOut: '2027-02-09', booked: true },
        { name: 'Matsumoto Castle View Hotel', address: '2-1 Ote, Matsumoto', checkIn: '2027-02-09', checkOut: '2027-02-11', booked: true, bookingRef: 'MCV-7781' },
        { name: 'Ryokan Yukimidō', checkIn: '2027-02-11', checkOut: '2027-02-13', booked: true },
      ],
      luggage: [{ from: 'Nagano Station Inn', to: 'Matsumoto Castle View Hotel', carrier: 'Yamato', sendOn: '2027-02-09', sendBy: '08:30', arrives: '2027-02-10' }],
    },
    itinerary_days: DAYS,
    ...over,
  };
}

/** The feed the model takes, with the winter trip as its one trip. */
export const winterFeed = (over = {}) => ({ linked: true, refs: false, trip: winterTrip(over) });

/** Four invented trips as tripRows (js/lib/hud-trips.js) returns them. */
export const WINTER_TRIPS = Object.freeze([
  { id: WINTER_ID, title: 'Shinshū winter', start: '8 Feb', state: 'Day 2 of 6', phase: 'live', shown: true, stored: true, openable: true },
  { id: '66666666-6666-4666-8666-666666666666', title: 'Kyūshū spring', start: '3 Apr', state: 'In 53 days', phase: 'upcoming', shown: false, stored: true, openable: true },
  { id: '77777777-7777-4777-8777-777777777777', title: 'Taipei long weekend', start: '21 May', state: 'In 101 days', phase: 'upcoming', shown: false, stored: false, openable: true },
  { id: '88888888-8888-4888-8888-888888888888', title: 'Busan new year', start: '30 Dec', state: 'Ended 3 Jan', phase: 'past', shown: false, stored: false, openable: true },
]);
