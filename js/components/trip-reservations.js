// The Prep tab's booking list in view mode: the trip's bookingChecklist as cards grouped the way the
// plan grouped them, with a done count, the day each item belongs to and a Book button. Tickets between
// places from the counted groups come first, in a group of their own, and an item with no book-by date
// gets one from its note's lead time ("Book 2 months in advance"). The classic page's
// renderBookingChecklist (trip-detail.js) draws the same model (reservationGroups, reservationEntry) in
// its own markup; both write the same tick keys, so a tick made in one shows in the other. bindChecklist (trip-detail.js) binds every input[data-check-key] here.
import { esc, attr, plainDashes } from '../views/shared/html.js';
import { icon } from '../views/shared/icons.js';
import { formatWeekdayDate } from '../lib/locale.js';
import { safeUrl, deadlineInfo, isoToUtc, bookByDate, saysNoBookingNeeded } from '../lib/trip-extras.js';
import { checklistKey, legacyChecklistKey } from '../lib/tick-keys.js';

const OPEN_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>';

/** "Day 3, Sat 28 Nov" when the trip has a start date, else "Day 3". */
export function dayLabel(day, startDate) {
  const n = Number(day);
  if (!Number.isInteger(n) || n < 1) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate || '')) return `Day ${n}`;
  const [y, m, d] = startDate.split('-').map(Number);
  const when = new Date(Date.UTC(y, m - 1, d + n - 1)).toISOString().slice(0, 10);
  return `Day ${n}, ${formatWeekdayDate(when).replace(',', '')}`;
}

// Earliest book-by date first (the item's own or the one its note implies), then the day of the trip;
// items with neither keep their order.
function byBookByThenDay(entries, startDate) {
  const day = (it) => (Number.isInteger(Number(it?.day)) && Number(it.day) > 0 ? Number(it.day) : Infinity);
  return entries
    .map((entry, i) => ({ entry, i, t: isoToUtc(bookByDate(entry.it, startDate)) }))
    .sort((a, b) => {
      if (a.t !== null && b.t !== null) return a.t - b.t || a.i - b.i;
      if (a.t !== null) return -1;
      if (b.t !== null) return 1;
      return day(a.entry.it) - day(b.entry.it) || a.i - b.i;
    })
    .map(({ entry }) => entry);
}

// Travel between places, read from the label: a flight number ("AY 531", "U2 8421"), or a mode of
// transport with a route ("VR Express Train Helsinki to Tampere", "Flight LIS to RAK"). Tours, cruises
// and rides are outings, not travel.
// A year ("GP 2026", "Q2 2027") or a range ("EU 18-25") is no flight number.
const FLIGHT_NO = /\b(?:[A-Z]{2}|[A-Z]\d|\d[A-Z])\s?(?!(?:19|20)\d{2}\b)\d{2,4}\b(?![-\u2013+%])/;
const MODE = /\b(?:flights?|trains?|rail(?:way)?|ferry|ferries|coach|bus(?:es)?|plane|shinkansen|eurostar)\b/i;
const ROUTE = /\p{Lu}[\p{L}'.-]*\s+(?:to|\u2192)\s+\p{Lu}|\b(?:from|between)\s+\p{Lu}|\b[A-Z]{3}\s*(?:-|\u2013|>|\u2192)\s*[A-Z]{3}\b/u;
const OUTING = /\b(?:tours?|cruises?|rides?|sightseeing|safari|excursions?|hop[- ]on)\b/i;

/** Whether a checklist item is a ticket between places (a flight, train, ferry, coach or bus). */
export function isTransportItem(it) {
  const label = String(it?.label || '');
  if (!label.trim() || OUTING.test(label)) return false;
  return FLIGHT_NO.test(label) || (MODE.test(label) && ROUTE.test(label));
}

// "MUST BOOK AHEAD" and "Must Book Ahead" both read "Must book ahead".
const sentenceCase = (words) => {
  const t = String(words || '').trim().toLowerCase();
  return t ? t[0].toUpperCase() + t.slice(1) : '';
};

/**
 * What one entry shows, worked out once for both lists (view mode here, renderBookingChecklist on the
 * classic page): its tick key and state, its text with dashes made plain, its day, its book-by chip
 * and a safe booking address.
 * @param {{ group: string, it: object }} entry  from reservationGroups
 * @param {{ stored?: Record<string, boolean>, startDate?: string, today?: Date }} [opts]
 * @returns {{ key: string, done: boolean, label: string, note: string, day: string,
 *   due: { label: string, state: string }|null, url: string }}
 */
export function reservationEntry({ group, it }, { stored = {}, startDate = '', today = new Date() } = {}) {
  const key = checklistKey(group, it);
  const legacy = legacyChecklistKey(it);
  return {
    key,
    done: key in stored ? Boolean(stored[key]) : Boolean(legacy && stored[legacy]),
    label: plainDashes(it.label),
    note: it.note ? plainDashes(it.note) : '',
    day: dayLabel(it.day, startDate),
    due: deadlineInfo(bookByDate(it, startDate), today),
    url: safeUrl(it.url),
  };
}

// An item the plan lists but whose note says it needs no booking: no box, no count, its link if any.
function infoItemHtml(entry, ctx) {
  const { label, note, day, url } = reservationEntry(entry, ctx);
  return `<li class="ui-res-item ui-res-item--info">
      <span class="ui-res-check"><span class="ui-res-info" aria-hidden="true">${icon('info', 18)}</span><span class="ui-res-name">${esc(label)}</span></span>
      ${note ? `<p class="ui-res-note">${esc(note)}</p>` : ''}
      ${day || url ? `<span class="ui-res-foot">
        <span class="ui-res-tags">${day ? `<span class="ui-res-tag">${icon('calendar', 14)}${esc(day)}</span>` : ''}</span>
        ${url ? `<a class="ui-res-book" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Website<span class="ui-vh">: ${esc(label)} (opens in a new tab)</span>${OPEN_ICON}</a>` : ''}
      </span>` : ''}
    </li>`;
}

function itemHtml(entry, ctx, counted) {
  const { key, done, label, note, day, due, url } = reservationEntry(entry, ctx);
  const tags = [
    day ? `<span class="ui-res-tag">${icon('calendar', 14)}${esc(day)}</span>` : '',
    due ? `<span class="ui-res-tag" data-due="${esc(due.state)}">${icon('clock', 14)}${esc(due.label)}${due.state === 'overdue' ? ', overdue' : ''}</span>` : '',
  ].join('');
  return `<li class="ui-res-item${done ? ' is-done' : ''}">
      <label class="ui-res-check"><input type="checkbox"${attr('data-check-key', key)}${attr('data-res-counted', counted)}${attr('checked', done)}><span class="ui-res-name">${esc(label)}</span></label>
      ${note ? `<p class="ui-res-note">${esc(note)}</p>` : ''}
      ${tags || url ? `<span class="ui-res-foot">
        <span class="ui-res-tags">${tags}</span>
        ${url ? `<a class="ui-res-book" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${counted ? 'Book online' : 'Website'}<span class="ui-vh">: ${esc(label)} (opens in a new tab)</span>${OPEN_ICON}</a>` : ''}
      </span>` : ''}
    </li>`;
}

// The groups as shown: the counted groups' tickets between places first, under a title of their own,
// then the plan's groups without them. Every entry keeps the name of the group it came from, which its
// tick key is built from (the Reservations area in js/lib/readiness.js counts by that key).
function shownGroups(used) {
  // The groups the Reservations area counts (readiness.js reservationItems): the "must" ones, or every
  // group when none is. The others are extras, listed but outside the count.
  const must = used.filter((g) => /must/i.test(String(g.group || '')));
  const counts = (g) => (must.length ? must.includes(g) : true);
  const plan = used.map((g) => ({
    title: sentenceCase(g.group) || 'To book',
    counted: counts(g),
    entries: g.items.map((it) => ({ group: g.group, it })),
  }));
  const isTravel = (g, entry) => g.counted && isTransportItem(entry.it);
  // An optional item whose note says no booking is needed is no booking: it moves to "Good to know".
  const isInfo = (g, entry) => !g.counted && saysNoBookingNeeded(entry.it?.note);
  const travel = plan.flatMap((g) => g.entries.filter((entry) => isTravel(g, entry)));
  const info = plan.flatMap((g) => g.entries.filter((entry) => isInfo(g, entry)));
  const rest = plan
    .map((g) => ({ ...g, entries: g.entries.filter((entry) => !isTravel(g, entry) && !isInfo(g, entry)) }))
    .filter((g) => g.entries.length > 0);
  return [
    ...(travel.length ? [{ title: 'Getting between cities', counted: true, entries: travel }] : []),
    ...rest,
    ...(info.length ? [{ title: 'Good to know', counted: false, info: true, entries: info }] : []),
  ];
}

/**
 * The checklist as both lists show it, in display order: tickets between places from the counted
 * groups first, then the plan's groups (sentence-cased), then "Good to know"; each group's entries
 * sorted by book-by date, then by day. Each entry keeps the name of the group it came from, which its
 * tick key is built from.
 * @param {Array<{ group: string, items: object[] }>|undefined} groups  trip.extras.bookingChecklist
 * @param {{ startDate?: string }} [opts]
 * @returns {Array<{ title: string, counted: boolean, info: boolean, entries: Array<{ group: string, it: object }> }>}
 *   [] when the plan has nothing to book
 */
export function reservationGroups(groups, { startDate = '' } = {}) {
  if (!Array.isArray(groups)) return [];
  const used = groups.filter((g) => Array.isArray(g?.items) && g.items.length > 0);
  return shownGroups(used).map((g) => ({
    title: g.title,
    counted: g.counted,
    info: Boolean(g.info),
    entries: byBookByThenDay(g.entries, startDate),
  }));
}

/**
 * @param {Array<{ group: string, items: object[] }>|undefined} groups  trip.extras.bookingChecklist
 * @param {{ stored?: Record<string, boolean>, startDate?: string, today?: Date }} [opts] stored: the
 *   checklist ticks; today: the day book-by dates are measured from (tests)
 * @returns {string} '' when the plan has nothing to book
 */
export function reservationsHtml(groups, { stored = {}, startDate = '', today = new Date() } = {}) {
  const shown = reservationGroups(groups, { startDate });
  if (shown.length === 0) return '';
  const ctx = { stored, startDate, today };
  const body = shown.map((g, i) => {
    const items = g.entries.map((entry) => (g.info ? infoItemHtml(entry, ctx) : itemHtml(entry, ctx, g.counted))).join('');
    const kind = g.info ? ' ui-res-group--info' : g.counted ? '' : ' ui-res-group--extra';
    const tag = g.counted || g.info ? '' : '<span class="ui-res-opt">Optional</span>';
    return `<div class="ui-res-group${kind}">
      <h4 class="ui-res-group-title" id="ui-res-g${i}"><span>${esc(g.title)}${tag}</span>${g.info ? '' : '<span class="ui-res-group-n" data-res-count></span>'}</h4>
      <ul class="ui-res-list" aria-labelledby="ui-res-g${i}">${items}</ul>
    </div>`;
  }).join('');
  return `<section class="ui-res" data-section="checklist" aria-labelledby="ui-res-title">
    <div class="ui-res-head">
      <span class="ui-res-icon" aria-hidden="true">${icon('ticket', 22)}</span>
      <div class="ui-res-intro">
        <h3 class="ui-res-title" id="ui-res-title">Bookings to make</h3>
        <p class="ui-res-count" data-res-count></p>
      </div>
    </div>
    <p class="ui-res-alert" role="status" hidden></p>
    <span class="ui-res-bar" aria-hidden="true"><i></i></span>
    ${body}
  </section>`;
}

/**
 * Writes the counts and the bar from the boxes as they are: on mount and after every tick.
 * @param {Element|null} root  the .ui-res section
 */
export function syncReservationCounts(root) {
  if (!root) return;
  const count = (scope) => {
    const boxes = [...scope.querySelectorAll('input[data-check-key]')];
    return { done: boxes.filter((b) => b.checked).length, total: boxes.length };
  };
  const boxes = [...root.querySelectorAll('input[data-res-counted]')];
  const all = { done: boxes.filter((b) => b.checked).length, total: boxes.length };
  const extra = root.querySelectorAll('.ui-res-group--extra input[data-check-key]').length;
  const head = root.querySelector('.ui-res-count');
  const more = extra ? `, plus ${extra} optional` : '';
  if (head) head.textContent = all.done === all.total ? `All ${all.total} booked${more}` : `${all.done} of ${all.total} booked${more}`;
  root.style.setProperty('--ui-res-share', String(all.total ? all.done / all.total : 0));
  root.classList.toggle('is-ready', all.total > 0 && all.done === all.total);
  root.classList.toggle('is-empty', all.done === 0);
  // Counted items still open whose book-by date has passed: said once at the top, so a column of
  // overdue chips is explained rather than alarming.
  const late = boxes.filter((b) => !b.checked && b.closest('.ui-res-item')?.querySelector('[data-due="overdue"]')).length;
  const alert = root.querySelector('.ui-res-alert');
  if (alert) {
    alert.hidden = late === 0;
    alert.textContent = late === 1 ? '1 booking is past its suggested book-by date. Book it first.'
      : `${late} bookings are past their suggested book-by date. Book these first.`;
  }
  root.querySelectorAll('.ui-res-group').forEach((group) => {
    const { done, total } = count(group);
    const n = group.querySelector('.ui-res-group-n');
    if (n) n.textContent = `${done}/${total}`;
  });
}
