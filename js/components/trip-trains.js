// The Trains tab in view mode: one card for each train ride of the plan (js/lib/trains.js). A card says
// who runs the train, where its booking stands, the two ends, and labelled facts: the fare, when sales
// open, how late it can be left, where to book. Nothing to read as a sentence. The card shares the
// Luggage card's route and fact rows (ui-lug-*), so the two tabs are one family.
import { esc, plainDashes } from '../views/shared/html.js';
import { icon } from '../views/shared/icons.js';
import { formatWeekdayDate, formatClock } from '../lib/locale.js';
import { moneyText } from '../lib/money.js';
import { bookingActionHtml } from './booking-sheet-html.js';
import { RULES_CHECKED } from '../lib/train-operators.js';

const text = (value) => (typeof value === 'string' ? plainDashes(value).trim() : '');
const STATE_WORDS = { booked: 'Booked', walkup: 'No booking needed', past: 'Travelled' };
const SEAT_WORDS = { required: 'Reservation required', recommended: 'Reservation recommended', optional: 'Reservation optional' };
const PRICE_WORDS = { fixed: 'Fixed', rises: 'Rises nearer the day', mixed: 'Cheap fares sell out' };
// A rule with two parts ("Until departure; Advance fares close earlier") is two facts, each on its line.
const parts = (value) => text(value).split(/\s*;\s*/).filter(Boolean);

// "Open to book" is only said of a ride whose opening day is known.
const stateWords = (leg) => STATE_WORDS[leg.state] || (leg.state === 'open' ? (leg.opens ? 'Open to book' : 'To book') : leg.daysToOpen === 1 ? 'Opens tomorrow' : `Opens in ${leg.daysToOpen} days`);
const rideTime = (minutes) => (minutes >= 60 ? `About ${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ''}` : minutes > 0 ? `About ${minutes} min` : 'To');
// An operator the list has no picture for, or a ride whose operator is not known, gets a plain train tile.
const logoHtml = (operator) => (operator && operator.logo !== false
  ? `<img class="ui-lug-logo" src="${import.meta.env.BASE_URL}img/trains/${esc(operator.slug)}.webp" alt="" width="28" height="28" loading="lazy" decoding="async">`
  : `<span class="ui-lug-logo ui-trn-nologo" aria-hidden="true">${icon('train', 16)}</span>`);

// `label` is HTML (the departure is two parts that each stay whole when the line breaks).
function endHtml(label, place, under, way = '') {
  return `<div class="ui-lug-stop">
        <span class="ui-lug-label">${label}</span>
        <span class="ui-trn-end">
          <span class="ui-lug-date">${esc(place)}${way}</span>
          ${under ? `<span class="ui-lug-place">${esc(under)}</span>` : ''}
        </span>
      </div>`;
}

function opensWords(leg) {
  const rule = leg.operator?.opens;
  const day = leg.opens ? [formatWeekdayDate(leg.opens), [rule?.time ? formatClock(rule.time) : '', text(rule?.zone)].filter(Boolean).join(' ')].filter(Boolean).join(', ') : '';
  return [day, ...parts(leg.operator?.opensNote)];
}

function factsHtml(leg, currency) {
  const operator = leg.operator;
  const reserve = leg.kind === 'reserve';
  const ahead = reserve && leg.state !== 'booked' && leg.state !== 'past';
  const fact = (value) => `<span class="ui-lug-fact">${esc(value)}</span>`;
  // The trip's own symbol is used for a fare in the trip's currency (or with none named).
  const fare = leg.fare ? moneyText(leg.fare.amount, leg.fare.currency || currency.code, !leg.fare.currency || leg.fare.currency === currency.code ? currency.symbol : undefined) : '';
  const fareNote = text(leg.fare?.note);
  const rows = [
    ['Fare', fare ? [`<span class="ui-lug-fact">${esc(fare)}${fareNote ? ` <span class="ui-trn-note">${esc(fareNote)}</span>` : ''}</span>`] : []],
    ['Seats', [leg.reservedOnly ? SEAT_WORDS.required : !reserve ? 'No reservation' : SEAT_WORDS[operator?.seat]].filter(Boolean).map(fact)],
    [leg.state === 'open' && leg.opens ? 'Opened' : 'Opens', (ahead ? opensWords(leg) : []).filter(Boolean).map(fact)],
    ['Book by', (ahead ? parts(operator?.last) : []).map(fact)],
    ['Pricing', [ahead ? PRICE_WORDS[operator?.price] : ''].filter(Boolean).map(fact)],
    [reserve ? 'Book at' : 'Buy at', (leg.state === 'past' ? [] : reserve ? [text(operator?.site?.name), text(operator?.counter)].filter(Boolean).concat(operator ? [] : ['The station']) : [text(operator?.counter) || 'The station']).map(fact)],
    ['Rail pass', [text(operator?.pass)].filter(Boolean).map(fact)],
    ['Reference', [text(leg.ref)].filter(Boolean).map(fact)],
  ];
  return rows.filter(([, values]) => values.length).map(([name, values]) => `<div class="ui-lug-row"><dt>${name}</dt><dd>${values.join('')}</dd></div>`).join('');
}

function actionsHtml(leg, canBook) {
  if (leg.kind !== 'reserve' || leg.state === 'past') return '';
  const site = leg.operator?.site;
  const link = site && !leg.booked ? `<a class="ui-prep-book ui-trn-site" href="${esc(site.url)}" target="_blank" rel="noopener noreferrer">${icon('ticket', 16)}<span>Book online</span></a>` : '';
  // Before sales open there is nothing to record as booked.
  const book = canBook && leg.id && leg.state !== 'soon' ? bookingActionHtml({ kind: 'stop', activityId: leg.id, booked: leg.booked, look: 'ui-prep-book', icon: icon(leg.booked ? 'edit' : 'check-circle', 16), words: leg.booked ? 'Edit booking' : 'I booked this' }) : '';
  return link || book ? `<div class="ui-trn-actions">${link}${book}</div>` : '';
}

const DAY = 86400000;
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

// The sale rail: one line from today to the day of travel with the day sales open on it or, once they
// are open, from that day to the day of travel with today on it. The filled point is the day to book
// from. It stands where the days put it; the stylesheet keeps its words clear of the other two. Up to the
// middle of the line its words run on from it; past the middle (--late) they hang back and end under it,
// so it can stand nearer the day of travel. The side of the line with two labels on it is in two halves.
// A screen reader gets the three days as one text (the label of the picture) and none of the drawing.
function railHtml(leg, today) {
  const soon = leg.state === 'soon';
  if (!leg.opens || !leg.date || !today || (!soon && leg.state !== 'open')) return '';
  const [start, middle] = soon ? [today, leg.opens] : [leg.opens, today];
  const length = daysBetween(start, leg.date);
  if (!(length > 0)) return '';
  // Never 0 or 100: a part of the line with no length would lose its share of the width.
  const before = Math.min(99, Math.max(1, Math.round((daysBetween(start, middle) / length) * 100)));
  const late = before > 50;
  // [the words drawn, the day, the words said]: "Opened" is the name of that day in the facts above.
  const opened = soon ? ['Sales open', leg.opens] : ['Opened', leg.opens, 'Sales opened'];
  const points = [...(soon ? [['Today', today], opened] : [opened, ['Today', today]]), ['Travel', leg.date]];
  const tick = ([name, day], i) => `<span class="ui-trn-tick${i === 1 ? ' ui-trn-tick--on' : ''}" aria-hidden="true"><span>${name}</span>${name === 'Today' ? '' : `<span class="ui-trn-day">${esc(formatWeekdayDate(day))}</span>`}</span>`;
  return `<div class="ui-trn-rail${late ? ' ui-trn-rail--late' : ''}" role="img" aria-label="${esc(points.map(([name, day, said]) => `${said || name} ${formatWeekdayDate(day)}`).join('; '))}" style="--a:${late ? before / 2 : before}fr;--b:${late ? 100 - before : (100 - before) / 2}fr">
        <span class="ui-trn-track" aria-hidden="true"><i class="ui-trn-dot"></i><i class="ui-trn-dash"></i><i class="ui-trn-dot ui-trn-dot--on"></i><i class="ui-trn-dash"></i><i class="ui-trn-dot"></i></span>
        ${points.map(tick).join('')}
      </div>`;
}

function legHtml(leg, canBook, currency, today) {
  const operator = leg.operator;
  const foot = `${railHtml(leg, today)}${actionsHtml(leg, canBook)}`;
  const way = `<span class="ui-lug-way" aria-hidden="true">${icon('chevron-right', 16)}</span>`;
  const when = [leg.date ? formatWeekdayDate(leg.date) : '', leg.depart ? formatClock(leg.depart) : ''].filter(Boolean);
  const leaves = when.map((part, i) => `<span class="ui-trn-when">${esc(part)}${i < when.length - 1 ? ',' : ''}</span>`).join(' ') || 'From';
  return `<li class="ui-lug-hop ui-trn-leg" data-state="${esc(leg.state)}">
      <div class="ui-trn-head">
        ${logoHtml(operator)}
        <span class="ui-trn-names">
          <span class="ui-trn-operator">${esc(operator ? text(operator.name) : 'Train')}</span>
          ${leg.service ? `<span class="ui-trn-service">${esc(text(leg.service))}</span>` : ''}
        </span>
        <span class="ui-trn-state">${leg.state === 'booked' ? icon('check', 14) : ''}${esc(stateWords(leg))}</span>
      </div>
      <div class="ui-lug-route">
        ${endHtml(leaves, text(leg.from) || 'Start', text(leg.station), way)}
        ${endHtml(esc(rideTime(leg.minutes)), text(leg.to), leg.via?.length ? `Via ${leg.via.map(text).join(', ')}` : '')}
      </div>
      <dl class="ui-lug-facts">${factsHtml(leg, currency)}</dl>
      ${foot ? `<div class="ui-trn-foot">${foot}</div>` : ''}
    </li>`;
}

/**
 * @param {object[]|undefined} legs  trainLegs(trip, { today })
 * @param {{ canBook?: boolean, currency?: { code?: string, symbol?: string }, today?: string }} [opts] canBook: the person may
 *   record a booking on this trip; currency: the trip's own, for the fares; today: the ISO day the legs were read on
 *   (without it no sale rail is drawn). ponytail: the caller reads the clock once for the legs and once for this, so
 *   a page drawn across midnight can set the rail a day off its pill until it is drawn again; pass one value if it shows.
 * @returns {string} '' for a plan with no train ride
 */
export function trainsHtml(legs, { canBook = false, currency = {}, today = '' } = {}) {
  const list = Array.isArray(legs) ? legs : [];
  if (!list.length) return '';
  const toBook = list.filter((leg) => leg.state === 'soon' || leg.state === 'open').length;
  const count = toBook ? `${toBook} to book` : list.some((leg) => leg.booked) ? 'All booked' : 'No booking needed';
  return `<section class="ui-res ui-trains" data-section="trains" aria-labelledby="ui-trains-title">
    <div class="ui-res-head">
      <span class="ui-res-icon" aria-hidden="true">${icon('train', 22)}</span>
      <div class="ui-res-intro">
        <h3 class="ui-res-title" id="ui-trains-title">Trains</h3>
        <p class="ui-res-count">${count}</p>
      </div>
    </div>
    <ul class="ui-lug-list" aria-labelledby="ui-trains-title">${list.map((leg) => legHtml(leg, canBook, currency, today)).join('')}</ul>
    <dl class="ui-trn-checked"><dt>Booking rules checked</dt><dd>${esc(RULES_CHECKED)}</dd></dl>
  </section>`;
}
