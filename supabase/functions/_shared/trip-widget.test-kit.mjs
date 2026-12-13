// Shared by the trip-widget tests: one invented fourteen-day trip that carries every fact the
// Dashboard card reads, and the things it must never show. Invented data only.
import { zonedInstant } from './trip-calendar.mjs';
import { checklistKey } from './trip-calendar-text.mjs';

export const TOKYO = 'Asia/Tokyo';
export const SINGAPORE = 'Asia/Singapore';
export const WIDGET_TRIP_ID = 'aaaaaaaa-2222-4333-8444-555555555555';
export const MUST = 'Must book ahead';

/** The instant a wall clock shows in a zone (Tokyo unless another is named). */
export const at = (date, time, zone = TOKYO) => zonedInstant(date, time, zone);

export const bytes = (text) => Buffer.byteLength(String(text), 'utf8');

const stop = (id, sort_order, start_time, time_slot, title, more = {}) => ({ id, sort_order, start_time, time_slot, title, category: 'sightseeing', ...more });
const stay = (name, checkIn, checkOut, more = {}) => ({ name, checkIn, checkOut, address: `${name} street 9, Lakeside`, ...more });

/** The ten counted items: three ticked, two with a date still ahead on 13 Dec, two overdue, three with none. */
export const MUST_ITEMS = [
  { label: 'Snow festival grandstand', by: '2026-12-01', note: 'Opens 60 days ahead' },
  { label: 'Ice fishing morning', by: '2026-12-05' },
  { label: 'Harbour Glass Museum timed entry tickets', by: '2026-12-15', day: 3, note: 'Sells out, code MUSEUMNOTE' },
  { label: 'Lakeside Onsen Hotel dinner course', by: '2026-12-22' },
  { label: 'Ropeway morning slot' },
  { label: 'Whisky distillery tour' },
  { label: 'Sushi counter lunch' },
  { label: 'Airport lounge passes', by: '2026-12-10' },
  { label: 'Ski rental fitting', by: '2026-12-18' },
  { label: 'Night view cable car' },
];
const TICKED = ['Airport lounge passes', 'Ski rental fitting', 'Night view cable car'];

/** The ticks of the kit: the three items above, under the key the app writes. */
export const ticksOf = (labels = TICKED) => Object.fromEntries(MUST_ITEMS.filter((item) => labels.includes(item.label)).map((item) => [checklistKey(MUST, item), true]));

/** A full trips row as the function reads it. `over` replaces top-level columns. */
export function widgetTrip(over = {}) {
  return {
    id: WIDGET_TRIP_ID, title: 'Northern Lakes Winter', status: 'generated', start_date: '2027-01-13', end_date: '2027-01-26',
    timezone: TOKYO, updated_at: '2026-12-01T08:30:00Z', wizard_state: { destination: { name: 'Lakeside', timezone: TOKYO } },
    extras: {
      flights: {
        outbound: { flightNumber: 'ZZ 101', route: 'AAA to BBB', bookingRef: 'FLYREF77', booked: true },
        inbound: { flightNumber: 'ZZ 102', route: 'BBB to AAA' },
      },
      accommodation: [
        stay('Hotel Snowline', '2027-01-13', '2027-01-15', { bookingRef: 'STAYREF42' }),
        stay('Canal Side Inn', '2027-01-15', '2027-01-18'),
        stay('Lakeside Onsen Hotel', '2027-01-18', '2027-01-22'),
        stay('Mountain Lodge', '2027-01-22', '2027-01-24'),
        stay('Harbour View Rooms', '2027-01-24', '2027-01-25'),
        stay('Airport Gate Hotel', '2027-01-25', '2027-01-26'),
      ],
      luggage: [{ from: 'Hotel Snowline', to: 'Canal Side Inn', sendOn: '2027-01-14', ref: 'BAGREF99', note: 'Front desk LUGGAGENOTE' }],
      bookingChecklist: [
        { group: MUST, items: MUST_ITEMS },
        { group: 'Good to book', items: [{ label: 'Bakery queue ticket', by: '2026-12-14' }, { label: 'Museum cafe table' }] },
      ],
      prep: { ticks: { quick: {}, checklist: ticksOf(), entryDone: {} } },
    },
    itinerary_days: [
      { id: 'd9', day_number: 9, date: '2027-01-21', title: 'Market day', activities: [
        stop('s91', 1, '11:00', 'morning', 'Canal boat'),
        stop('s90', 0, '09:00', 'morning', 'Morning market breakfast walk'),
      ] },
      { id: 'd8', day_number: 8, date: '2027-01-20', title: 'Old town', activities: [
        stop('s84', 4, '19:00', 'evening', 'Crab dinner at the harbour market', {
          category: 'food', venue_name: 'Kani House VENUENAME', venue_address: '2 Harbour Street ADDRESSLINE', notes: 'Bring the voucher STOPNOTE',
          tips: 'Cash only TIPTEXT', getting_there: 'Tram 3 WAYTEXT', cost_amount: 12000, cost_currency: 'JPY', latitude: 43.0621, longitude: 141.3544,
          booking: { booked: true, time: '19:00', party: 2, ref: 'TABLEREF11', name: 'Kani House' },
        }),
        stop('s80', 0, '09:00', 'morning', 'Morning soak'),
        stop('s82', 2, '14:30', 'afternoon', 'Old Brewery Museum and beer garden'),
        stop('s81', 1, '11:00', 'morning', 'Snow sculpture park'),
        stop('s83', 3, '16:15', 'afternoon', 'Clock tower and old town walk'),
      ] },
      { id: 'd1', day_number: 1, date: '2027-01-13', title: 'Arrival', activities: [
        stop('s10', 0, '15:00', 'afternoon', 'Airport train'),
        stop('s11', 1, '19:30', 'evening', 'Welcome dinner'),
      ] },
      { id: 'd14', day_number: 14, date: '2027-01-26', title: 'Home', activities: [stop('s140', 0, '10:00', 'morning', 'Souvenir street')] },
    ],
    ...over,
  };
}

/** The kit trip with other extras: `change` gets a copy of the extras and returns the new ones. */
export const withExtras = (change, over = {}) => {
  const base = widgetTrip();
  return { ...base, extras: change(base.extras), ...over };
};

/** Every string of the kit that the card must never show: references, addresses, notes, venues, costs. */
export const PRIVATE = ['FLYREF77', 'STAYREF42', 'BAGREF99', 'TABLEREF11', 'ADDRESSLINE', 'street 9', 'STOPNOTE', 'TIPTEXT', 'WAYTEXT', 'VENUENAME',
  'MUSEUMNOTE', 'LUGGAGENOTE', 'Opens 60 days', '12000', 'JPY', '43.06', '141.35', 'ZZ 101'];

/** The glyphs no output may hold (the list of trip-calendar.test-kit.mjs), and a literal three dots. */
export const BANNED = /[\u2012-\u2015\u00b7\u2022\u2023\u2026\u2027\u2043\u2190-\u21ff\u2219\u25cf\u25e6\u2794]|\.\.\./;

/** The six pictures of an answer, in the order they are written. */
export const PICTURE_KEYS = ['logo', 'i1', 'i2', 'i3', 'e1', 'e2'];

/** An answer without its pictures: the words alone, for the tests that read them. */
export const wordsOf = ({ logo, i1, i2, i3, e1, e2, ...words }) => words;

/** The width and the height a base64 PNG says it has. */
export const sizeOf = (picture) => { const png = Buffer.from(picture, 'base64'); return [png.readUInt32BE(16), png.readUInt32BE(20)]; };
