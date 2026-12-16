// The glasses link of a trip: one row under the hero with the account's private calendar address,
// shortened, and one button that copies it for the Trippy glasses plugin. Pure: the views place the
// empty host, js/components/trip-glasses-link.js reads the link and writes the row into it.
// The address is a secret: eight of its 64 characters are shown, and the whole of it only in the
// field of the blocked row, where the user has to select it by hand.
import { esc } from './html.js';
import { icon } from './icons.js';

const ADDRESS = /^https?:\/\/[^/\s]+\/functions\/v1\/(trip-calendar\/)([0-9a-f]{4})[0-9a-f]{56}([0-9a-f]{4})(\.ics)$/;
const COPY = Object.freeze({ button: 'Copy', act: 'copy', glyph: 'copy' });
const MAKE = Object.freeze({ button: 'Make link', act: 'make' });
const RETRY = Object.freeze({ button: 'Retry', act: 'retry' });
/** What each state of the row says and offers. A pill with warn is a warning; `said` is for screen readers only. */
const ROWS = Object.freeze({
  loading: { ...COPY, disabled: true },
  on: COPY,
  copied: { ...COPY, button: 'Copied', glyph: 'check', said: 'Glasses link copied', done: true },
  blocked: { ...COPY, pill: 'Copy blocked', warn: true },
  off: { ...MAKE, pill: 'Off' },
  making: { ...MAKE, button: 'Making', pill: 'Off', disabled: true },
  unmade: { ...MAKE, pill: 'Not made', warn: true },
  offline: { ...RETRY, pill: 'Offline', warn: true },
  error: { ...RETRY, pill: 'Not loaded', warn: true },
});
/** The states that hold an address. */
const WITH_ADDRESS = Object.freeze(['on', 'copied', 'blocked']);
/** What a press added to a feed state: copied and blocked to a link that is on, making and unmade to one that is off. */
const EXTRAS = Object.freeze({ copied: 'on', blocked: 'on', making: 'off', unmade: 'off' });

/**
 * The empty host of the row, for the hero of a view. Only the owner of a plan with days gets it: the
 * calendar carries the owner's own trips, so a collaborator's link would not carry this one.
 * @param {import('../contract.js').TripOverviewModel} [model]
 * @returns {string}
 */
export function glassesLinkSlot(model) {
  const hasDays = Array.isArray(model?.days) && model.days.length > 0;
  return model?.role === 'owner' && hasDays ? '<div class="tv-glink" data-glasses-link hidden></div>' : '';
}

/**
 * The state of the row.
 * @param {{ feed?: string, extra?: ''|'copied'|'blocked'|'making'|'unmade' }} [facts]
 *   feed is a value of feedState() (js/settings/calendar.js); extra is what the last press led to
 * @returns {string} a key of the row's states, or '' when there is no row to draw
 */
export function glassesLinkState({ feed = '', extra = '' } = {}) {
  if (!Object.hasOwn(ROWS, feed)) return '';
  return Object.hasOwn(EXTRAS, extra) && EXTRAS[extra] === feed ? extra : feed;
}

function shortHtml(found) {
  const [, path, head, tail, ext] = found;
  return `<span class="tv-glink-short" aria-hidden="true"><span class="tv-glink-path">${esc(path)}</span>${head}<i class="tv-glink-gap"></i>${tail}<span class="tv-glink-path">${esc(ext)}</span></span>`;
}

/**
 * What the host holds in one state.
 * @param {string} state a value of glassesLinkState()
 * @param {string} [url] the https address of the link, for the states that hold one
 * @returns {string} '' for a state that draws nothing
 */
export function glassesLinkHtml(state, url = '') {
  if (typeof state !== 'string' || !Object.hasOwn(ROWS, state)) return '';
  const found = WITH_ADDRESS.includes(state) ? ADDRESS.exec(String(url ?? '')) : null;
  if (WITH_ADDRESS.includes(state) && !found) return glassesLinkHtml('error');
  const row = ROWS[state];
  const short = state === 'loading' ? '<span class="tv-glink-short tv-glink-short--wait" aria-hidden="true"></span>'
    : found && state !== 'blocked' ? shortHtml(found) : '';
  const said = row.pill ? `<span class="tv-glink-pill"${row.warn ? ' data-tone="warn"' : ''}>${esc(row.pill)}</span>`
    : row.said ? `<span class="ui-vh">${esc(row.said)}</span>` : '';
  const field = state === 'blocked'
    ? `<input class="tv-glink-url" type="text" readonly value="${esc(url)}" aria-label="Glasses link address" data-focus-key="glasses-url">` : '';
  return `<span class="tv-glink-label">${icon('glasses', 20)}<span>Glasses link</span></span>${short}`
    + `<span class="tv-glink-state" role="status">${said}</span>`
    + `<button type="button" class="ui-btn tv-glink-btn" data-glasses-act="${row.act}" data-focus-key="glasses-link"${row.act === 'copy' && !row.done ? ' aria-label="Copy glasses link"' : ''}${row.done ? ' data-done' : ''}${row.disabled ? ' disabled' : ''}>${row.glyph ? icon(row.glyph, 18) : ''}<span>${esc(row.button)}</span></button>${field}`;
}
