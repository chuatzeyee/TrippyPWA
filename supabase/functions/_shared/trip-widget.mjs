// The Dashboard card of the glasses (the Even Realities G2 widget): what the trip-calendar
// function answers at /functions/v1/trip-calendar/widget.json?t=<token>. The Even app on the phone asks
// every few minutes and writes each field into one box of the card (352 x 288) or of the
// expanded view (576 x 288), so the answer is flat and every string is ready to show:
//   title            the trip
//   k1 v1 to k3 v3   three labelled facts of the card, a label and its value in boxes of their own
//   facts            the same facts on one line, for the expanded view
//   r1 to r5         the rows of the expanded view
//   asof             when the answer was made: the widget shows no sign of an old card by itself
// Every key is always there; a field with nothing to say is one space. A fact that is not stored
// has no line, the next one moves up, and nothing is invented.
// Pure: plain JS, loadable by Deno, Node and the browser. No clock is read (the instant is passed
// in), no storage, no network, and nothing given is changed.
//
// Privacy tier: times, dates, counts, trip and stop titles, stay names and checklist labels. No
// booking reference (whatever the link's show_refs says: there is no switch here), no address,
// note, cost, coordinate or id.
//
// The server runs in UTC, so every "today" is read in a named zone:
//   while the trip is going on   the zone of the trip, for the day, the stops and the clock; a
//                                trip that names no zone is read in the zone the phone sent
//   before and after it          the zone the phone sent (`zone`), for "In N days", for which
//                                book-by dates have passed and for the clock; without one the day
//                                is counted in the zone of the trip and the clock says UTC
// ponytail: on the day of departure, before leaving home, and on a trip across several zones, the
// stops are placed by the clock of the trip's own zone, so next and passed can be off by the
// difference. Give each stop a zone when one plan spans two.
// ponytail: "Next" is a clock time, never "In 35 min": the card can be minutes or hours old.
import { dateOnly, isZone, tripZoneOf } from './trip-calendar-text.mjs';
import { glassesChoice } from './trip-glasses.mjs';
import { dayFacts, prepFacts } from './trip-widget-facts.mjs';
import { WIDGET_WORDS, asOfLine, clockOf, dateLine, daysBetween, field, plural, shortDate, startWords, wallIn, widgetText } from './trip-widget-text.mjs';

/** The version of the answer's shape. */
export const WIDGET_VERSION = 1;

/** The keys of every answer, in the order they are written. */
export const WIDGET_KEYS = Object.freeze(['v', 'state', 'title', 'k1', 'v1', 'k2', 'v2', 'k3', 'v3', 'facts', 'r1', 'r2', 'r3', 'r4', 'r5', 'asof']);

const W = WIDGET_WORDS;
const SLOTS = 3;
const ROWS = 5;
// Facts on one line are three spaces apart, as on the screens of the plugin.
const GAP = '   ';

const joined = (parts) => parts.filter(Boolean).join(GAP);
/** "Stays   5 of 6 to book": a label and its value as one row; '' without a value. */
const row = (label, value) => (value ? `${label}${GAP}${value}` : '');
/** "To book 7 of 10": a label and its value inside the line of facts; '' without a value. */
const said = (label, value) => (value ? `${label} ${value}` : '');

// At most five rows. When there are more, the last one that fits says how many are not shown;
// `last` (tonight's stay) keeps its place under them.
function shownRows(lines, last = '') {
  const all = lines.filter(Boolean);
  const room = ROWS - (last ? 1 : 0);
  const kept = all.length > room ? [...all.slice(0, room - 1), row(W.more, String(all.length - (room - 1)))] : all;
  return [...kept, last].filter(Boolean);
}

function needInstant(nowMs) {
  if (typeof nowMs !== 'number' || !Number.isFinite(nowMs)) throw new TypeError('trip-widget: the answer needs an instant in epoch ms (the clock is never read)');
}

/** The flat answer: the pairs with a value fill the three slots in order, the rows the five lines. */
function card(state, title, pairs, facts, rows, asof) {
  const slots = pairs.filter(([, value]) => value).slice(0, SLOTS);
  return {
    v: WIDGET_VERSION, state, title: field(title),
    k1: field(slots[0]?.[0]), v1: field(slots[0]?.[1]),
    k2: field(slots[1]?.[0]), v2: field(slots[1]?.[1]),
    k3: field(slots[2]?.[0]), v3: field(slots[2]?.[1]),
    facts: field(facts),
    r1: field(rows[0]), r2: field(rows[1]), r3: field(rows[2]), r4: field(rows[3]), r5: field(rows[4]),
    asof: field(asof),
  };
}

// ----- The phases -----

function upcomingCard(trip, title, today, asof) {
  const start = dateOnly(trip.start_date);
  const prep = prepFacts(trip, today);
  const when = joined([startWords(daysBetween(today, start)), dateLine(start)]);
  const count = prep.toBook ? `${prep.toBook.open} ${W.of} ${prep.toBook.total}` : '';
  const open = (fact) => (fact && fact.open > 0 ? `${fact.open} ${W.of} ${fact.total} ${W.left1}` : '');
  const nearest = prep.bookBy ? `${shortDate(prep.bookBy.by)} ${widgetText(prep.bookBy.label)}` : '';
  // A date that has passed never leads: it is only counted, and only when no date is still ahead.
  const pairs = [
    [W.starts, when], [W.toBook, count], [W.bookBy, nearest], [W.overdue, !nearest && prep.overdue ? String(prep.overdue) : ''],
    [W.stays, open(prep.stays)], [W.flights, open(prep.flights)],
  ];
  const items = prep.items.map((item) => {
    const label = widgetText(item.label);
    return label && item.by ? `${shortDate(item.by)}${GAP}${label}` : label;
  });
  const rows = shownRows([row(W.flights, open(prep.flights)), row(W.stays, open(prep.stays)), ...items]);
  return card('upcoming', title, pairs, joined([when, said(W.toBook, count)]), rows, asof);
}

function liveCard(trip, title, wall, asof) {
  const day = dayFacts(trip, wall.date, wall.minutes);
  const timed = (stop, gap) => (stop ? [stop.minutes === null ? '' : clockOf(stop.minutes), widgetText(stop.title)].filter(Boolean).join(gap) : '');
  const count = `${day.dayNumber} ${W.of} ${day.dayCount}`;
  const date = dateLine(wall.date);
  const left = joined([day.stops.length ? plural(day.stops.length, W.stop) : '', day.daysLeft ? plural(day.daysLeft, W.day) : '']);
  const pairs = [[W.dayLabel, joined([count, date])], [W.next, timed(day.next, ' ')], [W.tomorrow, timed(day.tomorrow, ' ')], [W.left, left]];
  const stay = day.stay ? row(day.stay.checkIn ? W.checkIn : W.tonight, widgetText(day.stay.name)) : '';
  const rows = shownRows([...day.stops.map((stop) => timed(stop, GAP)), row(W.tomorrow, timed(day.tomorrow, ' '))], stay);
  return card('live', title, pairs, joined([said(W.dayLabel, count), date, said(W.left, left)]), rows, asof);
}

function endedCard(trip, title, asof) {
  const start = dateOnly(trip.start_date);
  const end = dateOnly(trip.end_date);
  const ended = dateLine(end);
  const days = String(Math.max(1, daysBetween(start, end) + 1));
  return card('ended', title, [[W.ended, ended], [W.days, days]], joined([said(W.ended, ended), said(W.days, days)]), [], asof);
}

// Where a trip stands at an instant, by the date in its own zone; a trip that names none is read
// in the zone of the phone, as the plugin reads it, and in UTC only when neither is known.
function standing(trip, nowMs, phone) {
  const wall = wallIn(nowMs, tripZoneOf(trip) || phone || W.utc);
  const start = dateOnly(trip.start_date);
  const end = dateOnly(trip.end_date);
  return { wall, phase: wall.date < start ? 'upcoming' : wall.date <= (end >= start ? end : start) ? 'live' : 'ended' };
}

// ----- The answers -----

/**
 * The card for a link that was found.
 * The trip is the listed one whose id is `tripId` while it has not ended, else the automatic one
 * (the trip going on, else the next to start: the rule of the version 2 answer, glassesChoice),
 * else the picked one that ended, else the trip that ended most recently, for 14 days. An id that is not listed gets the very answer no id gets.
 * @param {object[]} trips  the full trips rows of the link's owner
 * @param {{ nowMs: number, tripId?: string, zone?: string }} options  nowMs: the instant, required;
 *   tripId: the trip picked on the phone; zone: the IANA zone of the phone, used only when Intl accepts it
 * @returns {{ v: 1, state: 'upcoming'|'live'|'ended'|'no-trip', title: string, k1: string, v1: string, k2: string, v2: string,
 *   k3: string, v3: string, facts: string, r1: string, r2: string, r3: string, r4: string, r5: string, asof: string }}
 */
export function widgetAnswer(trips, options) {
  const { nowMs, tripId = '', zone = '' } = options ?? {};
  needInstant(nowMs);
  const phone = isZone(zone) ? zone : '';
  const { asked, auto, listed } = glassesChoice(trips, nowMs, tripId);
  const over = (other) => standing(other, nowMs, phone).phase === 'ended';
  // The id is stored by the plugin and only dropped when its page is next opened, so a picked
  // trip that has ended gives way to the one going on or coming up.
  const trip = (asked && !over(asked) ? asked : null) ?? auto ?? asked ?? listed.find(over) ?? null;
  if (!trip) return card('no-trip', W.app, [[W.trip, W.noneUpcoming]], row(W.trip, W.noneUpcoming), [], asOfLine(nowMs, phone));
  const title = widgetText(trip.title) || W.app;
  const { wall, phase } = standing(trip, nowMs, phone);
  if (phase === 'live') return liveCard(trip, title, wall, asOfLine(nowMs, tripZoneOf(trip) || phone));
  if (phase === 'ended') return endedCard(trip, title, asOfLine(nowMs, phone));
  return upcomingCard(trip, title, phone ? wallIn(nowMs, phone).date : wall.date, asOfLine(nowMs, phone));
}

/**
 * The card for a link that is missing, malformed, unknown, reset or turned off: the two steps that
 * link the glasses, so the card replaces the trip it held. It holds nothing of any account.
 * @param {{ nowMs: number, zone?: string }} options
 * @returns {object} the same sixteen keys, state 'not-linked'
 */
export function widgetNotLinked(options) {
  const { nowMs, zone = '' } = options ?? {};
  needInstant(nowMs);
  const pairs = [[W.glasses, W.notLinked], [W.step1, W.step1Value], [W.step2, W.step2Value]];
  return card('not-linked', W.app, pairs, row(W.glasses, W.notLinked), [row(W.step1, W.step1Value), row(W.step2, W.step2Value)], asOfLine(nowMs, zone));
}
