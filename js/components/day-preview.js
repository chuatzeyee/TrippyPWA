// A day with proposed changes shown in place: the day's stops in time order (dayRows of
// js/lib/day-diff.js), a removed stop struck through and marked "Removed", an added stop in its slot
// marked "Added", a stop at another time or cost shown once with what it was. Drawn on the trip
// timeline's own row classes (td-activity, its time, dot and title, td-cost-badge), so the preview
// reads like the day it changes. Used by the concierge proposal (itinerary-chat-ui.js) and the
// re-plan sheet (replan-preview.js). Pure: HTML strings only. English only, like both callers.
import '../../css/components/day-preview.css';
import { esc } from '../views/shared/html.js';
import { formatClock, formatNumber, formatWeekdayDate } from '../lib/locale.js';
import { tripCurrencyCode, foreignCurrency } from '../lib/cost-sum.js';

/** The currency a trip's costs are shown in, as the trip page reads it (tripHeader in trip-detail.js). */
export function tripMoney(trip) {
  const ws = trip?.wizard_state;
  const dest = ws?.multiCity ? ws?.destinations?.[0] : ws?.destination;
  return { code: tripCurrencyCode(trip), symbol: dest?.currencySymbol || trip?.budget_currency_symbol || '$' };
}

// ponytail: the cost and the stacked clock are written again here, as activityCostLabel and
// activityTimeHtml of trip-detail.js write them. Ceiling: a third copy; export them from one place then.
function costText(activity, money) {
  const amount = Number(activity?.cost_amount) || 0;
  if (!amount) return 'Free';
  const code = foreignCurrency(activity, money.code);
  return code ? `${code} ${formatNumber(amount)}` : `${money.symbol || '$'}${formatNumber(amount)}`;
}

const clock = (time) => formatClock(String(time ?? '').trim());

function timeHtml(time) {
  const [hour, meridiem] = clock(time).split(' ');
  return /^[AP]M$/.test(meridiem || '') ? `${esc(hour)}<span class="td-activity-meridiem">${meridiem}</span>` : esc(clock(time));
}

const mark = (words, kind = '') => `<span class="dp-mark${kind ? ` dp-mark--${kind}` : ''}">${esc(words)}</span>`;

/** What a changed stop was, as one fact: "Was 1:30 PM", "Was $240", "Was 1:30 PM, $240". */
function wasText(row, money) {
  const parts = [row.retimed ? clock(row.was?.start_time) || 'no time' : '', row.repriced ? costText(row.was, money) : ''];
  return `Was ${parts.filter(Boolean).join(', ')}`;
}

// The words that say a row's change. Real text, so a screen reader hears it; the strike and the colour only repeat it.
const STATE_MARK = { added: () => mark('Added', 'added'), removed: () => mark('Removed'), changed: (row, money) => mark(wasText(row, money)) };

// Cells and marks are parted by a space: it shows nowhere (the row is a grid), and the row reads as
// words wherever its text is taken whole (a live region, a copy).
const spaced = (...parts) => parts.filter(Boolean).join(' ');

function stopHtml(row, { money, noteOf, markOf }) {
  const a = row.activity || {};
  const name = esc(a.title || a.venue_name || 'A stop');
  const note = noteOf?.(a) || '';
  // A removed stop shows no cost; a stop that is free says so only when that is the change.
  const priced = row.state !== 'removed' && (Number(a.cost_amount) > 0 || row.repriced);
  const marks = spaced(markOf?.(row), STATE_MARK[row.state]?.(row, money), priced ? `<span class="td-cost-badge">${esc(costText(a, money))}</span>` : '');
  const kinds = `${row.state === 'kept' ? '' : ` dp-stop--${row.state}`}${note ? ' dp-stop--noted' : ''}`;
  return `<li class="td-activity dp-stop${kinds}">${spaced(
    `<span class="td-activity-time">${timeHtml(a.start_time)}</span>`,
    '<span class="td-activity-dot"></span>',
    `<span class="td-activity-title">${row.state === 'removed' ? `<del>${name}</del>` : name}${note ? `<span class="dp-note">${esc(note)}</span>` : ''}</span>`,
    marks ? `<span class="dp-marks">${marks}</span>` : '',
  )}</li>`;
}

/**
 * One day block: the day's number, date and title as the day list writes them, then its stops.
 * @param {{ day: object, rows: object[] }} block  the day row (day_number, date, title) and its dayRows()
 * @param {{ money?: { code: string, symbol: string }, mark?: string, noteOf?: (activity: object) => string,
 *   markOf?: (row: object) => string }} [opts]  money: tripMoney(trip). mark: a fact at the right of the
 *   head ("No changes"). noteOf: words under a stop's title (escaped here). markOf: HTML of one more mark for a row, ahead of its own.
 */
export function dayBlockHtml({ day, rows }, { money = tripMoney(null), mark: headMark = '', noteOf, markOf } = {}) {
  const date = day?.date ? formatWeekdayDate(String(day.date).slice(0, 10)) : '';
  const head = spaced(
    `<span class="dp-num"><span class="dp-sr">Day</span> ${esc(day?.day_number)}</span>`,
    date ? `<span class="dp-date">${esc(date)}</span>` : '',
    day?.title ? `<span class="dp-name">${esc(day.title)}</span>` : '',
    headMark ? `<span class="dp-mark dp-head-mark">${esc(headMark)}</span>` : '',
  );
  return `<section class="dp-day"><h3 class="dp-head">${head}</h3>`
    + `<ol class="dp-stops">${(rows || []).map((row) => stopHtml(row, { money, noteOf, markOf })).join('')}</ol></section>`;
}
