// Shared by trip-calendar.test.mjs and trip-calendar-ics.test.mjs: one invented trip that carries
// every fact the calendar reads, and a small strict iCalendar reader. Invented data only.

export const TRIP_ID = '11111111-2222-4333-8444-555555555555';

const activity = (id, fields) => ({
  id, title: '', start_time: null, time_slot: 'morning', sort_order: 0, category: 'sightseeing', duration_minutes: null,
  venue_name: null, venue_address: null, latitude: null, longitude: null, tips: null, getting_there: null, notes: null, booking: {}, ...fields,
});

/** A full trip row as Supabase returns it. `over` replaces top-level columns. */
export function sampleTrip(over = {}) {
  return {
    id: TRIP_ID, title: 'Winter in Northtown', status: 'generated', start_date: '2027-01-13', end_date: '2027-01-15',
    timezone: 'Asia/Tokyo', updated_at: '2026-12-01T08:30:00Z', wizard_state: { destination: { name: 'Northtown', timezone: 'Asia/Tokyo' } },
    extras: {
      flights: {
        outbound: { flightNumber: 'ZZ 101', route: 'AAA to BBB', depart: '2027-01-13T06:10, AAA T1', arrive: '2027-01-13T14:05, BBB', bookingRef: 'FLYREF77', seats: '31A, 31B', baggage: '2 x 23 kg', booked: true },
        inbound: { airline: 'Zed Air', from: 'Northtown', to: 'Hometown', depart: '15 Jan 21:40, BBB', arrive: '04:15, AAA' },
      },
      transport: {
        outbound: { mode: 'train', from: 'Northtown', to: 'Lakeside', depart: '2027-01-14T08:00', arrive: '2027-01-14T09:30', bookingRef: 'RAILREF55', seats: 'Car 3, 4A' },
        inbound: { mode: 'bus', route: 'Lakeside to Northtown', depart: 'morning' },
      },
      accommodation: [
        { name: 'Hotel Snowline', address: '1 Ice Road, Northtown', checkIn: '2027-01-13', checkOut: '2027-01-15', bookingRef: 'STAYREF42' },
        { name: 'Lakeside Inn', area: 'Old Quay', city: 'Lakeside', checkIn: '2027-01-14', checkOut: 'soon' },
      ],
      luggage: [
        { from: 'Hotel Snowline', to: 'Lakeside Inn', carrier: 'Parcel Cat', sendOn: '2027-01-13', sendBy: '17:00', arrives: '2027-01-14', ref: 'BAGREF99', note: 'Front desk takes it' },
        { from: 'Lakeside Inn', to: 'Airport counter', sendOn: '2027-01-14', sendBy: 'before lunch', arrives: 'next day' },
        { from: 'Nowhere', to: 'Anywhere', sendOn: 'someday' },
      ],
      bookingChecklist: [
        { group: 'Food', items: [
          { label: 'Crab dinner', by: '2026-12-20', note: 'Opens 30 days ahead' },
          { label: 'Soup curry', by: '2026-12-22' },
          { label: 'Ramen alley' },
          { label: 'Old style tick', by: '2026-12-23' },
        ] },
      ],
      // 'ck-...' is filled in by the test that needs a ticked item; the legacy key ticks "Old style tick".
      prep: { ticks: { quick: {}, checklist: { 'old-style-tick': true }, entryDone: {} } },
    },
    itinerary_days: [
      { id: 'day-b', day_number: 2, date: '2027-01-14', title: 'Lakeside', activities: [
        activity('act-5', { title: 'Lake walk', time_slot: 'morning', sort_order: 0 }),
        activity('act-6', { title: 'Hot spring', time_slot: 'evening', sort_order: 1 }),
      ] },
      { id: 'day-a', day_number: 1, date: '2027-01-13', title: 'Arrival \u2013 old town', activities: [
        activity('act-2', { title: 'Crab dinner', start_time: '19:30', sort_order: 3, category: 'food', duration_minutes: 90,
          venue_name: 'Kani House', venue_address: 'Kani House, 2 Harbour Street', latitude: 43.0621, longitude: 141.3544,
          tips: 'Ask for the counter; cash only', getting_there: 'Tram 3, stop 5', notes: 'Bring the voucher\nand a coat',
          booking: { booked: true, time: '19:30', party: 2, ref: 'TABLEREF11', name: 'Kani House' } }),
        activity('act-1', { title: 'Airport train', start_time: '15:00-15:40', sort_order: 1, category: 'transport', duration_minutes: 40, venue_name: 'Airport train', venue_address: 'Platform 1' }),
        activity('act-3', { title: 'Evening stroll', start_time: '7:30 pm', sort_order: 2, duration_minutes: 2000 }),
        activity('act-4', { title: 'Free time', start_time: 'after lunch', time_slot: 'afternoon', sort_order: 0 }),
      ] },
      { id: 'day-c', day_number: 3, date: null, title: 'No date yet', activities: [activity('act-7', { title: 'Lost stop', start_time: '10:00' })] },
    ],
    ...over,
  };
}

/** Every reference string in sampleTrip, for the "refs off" proof. */
export const REFS = ['FLYREF77', 'RAILREF55', 'STAYREF42', 'BAGREF99', 'TABLEREF11'];

/** The glyphs no output may hold: dashes, middle dot, every bullet shape of js/views/copy-rules.test.js, arrows, ellipsis. */
export const BANNED = /[\u2012-\u2015\u00b7\u2022\u2023\u2026\u2027\u2043\u2190-\u21ff\u2219\u25cf\u25e6\u2794]/;

export const octets = (line) => Buffer.byteLength(line, 'utf8');

/** Physical lines of an iCalendar text; throws unless every line ends in CRLF. */
export function physicalLines(ics) {
  if (!ics.endsWith('\r\n')) throw new Error('no final CRLF');
  const lines = ics.slice(0, -2).split('\r\n');
  for (const line of lines) if (/[\r\n]/.test(line)) throw new Error('bare CR or LF');
  return lines;
}

/** Content lines after unfolding. */
export function unfold(ics) {
  return physicalLines(ics).reduce((out, line) => (line.startsWith(' ') ? [...out.slice(0, -1), out[out.length - 1] + line.slice(1)] : [...out, line]), []);
}

/** The TEXT value back from its escaped form. */
export const unescapeText = (value) => value.replace(/\\([\\;,nN])/g, (all, c) => (c === 'n' || c === 'N' ? '\n' : c));

const NEEDS = { VCALENDAR: ['VERSION', 'PRODID'], VEVENT: ['UID', 'DTSTAMP', 'DTSTART'], VALARM: ['ACTION', 'TRIGGER'] };
// RFC 5545 asks a DESCRIPTION of an alarm that shows text, not of the silent one (ACTION:NONE).
const needsOf = (node) => [...(NEEDS[node.name] || []), ...(node.name === 'VALARM' && node.props.ACTION === 'DISPLAY' ? ['DESCRIPTION'] : [])];

/**
 * A strict read of a feed: line length, line shape, BEGIN and END nesting, required properties.
 * @returns {Array<{ name: string, props: Record<string, string>, params: Record<string, string>, children: object[] }>} the top-level components
 */
export function parseIcs(ics) {
  for (const line of physicalLines(ics)) if (octets(line) > 75) throw new Error(`line over 75 octets: ${line}`);
  const root = { name: 'ROOT', props: {}, params: {}, children: [] };
  const stack = [root];
  for (const line of unfold(ics)) {
    const m = /^([A-Z][A-Z0-9-]*)((?:;[A-Z0-9-]+=[^;:]+)*):(.*)$/s.exec(line);
    if (!m) throw new Error(`not a content line: ${line}`);
    const [, name, params, value] = m;
    const top = stack[stack.length - 1];
    if (name === 'BEGIN') {
      const node = { name: value, props: {}, params: {}, children: [] };
      top.children.push(node);
      stack.push(node);
    } else if (name === 'END') {
      if (top.name !== value) throw new Error(`END:${value} closes ${top.name}`);
      for (const need of needsOf(top)) if (!(need in top.props)) throw new Error(`${value} without ${need}`);
      stack.pop();
    } else {
      if (top === root) throw new Error(`property outside a component: ${line}`);
      if (name in top.props) throw new Error(`${name} twice in ${top.name}`);
      top.props[name] = value;
      top.params[name] = params;
    }
  }
  if (stack.length !== 1) throw new Error('unclosed component');
  if (root.children.length !== 1 || root.children[0].name !== 'VCALENDAR') throw new Error('not one VCALENDAR');
  return root.children;
}
