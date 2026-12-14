import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dayRows, dateLine, shortDate, rideWords, trainStateWords, nightsWords, clean, HUD_WORDS } from './hud-rows.js';
import { trainLegs } from './trains.js';
import { BANNED_GLYPH } from './plain-text.js';
import { sampleTrip } from './hud-test-kit.js';

const DAY = '2027-03-11';
const rowsOf = (over = {}, given = {}) => {
  const trip = sampleTrip(over);
  return dayRows({ trip, day: trip.itinerary_days.find((day) => day?.date === DAY) ?? null, date: DAY, deviceToday: DAY, nowMinutes: 720, refs: false, ...given });
};
const find = (rows, key) => rows.find((row) => row.key === key);
const labels = (row) => row.detail.map((entry) => entry.label);
const valueOf = (row, label) => row.detail.find((entry) => entry.label === label)?.value;

describe('a stop', () => {
  it('drops the row of every missing fact, and a venue that repeats the title', () => {
    const row = find(rowsOf(), 'stop:b1');
    expect(row).toMatchObject({ kind: 'stop', time: '09:00', minutes: 540, title: 'Kushida Shrine', facts: [], passed: true });
    expect(row.detail).toEqual([{ key: 'time', label: 'Time', value: '09:00' }]);
    expect(find(rowsOf(), 'stop:b4')).toMatchObject({ time: '', minutes: null, detail: [] });
  });

  it('lists its facts in order when they are all there', () => {
    const row = find(rowsOf(), 'stop:b3');
    expect(row.detail).toEqual([
      { key: 'time', label: 'Time', value: '12:30, About 1h 30m' },
      { key: 'booking', label: 'Booking', value: 'Booked 12:30 for 2' },
      { key: 'venue', label: 'Venue', value: 'Menya Kokoro' },
      { key: 'address', label: 'Address', value: '4-5 Shimotori, Kumamoto' },
      { key: 'gettingThere', label: 'Getting there', value: 'Tram to Torichosuji' },
      { key: 'tips', label: 'Tips', value: 'Cash only' },
      { key: 'notes', label: 'Notes', value: 'Ask for the counter' },
    ]);
    expect(row.detail.every((entry) => entry.value)).toBe(true);
  });

  it('shows a booked stop without its reference unless the feed carries references', () => {
    const off = find(rowsOf(), 'stop:b3');
    expect(off.facts).toEqual(['Booked 12:30 for 2']);
    expect(labels(off)).not.toContain('Reference');
    expect(JSON.stringify(rowsOf())).not.toMatch(/RM-77|INN-100|KCH-200|LUG-300/);
    const on = find(rowsOf({}, { refs: true }), 'stop:b3');
    expect(on.facts).toEqual(['Booked 12:30 for 2']);
    expect(valueOf(on, 'Reference')).toBe('RM-77');
    expect(labels(on).slice(0, 3)).toEqual(['Time', 'Booking', 'Reference']);
  });

  it('words a booking from what it holds and never from what it lacks', () => {
    const booked = (booking) => find(rowsOf({ itinerary_days: [{ date: DAY, day_number: 2, activities: [{ id: 'z', title: 'Tea', booking }] }] }, { refs: true }), 'stop:z');
    expect(booked({ booked: true }).facts).toEqual(['Booked']);
    expect(booked({ booked: true, time: 'evening', party: 0 }).facts).toEqual(['Booked']);
    expect(booked({ booked: true, time: '7:15 pm', party: 4 }).facts).toEqual(['Booked 19:15 for 4']);
    expect(booked({ booked: false, ref: 'X1', time: '10:00' })).toMatchObject({ facts: [], detail: [] });
    expect(booked(null).facts).toEqual([]);
  });

  it('applies the copy rule to stored text and collapses its white space', () => {
    const row = find(rowsOf({ itinerary_days: [{ date: DAY, day_number: 2, activities: [{ id: 'z', title: 'Onsen \u2013 Annex', tips: 'Open 9\u201317\n\u2022 towels  included', start_time: '09:00-10:00', duration_minutes: 3 }] }] }), 'stop:z');
    expect(row.title).toBe('Onsen, Annex');
    expect(row.time).toBe('09:00');
    expect(valueOf(row, 'Time')).toBe('09:00');
    expect(valueOf(row, 'Tips')).toBe('Open 9 to 17 towels included');
    expect(BANNED_GLYPH.test(JSON.stringify(row))).toBe(false);
  });
});

describe('a train ride', () => {
  const trip = sampleTrip();
  const leg = trainLegs(trip, { today: DAY }).find((entry) => entry.id === 'b2');
  const row = find(rowsOf(), 'train:b2');

  it('is the stop the Trains tab reads as a ride', () => {
    expect(leg).toBeTruthy();
    expect(row).toMatchObject({ kind: 'train', time: '10:30', minutes: 630, title: 'Hakata to Kumamoto', passed: true });
    expect(find(rowsOf(), 'stop:b2')).toBeUndefined();
  });

  it('carries the operator, the ride time and the state, in the words of the tab', () => {
    expect(row.facts).toEqual([leg.operator?.name, 'About 1h 35m', trainStateWords(leg)].filter(Boolean));
    expect(valueOf(row, 'Time')).toBe('10:30');
    expect(valueOf(row, 'Ride')).toBe('About 1h 35m');
    expect(valueOf(row, 'State')).toBe(trainStateWords(leg));
    expect(valueOf(row, 'Fare')).toBe('4200 JPY, Reserved seat');
    expect(valueOf(row, 'Operator')).toBe(leg.operator ? leg.operator.name : undefined);
    expect(labels(row)).not.toContain('Via');
    expect(labels(row)).not.toContain('Reference');
  });

  it('shows a booked ride with its reference only when references are on', () => {
    const days = trip.itinerary_days.map((day) => ({ ...day, activities: day.activities.map((stop) => (stop.id === 'b2' ? { ...stop, booking: { booked: true, ref: 'JR-555' } } : stop)) }));
    const off = find(rowsOf({ itinerary_days: days }), 'train:b2');
    expect(off.facts).toContain('Booked');
    expect(labels(off)).not.toContain('Reference');
    expect(valueOf(find(rowsOf({ itinerary_days: days }, { refs: true }), 'train:b2'), 'Reference')).toBe('JR-555');
  });

  it('words every state', () => {
    expect(trainStateWords({ state: 'booked' })).toBe('Booked');
    expect(trainStateWords({ state: 'walkup' })).toBe('No booking needed');
    expect(trainStateWords({ state: 'past' })).toBe('Travelled');
    expect(trainStateWords({ state: 'open', opens: '2027-02-11' })).toBe('Open to book');
    expect(trainStateWords({ state: 'open', opens: null })).toBe('To book');
    expect(trainStateWords({ state: 'soon', daysToOpen: 1 })).toBe('Opens tomorrow');
    expect(trainStateWords({ state: 'soon', daysToOpen: 12 })).toBe('Opens in 12 days');
  });

  it('words a ride time, and nothing for none', () => {
    expect(rideWords(95)).toBe('About 1h 35m');
    expect(rideWords(120)).toBe('About 2h');
    expect(rideWords(40)).toBe('About 40 min');
    for (const none of [0, -5, null, undefined, 'x']) expect(rideWords(none)).toBe('');
  });
});

describe('stays and luggage', () => {
  it('puts a luggage deadline and a check-in in the rail of their day', () => {
    const rows = rowsOf();
    expect(rows.map((row) => row.kind)).toEqual(['bookby', 'checkout', 'luggage', 'stop', 'train', 'stop', 'stop', 'stop', 'checkin']);
    const send = find(rows, 'send:0');
    expect(send).toMatchObject({ time: '08:00', minutes: 480, title: 'Luggage', facts: ['Send by 08:00', 'Hakata Riverside Inn to Kumamoto Castle Hotel'], passed: true });
    expect(send.detail).toEqual([
      { key: 'sendBy', label: 'Send by', value: 'Thu 11 Mar, 08:00' }, { key: 'from', label: 'From', value: 'Hakata Riverside Inn' }, { key: 'to', label: 'To', value: 'Kumamoto Castle Hotel' },
      { key: 'arrives', label: 'Arrives', value: 'Fri 12 Mar' }, { key: 'carrier', label: 'Carrier', value: 'Yamato' }, { key: 'cost', label: 'Cost', value: '2,400 yen' }, { key: 'notes', label: 'Notes', value: 'Front desk' },
    ]);
    const checkIn = find(rows, 'checkin:1');
    expect(checkIn).toMatchObject({ kind: 'checkin', time: '', minutes: null, title: 'Check in', facts: ['Kumamoto Castle Hotel'], passed: false });
    expect(checkIn.detail).toEqual([
      { key: 'name', label: 'Name', value: 'Kumamoto Castle Hotel' }, { key: 'address', label: 'Address', value: 'Chuo, Kumamoto' }, { key: 'nights', label: 'Nights', value: '3' }, { key: 'booking', label: 'Booking', value: 'Booked' },
    ]);
    expect(find(rows, 'checkout:0').detail.map((entry) => entry.value)).toEqual(['Hakata Riverside Inn', '1-2-3 Nakasu, Fukuoka', '1', 'Booked']);
  });

  it('adds the references of a stay and of a hop only when references are on', () => {
    const rows = rowsOf({}, { refs: true });
    expect(valueOf(find(rows, 'checkin:1'), 'Reference')).toBe('KCH-200');
    expect(valueOf(find(rows, 'send:0'), 'Reference')).toBe('LUG-300');
    expect(labels(find(rows, 'send:0')).slice(-2)).toEqual(['Reference', 'Notes']);
  });

  it('shows the arrival on its own day, untimed and first', () => {
    const trip = sampleTrip();
    const rows = dayRows({ trip, day: trip.itinerary_days[2], date: '2027-03-12', deviceToday: '2027-03-12', nowMinutes: 600, refs: false });
    expect(rows.map((row) => row.key)).toEqual(['arrive:0']);
    expect(rows[0]).toMatchObject({ kind: 'luggage', title: 'Luggage arrives', facts: ['Kumamoto Castle Hotel'], time: '', passed: false });
  });

  it('keeps a deadline that is no clock time as words, and says Send without one', () => {
    const hop = (sendBy) => find(rowsOf({ extras: { luggage: [{ sendOn: DAY, sendBy, to: 'Next hotel' }] } }), 'send:0');
    expect(hop('noon')).toMatchObject({ time: '', minutes: null, facts: ['Send by noon', 'Next hotel'] });
    expect(hop('')).toMatchObject({ time: '', facts: ['Send', 'Next hotel'] });
    // Without a deadline the date is the day to send on, under the word the Luggage tab uses.
    expect(hop('').detail).toEqual([{ key: 'send', label: 'Send', value: 'Thu 11 Mar' }, { key: 'to', label: 'To', value: 'Next hotel' }]);
    expect(hop('noon').detail[0]).toEqual({ key: 'sendBy', label: 'Send by', value: 'Thu 11 Mar, noon' });
  });

  it('says an area and a city that are the same words once', () => {
    const stay = (over) => find(rowsOf({ extras: { accommodation: [{ name: 'Lake House', checkIn: DAY, checkOut: '2027-03-12', ...over }] } }), 'checkin:0');
    const address = (over) => stay(over).detail.find((entry) => entry.label === 'Address')?.value;
    expect(address({ area: 'Lake Aso', city: 'lake aso ' })).toBe('Lake Aso');
    expect(address({ area: 'Chuo', city: 'Kumamoto' })).toBe('Chuo, Kumamoto');
    expect(address({ area: 'Chuo', city: 'Chuo', address: '1 Castle Road' })).toBe('1 Castle Road');
    expect(address({})).toBe(undefined);
  });

  it('counts a check-out and luggage to send with no time as passed from noon, never a check-in', () => {
    const extras = { accommodation: [{ name: 'Old', checkIn: '2027-03-10', checkOut: DAY }, { name: 'New', checkIn: DAY, checkOut: '2027-03-12' }], luggage: [{ sendOn: DAY, to: 'New' }, { arrives: DAY, to: 'New' }] };
    const passed = (nowMinutes) => Object.fromEntries(rowsOf({ extras, itinerary_days: [] }, { nowMinutes }).map((row) => [row.key, row.passed]));
    expect(passed(719)).toEqual({ 'checkout:0': false, 'send:0': false, 'arrive:1': false, 'checkin:1': false });
    expect(passed(1260)).toEqual({ 'checkout:0': true, 'send:0': true, 'arrive:1': false, 'checkin:1': false });
    expect(passed(null)).toEqual({ 'checkout:0': false, 'send:0': false, 'arrive:1': false, 'checkin:1': false });
  });

  it('puts a late luggage deadline after the last stop and before the check-in', () => {
    const extras = { ...sampleTrip().extras, luggage: [{ sendOn: DAY, sendBy: '21:00' }, { sendOn: DAY, sendBy: '12:30' }] };
    expect(rowsOf({ extras }).map((row) => row.key).slice(2)).toEqual(['stop:b1', 'train:b2', 'send:1', 'stop:b3', 'stop:b4', 'stop:b5', 'send:0', 'checkin:1']);
  });
});

describe('book by today', () => {
  it('shows an unticked item due on the date of the phone, with its day', () => {
    const due = rowsOf({}, { deviceToday: '2027-03-10' }).filter((row) => row.kind === 'bookby');
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({ title: 'Book by today', facts: ['Aso crater shuttle'], time: '', passed: false });
    expect(due[0].key).toMatch(/^bookby:ck-[0-9a-z]+$/);
    expect(due[0].detail).toEqual([{ key: 'item', label: 'Item', value: 'Aso crater shuttle' }, { key: 'day', label: 'Day', value: '3, Fri 12 Mar' }, { key: 'notes', label: 'Notes', value: 'Seats are few' }]);
  });

  it('reads a deadline out of a note when the item has no date of its own', () => {
    const extras = { bookingChecklist: [{ group: 'Must book', items: [{ label: 'Kaiseki dinner', day: 5, note: 'Reserve 2 weeks in advance.' }] }] };
    expect(rowsOf({ extras }, { deviceToday: '2027-02-28' }).filter((row) => row.kind === 'bookby').map((row) => row.facts)).toEqual([['Kaiseki dinner']]);
    expect(rowsOf({ extras }, { deviceToday: '2027-03-01' }).filter((row) => row.kind === 'bookby')).toEqual([]);
  });

  it('lets the own key of a tick decide before the old one', () => {
    const base = sampleTrip().extras;
    const key = rowsOf({}, { deviceToday: '2027-03-10' })[0].key.slice('bookby:'.length);
    const ticked = (checklist) => rowsOf({ extras: { ...base, prep: { ticks: { checklist } } } }, { deviceToday: '2027-03-10' }).filter((row) => row.kind === 'bookby').map((row) => row.facts[0]);
    expect(ticked({})).toEqual(['Aso crater shuttle', 'Ticked already']);
    expect(ticked({ [key]: true })).toEqual(['Ticked already']);
    expect(ticked({ [key]: false, 'aso-crater-shuttle': true })).toEqual(['Aso crater shuttle', 'Ticked already']);
    expect(ticked({ 'aso-crater-shuttle': true, 'ticked-already': true })).toEqual([]);
  });
});

describe('dateLine and clean', () => {
  it('writes a date from fixed English names', () => {
    expect(dateLine('2027-01-18')).toBe('Mon 18 Jan');
    expect(dateLine('2027-09-05T10:00:00Z')).toBe('Sun 5 Sep');
    for (const bad of ['', null, '2027-02-30', 'tomorrow']) expect(dateLine(bad)).toBe('');
  });
  it('gives clean one-line text', () => {
    expect(clean('  a \n b ')).toBe('a b');
    expect(clean(['a', '', null, 'b'])).toBe('a, b');
    expect(clean(12)).toBe('12');
    for (const none of [null, undefined, {}, true]) expect(clean(none)).toBe('');
  });
});

describe('the mark of a row', () => {
  const marked = (more) => find(rowsOf({ extras: {}, itinerary_days: [{ date: DAY, day_number: 2, activities: [{ id: 'z', title: 'Somewhere', ...more }] }] }), 'stop:z').mark;

  it('follows the kind of the row', () => {
    const marks = Object.fromEntries(rowsOf().map((row) => [row.key.split(':')[0], row.mark]));
    expect(marks).toEqual({ bookby: 'bookby', checkout: 'stay', send: 'luggage', stop: 'place', train: 'ride', checkin: 'stay' });
    expect(rowsOf({}, { date: '2027-03-12', day: null }).find((row) => row.key === 'arrive:0').mark).toBe('luggage');
  });

  it('follows the category of a stop, and is a place for any other', () => {
    expect(find(rowsOf(), 'stop:b3').mark).toBe('food');
    expect(['food', 'restaurant', 'cafe', ' Cafe ', 'FOOD'].map((category) => marked({ category }))).toEqual(['food', 'food', 'food', 'food', 'food']);
    expect(marked({ category: 'hotel' })).toBe('stay');
    // A ride that is no train (the title names none) is still a ride.
    expect(find(rowsOf({ extras: {}, itinerary_days: [{ date: DAY, day_number: 2, activities: [{ id: 'z', title: 'Taxi to the airport', category: 'transport' }] }] }), 'stop:z')).toMatchObject({ kind: 'stop', mark: 'ride' });
    expect([{}, { category: 'culture' }, { category: 7 }, { category: null }].map(marked)).toEqual(['place', 'place', 'place', 'place']);
  });
});

describe('the book-by rows can be left out', () => {
  it('for a day that is not the home day', () => {
    expect(rowsOf().filter((row) => row.kind === 'bookby')).toHaveLength(1);
    expect(rowsOf({}, { bookBy: true }).filter((row) => row.kind === 'bookby')).toHaveLength(1);
    expect(rowsOf({}, { bookBy: false }).filter((row) => row.kind === 'bookby')).toEqual([]);
    expect(rowsOf({}, { bookBy: false })).toHaveLength(rowsOf().length - 1);
  });
});

describe('shortDate', () => {
  it('is the day and the month, with no weekday', () => {
    expect(shortDate('2027-02-08')).toBe('8 Feb');
    expect(shortDate('2027-12-31T10:00:00Z')).toBe('31 Dec');
    for (const none of ['2027-02-30', 'soon', '', null, 5]) expect(shortDate(none)).toBe('');
  });
});

describe('what the Stop page of the glasses reads', () => {
  const KEYS = {
    Time: 'time', Booking: 'booking', Reference: 'reference', Venue: 'venue', Address: 'address', 'Getting there': 'gettingThere', Tips: 'tips', Notes: 'notes',
    State: 'state', Operator: 'operator', Via: 'via', Ride: 'ride', Seats: 'seats', Fare: 'fare', Name: 'name', Nights: 'nights',
    'Send by': 'sendBy', Send: 'send', From: 'from', To: 'to', Arrives: 'arrives', Carrier: 'carrier', Cost: 'cost', Item: 'item', Day: 'day',
  };

  it('every detail pair of every kind of row has the key of its label', () => {
    const rows = [...rowsOf({}, { refs: true }), ...rowsOf({}, { refs: true, date: '2027-03-12', nowMinutes: null })];
    const pairs = rows.flatMap((row) => row.detail);
    expect(pairs.length).toBeGreaterThan(30);
    for (const pair of pairs) expect([pair.label, pair.key]).toEqual([pair.label, KEYS[pair.label]]);
    const kinds = new Set(rows.map((row) => row.kind));
    for (const kind of ['bookby', 'checkout', 'luggage', 'stop', 'train', 'checkin']) expect(kinds, kind).toContain(kind);
    const seen = new Set(pairs.map((pair) => pair.key));
    for (const key of ['time', 'booking', 'reference', 'venue', 'address', 'state', 'operator', 'ride', 'seats', 'name', 'nights', 'sendBy', 'from', 'to', 'arrives', 'carrier', 'item', 'day']) expect(seen, key).toContain(key);
    // A hop with no hour stored says Send, under its own key.
    const hop = find(rowsOf({ extras: { luggage: [{ to: 'Next hotel', sendOn: DAY }] } }), 'send:0');
    expect(hop.detail[0]).toEqual({ key: 'send', label: 'Send', value: 'Thu 11 Mar' });
  });

  it('a row says how long it takes: a stop of 5 minutes to a day, a ride by its ride words, nothing else', () => {
    const timed = (duration_minutes) => find(rowsOf({ itinerary_days: [{ date: DAY, day_number: 2, activities: [{ id: 'z', title: 'Tea', start_time: '09:00', duration_minutes }] }] }), 'stop:z').length;
    expect([45, 5, 1440, 90].map(timed)).toEqual(['About 45 min', 'About 5 min', 'About 24h', 'About 1h 30m']);
    expect([4, 1441, 0, undefined, 'x'].map(timed)).toEqual(['', '', '', '', '']);
    const rows = rowsOf();
    expect(find(rows, 'train:b2').length).toBe(find(rows, 'train:b2').detail.find((pair) => pair.key === 'ride').value);
    expect(find(rows, 'train:b2').length).toMatch(/^About /);
    for (const key of ['checkin:1', 'checkout:0', 'send:0']) expect([key, find(rows, key).length]).toEqual([key, '']);
  });

  it('words a count of nights', () => {
    expect([1, 2, 14, '3', '1'].map(nightsWords)).toEqual(['1 night', '2 nights', '14 nights', '3 nights', '1 night']);
    expect([0, -1, 1.5, 'two', '', null, undefined].map(nightsWords)).toEqual(['', '', '', '', '', '', '']);
  });
});

describe('the words are the ones the PWA uses', () => {
  const source = (name) => readFileSync(fileURLToPath(new URL(`../components/${name}`, import.meta.url)), 'utf8');
  const W = HUD_WORDS;

  it('trip-trains.js', () => {
    const trains = source('trip-trains.js');
    for (const word of [W.booked, W.walkup, W.past, W.open, W.toBook, W.opensTomorrow, W.seatRequired, W.seatRecommended, W.seatOptional, W.seatNone, W.reference]) expect(trains, word).toContain(`'${word}'`);
    expect(trains).toContain(`\`${W.opensIn} \${leg.daysToOpen} ${W.days}\``);
    expect(trains).toContain(`\`${W.about} \${Math.floor(minutes / 60)}h\${minutes % 60 ? \` \${minutes % 60}m\` : ''}\``);
    expect(trains).toContain(`\`${W.about} \${minutes} ${W.min}\``);
    for (const label of [W.fare, W.seats]) expect(trains, label).toContain(`['${label}',`);
  });

  it('trip-luggage.js', () => {
    const luggage = source('trip-luggage.js');
    expect(luggage).toContain(`\`${W.sendBy} \${sendBy}\``);
    for (const word of [W.send, W.from, W.to, W.arrives, W.carrier, W.cost, W.reference, W.notes]) expect(luggage, word).toContain(`'${word}'`);
  });

  it('holds no glyph the copy rule bans', () => {
    for (const word of Object.values(W)) expect(/[\u2012-\u2015\u00b7\u2022\u2026]|\.\.\./.test(word), word).toBe(false);
  });
});
