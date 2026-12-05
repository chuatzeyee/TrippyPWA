// The Prep tab's luggage card in view mode: extras.luggage, one row per hop of bags sent ahead between
// stays (Yamato in Japan, for example). Nothing to tick: the hop is a plan, the readiness ring does not
// count it. Same markup family as the bookings list (ui-res), so it reads as its sibling.
import { esc, plainDashes } from '../views/shared/html.js';
import { icon } from '../views/shared/icons.js';
import { formatWeekdayDate } from '../lib/locale.js';

const text = (value) => (typeof value === 'string' ? plainDashes(value).trim() : '');
const when = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? formatWeekdayDate(iso) : '');

/** "Send Sat 17 Jan by 09:00 at Hotel Sosei. Waiting at Tokyu Stay from Tue 20 Jan." */
export function hopLines(hop) {
  const from = text(hop.from); const to = text(hop.to); const sendOn = when(text(hop.sendOn)); const arrives = when(text(hop.arrives)); const sendBy = text(hop.sendBy);
  const send = ['Send', sendOn, sendBy ? `by ${sendBy}` : '', from ? `at ${from}` : ''].filter(Boolean).join(' ');
  const wait = to ? ['Waiting at', to, arrives ? `from ${arrives}` : ''].filter(Boolean).join(' ') : arrives ? `Arrives ${arrives}` : '';
  return { send: send === 'Send' ? '' : `${send}.`, wait: wait ? `${wait}.` : '' };
}

function hopHtml(hop, index) {
  const title = [text(hop.from), text(hop.to)].filter(Boolean).join(' to ') || `Hop ${index + 1}`;
  const { send, wait } = hopLines(hop);
  const tags = [text(hop.carrier), text(hop.cost), text(hop.ref) ? `Ref ${text(hop.ref)}` : ''].filter(Boolean);
  return `<li class="ui-res-item ui-res-item--info">
      <span class="ui-res-check"><span class="ui-res-info" aria-hidden="true">${icon('suitcase', 18)}</span><span class="ui-res-name">${esc(title)}</span></span>
      ${send || wait || text(hop.note) ? `<p class="ui-res-note">${esc([send, wait, text(hop.note)].filter(Boolean).join(' '))}</p>` : ''}
      ${tags.length ? `<span class="ui-res-foot"><span class="ui-res-tags">${tags.map((tag) => `<span class="ui-res-tag">${esc(tag)}</span>`).join('')}</span></span>` : ''}
    </li>`;
}

/**
 * @param {Array<object>|undefined} hops  extras.luggage
 * @returns {string} '' when there is nothing forwarded
 */
export function luggageHtml(hops) {
  const list = Array.isArray(hops) ? hops.filter((hop) => hop && typeof hop === 'object') : [];
  if (!list.length) return '';
  return `<section class="ui-res ui-luggage" data-section="luggage" aria-labelledby="ui-luggage-title">
    <div class="ui-res-head">
      <span class="ui-res-icon" aria-hidden="true">${icon('suitcase', 22)}</span>
      <div class="ui-res-intro">
        <h3 class="ui-res-title" id="ui-luggage-title">Luggage</h3>
        <p class="ui-res-count">${list.length === 1 ? 'Bags go ahead once' : `Bags go ahead ${list.length} times`}, keep an overnight bag</p>
      </div>
    </div>
    <ul class="ui-res-list" aria-labelledby="ui-luggage-title">${list.map(hopHtml).join('')}</ul>
  </section>`;
}
