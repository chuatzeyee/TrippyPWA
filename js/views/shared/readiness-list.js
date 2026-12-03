// "Before you go" (blueprint 2.2, 4.2, 7.3): the readiness list, the chip, the meter and the Prep
// tab's card. All four are drawn from one Readiness object, so the page shows one count. The landing
// rows never write a tick; the Prep card's checkboxes do, through data-tick-key. Owner: F5.
import { attr, cls, esc, plainDashes as plain, safeHref, visuallyHidden } from './html.js';
import { icon } from './icons.js';

const TITLE = 'Before you go';
const STATE_WORDS = { done: 'Done:', todo: 'To do:', checking: 'Checking:' };
const STATE_ICONS = { done: 'check', todo: '', checking: 'clock' };
const DUE_STATES = ['overdue', 'soon', 'later'];
const HEADINGS = ['h2', 'h3', 'h4'];

const stateOf = (item) => (Object.hasOwn(STATE_WORDS, item.state) ? item.state : 'todo');
const slug = (value) => String(value ?? '').replace(/[^\w-]+/g, '-');
const countAttrs = (readiness) => `${attr('data-ready-done', readiness.done)}${attr('data-ready-total', readiness.total)}`;
// Ticks are saved with the trip since spec 003, so there is no device note to show any more.
const deviceNote = () => '';

/** The control that opens a row's section card or the Prep tab; the controller keeps aria-expanded in step. */
function jumpButton(item, focusKey, label = item.actionLabel, key = '') {
  return `<button type="button" class="ui-ready-action"${attr('data-key', key || null)}${attr('data-section-jump', item.target)}${attr('aria-controls', `td-section-${item.target}`)} aria-expanded="false"${attr('data-focus-key', focusKey)}><span>${esc(label)}</span>${icon('chevron-right', 16)}</button>`;
}

/**
 * The meter: one cell per applicable area, the done ones filled.
 * @param {import('../contract.js').Readiness|null} readiness
 * @param {{ silent?: boolean }} [opts] silent: a picture only (aria-hidden), where the count is said next to it
 */
export function readinessMeterHtml(readiness, { silent = false } = {}) {
  if (!readiness) return '';
  const total = Math.max(0, Math.min(8, Math.round(readiness.total) || 0));
  const cells = Array.from({ length: total }, (_, i) => `<i class="ui-meter-cell"${i < readiness.done ? ' data-on' : ''}></i>`).join('');
  const said = silent ? ' aria-hidden="true"' : ` role="img"${attr('aria-label', `${readiness.done} of ${readiness.total} ready`)}`;
  return `<span class="ui-meter"${said}>${cells}</span>`;
}

/**
 * The chip on a trip card: "2 to do", "Ready", or "Checking" while only a check is open. A pending
 * area is never part of the number.
 * @param {import('../contract.js').Readiness|null} readiness
 */
export function readinessChipHtml(readiness) {
  if (!readiness) return '';
  const state = readiness.todo > 0 ? 'todo' : readiness.done >= readiness.total ? 'ready' : 'checking';
  const text = state === 'todo' ? `${readiness.todo} to do` : state === 'ready' ? 'Ready' : 'Checking';
  return `<span class="ui-ready-chip" data-ready="${state}">${readinessMeterHtml(readiness)}<span class="ui-ready-chip-text">${esc(text)}</span></span>`;
}

function rowHtml(item, { href, id }) {
  const state = stateOf(item);
  const focusKey = `ready-${id ? `${id}-` : ''}${item.area}`;
  const due = item.due ? `<span class="ui-ready-due" data-due="${DUE_STATES.includes(item.due.state) ? item.due.state : 'later'}">Due ${esc(item.due.text)}</span>` : '';
  const detail = item.detail ? `<span class="ui-ready-detail">${esc(plain(item.detail))}</span>` : '';
  const action = href
    ? `<a class="ui-ready-action" href="${esc(href)}"${attr('data-focus-key', focusKey)}><span>${esc(item.actionLabel)}</span>${icon('chevron-right', 16)}</a>`
    : jumpButton(item, focusKey);
  return `<li class="ui-ready-row"${attr('data-key', item.area)}${attr('data-area', item.area)} data-state="${state}"${attr('data-source', item.source === 'device' ? 'device' : null)}>
      <span class="ui-ready-mark" aria-hidden="true">${icon(STATE_ICONS[state], 16)}</span>
      <span class="ui-ready-main">
        <span class="ui-ready-label">${esc(item.label)}</span>
        <span class="ui-ready-status">${visuallyHidden(STATE_WORDS[state])} ${esc(item.status)}</span>
        ${detail}${due}
      </span>
      ${action}
    </li>`;
}

/**
 * The list. While the trip is live (`readiness.collapsed`) it is one line with the count.
 * @param {import('../contract.js').Readiness|null} readiness
 * @param {{ region?: boolean, heading?: 'h2'|'h3'|'h4', id?: string, href?: string, only?: 'todo', max?: number,
 *           title?: string, intro?: string, head?: boolean, cls?: any }} [opts]
 *   region   adds data-region="readiness" (the trip landing; a page may hold one). The region's
 *            children are then keyed and it ends with a visually hidden <p role="status"> that says
 *            the count, so a change is announced when patchRegions() brings it. That line is then
 *            the one place the count is read: the visible count and the meter are aria-hidden
 *   heading  h2 by default, and the root is then a labelled section; h3 or h4 inside a card
 *   id       makes the heading id and the focus keys unique when a page draws several lists
 *   href     the dashboard: each row links to the plan instead of opening a section on this page
 *   only, max  show the rows still to do, or the first few; the count stays the whole plan's
 *   title    the words of the heading, "Before you go" by default
 *   intro    one sentence of plain text under the head: <p class="ui-ready-intro">
 *   head     false leaves the head out (heading, count and meter), for a view that draws its own: the
 *            root is then named by aria-label, so no hidden second heading is left in the page
 */
export function readinessListHtml(readiness, { region = false, heading = 'h2', id = '', href = '', only, max, title, intro, head = true, cls: extra } = {}) {
  if (!readiness) return '';
  const name = typeof title === 'string' && title.trim() ? title.trim() : TITLE;
  const lead = typeof intro === 'string' && intro.trim() ? `<p class="ui-ready-intro"${region ? ' data-key="intro"' : ''}>${esc(intro.trim())}</p>` : '';
  const key = slug(id);
  const shared = `${countAttrs(readiness)}${region ? ' data-region="readiness"' : ''}`;
  const classes = cls('ui-ready', { 'is-ready': readiness.done >= readiness.total, 'is-collapsed': readiness.collapsed }, extra);
  // With a status line (region) the count would be read twice in browse mode: the visible one is hidden.
  const count = `<span class="ui-ready-count"${region ? ' aria-hidden="true"' : ''}>${esc(readiness.headline)}</span>`;
  const meter = readinessMeterHtml(readiness, { silent: region });
  const link = safeHref(href);
  // The landing's region: every child is keyed, so patchRegions() keeps the nodes, and the count is
  // also said in a polite status that stays in the page: a tick elsewhere is announced when it lands.
  const keyed = (part) => (region ? ` data-key="${part}"` : '');
  const said = region ? `<p class="ui-vh" data-key="said" role="status">${esc(`${name}: ${readiness.headline}`)}</p>` : '';
  if (readiness.collapsed) {
    const open = readiness.items.find((item) => stateOf(item) === 'todo');
    const action = open && !link ? jumpButton(open, `ready-${key ? `${key}-` : ''}${open.area}`, open.actionLabel, region ? 'open' : '') : '';
    return `<div class="${classes}"${shared}>
    <p class="ui-ready-line"${keyed('line')}><span class="ui-ready-title">${esc(name)}</span> ${count} ${meter}</p>
    ${action}${said}
  </div>`;
  }
  const level = HEADINGS.includes(heading) ? heading : 'h2';
  const titleId = `ui-ready-${key ? `${key}-` : ''}title`;
  const tag = level === 'h2' ? 'section' : 'div';
  const wanted = only === 'todo' ? readiness.items.filter((item) => stateOf(item) === 'todo') : readiness.items;
  const rows = (Number.isInteger(max) && max >= 0 ? wanted.slice(0, max) : wanted).map((item) => rowHtml(item, { href: link, id: key })).join('');
  const named = tag !== 'section' ? '' : head === false ? attr('aria-label', name) : ` aria-labelledby="${titleId}"`;
  const top = head === false ? '' : `<div class="ui-ready-head"${keyed('head')}><${level} class="ui-ready-title" id="${titleId}">${esc(name)}</${level}>${count}${meter}</div>`;
  return `<${tag} class="${classes}"${shared}${named}>
    ${top}${lead}
    <ul class="ui-ready-list"${keyed('list')}>${rows}</ul>
    ${deviceNote(readiness, 'ui-ready-note', region ? 'note' : '')}${said}
  </${tag}>`;
}

// Spec 003: the rows the owner or an editor can record a booking on, and the section each opens.
const BOOKABLE = new Set(['flights', 'transport', 'accommodation', 'checklist']);
// The picture on each Prep card, by the section the row opens.
const AREA_ICONS = { flights: 'plane', transport: 'train', accommodation: 'bed', entry: 'passport', checklist: 'ticket' };
const COUNT_WORDS = ['No', 'One', 'Two', 'Three', 'Four'];

/** The button that opens the booking sheet (js/components/booking-sheet.js binds every [data-book]). */
function bookButton(item) {
  if (!BOOKABLE.has(item.target)) return '';
  const words = stateOf(item) === 'done' && item.source !== 'device' && item.target !== 'checklist' ? 'Edit booking' : 'Add a booking';
  return `<button type="button" class="ui-prep-book" data-book="prep"${attr('data-book-target', item.target)}>${icon(words === 'Edit booking' ? 'edit' : 'plus', 16)}<span>${esc(words)}</span></button>`;
}

/**
 * The control that marks an area done by hand, beside the area's other action: a round box and words
 * that say what it does. The area's name is in the label for screen readers. None for a row with no
 * tick key, and none once the trip's own data settled it (a booked flight is done, not ticked).
 */
function prepTickHtml(item, state) {
  // Reservations are ticked item by item in the bookings list right below; one tick for all of them
  // here could say "done" while the list says 0 of 8.
  if (item.target === 'checklist') return '';
  if (!item.tickKey || (state === 'done' && item.source !== 'device')) return '';
  const done = state === 'done';
  return `<label class="ui-prep-check"><input type="checkbox"${attr('data-tick-key', item.tickKey)}${attr('data-focus-key', `prep-${item.area}`)}${attr('checked', done)}><span>${done ? 'Done' : 'Mark as done'}</span><span class="ui-vh">: ${esc(item.label)}</span></label>`;
}

/**
 * One area as a card: its picture, the name, the status as a pill and a green tick once done, the
 * stored detail and the actions. A row with no tick key (entry, a part-booked travel or stay row)
 * opens its card instead.
 */
function prepRowHtml(item, canBook = false) {
  const state = stateOf(item);
  const jump = item.tickKey ? '' : jumpButton(item, `prep-${item.area}`);
  // One action per row: a row with its own button ("See stays") does not also get the booking link.
  // Reservations instead point at the list below that holds them, beside the booking button.
  const toList = item.target === 'checklist' && stateOf(item) !== 'done' ? jumpButton(item, `prep-${item.area}`, 'See the bookings') : '';
  const actions = `${jump || (canBook ? bookButton(item) : '')}${toList}${prepTickHtml(item, state)}`;
  const detail = item.detail ? `<span class="ui-prep-detail">${esc(plain(item.detail))}</span>` : '';
  const due = item.due ? `<span class="ui-ready-due" data-due="${DUE_STATES.includes(item.due.state) ? item.due.state : 'later'}">Due ${esc(item.due.text)}</span>` : '';
  const settled = state === 'done' && item.source !== 'device' ? ' ui-prep-check--settled' : '';
  const tick = state === 'done' ? `<span class="ui-prep-tick${settled}" aria-hidden="true">${icon('check', 16)}</span>` : '';
  return `<li class="ui-prep-row"${attr('data-key', item.area)}${attr('data-area', item.area)} data-state="${state}">
      <span class="ui-prep-icon" aria-hidden="true">${icon(AREA_ICONS[item.target] || 'check', 22)}</span>
      <span class="ui-prep-label">${esc(item.label)}</span>${tick}
      <span class="ui-prep-status">${esc(plain(item.status))}</span>
      ${detail}${due}${actions ? `<span class="ui-prep-act">${actions}</span>` : ''}
    </li>`;
}

/** The sentence beside the ring: what is still open, in words. */
function prepLead(readiness) {
  const todo = Math.max(0, Math.round(readiness.todo) || 0);
  if (todo > 0) return `${COUNT_WORDS[todo] ?? todo} ${todo === 1 ? 'thing' : 'things'} left to sort before you go.`;
  if (readiness.done >= readiness.total) return 'Everything is sorted. Enjoy the trip.';
  return 'Nothing for you to do while the last check finishes.';
}

/**
 * The Prep tab's "Trip prep" card in view mode: the same areas, states and headline as the list. A
 * row with a tick key is a checkbox (data-tick-key is the trip-quick key it writes); a row that data
 * already settled is checked and disabled; a row with no tick key (the entry row, and a part-booked
 * travel or stay row, which a tick could not settle) has no box and a button that opens its card.
 * @param {import('../contract.js').Readiness|null} readiness
 * @param {{ cls?: any, canBook?: boolean }} [opts] canBook: the owner or an editor, who get a button per
 *   bookable row (travel, stay, reservations) that opens the booking sheet
 */
export function prepCardHtml(readiness, { cls: extra, canBook = false } = {}) {
  if (!readiness) return '';
  const total = Math.max(1, Math.round(readiness.total) || 0);
  const share = Math.min(1, Math.max(0, (Math.round(readiness.done) || 0) / total));
  return `<div class="${cls('ui-prep', { 'is-ready': readiness.done >= readiness.total }, extra)}"${countAttrs(readiness)}>
    <div class="ui-prep-head">
      <span class="ui-prep-ring" style="--ui-prep-share: ${share.toFixed(3)}" aria-hidden="true"><span class="ui-prep-pct">${Math.round(share * 100)}<small>%</small></span></span>
      <div class="ui-prep-intro">
        <h3 class="ui-prep-title">Trip prep</h3>
        <span class="ui-prep-count">${esc(readiness.headline)}</span>
        <p class="ui-prep-lead">${esc(prepLead(readiness))}</p>
      </div>
    </div>
    <ul class="ui-prep-list">${readiness.items.map((item) => prepRowHtml(item, canBook)).join('')}</ul>
    ${deviceNote(readiness, 'ui-prep-note')}
  </div>`;
}
