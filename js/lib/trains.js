// The Trains tab's model: the train rides of a plan, read out of its transport stops, each with its
// operator's booking rules (js/lib/train-operators.js). Pure: no DOM, no network, no clock but `today`.
// A ride is a stop of category transport whose title names a train and a place to go. The plan is read
// as saved, never rewritten.
import { TRAIN_OPERATORS } from './train-operators.js';

const DAY = 86400000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const EDGE_BEFORE = '(?<![\\p{L}\\p{N}])';
const EDGE_AFTER = '(?![\\p{L}\\p{N}])';
const TRAIN = new RegExp(`${EDGE_BEFORE}(?:trains?|rail|railway|shinkansen|limited express|sleeper)${EDGE_AFTER}`, 'iu');
const JR = new RegExp(`${EDGE_BEFORE}JR${EDGE_AFTER}`, 'u');
const NOT_TRAIN = new RegExp(`${EDGE_BEFORE}(?:taxi|cab|bus|coach|ferry|boat|flight|fly|plane|car|drive|tram|subway|metro|underground|cable ?car|ropeway|gondola|funicular|walk|rental)${EDGE_AFTER}`, 'iu');
// Words that open a title before the first place: "Take the", "JR", "Limited Express".
const LEAD = new RegExp(`^(?:take|ride|board|catch|travel|the|an?|by|on|from|shuttle|trains?|rail|railway|shinkansen|bullet|limited|ltd\\.?|express|exp\\.?|rapid|local|sleeper|night|JR|high[- ]speed)${EDGE_AFTER}[\\s:,]*`, 'iu');
const BETWEEN = /\s*(?:→|➔|->|=>|>)\s*|\s+to\s+/i;
const TAIL = /\s*[(,;].*$/;

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const field = (row, snake, camel) => row?.[snake] ?? row?.[camel];
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const escapeRe = (words) => words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Two or three capitals (ICE, AVE, KTX) are matched as written, other names in any case. A name in
// another script has no word edges to check.
const NAME_RES = new Map();
function nameRe(name, atStart) {
  const key = `${atStart ? '^' : ''}${name}`;
  if (!NAME_RES.has(key)) {
    const body = /^[\x20-\x7e]+$/.test(name) ? `${atStart ? '' : EDGE_BEFORE}${escapeRe(name)}${EDGE_AFTER}` : escapeRe(name);
    NAME_RES.set(key, new RegExp(`${atStart ? '^' : ''}${body}${atStart ? '[\\s:,]*' : ''}`, /^[A-Z]{2,3}$/.test(name) ? 'u' : 'iu'));
  }
  return NAME_RES.get(key);
}
const names = (words, name) => nameRe(name, false).test(words);
// Every name a title may know an operator by: its own and its trains'.
const called = (operator) => [...operator.aliases, ...operator.services];

/**
 * The day sales open for a ride on `date`, or null when the operator has no fixed rule.
 * @param {string} date ISO day of travel
 * @param {{ n: number, unit: 'days'|'weeks'|'months' }|null} rule
 */
export function opensOn(date, rule) {
  if (!rule || !ISO_DATE.test(text(date))) return null;
  const [y, m, d] = date.split('-').map(Number);
  if (rule.unit !== 'months') return iso(Date.UTC(y, m - 1, d) - rule.n * (rule.unit === 'weeks' ? 7 : 1) * DAY);
  const back = new Date(Date.UTC(y, m - 1 - rule.n, d));
  // 31 March has no 31 February: sales then open on the first of the month after (the JR rule).
  return back.getUTCDate() === d ? iso(back.getTime()) : iso(Date.UTC(y, m - rule.n, 1));
}

// `local`: the operators of the countries the trip visits. A service name is only read for those, so a
// "Northern Explorer" in New Zealand is not Britain's Northern. With no service named, the operator whose
// places the ride names most, then (on a trip to one country) that country's main one.
function operatorOf(words, local, { byCountry, oneCountry }) {
  const hits = (operator) => (operator.places || []).filter((place) => names(words, place)).length;
  const byPlaces = (list) => list.map((operator) => [hits(operator), operator]).sort((a, b) => b[0] - a[0])[0];
  // The longest service name the ride carries; when several operators run it, the places decide.
  const named = local.map((operator) => [Math.max(0, ...called(operator).filter((alias) => names(words, alias)).map((alias) => alias.length)), operator]).filter(([n]) => n);
  const longest = Math.max(0, ...named.map(([n]) => n));
  if (longest) return byPlaces(named.filter(([n]) => n === longest).map(([, operator]) => operator))[1];
  if (!byCountry) return null;
  const most = byPlaces(local);
  if (most && most[0]) return most[1];
  // On a trip through several countries nothing says which one an unnamed ride is in: no guess.
  return (oneCountry && local.find((operator) => operator.main)) || null;
}

// "JR Hokuto Hakodate → Sapporo" reads Hakodate to Sapporo; "JR Rapid Airport to New Chitose" starts at
// the stop's venue. A venue that holds a route itself ("Sapporo Station → Otaru Station") is the route.
// A stop on a train card is a station already: "Otaru Station" reads Otaru.
const bare = (name) => name.replace(/\s+station$/i, '') || name;

function routeOf(title, venue, operator) {
  const inVenue = venue.split(BETWEEN).map((part) => bare(part.trim())).filter(Boolean);
  if (inVenue.length >= 2) return { from: inVenue[0], to: inVenue[inVenue.length - 1], via: inVenue.slice(1, -1), station: '' };
  let rest = title;
  for (let cut = true; cut;) {
    const alias = (operator ? called(operator) : []).map((name) => nameRe(name, true).exec(rest)).find(Boolean);
    const lead = alias || LEAD.exec(rest);
    cut = Boolean(lead && lead[0]);
    if (cut) rest = rest.slice(lead[0].length);
  }
  const onward = /^to\s+(.+)$/i.exec(rest);
  const parts = onward ? ['', onward[1]] : rest.split(BETWEEN).map((part) => part.trim());
  if (parts.length < 2) return null;
  const to = parts[parts.length - 1].replace(TAIL, '').trim();
  if (!to) return null;
  // A venue that only repeats the place ("Hakodate Station" for Hakodate) is not a second fact.
  const repeats = parts[0] && (venue.toLowerCase().includes(parts[0].toLowerCase()) || parts[0].toLowerCase().includes(venue.toLowerCase()));
  return { from: bare(parts[0] || venue), to: bare(to), via: parts.slice(1, -1).filter(Boolean).map(bare), station: parts[0] && !repeats ? venue : '' };
}

function kindOf(title, minutes, operator) {
  if (operator?.allReserved.some((name) => names(title, name))) return { kind: 'reserve', reservedOnly: true };
  if (operator?.walkUp.some((name) => names(title, name))) return { kind: 'walkup', reservedOnly: false };
  if (operator?.seat === 'none') return { kind: 'walkup', reservedOnly: false };
  // An operator with no walk-up train at all (Eurostar) is booked however short the ride.
  if (operator?.seat === 'required' && !operator.walkUp.length) return { kind: 'reserve', reservedOnly: false };
  // ponytail: with no service named, a ride under an hour is taken for a local train. Wrong for a short
  // hop on a line with reserved seats only that the list does not name: name the service in allReserved.
  return { kind: minutes > 0 && minutes < 60 ? 'walkup' : 'reserve', reservedOnly: false };
}

function legOf(stop, day, { today, operators, byCountry, oneCountry }) {
  if (text(stop.category) !== 'transport') return null;
  const title = text(stop.title);
  const venue = text(field(stop, 'venue_name', 'venueName'));
  const words = `${title} ${venue}`;
  // A train's own name may hold such a word (Metro Hakone, the Auto Train): it is set aside first.
  const bare = operators.flatMap((operator) => operator.services).reduce((rest, name) => rest.replace(nameRe(name, false), ' '), title);
  if (NOT_TRAIN.test(bare)) return null;
  const known = operators.some((operator) => called(operator).some((alias) => names(words, alias)));
  if (!known && !TRAIN.test(words) && !JR.test(title) && !/train|rail/i.test(text(field(stop, 'transport_mode', 'transportMode')))) return null;
  const operator = operatorOf(words, operators, { byCountry, oneCountry });
  const route = routeOf(title, venue, operator);
  if (!route) return null;
  const date = ISO_DATE.test(text(day.date)) ? day.date : '';
  const minutes = Number(field(stop, 'duration_minutes', 'durationMinutes')) || 0;
  const amount = Number(field(stop, 'cost_amount', 'costAmount')) || 0;
  const service = (operator?.services || []).filter((name) => names(title, name)).sort((a, b) => b.length - a.length)[0] || '';
  const { kind, reservedOnly } = kindOf(title, minutes, operator);
  const booked = stop.booking?.booked === true;
  const opens = kind === 'reserve' ? opensOn(date, operator?.opens) : null;
  const state = booked ? 'booked' : date && date < today ? 'past' : kind === 'walkup' ? 'walkup' : opens && today < opens ? 'soon' : 'open';
  return {
    id: stop.id ?? null, day: field(day, 'day_number', 'dayNumber') ?? null, date, depart: text(field(stop, 'start_time', 'startTime')), minutes,
    ...route, service, operator, kind, reservedOnly,
    fare: amount > 0 ? { amount, currency: text(field(stop, 'cost_currency', 'costCurrency')), note: text(field(stop, 'cost_note', 'costNote')) } : null,
    booked, ref: booked ? text(stop.booking.ref) : '', opens, state,
    daysToOpen: state === 'soon' ? Math.round((Date.parse(opens) - Date.parse(today)) / DAY) : 0,
  };
}

/**
 * @param {object|null} trip a saved trip with its itinerary_days
 * @param {{ today: string, operators?: object[] }} given `today` is the device's ISO day
 * @returns {object[]} the plan's train rides in travel order; [] when it has none
 */
export function trainLegs(trip, { today, operators = TRAIN_OPERATORS } = {}) {
  const days = Array.isArray(trip?.itinerary_days) ? trip.itinerary_days : [];
  const ws = trip?.wizard_state || {};
  const countries = [ws.destination, ...(Array.isArray(ws.destinations) ? ws.destinations : [])].map((place) => text(place?.country).toLowerCase()).filter(Boolean);
  const byCountry = countries.length > 0;
  const oneCountry = new Set(countries).size === 1;
  const local = byCountry ? operators.filter((operator) => operator.countries.some((country) => countries.includes(country.toLowerCase()))) : operators;
  return days.flatMap((day) => (Array.isArray(day?.activities) ? day.activities : [])
    .map((stop) => (stop && typeof stop === 'object' ? legOf(stop, day, { today, operators: local, byCountry, oneCountry }) : null)).filter(Boolean));
}
