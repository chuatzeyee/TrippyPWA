// The Luggage tab in view mode: extras.luggage, one card per hop of bags sent ahead between stays
// (Yamato in Japan, for example). A hop is two stops (when and where the bags are handed over, when and
// where they wait) and a few labelled facts: nothing to read as a sentence. Nothing to tick either: the
// hop is a plan, the readiness ring does not count it.
import { esc, plainDashes } from '../views/shared/html.js';
import { icon } from '../views/shared/icons.js';
import { formatWeekdayDate } from '../lib/locale.js';

const text = (value) => (typeof value === 'string' ? plainDashes(value).trim() : '');
const when = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? formatWeekdayDate(iso) : '');
const upperFirst = (words) => words.charAt(0).toUpperCase() + words.slice(1);

// ponytail: a note is cut at full stops and semicolons, so "approx. 2 cases" is cut early. Store the
// notes as a list in extras.luggage if that ever shows.
const noteItems = (note) => text(note).replace(/([!?])\s+/g, '$1\n').split(/[.;]\s+|\n/)
  .map((part) => upperFirst(part.replace(/[.;\s]+$/, '').trim())).filter(Boolean);

/** One end of a hop. `way` is the line to the other end; it runs on from the date, so a stop with no date has none. */
function stopHtml(label, date, place, way = '') {
  if (!date && !place) return '';
  return `<div class="ui-lug-stop">
        <span class="ui-lug-label">${esc(label)}</span>
        ${date ? `<span class="ui-lug-date">${esc(date)}${way}</span>` : ''}
        ${place ? `<span class="ui-lug-place">${esc(place)}</span>` : ''}
      </div>`;
}

function hopHtml(hop) {
  const sendOn = when(text(hop.sendOn)); const sendBy = text(hop.sendBy); const arrives = when(text(hop.arrives));
  const wait = stopHtml(arrives ? 'Arrives' : 'To', arrives, text(hop.to));
  const way = wait ? `<span class="ui-lug-way" aria-hidden="true">${icon('chevron-right', 16)}</span>` : '';
  const send = stopHtml(sendBy ? `Send by ${sendBy}` : sendOn ? 'Send' : 'From', sendOn, text(hop.from), way);
  const facts = [['Carrier', [text(hop.carrier)]], ['Cost', [text(hop.cost)]], ['Reference', [text(hop.ref)]], ['Notes', noteItems(hop.note)]]
    .map(([name, values]) => [name, values.filter(Boolean)]).filter(([, values]) => values.length)
    .map(([name, values]) => `<div class="ui-lug-row${name === 'Notes' ? ' ui-lug-row--notes' : ''}"><dt>${name}</dt><dd>${values.map((value) => `<span class="ui-lug-fact">${esc(value)}</span>`).join('')}</dd></div>`).join('');
  if (!send && !wait && !facts) return '';
  return `<li class="ui-lug-hop">
      ${send || wait ? `<div class="ui-lug-route">${send}${wait}</div>` : ''}
      ${facts ? `<dl class="ui-lug-facts">${facts}</dl>` : ''}
    </li>`;
}

/**
 * @param {Array<object>|undefined} hops  extras.luggage
 * @returns {string} '' when there is nothing forwarded
 */
export function luggageHtml(hops) {
  // A hop that says nothing gets no card and is not counted.
  const list = (Array.isArray(hops) ? hops : []).map((hop) => (hop && typeof hop === 'object' ? hopHtml(hop) : '')).filter(Boolean);
  if (!list.length) return '';
  return `<section class="ui-res ui-luggage" data-section="luggage" aria-labelledby="ui-luggage-title">
    <div class="ui-res-head">
      <span class="ui-res-icon" aria-hidden="true">${icon('suitcase', 22)}</span>
      <div class="ui-res-intro">
        <h3 class="ui-res-title" id="ui-luggage-title">Luggage</h3>
        <p class="ui-res-count">${list.length === 1 ? 'Sent ahead once' : `Sent ahead ${list.length} times`}</p>
      </div>
    </div>
    <ul class="ui-lug-list" aria-labelledby="ui-luggage-title">${list.join('')}</ul>
  </section>`;
}
