// One option of SIM and data as a card (the section is js/components/trip-connectivity.js): who sells
// it (the home plan by its carrier alone) and what kind it is, one pill that says where it stands, then the five
// facts a traveller checks (why, cost, data, days, where to get it), the same five on every card, so
// the same fact sits on the same line of every card, and a link to the page the facts were read from.
// The rest of what the block holds for an option (its plan, networks, number, hotspot, needs, steps
// and catches) is not drawn: the linked page has it. Nothing to read as a sentence. The card is the Trains card (ui-trn-head, ui-lug-facts) with its own
// pill tones. Pure: a row of rankOptions() in, a string out.
import { esc, attr } from '../views/shared/html.js';
import { icon } from '../views/shared/icons.js';
import { moneyText } from '../lib/money.js';

/** What each tag, kind, reason and stored value reads as. The keys are the closed lists of connectivity.mjs, in their order. */
export const TAG_WORDS = Object.freeze({ pick: 'Pick', check_plan: 'Check plan first', fallback: 'If not in plan', runner_up: 'Runner up', dearer: 'Dearer', part_cover: 'Part cover', check_app: 'Check in app', unconfirmed: 'Unconfirmed', not_advised: 'Not advised' });
export const KIND_WORDS = Object.freeze({ home: 'Home plan roaming', esim: 'Travel eSIM', local: 'Local SIM', wifi: 'Pocket wifi' });
export const WHY_WORDS = Object.freeze({
  in_plan: 'In plan', keeps_number: 'Keeps home number', cheapest_cover: 'Cheapest that covers', long_stay: 'Long stay', only_option: 'Only confirmed option',
  may_be_in_plan: 'May be in plan', close_second: 'Close second', costs_more: 'Costs more', less_data: 'Less data', shorter_validity: 'Shorter validity', price_unconfirmed: 'Price unconfirmed', cap_unconfirmed: 'Cap unconfirmed',
  firewall: 'Behind firewall', registration_wait: 'Registration wait', group_only: 'For 3 or more',
});
export const WHEN_WORDS = Object.freeze({ before: 'Before flying', arrival: 'On arrival', either: 'Before or on arrival' });
/**
 * The fact rows in the order every card writes them. Every card has all five, so they line up across
 * a row of cards; only the cost, the data and the days may read "Unconfirmed".
 */
export const ROW_ORDER = Object.freeze(['why', 'cost', 'data', 'days', 'get']);
const ROW_LABELS = Object.freeze({ why: 'Why', cost: 'Cost', data: 'Data', days: 'Days', get: 'Get it' });
// In a group every card with a price says, under it, whose the price is: a home plan is its holder's, an eSIM or a SIM is bought for each traveller, one pocket wifi is everyone's.
// A cost that is not confirmed stands alone: there is no price to be anyone's.
const FOR_WORDS = Object.freeze({ home: 'Plan holder', esim: 'Each traveller', local: 'Each traveller', wifi: 'Whole group' });
// The look of a pill: the pick is the one green, what costs more is amber, what is not confirmed is an amber outline.
const TAG_TONES = Object.freeze({ pick: 'live', check_plan: 'outline', dearer: 'amber', check_app: 'outline', unconfirmed: 'outline' });
// Under "Unlimited" when no page printed how much of it runs at full speed.
const NO_CAP = 'Cap unconfirmed';
const UNKNOWN = 'Unconfirmed';

// The sellers and carriers whose logo ships with the app (public/img/sim/<slug>.webp), found by the name
// an option carries, as CARRIER_LOGOS does for luggage. The marks belong to their owners.
// ponytail: the list is empty until the logo files are in the repo; every option shows a monogram tile
// (or the SIM or wifi icon). A logo is a line here, a 96 px file, and a notice in public/licenses.
export const SIM_LOGOS = Object.freeze([]);
/** The slug of the logo for a seller or carrier name, or '' when the app has none. */
export const simLogo = (name) => (typeof name === 'string' ? SIM_LOGOS.find(([, names]) => names.test(name))?.[0] ?? '' : '');

// Symbols that say which currency they mean when two stand side by side; any other currency is written by its code.
const SYMBOLS = Object.freeze({
  SGD: 'S$', USD: 'US$', GBP: '£', EUR: '€', JPY: '¥', CNY: 'CN¥', AUD: 'A$', NZD: 'NZ$', CAD: 'C$', HKD: 'HK$', TWD: 'NT$', MYR: 'RM', THB: '฿', KRW: '₩', INR: '₹',
});
const money = (amount, code) => moneyText(amount, code, SYMBOLS[code]);
const gb = (n) => `${Math.round(n * 10) / 10} GB`;
const dayWord = (n) => (n === 1 ? 'day' : 'days');

const fact = (words, extra = '') => `<span class="ui-lug-fact${extra ? ` ${extra}` : ''}">${esc(words)}</span>`;
const unknown = () => fact(UNKNOWN, 'ui-sim-unknown');
const orUnknown = (words) => (words && words !== UNKNOWN ? fact(words) : unknown());

// The price for the trip stands alone on the first line; what it buys (packs, days) and the same in home money sit on the lighter one under it.
function costHtml({ option, packs, cost, costHome, covers }, homeCurrency) {
  if (cost === null) return unknown();
  if (option.included) return fact(homeCurrency ? `About ${money(0, homeCurrency)} extra` : 'Nothing extra');
  const { currency } = option.price;
  const span = option.perDay ? `${covers.of} ${dayWord(covers.of)}` : packs > 1 ? `${packs} packs` : '';
  const home = currency === homeCurrency || !homeCurrency || costHome === null ? '' : `about ${money(costHome, homeCurrency)}`;
  const under = [span, home].filter(Boolean).join(', ');
  return fact(`About ${money(cost, currency)}`) + (under ? fact(under[0].toUpperCase() + under.slice(1), 'ui-sim-sub') : '');
}

// What the option gives. With more than one pack it is the total of the packs counted, the number the meter is drawn against.
function dataWords({ option, packs, data }) {
  const daily = option.perDay || option.dataPerDay;
  if (option.unlimited) {
    if (!option.fullSpeedGb) return 'Unlimited';
    return `Unlimited, ${daily ? `${gb(option.fullSpeedGb)} a day` : gb(data?.gb ?? option.fullSpeedGb)} full speed`;
  }
  if (option.dataGb === null) return UNKNOWN;
  if (daily) return `${gb(option.dataGb)} a day`;
  if (option.included) return option.validDays ? `${gb(option.dataGb)} per ${option.validDays} ${dayWord(option.validDays)}` : gb(option.dataGb);
  return packs > 1 && data?.gb ? `${gb(data.gb)} in ${packs} packs` : gb(option.dataGb);
}

// The need against what the trip gets, both as rankOptions counted them (row.data), so the bar, its
// label and the rules agree. No meter without a number to draw: data unknown, or unlimited with no cap.
function meterHtml({ data }) {
  if (!data || !Number.isFinite(data.gb) || !(data.gb > 0)) return '';
  const share = Math.round(Math.min(1, data.need / data.gb) * 100) / 100;
  return `<span class="ui-sim-meter" role="img" aria-label="${esc(`${gb(data.gb)} allowance, about ${data.need} GB needed`)}" style="--ui-sim-share:${share}"${attr('data-short', data.need > data.gb)}><i></i></span>`;
}

function daysHtml({ days, of }) {
  if (days === null) return unknown();
  return fact(`${days} of ${of}`, days < of ? 'ui-sim-warn' : '');
}

// The value of each row by its key, none of them empty. Written in ROW_ORDER.
function rowsOf(row, { homeCurrency, travellers }) {
  const { option } = row;
  const when = WHEN_WORDS[option.when] || WHEN_WORDS.either;
  const whose = travellers > 1 && row.cost !== null && FOR_WORDS[option.kind] ? fact(FOR_WORDS[option.kind], 'ui-sim-sub') : '';
  const values = {
    why: fact(WHY_WORDS[row.why] || UNKNOWN),
    cost: costHtml(row, homeCurrency) + whose,
    data: orUnknown(dataWords(row)) + (option.unlimited && !option.fullSpeedGb ? fact(NO_CAP, 'ui-sim-sub') : '') + meterHtml(row),
    days: daysHtml(row.covers),
    // With no place named, the time is the fact.
    get: option.where ? fact(option.where) + fact(when, 'ui-sim-sub') : fact(when),
  };
  return ROW_ORDER.map((key) => [key, values[key]]);
}

// A logo when the app has one; else the SIM or wifi icon for what has no brand, else the first letter of the name.
function tileHtml(option) {
  const slug = simLogo(option.name);
  if (slug) return `<img class="ui-lug-logo" src="${import.meta.env.BASE_URL}img/sim/${esc(slug)}.webp" alt="" width="28" height="28" loading="lazy" decoding="async">`;
  const mark = option.kind === 'local' ? icon('sim', 16) : option.kind === 'wifi' ? icon('wifi', 16) : esc([...option.name][0]?.toUpperCase() ?? '');
  return `<span class="ui-lug-logo ui-trn-nologo ui-sim-mono" aria-hidden="true">${mark}</span>`;
}

function headHtml({ option, tag }) {
  const tone = TAG_TONES[tag];
  return `<div class="ui-trn-head">
        ${tileHtml(option)}
        <span class="ui-trn-names">
          <span class="ui-trn-operator">${esc(option.name)}</span>
          <span class="ui-trn-service">${esc(KIND_WORDS[option.kind] || '')}</span>
        </span>
        <span class="ui-trn-state"${attr('data-tone', tone)}>${tag === 'pick' ? icon('check', 14) : ''}${esc(TAG_WORDS[tag] || UNKNOWN)}</span>
      </div>`;
}

// The page the facts were read from, by its host. A home option kept without a source has no link.
function sourceHtml(option, sources) {
  const source = Number.isInteger(option.src) ? sources?.[option.src] : null;
  const link = source && /^https:\/\//.test(source.url)
    ? `<a class="ui-res-book" href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.host)}${icon('external', 14)}<span class="ui-vh">, opens in a new tab</span></a>`
    : '';
  return `<div class="ui-sim-src">${link}</div>`;
}

/**
 * One option as a list item.
 * @param {{ option: object, packs: number, cost: number|null, costHome: number|null, covers: { days: number|null, of: number },
 *   data: { gb: number|null, need: number }, tag: string, why: string }} row a row of rankOptions()
 * @param {{ sources?: { url: string, host: string }[], homeCurrency?: string, travellers?: number }} ctx
 *   sources: the country's stored sources; homeCurrency: the ISO code `costHome` is in, '' when not known;
 *   travellers: more than one adds, under a cost that is confirmed, whose the price is
 * @returns {string} '' for anything that is not a row
 */
export function optionCardHtml(row, { sources = [], homeCurrency = '', travellers = 1 } = {}) {
  const option = row?.option;
  if (!option || typeof option !== 'object' || typeof option.name !== 'string') return '';
  const facts = rowsOf(row, { homeCurrency, travellers })
    .map(([key, html]) => `<div class="ui-lug-row" data-row="${key}"><dt>${ROW_LABELS[key]}</dt><dd>${html}</dd></div>`).join('');
  return `<li class="ui-lug-hop ui-sim-opt" data-kind="${esc(option.kind)}" data-tag="${esc(row.tag)}">
      ${headHtml(row)}
      <dl class="ui-lug-facts">${facts}</dl>
      ${sourceHtml(option, sources)}
    </li>`;
}
