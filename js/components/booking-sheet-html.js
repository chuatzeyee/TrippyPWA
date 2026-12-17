// The booking sheet's markup and the rules around it (spec 003, contracts/booking-sheet-ui.md): which
// item a request opens, what the form is pre-filled with, how the fields are read back into the
// shapes booking-repository.js writes, and the buttons that open the sheet from the page. Pure: the
// DOM side (focus, place search, saving) is in booking-sheet.js.
import { esc, attr, cls } from '../views/shared/html.js';
import { TRANSPORT_MODES } from '../lib/journey.js';
import { formatWeekdayDate, to12h } from '../lib/locale.js';
import { isBookedStay } from '../lib/trip-extras.js';
import { parseLegTime, legTimes } from '../../supabase/functions/_shared/booking-facts.mjs';

export const SHEET_TITLES = Object.freeze({
  stay: 'Your stay', stayNew: 'A stay you booked', flight: 'Your flight', ground: 'Your journey', stop: 'Your booking', stopNew: 'Add a booking',
});
const WAY_WORDS = { outbound: 'Outbound', inbound: 'Return' };
const STOP_CATEGORIES = [['food', 'Table'], ['culture', 'Ticket'], ['entertainment', 'Show']];
const MODES = TRANSPORT_MODES.filter((mode) => mode !== 'car' && mode !== 'taxi');

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const text = (value) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');
/** Outline icons for booking actions, drawn like the outline search icons beside them. */
const strokeIcon = (inner) => `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
export const BOOK_ICON = strokeIcon('<circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/>');
export const EDIT_ICON = strokeIcon('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>');

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_WORDS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ===== Leg times =====
// Read with the shared reader (booking-facts.mjs: forms, imports, the chat, ISO) and saved in the
// words the flight card shows and imports write: "Wed 13 Jan 06:10, SIN T1".

const tripRange = (trip) => ({ start: text(trip?.start_date), end: text(trip?.end_date) });

/** The date, time and place of a stored leg time; `raw` is kept for text that is not a time. */
export function splitLegTime(value, trip) {
  const raw = text(value);
  return { ...parseLegTime(raw, tripRange(trip)), raw };
}

/** The stored leg time for what the form holds; with no date the old text stands. */
export function joinLegTime({ date = '', time = '', place = '' } = {}, raw = '') {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text(date));
  if (!m) return text(raw);
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const when = `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH_WORDS[d.getUTCMonth()]}${text(time) ? ` ${text(time)}` : ''}`;
  return text(place) ? `${when}, ${text(place)}` : when;
}

// ===== Which item a request opens, and its pre-filled values =====

const routeEnds = (route) => {
  const stops = text(route).split(/\s*(?:>|\u2192|->)\s*/).map((s) => s.trim()).filter(Boolean);
  return stops.length > 1 ? [stops[0], stops[stops.length - 1]] : ['', ''];
};
const findStop = (trip, activityId) => {
  for (const day of trip?.itinerary_days || []) {
    const activity = (day.activities || []).find((a) => a.id === activityId);
    if (activity) return { day, activity };
  }
  return null;
};
const isMultiCity = (trip) => new Set((trip?.extras?.accommodation || []).map((a) => text(a?.city)).filter(Boolean)).size > 1;

function stayModel(trip, { index, isNew = false, city = '', name = '' }) {
  const list = Array.isArray(trip?.extras?.accommodation) ? trip.extras.accommodation : [];
  const single = !isMultiCity(trip);
  // A trip of one day still has its night: a stay that checks out the day it checks in holds none.
  const lastNight = text(trip?.end_date) === text(trip?.start_date) && /^\d{4}-\d{2}-\d{2}$/.test(text(trip?.end_date)) ? new Date(Date.parse(`${text(trip.end_date)}T00:00:00Z`) + 86400000).toISOString().slice(0, 10) : text(trip?.end_date);
  const tripDates = { checkIn: single ? text(trip?.start_date) : '', checkOut: single ? lastNight : '' };
  if (isNew) {
    return { variant: 'stay', isNew: true, title: SHEET_TITLES.stayNew, values: { name: text(name).slice(0, 120), address: '', ...tripDates, bookingRef: '', url: '', booked: true, city: text(city) } };
  }
  const stay = list[index];
  if (!Number.isInteger(index) || !isObject(stay)) return null;
  return {
    variant: 'stay', index, isNew: false, title: SHEET_TITLES.stay,
    values: {
      name: text(stay.name), address: text(stay.address),
      checkIn: text(stay.checkIn) || tripDates.checkIn, checkOut: text(stay.checkOut) || tripDates.checkOut,
      bookingRef: text(stay.bookingRef), url: text(stay.url), booked: true, city: text(stay.city),
    },
  };
}

function legModel(trip, kind, way) {
  if (!WAY_WORDS[way]) return null;
  const legs = kind === 'flight' ? trip?.extras?.flights : trip?.extras?.transport;
  const leg = isObject(legs?.[way]) ? legs[way] : {};
  // legTimes: an arrival written as a time alone ("17:00, CTS") is on the departure day.
  const both = legTimes(leg, tripRange(trip));
  const depart = { ...both.depart, raw: text(leg.depart) };
  const arrive = { ...both.arrive, raw: text(leg.arrive) };
  const dayOf = way === 'outbound' ? text(trip?.start_date) : text(trip?.end_date);
  const when = { departDate: depart.date || dayOf, departTime: depart.time, arriveDate: arrive.date, arriveTime: arrive.time, departRaw: depart.raw, arriveRaw: arrive.raw };
  const title = `${kind === 'flight' ? SHEET_TITLES.flight : SHEET_TITLES.ground}, ${WAY_WORDS[way].toLowerCase()}`;
  if (kind === 'flight') {
    const [from, to] = routeEnds(leg.route);
    return {
      variant: 'flight', way, title,
      values: {
        airline: text(leg.airline), flightNumber: text(leg.flightNumber), ...when,
        departCode: depart.place || from, arriveCode: arrive.place || to,
        bookingRef: text(leg.bookingRef), seats: text(leg.seats), baggage: text(leg.baggage), manageUrl: text(leg.manageUrl), booked: true,
      },
    };
  }
  return {
    variant: 'ground', way, title,
    values: {
      mode: text(leg.mode) || 'train', operator: text(leg.operator), service: text(leg.service), from: text(leg.from), to: text(leg.to), ...when,
      departPlace: depart.place || text(leg.from), arrivePlace: arrive.place || text(leg.to), bookingRef: text(leg.bookingRef), booked: true,
    },
  };
}

function stopModel(trip, { activityId }) {
  const found = findStop(trip, activityId);
  if (!found) return null;
  const { day, activity } = found;
  const b = isObject(activity.booking) ? activity.booking : {};
  return {
    variant: 'stop', activityId, isNew: false, title: SHEET_TITLES.stop,
    values: {
      name: text(b.name) || text(activity.venue_name) || text(activity.title), time: text(b.time) || text(activity.start_time).slice(0, 5),
      party: Number.isInteger(b.party) ? b.party : '', ref: text(b.ref), url: text(b.url), booked: true, day: Number(day.day_number),
    },
  };
}

/**
 * What the sheet shows for a request, or null when the item is not in the trip.
 * @param {object} trip
 * @param {{ kind: 'stay'|'flight'|'ground'|'stop'|'stop-new', index?: number, isNew?: boolean, city?: string,
 *   way?: 'outbound'|'inbound', activityId?: string, label?: string, day?: number, checkKey?: string }} request
 */
export function sheetModel(trip, request = {}) {
  const { kind } = request;
  if (kind === 'stay') return stayModel(trip, request);
  if (kind === 'flight' || kind === 'ground') return legModel(trip, kind, request.way);
  if (kind === 'stop') return stopModel(trip, request);
  if (kind === 'stop-new') {
    const days = trip?.itinerary_days || [];
    const day = days.some((d) => Number(d.day_number) === Number(request.day)) ? Number(request.day) : Number(days[0]?.day_number) || 1;
    return {
      variant: 'stop', isNew: true, title: SHEET_TITLES.stopNew, checkKey: text(request.checkKey),
      values: { name: text(request.label), time: '', party: '', ref: '', url: '', booked: true, day, category: 'food', address: '' },
    };
  }
  return null;
}

/**
 * What a Prep row opens: the first stay or leg not booked yet (else the first), or a new booking.
 * @param {object} trip
 * @param {string} target  the row's section: 'accommodation' or 'stay', 'flights', 'transport', 'checklist'
 */
export function prepRequest(trip, target) {
  const extras = trip?.extras || {};
  if (target === 'stay' || target === 'accommodation') {
    const list = Array.isArray(extras.accommodation) ? extras.accommodation : [];
    if (!list.length) return { kind: 'stay', isNew: true, city: '' };
    const open = list.findIndex((a) => isObject(a) && !isBookedStay(a));
    return { kind: 'stay', index: open >= 0 ? open : 0 };
  }
  if (target === 'flights' || target === 'transport') {
    const legs = (target === 'flights' ? extras.flights : extras.transport) || {};
    const way = ['outbound', 'inbound'].find((w) => isObject(legs[w]) && !(legs[w].booked || text(legs[w].bookingRef))) || 'outbound';
    return { kind: target === 'flights' ? 'flight' : 'ground', way };
  }
  if (target === 'checklist' || target === 'reservations') return { kind: 'stop-new' };
  return null;
}

// ===== Reading the form back =====

/**
 * The fields the repository takes, from the form.
 * @param {'stay'|'flight'|'ground'|'stop'} variant
 * @param {(name: string) => string|boolean} read  a field's value; checkboxes give a boolean
 * @param {{ depart?: string, arrive?: string }} [raw]  stored leg times the form could not show
 */
export function readSheetValues(variant, read, raw = {}) {
  const get = (name) => text(read(name));
  const booked = Boolean(read('booked'));
  if (variant === 'stay') {
    return { name: get('name'), address: get('address'), checkIn: get('checkIn'), checkOut: get('checkOut'), bookingRef: get('bookingRef'), url: get('url'), booked };
  }
  if (variant === 'flight') {
    return {
      airline: get('airline'), flightNumber: get('flightNumber').toUpperCase(),
      depart: joinLegTime({ date: get('departDate'), time: get('departTime'), place: get('departCode').toUpperCase() }, raw.depart),
      arrive: joinLegTime({ date: get('arriveDate'), time: get('arriveTime'), place: get('arriveCode').toUpperCase() }, raw.arrive),
      bookingRef: get('bookingRef'), seats: get('seats'), baggage: get('baggage'), manageUrl: get('manageUrl'), booked,
    };
  }
  if (variant === 'ground') {
    return {
      mode: get('mode'), operator: get('operator'), service: get('service'), from: get('from'), to: get('to'),
      depart: joinLegTime({ date: get('departDate'), time: get('departTime'), place: get('departPlace') }, raw.depart),
      arrive: joinLegTime({ date: get('arriveDate'), time: get('arriveTime'), place: get('arrivePlace') }, raw.arrive),
      bookingRef: get('bookingRef'), booked,
    };
  }
  const out = { name: get('name'), time: get('time'), party: get('party'), ref: get('ref'), url: get('url'), booked };
  return get('day') ? { ...out, day: Number(get('day')), category: get('category') } : out;
}

/** The dates (YYYY-MM-DD) that fall before the trip starts or after it ends. */
export function datesOutsideTrip(trip, dates) {
  const start = text(trip?.start_date);
  const end = text(trip?.end_date);
  if (!start || !end) return [];
  return dates.map((d) => text(d).slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && (d < start || d > end));
}

/** The dates of a form's values worth checking against the trip. */
export function sheetDates(variant, values, trip) {
  if (variant === 'stay') return [values.checkIn, values.checkOut];
  if (variant === 'flight' || variant === 'ground') return [splitLegTime(values.depart, trip).date, splitLegTime(values.arrive, trip).date];
  return [];
}

/** The warning for dates outside the trip; '' when there are none. */
export function datesWarningText(trip, dates) {
  const outside = datesOutsideTrip(trip, dates);
  if (!outside.length) return '';
  return `${outside.map(formatWeekdayDate).join(' and ')} ${outside.length === 1 ? 'is' : 'are'} outside your trip dates. You can still save.`;
}

// ===== Markup =====

function field(key, name, label, value, { type = 'text', half = false, extra = '', inputAttrs = '' } = {}) {
  const id = `${key}-${name}`;
  // The label wraps its input, so the whole field (words and box) is one tap target.
  return `<div class="${cls('bk-field', { 'bk-field--half': half })}">
      <label class="bk-field-in" for="${id}"><span class="bk-label">${esc(label)}</span><input class="bk-input" type="${type}" id="${id}" name="${name}"${attr('value', value ?? '')}${inputAttrs}></label>${extra}
    </div>`;
}

function select(key, name, label, value, options, { half = false } = {}) {
  const id = `${key}-${name}`;
  const opts = options.map(([v, words]) => `<option${attr('value', v)}${attr('selected', String(v) === String(value))}>${esc(words)}</option>`).join('');
  return `<div class="${cls('bk-field', { 'bk-field--half': half })}">
      <label class="bk-field-in" for="${id}"><span class="bk-label">${esc(label)}</span><select class="bk-input" id="${id}" name="${name}">${opts}</select></label>
    </div>`;
}

const row = (...cells) => `<div class="bk-row">${cells.join('')}</div>`;
const placeList = '<div class="bk-places" data-place-results role="listbox" aria-label="Places found" hidden></div>';
const searchAttrs = ' autocomplete="off" data-place-search';

function bookedBox(key, checked) {
  const id = `${key}-booked`;
  return `<label class="bk-check" for="${id}"><input type="checkbox" id="${id}" name="booked"${attr('checked', Boolean(checked))}><span>Booked</span></label>`;
}

function stayFields(key, model) {
  const v = model.values;
  return `${field(key, 'name', 'Name', v.name, { inputAttrs: ' required maxlength="120" autocomplete="off"' })}
    ${field(key, 'address', 'Address', v.address, { inputAttrs: `${searchAttrs} maxlength="300" placeholder="Search for the place"`, extra: placeList })}
    ${row(field(key, 'checkIn', 'Check-in', v.checkIn, { type: 'date', half: true }), field(key, 'checkOut', 'Check-out', v.checkOut, { type: 'date', half: true }))}
    ${row(field(key, 'bookingRef', 'Confirmation number', v.bookingRef, { half: true, inputAttrs: ' maxlength="40" autocomplete="off"' }), field(key, 'url', 'Link', v.url, { type: 'url', half: true, inputAttrs: ' placeholder="https://"' }))}
    ${model.isNew ? '' : '<button type="button" class="bk-link" data-book-else>I booked something else</button>'}`;
}

function whenFields(key, v, side, words, placeName, placeLabel) {
  return `<fieldset class="bk-when"><legend class="bk-label">${esc(words)}</legend>${row(
    field(key, `${side}Date`, 'Date', v[`${side}Date`], { type: 'date', half: true }),
    field(key, `${side}Time`, 'Time', v[`${side}Time`], { type: 'time', half: true, inputAttrs: ' step="60"' }),
  )}${field(key, placeName, placeLabel, v[placeName], { inputAttrs: placeName.endsWith('Code') ? ' maxlength="3" autocapitalize="characters" autocomplete="off"' : ' maxlength="120"' })}</fieldset>`;
}

function flightFields(key, { values: v }) {
  return `${row(field(key, 'airline', 'Airline', v.airline, { half: true }), field(key, 'flightNumber', 'Flight number', v.flightNumber, { half: true, inputAttrs: ' maxlength="20" autocapitalize="characters"' }))}
    ${whenFields(key, v, 'depart', 'Departs', 'departCode', 'Airport and terminal')}
    ${whenFields(key, v, 'arrive', 'Arrives', 'arriveCode', 'Airport and terminal')}
    ${row(field(key, 'bookingRef', 'Confirmation number', v.bookingRef, { half: true, inputAttrs: ' maxlength="40" autocomplete="off"' }), field(key, 'seats', 'Seats', v.seats, { half: true }))}
    ${row(field(key, 'baggage', 'Bags', v.baggage, { half: true }), field(key, 'manageUrl', 'Manage booking link', v.manageUrl, { type: 'url', half: true, inputAttrs: ' placeholder="https://"' }))}`;
}

function groundFields(key, { values: v }) {
  const modes = MODES.map((m) => [m, m.charAt(0).toUpperCase() + m.slice(1)]);
  return `${row(select(key, 'mode', 'By', v.mode, modes, { half: true }), field(key, 'operator', 'Operator', v.operator, { half: true }))}
    ${field(key, 'service', 'Service or train number', v.service)}
    ${row(field(key, 'from', 'From', v.from, { half: true }), field(key, 'to', 'To', v.to, { half: true }))}
    ${whenFields(key, v, 'depart', 'Departs', 'departPlace', 'Station or stop')}
    ${whenFields(key, v, 'arrive', 'Arrives', 'arrivePlace', 'Station or stop')}
    ${field(key, 'bookingRef', 'Reference', v.bookingRef, { inputAttrs: ' maxlength="40" autocomplete="off"' })}`;
}

function stopFields(key, model, trip) {
  const v = model.values;
  const days = (trip?.itinerary_days || []).map((d) => [d.day_number, `Day ${d.day_number}${d.date ? `, ${formatWeekdayDate(d.date)}` : ''}`]);
  const fresh = model.isNew
    ? `${row(select(key, 'day', 'Day', v.day, days, { half: true }), select(key, 'category', 'What', v.category, STOP_CATEGORIES, { half: true }))}
      ${field(key, 'address', 'Where', v.address, { inputAttrs: `${searchAttrs} maxlength="300" placeholder="Search for the place"`, extra: placeList })}`
    : '';
  return `${field(key, 'name', model.isNew ? 'Name' : 'What you booked', v.name, { inputAttrs: ' maxlength="120" autocomplete="off"' })}
    ${fresh}
    ${row(field(key, 'time', 'Time', v.time, { type: 'time', half: true, inputAttrs: ' step="60"' }), field(key, 'party', 'People', v.party, { type: 'number', half: true, inputAttrs: ' min="1" max="99" inputmode="numeric"' }))}
    ${row(field(key, 'ref', 'Confirmation number', v.ref, { half: true, inputAttrs: ' maxlength="40" autocomplete="off"' }), field(key, 'url', 'Link', v.url, { type: 'url', half: true, inputAttrs: ' placeholder="https://"' }))}`;
}

const FIELDS = { stay: stayFields, flight: flightFields, ground: groundFields, stop: stopFields };

/**
 * The sheet: a backdrop and the dialog, two siblings for <body>.
 * @param {ReturnType<typeof sheetModel>} model
 * @param {{ id: string, trip: object }} opts  id makes the element ids unique
 */
export function bookingSheetHtml(model, { id = 'bk', trip } = {}) {
  if (!model || !FIELDS[model.variant]) return '';
  const key = String(id).replace(/[^\w-]+/g, '-');
  return `<div class="modal-backdrop" data-book-backdrop></div>
    <form class="modal bk-sheet" role="dialog" aria-modal="true" aria-labelledby="${key}-title" data-book-sheet${attr('data-variant', model.variant)} novalidate>
      <div class="modal-header"><h2 class="modal-title" id="${key}-title" tabindex="-1">${esc(model.title)}</h2></div>
      <div class="modal-body bk-body">
        ${FIELDS[model.variant](key, model, trip)}
        ${bookedBox(key, model.values.booked)}
        <p class="bk-warning" data-book-warning role="status" hidden></p>
        <p class="bk-error" data-book-error role="alert" hidden></p>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn--ghost modal-btn" data-book-cancel>Cancel</button>
        <button type="submit" class="btn btn--primary modal-btn" data-book-save>Save</button>
      </div>
    </form>`;
}

const ACTION_WORDS = { stop: 'I booked this', 'stop-new': 'Book', prep: 'Add details' };

/**
 * A button that opens the sheet. The page binds one click handler for all of them (booking-sheet.js).
 * @param {{ kind: string, index?: number, way?: string, activityId?: string, label?: string, day?: number,
 *   checkKey?: string, target?: string, booked?: boolean, words?: string }} opts
 */
export function bookingActionHtml({ kind, index, way, activityId, label, day, checkKey, target, booked = false, words, look = '', icon = '' } = {}) {
  const said = words || (booked ? 'Edit booking' : ACTION_WORDS[kind] || 'I booked this');
  // `look`: the class of the buttons beside it (a stop's "Alternatives", a stay's links), so the row
  // stays one family; clicks are bound by data-book, not by class.
  return `<button type="button" class="${look ? cls(look, { 'bk-action--booked': booked }) : cls('bk-action', { 'bk-action--booked': booked })}"${attr('data-book', kind)}${attr('data-book-index', Number.isInteger(index) ? index : null)}${attr('data-book-way', way || null)}${attr('data-book-activity', activityId || null)}${attr('data-book-label', label || null)}${attr('data-book-day', Number.isInteger(Number(day)) && day ? day : null)}${attr('data-book-check', checkKey || null)}${attr('data-book-target', target || null)}>${icon}${esc(said)}</button>`; // icon: trusted markup from the caller's icon set
}

/** The "Booked" line on a booked stop: the badge, its time, the party and the reference. */
export function stopBookingHtml(activity) {
  const b = activity?.booking;
  if (!isObject(b) || !b.booked) return '';
  const parts = [text(b.time) ? to12h(text(b.time)) : '', Number.isInteger(b.party) ? `${b.party} ${b.party === 1 ? 'person' : 'people'}` : ''].filter(Boolean);
  const ref = text(b.ref).slice(0, 40);
  return `<div class="td-booking-row bk-stop-booked"><span class="td-booked-badge">Booked</span>${parts.length ? `<span class="bk-stop-when">${esc(parts.join(', '))}</span>` : ''}${ref ? `<span class="td-booking-ref">Ref <span class="td-booking-ref-code">${esc(ref)}</span></span>` : ''}</div>`;
}
