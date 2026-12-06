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

function legHtml(leg, canBook, currency) {
  const operator = leg.operator;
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
      ${actionsHtml(leg, canBook)}
    </li>`;
}

/**
 * @param {object[]|undefined} legs  trainLegs(trip, { today })
 * @param {{ canBook?: boolean, currency?: { code?: string, symbol?: string } }} [opts] canBook: the person may record a booking
 *   on this trip; currency: the trip's own, for the fares
 * @returns {string} '' for a plan with no train ride
 */
export function trainsHtml(legs, { canBook = false, currency = {} } = {}) {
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
    <ul class="ui-lug-list" aria-labelledby="ui-trains-title">${list.map((leg) => legHtml(leg, canBook, currency)).join('')}</ul>
    <dl class="ui-trn-checked"><dt>Booking rules checked</dt><dd>${esc(RULES_CHECKED)}</dd></dl>
  </section>`;
}
