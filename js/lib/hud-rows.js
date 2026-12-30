// The rows of one day for the glasses: stops, train rides, stays, luggage and book-by deadlines,
// each with its short rail facts and its labelled detail rows. Pure: no clock, no zone, no storage;
// hud-model.js passes the dates and the minute of the day. A missing fact has no row, and nothing
// is invented. The words are the PWA's own (HUD_WORDS, held to the components by hud-rows.test.js).
import { plainDashes } from './plain-text.js';
import { startMinutes, sortDayActivities } from './day-order.js';
import { trainLegs } from './trains.js';
import { isBookedStay, stayInfo, bookByDate, isoToUtc } from './trip-extras.js';
import { checklistKey, legacyChecklistKey } from './tick-keys.js';
import { clock } from './hud-text.js';
import { validPoint, distanceMetres } from './hud-geo.js';
import { stopOptions, isJourneyStop, isFlightStop, WALK_SANE_M } from './hud-options.js';
// Which stops are theme parks is a rule handed in (hud-park.js says by whom).
import { isParkStop } from './hud-park.js';

/** Every fixed English word the glasses show, in one place. */
export const HUD_WORDS = Object.freeze({
  // Train states and facts, as js/components/trip-trains.js words them.
  booked: 'Booked', walkup: 'No booking needed', past: 'Travelled', open: 'Open to book', toBook: 'To book',
  opensTomorrow: 'Opens tomorrow', opensIn: 'Opens in', days: 'days', about: 'About', min: 'min',
  seatRequired: 'Reservation required', seatRecommended: 'Reservation recommended', seatOptional: 'Reservation optional', seatNone: 'No reservation',
  // Luggage, as js/components/trip-luggage.js words it.
  sendBy: 'Send by', send: 'Send', from: 'From', to: 'To', arrives: 'Arrives', carrier: 'Carrier', cost: 'Cost', reference: 'Reference', notes: 'Notes',
  // Row titles.
  checkIn: 'Check in', checkOut: 'Check out', luggage: 'Luggage', luggageArrives: 'Luggage arrives', bookByToday: 'Book by today',
  // Detail labels.
  time: 'Time', booking: 'Booking', venue: 'Venue', address: 'Address', gettingThere: 'Getting there', tips: 'Tips',
  state: 'State', operator: 'Operator', via: 'Via', ride: 'Ride', seats: 'Seats', fare: 'Fare',
  name: 'Name', nights: 'Nights', item: 'Item', day: 'Day', for: 'for',
  // Fixed screens.
  glasses: 'Glasses', notLinked: 'Not linked', step1: 'Step 1', step1Value: 'Trippy, Settings, Calendar, Copy link',
  step2: 'Step 2', step2Value: 'Phone, this app, Paste link', trip: 'Trip', noneUpcoming: 'None upcoming', sync: 'Sync', failed: 'Failed',
  // The day header, the countdown and the stop detail.
  today: 'Today', tomorrow: 'Tomorrow', yesterday: 'Yesterday', inWord: 'In', daysAgo: 'days ago', now: 'Now', earlier: 'Earlier',
  next: 'Next', ahead: 'Ahead', stop: 'Stop', of: 'of',
  // The menu and the lists.
  // Home is the opening page of the home day: a menu label and the page word of the header.
  home: 'Home', stops: 'Stops', allDays: 'All days', trips: 'Trips',
  ended: 'Ended', notStored: 'Not stored', syncing: 'Syncing',
  // The typical weather of a day (a seasonal estimate) and where a stop lies from the phone.
  typical: 'Typical', here: 'Here',
  // A stop the plan holds no way to, that is no sane walk (hud-options.js): a labelled state.
  transport: 'Transport', notPlanned: 'Not planned',
  // A count of nights beside its mark on the glasses ("2 nights").
  nightOne: 'night', nightMany: 'nights',
});
const W = HUD_WORDS;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// The end of an untimed stop's part of the day (the rule of todayStops in trip-overview-model.js).
const SLOT_END = { morning: 720, afternoon: 1020 };
const DAY_MINUTES = 1440;

export const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
export const listOf = (value) => (Array.isArray(value) ? value : []);

/** Clean one-line text: the copy rule applied and white space collapsed. A list is joined with commas. */
export function clean(value) {
  if (Array.isArray(value)) return value.map(clean).filter(Boolean).join(', ');
  return typeof value === 'string' || typeof value === 'number' ? plainDashes(String(value)).replace(/\s+/g, ' ').trim() : '';
}

/** 'YYYY-MM-DD' when the value starts with a real calendar date, else ''. */
export function dateOnly(value) {
  const day = typeof value === 'string' ? value.slice(0, 10) : '';
  return isoToUtc(day) === null ? '' : day;
}

/** "Mon 18 Jan" for an ISO day, from fixed English names; '' for anything else. */
export function dateLine(iso) {
  const at = isoToUtc(dateOnly(iso));
  if (at === null) return '';
  const date = new Date(at);
  return `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

/** "8 Feb" for an ISO day, with no weekday; '' for anything else. */
export function shortDate(iso) {
  const at = isoToUtc(dateOnly(iso));
  if (at === null) return '';
  const date = new Date(at);
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

// The labelled rows of a detail screen: a pair with no value is left out. `key` names the fact
// whatever its label reads (the glasses choose a mark by it); LABELS holds the word of each key.
const LABELS = Object.freeze({
  time: W.time, booking: W.booking, reference: W.reference, venue: W.venue, address: W.address, gettingThere: W.gettingThere, tips: W.tips, notes: W.notes,
  state: W.state, operator: W.operator, via: W.via, ride: W.ride, seats: W.seats, fare: W.fare, name: W.name, nights: W.nights,
  transport: W.transport,
  sendBy: W.sendBy, send: W.send, from: W.from, to: W.to, arrives: W.arrives, carrier: W.carrier, cost: W.cost, item: W.item, day: W.day,
});
const details = (pairs) => pairs.map(([key, value]) => ({ key, label: LABELS[key], value: clean(value) })).filter((row) => row.value);
const facts = (values) => values.map(clean).filter(Boolean);
// `mark` is the picture of the row on the rail: ride, stay, luggage, food, bookby or place.
// `point` is where the row is, { lat, lng }, for a stop or a stay that stores one; null for the rest.
// `length` is how long the row takes in words ("About 45 min"), '' when that is not known.
const row = (key, kind, mark, minutes, title, factList, passed, pairs, point = null, length = '') => ({
  key, kind, time: clock(minutes), minutes: clock(minutes) ? minutes : null, title: clean(title), facts: facts(factList), passed, detail: details(pairs), mark, point, length,
});

const FOOD = new Set(['food', 'restaurant', 'cafe']);
// The mark of a stop by its category; a category the rail has no picture for is a place.
function stopMark(stop) {
  const category = typeof stop.category === 'string' ? stop.category.trim().toLowerCase() : '';
  if (category === 'transport') return 'ride';
  if (category === 'hotel') return 'stay';
  return FOOD.has(category) ? 'food' : 'place';
}

/** "About 1h 35m", "About 2h", "About 40 min"; '' when there is no usable time. */
export function rideWords(minutes) {
  const n = Number(minutes);
  if (!Number.isFinite(n) || n <= 0) return '';
  const whole = Math.round(n);
  return whole >= 60 ? `${W.about} ${Math.floor(whole / 60)}h${whole % 60 ? ` ${whole % 60}m` : ''}` : `${W.about} ${whole} ${W.min}`;
}

/** "1 night", "2 nights"; '' for anything that is no whole number of nights from 1 up. */
export function nightsWords(count) {
  const n = typeof count === 'string' && count.trim() ? Number(count) : count;
  return Number.isInteger(n) && n >= 1 ? `${n} ${n === 1 ? W.nightOne : W.nightMany}` : '';
}

/** Where a train ride's booking stands, in the words of the Trains tab. */
export function trainStateWords(leg) {
  if (leg.state === 'booked') return W.booked;
  if (leg.state === 'walkup') return W.walkup;
  if (leg.state === 'past') return W.past;
  if (leg.state === 'open') return leg.opens ? W.open : W.toBook;
  return leg.daysToOpen === 1 ? W.opensTomorrow : `${W.opensIn} ${leg.daysToOpen} ${W.days}`;
}

function seatWords(leg) {
  if (leg.reservedOnly) return W.seatRequired;
  if (leg.kind !== 'reserve') return W.seatNone;
  return { required: W.seatRequired, recommended: W.seatRecommended, optional: W.seatOptional }[leg.operator?.seat] || '';
}

// "Booked 12:30 for 2": the booking time when it reads as one, the party when it is 1 to 99.
function bookingWords(booking) {
  if (!isObject(booking) || booking.booked !== true) return '';
  const party = Number(booking.party);
  return [W.booked, clock(startMinutes(booking.time)), Number.isInteger(party) && party >= 1 && party <= 99 ? `${W.for} ${party}` : ''].filter(Boolean).join(' ');
}

function stopRow(stop, id, minutes, passed, refs) {
  const title = clean(stop.title);
  const venue = clean(stop.venue_name);
  const length = Number(stop.duration_minutes);
  const booked = bookingWords(stop.booking);
  const lasts = length >= 5 && length <= DAY_MINUTES ? rideWords(length) : '';
  // `options`: the planned ways to the stop (hud-options.js), on a stop alone.
  // `ride`: the stop is itself a journey (a flight, a taxi), so never a straight walk (withWalkable).
  // An errand filed under transport (a case stored, a check-out) is a place: isJourneyStop.
  // `park`: the stop is at a theme park (the server's list of names): its title and venue as the
  // plan has them, which is what the rides of the park are asked for with (hud-park.js).
  const park = isParkStop(stop) ? { park: { title, venue } } : {};
  return { ...park, options: stopOptions(stop), ride: isJourneyStop(stop), flight: isFlightStop(stop), said: Boolean(clean(stop.getting_there)) || isFlightStop(stop), ...row(`stop:${id}`, 'stop', stopMark(stop), minutes, title, [booked], passed, [
    ['time', [clock(minutes), lasts]],
    ['booking', booked],
    ['reference', refs && booked ? stop.booking.ref : ''],
    ['venue', venue.toLowerCase() === title.toLowerCase() ? '' : venue],
    ['address', stop.venue_address],
    ['gettingThere', stop.getting_there],
    ['tips', stop.tips],
    ['notes', stop.notes],
  ], validPoint(stop.latitude, stop.longitude), lasts) };
}

// ponytail: a train row shows none of the ways stored on its stop. Its tap is the walk to where
// the train is boarded (the point of the row), which is the press a traveller needs there.
function trainRow(stop, id, leg, minutes, passed, refs) {
  const from = clean(leg.from);
  const to = clean(leg.to);
  const state = trainStateWords(leg);
  const ride = rideWords(leg.minutes);
  const fare = leg.fare ? [[leg.fare.amount, leg.fare.currency].map(clean).filter(Boolean).join(' '), leg.fare.note] : '';
  return row(`train:${id}`, 'train', 'ride', minutes, from && to ? `${from} ${W.to.toLowerCase()} ${to}` : stop.title, [leg.operator?.name, ride, state], passed, [
    ['time', clock(minutes)],
    ['state', state],
    ['operator', leg.operator?.name],
    ['via', listOf(leg.via)],
    ['ride', ride],
    ['seats', seatWords(leg)],
    ['fare', fare],
    ['reference', refs ? leg.ref : ''],
  ], validPoint(stop.latitude, stop.longitude), ride);   // the point of a ride: where it is boarded
}

// A stop without a time has passed when it is listed before the last timed stop that has passed,
// or when its part of the day has ended. `nowMinutes` is null when the day is not today.
function stopRows(day, legs, nowMinutes, refs) {
  const stops = sortDayActivities(listOf(day?.activities).filter(isObject)).map((stop) => ({ stop, at: startMinutes(stop.start_time) }));
  const live = nowMinutes !== null;
  const lastPassed = live ? stops.reduce((last, { at }, i) => (at !== null && at < nowMinutes ? i : last), -1) : -1;
  return stops.map(({ stop, at }, i) => {
    const passed = live && (i <= lastPassed || (at === null && nowMinutes >= (SLOT_END[stop.time_slot] ?? DAY_MINUTES)));
    const leg = stop.id == null ? null : legs.get(stop.id);
    const id = stop.id ?? `n${i}`;   // a stop saved without an id still gets a key of its own
    return leg ? trainRow(stop, id, leg, at, passed, refs) : stopRow(stop, id, at, passed, refs);
  });
}

// The things of a morning with no time stored (a check-out, luggage to send) have passed by noon.
// ponytail: noon for both; read the real hour when stays or hops start to store one.
const morningOver = (nowMinutes) => nowMinutes !== null && nowMinutes >= SLOT_END.morning;

function stayRow(stay, n, checkingIn, nowMinutes, refs) {
  const info = stayInfo(dateOnly(stay.checkIn), dateOnly(stay.checkOut));
  // Area and city are often the same words: each is said once.
  const place = [stay.area, stay.city].map(clean).filter((value, i, all) => value && all.findIndex((other) => other.toLowerCase() === value.toLowerCase()) === i);
  return row(`${checkingIn ? 'checkin' : 'checkout'}:${n}`, checkingIn ? 'checkin' : 'checkout', 'stay', null, checkingIn ? W.checkIn : W.checkOut, [stay.name], !checkingIn && morningOver(nowMinutes), [
    ['name', stay.name],
    ['address', clean(stay.address) || place],
    ['nights', info ? info.nights : ''],
    ['booking', isBookedStay(stay) ? W.booked : ''],
    ['reference', refs ? stay.bookingRef : ''],
  ], validPoint(stay.lat, stay.lng));
}

function luggageRow(hop, n, sending, nowMinutes, refs) {
  const at = sending ? startMinutes(hop.sendBy) : null;
  const by = at === null ? clean(hop.sendBy) : clock(at);
  const pairs = [
    [by ? 'sendBy' : 'send', [dateLine(hop.sendOn) || hop.sendOn, by]],
    ['from', hop.from],
    ['to', hop.to],
    ['arrives', dateLine(hop.arrives) || hop.arrives],
    ['carrier', hop.carrier],
    ['cost', hop.cost],
    ['reference', refs ? hop.ref : ''],
    ['notes', hop.note],
  ];
  if (!sending) return row(`arrive:${n}`, 'luggage', 'luggage', null, W.luggageArrives, [hop.to], false, pairs);
  const route = [hop.from, hop.to].map(clean).filter(Boolean).join(` ${W.to.toLowerCase()} `);
  return row(`send:${n}`, 'luggage', 'luggage', at, W.luggage, [by ? `${W.sendBy} ${by}` : W.send, route], at === null ? morningOver(nowMinutes) : nowMinutes !== null && at < nowMinutes, pairs);
}

// The tick rule of readiness.js: the item's own key decides when it was ever written, else the key
// saved before that one existed.
function isTicked(ticks, group, item) {
  const key = checklistKey(group, item);
  if (Object.hasOwn(ticks, key)) return Boolean(ticks[key]);
  const legacy = legacyChecklistKey(item);
  return Object.hasOwn(ticks, legacy) && Boolean(ticks[legacy]);
}

function bookByRows(trip, deviceToday) {
  const stored = trip.extras?.prep?.ticks?.checklist;
  const ticks = isObject(stored) ? stored : {};
  const dayDate = (n) => dateLine(listOf(trip.itinerary_days).find((day) => Number(day?.day_number) === n)?.date);
  return listOf(trip.extras?.bookingChecklist).filter((group) => isObject(group)).flatMap((group) => listOf(group.items)
    .filter((item) => isObject(item) && clean(item.label) && bookByDate(item, dateOnly(trip.start_date)) === deviceToday && !isTicked(ticks, group.group, item))
    .map((item) => {
      const day = Number(item.day);
      return row(`bookby:${checklistKey(group.group, item)}`, 'bookby', 'bookby', null, W.bookByToday, [item.label], false, [
        ['item', item.label],
        ['day', Number.isInteger(day) && day >= 1 ? [day, dayDate(day)] : ''],
        ['notes', item.note],
      ]);
    }));
}

// A timed luggage row goes before the first row at or after its minute, else after the last stop.
function mergeTimed(stops, timed) {
  return [...timed].sort((a, b) => a.minutes - b.minutes).reduce((list, extra) => {
    const at = list.findIndex((entry) => entry.kind !== 'luggage' && entry.minutes !== null && entry.minutes >= extra.minutes);
    return at < 0 ? [...list, extra] : [...list.slice(0, at), extra, ...list.slice(at)];
  }, stops);
}

// `walkable` on every row that has a place: false when a straight walking route to it must not be
// offered, because the stop is itself a journey or lies more than WALK_SANE_M from the place before
// it (the row just before, else the stay of the night). With nothing to measure from it stays true,
// and the phone judges by its own position (askCheck of hud-route.js). A stop with no planned way
// and no words on getting there that is not walkable says so: Transport, Not planned. A flight
// never says it: the way to the airport belongs to the stop before it.
// `journey` on a stop that is itself a journey (a flight, a taxi, a transfer; isJourneyStop): a walk
// planned for it is a fact and never a route (app-route.js). An errand filed under transport is a
// place: it is walked to and the stop after it is looked for round it.
// `before` on a stop with planned ways: where the plan has the traveller before it, the place round
// which the start of such a way is looked for (hud-start.js). Not set when not known.
// A stop that was reached by a ride (a museum by train) is a place like any other: the traveller
// stands there afterwards. After a journey the place is not known as a rule: a train row holds
// where it is boarded, and a taxi stop stores either end.
// ponytail: the stored place of a journey that is no flight counts as where it ends when the next
// stop lies within a sane walk of it (a taxi to the hotel, then dinner round the corner). Either
// end of the ride is then a fair place to look round. No distance is judged from it.
// ponytail: after a stop that stores no place the last known place stays the place to look round
// (`before`: the same district, as a rule), and no distance is judged from it (`exact` false).
function withWalkable(list, start) {
  let from = start;
  let exact = Boolean(start);
  let ended = null;
  return list.map((entry) => {
    const { ride = false, flight = false, said = false, ...rest } = entry;
    const metres = exact && from && entry.point ? distanceMetres(from, entry.point) : null;
    const near = !from && ended && entry.point && distanceMetres(ended, entry.point) <= WALK_SANE_M ? ended : null;
    const place = from ?? near;
    const before = place && entry.options?.length ? { before: place } : {};
    const journey = ride ? { journey: true } : {};
    if (ride || entry.kind === 'train') { from = null; exact = false; ended = ride && !flight ? entry.point : null; } else if (entry.point) { from = entry.point; exact = true; ended = null; } else if (entry.kind === 'stop') exact = false;
    if (!entry.point && !ride) return { ...rest, ...before };
    const walkable = !ride && (metres === null || metres <= WALK_SANE_M);
    if (walkable || entry.kind !== 'stop' || entry.options.length || said) return { ...rest, ...before, ...journey, walkable };
    const at = rest.detail.findIndex((pair) => pair.key === 'tips' || pair.key === 'notes');
    const pair = { key: 'transport', label: W.transport, value: W.notPlanned };
    return { ...rest, ...journey, walkable, detail: at < 0 ? [...rest.detail, pair] : [...rest.detail.slice(0, at), pair, ...rest.detail.slice(at)] };
  });
}

/**
 * The rail of one day, in order: book-by deadlines, check-outs and untimed luggage first, then the
 * stops with timed luggage merged in, check-ins last.
 * @param {{ trip: object, day: object|null, date: string, deviceToday: string, nowMinutes: number|null, refs: boolean, bookBy?: boolean }} given
 *   `day` is the itinerary row of `date` (null when the plan has none); `nowMinutes` is the minute
 *   of `date` on the phone's clock while the plan is live (below 0 or past 1439 when the phone is on
 *   another date), else null; `bookBy` false leaves the deadlines of the phone's date out (they
 *   belong to the home day, not to a day looked at ahead)
 * @returns {object[]} HudRow values
 */
export function dayRows({ trip, day, date, deviceToday, nowMinutes, refs, bookBy = true }) {
  const legs = new Map(trainLegs(trip, { today: deviceToday }).filter((leg) => leg.id != null).map((leg) => [leg.id, leg]));
  const stays = listOf(trip.extras?.accommodation).map((stay, n) => ({ stay, n })).filter(({ stay }) => isObject(stay));
  const hops = listOf(trip.extras?.luggage).map((hop, n) => ({ hop, n })).filter(({ hop }) => isObject(hop));
  const luggage = [
    ...hops.filter(({ hop }) => dateOnly(hop.sendOn) === date).map(({ hop, n }) => luggageRow(hop, n, true, nowMinutes, refs)),
    ...hops.filter(({ hop }) => dateOnly(hop.arrives) === date).map(({ hop, n }) => luggageRow(hop, n, false, nowMinutes, refs)),
  ];
  // Where the traveller wakes: the stay of the night before, when it stores its place.
  const woke = stays.map(({ stay }) => (dateOnly(stay.checkIn) && dateOnly(stay.checkIn) < date && date <= dateOnly(stay.checkOut) ? validPoint(stay.lat, stay.lng) : null)).find(Boolean) ?? null;
  return withWalkable([
    ...(bookBy === false ? [] : bookByRows(trip, deviceToday)),
    ...stays.filter(({ stay }) => dateOnly(stay.checkOut) === date).map(({ stay, n }) => stayRow(stay, n, false, nowMinutes, refs)),
    ...luggage.filter((entry) => entry.minutes === null),
    ...mergeTimed(stopRows(day, legs, nowMinutes, refs), luggage.filter((entry) => entry.minutes !== null)),
    ...stays.filter(({ stay }) => dateOnly(stay.checkIn) === date).map(({ stay, n }) => stayRow(stay, n, true, nowMinutes, refs)),
  ], woke);
}
