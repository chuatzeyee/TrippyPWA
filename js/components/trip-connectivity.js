// SIM and data: the section of the Prep tab (view mode) that says how to get mobile data on a trip
// abroad. The facts are found by the trip-connectivity function when the owner asks, and kept in
// trips.extras.connectivity; the pick, the cost and the need are worked out here, at draw time, by
// rankOptions (supabase/functions/_shared/connectivity-rank.mjs), so they stay true when the trip changes.
// Nothing is fetched by drawing. One card per option (trip-connectivity-card.js), the pick first; on a
// narrow screen the pick shows its first facts and the rest opens on a tap. Labelled facts and pills
// only: nothing to read as a sentence. Clicks are bound by js/components/trip-connectivity-actions.js.
// Pure: a trip and what the page knows in, a string out.
import { esc, attr } from '../views/shared/html.js';
import { icon } from '../views/shared/icons.js';
import { getLocale } from '../lib/locale.js';
import { cleanBlock, tripCountriesFor, tripDayCount, needGb } from '../../supabase/functions/_shared/connectivity.mjs';
import { rankOptions } from '../../supabase/functions/_shared/connectivity-rank.mjs';
import { optionCardHtml } from './trip-connectivity-card.js';

/** A check older than this many days is stale: its date turns amber and Check again takes the accent. */
export const STALE_DAYS = 30;
const DAY_MS = 86_400_000;
const LIST_ID = 'ui-sim-list';
const PHASES = ['upcoming', 'live'];
/** The states a check in flight or just ended puts the section in; the page keeps one per trip. */
const CHECKS = ['checking', 'error', 'limit'];
// The pill of the status line, and its look, for each state that has one.
const STATE_PILLS = Object.freeze({
  empty: ['Not checked'], checking: ['Checking'], error: ['Could not check', 'outline'], limit: ['Daily limit', 'amber'], offline: ['Offline'],
});
const NO_PICK = ['No clear pick', 'outline'];
// The first card is a home plan that may hold roaming data: nothing is picked until the plan is known,
// and that card's own pill says so ("Check plan first"), so the status line does not say it again.
const plansFirst = (ranked) => ranked?.rows[0]?.tag === 'check_plan';
// A card of the home carrier says some of its plans hold data here: naming the plan settles it.
const planWaits = (ranked) => Boolean(ranked?.rows.some((row) => row.option.kind === 'home' && row.option.catches.includes('in_some_plans')));

const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** "8 Dec 2026" for a stored UTC date, in the user's locale. */
function checkedWords(at) {
  try {
    return new Intl.DateTimeFormat(getLocale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${at}T00:00:00Z`));
  } catch {
    return at;
  }
}

/**
 * What the section shows, or null when it is not drawn: the trip must be upcoming or live, settled,
 * with days, and either hold a block or belong to the viewer and leave their home country.
 * A collaborator sees the countries that were checked; the owner sees every country of the trip.
 */
function sectionModel(trip, { isOwner, phase, online, homeFlag, travellers, toHome, today, check, country }) {
  if (!trip || !PHASES.includes(phase) || trip.status === 'generating' || trip.status === 'failed') return null;
  const days = Array.isArray(trip.itinerary_days) && trip.itinerary_days.length ? tripDayCount(trip) : 0;
  const block = cleanBlock(trip.extras?.connectivity);
  // The owner's home is their profile's; a collaborator reads the block against the home it was checked for.
  const home = (isOwner && homeFlag) || block?.home.flag || '';
  if (!days || !home || (!block && !isOwner)) return null;
  const entryOf = (code) => block?.countries.find((c) => c.code === code) ?? null;
  const places = tripCountriesFor(trip.wizard_state, home).filter((place) => isOwner || entryOf(place.code));
  if (!places.length) return null;
  const place = places.find((p) => p.code === country) ?? places[0];
  const entry = entryOf(place.code);
  const group = Math.max(1, Math.round(Number(travellers ?? trip.travelers)) || 1);
  const ranked = entry ? rankOptions(entry, { days, travellers: group, toHome }) : null;
  const stale = Boolean(entry) && isDate(today) && daysBetween(block.at, today) > STALE_DAYS;
  const busy = isOwner && CHECKS.includes(check) ? check : isOwner && !online ? 'offline' : null;
  return {
    isOwner, places, place, entry, ranked, days, group, block, stale, need: needGb(days),
    state: busy || (!entry ? 'empty' : stale ? 'stale' : 'ready'),
    sameDay: Boolean(entry) && block.at === today,
  };
}

const pillHtml = ([words, tone], lead = '') => `<span class="ui-trn-state"${attr('data-tone', tone)}>${lead}${esc(words)}</span>`;

// `look`: the accent (ui-prep-book) for the one thing to do now, the quiet outline (ui-ready-action) for the rest.
function buttonHtml(act, words, { accent = false, off = false, busy = false, extra = '', lead = '', tail = '', attrs = '' } = {}) {
  return `<button type="button" class="${accent ? 'ui-prep-book' : 'ui-ready-action'} ui-sim-btn${extra ? ` ${extra}` : ''}" data-sim-act="${act}"${attr('disabled', off)}${attr('aria-busy', busy ? 'true' : null)}${attrs}>${lead}<span>${esc(words)}</span>${tail}</button>`;
}

function headHtml({ place, days, need, group }) {
  // The need is one person's: for a group the same chip says so, so no chip is left to wrap alone.
  const chips = [place.name, `${days} ${days === 1 ? 'day' : 'days'}`, `Need about ${need} GB${group > 1 ? ' each' : ''}`];
  return `<div class="ui-res-head">
      <span class="ui-res-icon" aria-hidden="true">${icon('sim', 22)}</span>
      <div class="ui-res-intro">
        <h3 class="ui-res-title" id="ui-sim-title" tabindex="-1">SIM and data</h3>
        <p class="ui-res-count">${chips.map((words) => `<span>${esc(words)}</span>`).join('')}</p>
      </div>
    </div>`;
}

function countriesHtml({ places, place }) {
  if (places.length < 2) return '';
  const buttons = places.map((p) => `<button type="button" class="ui-chip${p.code === place.code ? ' is-active' : ''}" data-sim-country="${esc(p.code)}" aria-pressed="${p.code === place.code}">${esc(p.name)}</button>`);
  return `<div class="ui-sim-countries" role="group" aria-label="Country">${buttons.join('')}</div>`;
}

// The line under the head: where a check stands, and the button that starts one while no card is drawn.
function statusHtml({ state, entry, ranked, isOwner }) {
  const pill = STATE_PILLS[state] ?? (ranked && ranked.pick < 0 && !plansFirst(ranked) ? NO_PICK : null);
  if (!pill) return '';
  const find = !entry && isOwner && state !== 'limit'
    ? buttonHtml('find', state === 'error' ? 'Try again' : 'Find options', { accent: true, off: state === 'checking' || state === 'offline', busy: state === 'checking', lead: icon('signal', 16) })
    : '';
  return `<div class="ui-sim-status">${pillHtml(pill, state === 'checking' ? icon('ring', 14) : '')}${find}</div>`;
}

// Under the cards: the home plan they were checked for, the date of the check, and what the owner can do.
function footHtml({ state, block, stale, sameDay, isOwner, ranked }, open) {
  const off = state === 'checking' || state === 'offline';
  const plan = [block.home.carrier, block.home.plan].filter(Boolean).join(' ');
  // Naming the plan is the one thing to do when the cards wait on it.
  const change = isOwner ? buttonHtml('plan', block.home.plan ? 'Change' : 'Add plan', { accent: planWaits(ranked) && !block.home.plan, off, extra: 'ui-sim-plan' }) : '';
  const recheck = isOwner && !sameDay && state !== 'limit'
    ? buttonHtml('recheck', state === 'error' ? 'Try again' : 'Check again', { accent: stale, off, busy: state === 'checking', extra: 'ui-sim-recheck', lead: icon('signal', 16) })
    : '';
  const toggle = ranked.rows.length
    ? buttonHtml('toggle', open ? 'Hide' : 'All options', { extra: 'ui-sim-toggle', tail: icon('chevron-down', 16), attrs: `${attr('aria-expanded', String(open))}${attr('aria-controls', LIST_ID)}` })
    : '';
  return `<div class="ui-sim-foot">
      <dl class="ui-sim-home"><dt>Home plan</dt><dd${plan ? '' : ' class="ui-sim-unknown"'}>${esc(plan || 'Not set')}</dd></dl>
      ${change}
      <span class="ui-res-tag ui-sim-checked"${attr('data-due', stale ? 'soon' : null)}>Checked ${esc(checkedWords(block.at))}</span>
      ${recheck}
      ${toggle}
    </div>`;
}

/**
 * The section, or '' when this trip shows none (a trip at home, one that is over or not settled, a
 * viewer with nothing stored).
 * @param {object} trip the trip as on screen; reads extras.connectivity, wizard_state, the dates and the days
 * @param {{ isOwner?: boolean, phase?: 'upcoming'|'live'|'past'|'undated', online?: boolean, homeFlag?: string|null,
 *   travellers?: number, toHome?: (amount: number, currency: string) => number|null, today?: string,
 *   check?: 'checking'|'error'|'limit'|null, open?: boolean, country?: string }} [opts]
 *   homeFlag: the viewer's home country (the profile's home_flag). travellers: the trip's own count by default.
 *   toHome: an amount in the money of the stored home plan (block.home.currency), null when it cannot be converted.
 *   today: the UTC date, YYYY-MM-DD, the check's date is set against. check: where a check started on this page stands.
 *   open: every card and the foot are shown on a narrow screen. country: the code of the country shown, the first by default.
 * @returns {string}
 */
export function connectivityHtml(trip, { isOwner = false, phase, online = true, homeFlag = '', travellers, toHome, today = '', check = null, open = false, country = '' } = {}) {
  const model = sectionModel(trip, { isOwner, phase, online, homeFlag, travellers, toHome, today, check, country });
  if (!model) return '';
  const { entry, ranked, block } = model;
  const rows = ranked?.rows ?? [];
  const cards = rows.map((row) => optionCardHtml(row, { sources: entry.sources, homeCurrency: block.home.currency, travellers: model.group })).join('');
  // With no card there is nothing to fold, so the foot is never folded away.
  const shown = Boolean(open) || !rows.length;
  return `<section class="ui-res ui-sim" data-section="sim" data-state="${model.state}" data-open="${shown}" aria-labelledby="ui-sim-title">
    ${headHtml(model)}
    ${countriesHtml(model)}
    ${statusHtml(model)}
    ${cards ? `<ul class="ui-sim-list" id="${LIST_ID}" aria-labelledby="ui-sim-title">${cards}</ul>` : ''}
    ${entry ? footHtml(model, shown) : ''}
  </section>`;
}
