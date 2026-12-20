// Glasses: what the Diagnostics switch of the glasses plugin sent back (table glasses_diag), read
// the way a person would otherwise read it by hand in SQL. A summary with the finding, chips with
// counts, a table of launches that open into a verdict, the probe and a timeline.
// The rows are unauthenticated input: every value goes through esc() or attr().
import { attr, cls, esc } from '../views/shared/html.js';
import { icon } from '../views/shared/icons.js';
import { displayName, formatDateTime, num, plural, relativeTime } from './admin-format.js';
import { sortRows } from './admin-filters.js';
import { GLASSES_SORTS, filterLaunches, span, summarise, words } from './admin-glasses-model.js';
import { launchDetailHtml, matrixHtml, verdictHtml, factsHtml } from './admin-glasses-detail.js';
import { chipsHtml, emptyHtml, errorHtml, noteHtml, pillHtml, searchHtml, td, theadHtml } from './admin-parts.js';

export const GLASSES_DAYS = 14;
export const GLASSES_REFRESH_MS = 30000;

const COLUMNS = Object.freeze([
  { key: 'verdict', label: 'Verdict', sortable: true },
  { key: 'time', label: 'Last heard', sortable: true },
  { key: 'person', label: 'Person', sortable: true },
  { label: 'Phone' },
  { label: 'Version' },
  { label: 'Source' },
  { key: 'answered', label: 'Answered', sortable: true },
  { key: 'hidden', label: 'While hidden', sortable: true },
  { key: 'duration', label: 'Ran for', sortable: true },
  { label: 'Details', hidden: true },
]);

/** The state of the section before anything is loaded. */
export function glassesState() {
  return { status: 'idle', error: '', launches: [], batches: 0, truncated: false, limit: 0, q: '', verdict: 'all', person: null, version: null, system: null, sort: { key: 'time', dir: 'desc' }, openId: null, mode: 'key', copied: null, auto: false };
}

/** The filters with nothing chosen: what Clear puts back. */
export const GLASSES_NO_FILTER = Object.freeze({ q: '', verdict: 'all', person: null, version: null, system: null });

// A chip of a person, a version or a system carries a value of a row, and a row can hold any text,
// "all" too: the value is written behind a mark, and no filter is null.
const PICK = 'is:';
const pick = (value) => (value === null || value === undefined ? 'all' : `${PICK}${value}`);
/** What a pressed chip of those three groups chooses: the value of a row, or null for All. */
export const glassesChipValue = (value) => (typeof value === 'string' && value.startsWith(PICK) ? value.slice(PICK.length) : null);

/** The name of a person the console has loaded, else the first eight characters of the id. */
export function personWords(people) {
  const byId = new Map((people ?? []).map((person) => [person.id, person]));
  return (userId) => (byId.has(userId) ? displayName(byId.get(userId)) : String(userId).slice(0, 8));
}

const SWITCH_FACTS = Object.freeze([
  { label: 'Switch', value: 'Diagnostics, on the phone page of the glasses plugin' },
  { label: 'Plugin', value: '1.1.8 or later, with a calendar link' },
  { label: 'Kept', value: `${GLASSES_DAYS} days` },
  { label: 'Read access', value: 'Migration 033' },
]);

function stateCard(title, facts, { action = '' } = {}) {
  return `<div class="dv-state adm-empty adm-gl-state">
      <p class="dv-state-title">${esc(title)}</p>
      ${factsHtml(facts, { wide: true })}${action}
    </div>`;
}

const retry = '<p class="dv-state-actions"><button type="button" class="ui-btn ui-btn--primary" data-adm-action="reload-glasses" data-focus-key="reload-glasses">Try again</button></p>';

function summaryHtml(launches) {
  const sum = summarise(launches);
  const figures = [
    { label: 'Launches', value: num(sum.launches) },
    { label: 'People', value: num(sum.people) },
    { label: 'Requests', value: num(sum.counts.asked) },
    { label: 'Answered', value: sum.typical.share === null ? 'None' : `${sum.typical.share}%`, alert: sum.typical.share !== null && sum.typical.share < 100 },
  ].map((figure) => `<div class="adm-figure"${attr('data-alert', figure.alert ? 'true' : null)}><dt class="adm-figure-label">${esc(figure.label)}</dt><dd class="adm-figure-value">${esc(figure.value)}</dd></div>`).join('');
  const finding = sum.verdict
    ? `<section class="adm-card adm-finding" aria-labelledby="adm-finding-title">
        <div class="adm-finding-text"><h2 class="adm-card-title" id="adm-finding-title">Finding</h2>${verdictHtml(sum.verdict, { pairs: true })}</div>
        <div class="adm-finding-matrix">${matrixHtml(sum.counts)}</div>
      </section>`
    : '';
  return `<dl class="adm-figures adm-figures--four">${figures}</dl>${finding}`;
}

/** The filter chips. A group with one value has nothing to choose, so it is left out. */
function chipGroups(state, launches, nameOf) {
  const sum = summarise(launches);
  const group = (name, label, active, options) => (options.length < 3 ? '' : `<div class="adm-chip-group"><span class="adm-chip-label" aria-hidden="true">${esc(label)}</span>${chipsHtml({ name, label: `Filter by ${label.toLowerCase()}`, active, options })}</div>`);
  const all = { key: 'all', label: 'All' };
  const rows = (list, label) => [all, ...list.map((entry) => ({ key: pick(entry.key), count: entry.count, label: label(entry.key) }))];
  return [
    group('gl-verdict', 'Verdict', state.verdict, [{ ...all, count: launches.length }, ...sum.verdicts]),
    group('gl-person', 'Person', pick(state.person), rows(sum.byPerson, nameOf)),
    group('gl-version', 'Version', pick(state.version), rows(sum.byVersion, String)),
    group('gl-system', 'System', pick(state.system), rows(sum.bySystem, String)),
  ].join('');
}

function rowHtml(launch, vm, ctx) {
  const state = vm.glasses;
  const open = state.openId === launch.id;
  const domId = `adm-launch-${ctx.index}`;
  const c = launch.counts;
  const name = ctx.nameOf(launch.userId);
  const who = ctx.known.has(launch.userId)
    ? `<button type="button" class="adm-linkish" data-adm-goto="people"${attr('data-adm-id', launch.userId)}${attr('data-focus-key', `launch-person-${launch.id}`)}>${esc(name)}</button>`
    : `<span class="adm-mono">${esc(name)}</span>`;
  const at = launch.lastAt === null ? null : new Date(launch.lastAt);
  const time = at
    ? `<time class="adm-log-time"${attr('datetime', at.toISOString())}><span class="adm-mono">${esc(formatDateTime(at, vm.now, { timeZone: vm.timeZone }))}</span><span class="adm-log-ago">${esc(relativeTime(at, vm.now, { timeZone: vm.timeZone }))}</span></time>`
    : '<span class="adm-quiet">Not known</span>';
  const toggle = `<button type="button" class="adm-icon-btn adm-toggle" data-adm-action="toggle-launch"${attr('data-adm-id', launch.id)}${attr('data-focus-key', `launch-${launch.id}`)} aria-expanded="${open}"${attr('aria-controls', open ? domId : null)}${attr('aria-label', `${open ? 'Hide' : 'Show'} launch ${launch.shortId}`)}>${icon('chevron-down', 20)}</button>`;
  const quiet = (words_) => `<span class="adm-quiet">${esc(words_)}</span>`;
  return `<tr class="${cls('adm-row', { 'is-open': open })}" role="row"${attr('data-adm-row', launch.id)}>
      ${td('', pillHtml(launch.verdict.label, launch.verdict.tone), { cls: 'adm-td--main adm-td--verdict' })}
      ${td('Last heard', time, { cls: 'adm-td--time' })}
      ${td('Person', who)}
      ${td('Phone', `<span class="adm-gl-phone"><span>${esc(launch.phone)}</span><span class="adm-log-ago">${esc(launch.system)}</span></span>`)}
      ${td('Version', `<span class="adm-mono">${esc(launch.ver)}</span>`)}
      ${td('Source', launch.src ? `<span class="adm-gl-phone">${esc(words(launch.src))}</span>` : quiet('Not known'))}
      ${td('Answered', c.asked ? `<span class="adm-mono">${num(c.answered)} of ${num(c.asked)}</span>` : quiet('Not asked'))}
      ${td('While hidden', c.hidden.asked ? `<span class="adm-mono">${num(c.hidden.answered)} of ${num(c.hidden.asked)}</span>` : quiet('Not asked'))}
      ${td('Ran for', `<span class="adm-mono">${esc(span(launch.durationMs))}</span>`)}
      ${td('', toggle, { cls: 'adm-td--end' })}
    </tr>${open ? launchDetailHtml(launch, { colspan: COLUMNS.length, mode: state.mode, copied: state.copied, domId, now: vm.now, timeZone: vm.timeZone }) : ''}`;
}

function resultsHtml(vm, rows, ctx) {
  const state = vm.glasses;
  if (state.status === 'idle' || (state.status === 'loading' && !state.launches.length)) {
    const lines = Array.from({ length: 4 }, () => '<span class="adm-skel adm-skel--row"></span>').join('');
    return `<div class="adm-table-card adm-skel-card" role="status" aria-busy="true"><span class="ui-vh">Loading the diagnostics</span>${lines}</div>`;
  }
  if (state.status === 'refused') {
    return stateCard('Migration 033 is not applied yet', [
      { label: 'Table', value: 'glasses_diag' },
      { label: 'Answer', value: 'The read was refused' },
      { label: 'Needs', value: '033_glasses_diag_admin.sql' },
      { label: 'Gives', value: 'Admins may read, nobody may write' },
    ], { action: retry });
  }
  if (state.status === 'missing') {
    return stateCard('The diagnostics table is not there', [
      { label: 'Table', value: 'glasses_diag' },
      { label: 'Needs', value: 'Migration 032, then migration 033' },
    ], { action: retry });
  }
  if (state.status === 'error') return errorHtml('The diagnostics could not be loaded', state.error || 'Check your connection, then try again.', { action: 'reload-glasses' });
  if (!state.launches.length) return stateCard(`No diagnostics in the last ${GLASSES_DAYS} days`, SWITCH_FACTS);
  if (!rows.length) return emptyHtml('No launch matches', 'No launch fits this search and these filters.', { clear: true });
  const cut = state.truncated ? noteHtml(`Showing the newest ${num(state.limit)} batches of the last ${GLASSES_DAYS} days. The oldest launch here may be missing its first events.`) : '';
  return `<div class="adm-table-card">
      <table class="adm-table adm-table--glasses" role="table" aria-label="Launches of the glasses plugin">
        ${theadHtml('glasses', COLUMNS, state.sort)}
        <tbody role="rowgroup">${rows.map((launch, index) => rowHtml(launch, vm, { ...ctx, index })).join('')}</tbody>
      </table>
    </div>${cut}`;
}

/**
 * The Glasses section.
 * @param {{ now: Date|string, timeZone?: string, data: { people: Array<object> },
 *   glasses: ReturnType<typeof glassesState> }} vm
 */
export function glassesHtml(vm) {
  const state = vm.glasses;
  const nameOf = personWords(vm.data.people);
  const known = new Set((vm.data.people ?? []).map((person) => person.id));
  const filtered = filterLaunches(state.launches, state, nameOf);
  const rows = sortRows(filtered, state.sort, GLASSES_SORTS, { nameOf });
  const ready = state.status === 'ready' && state.launches.length > 0;
  const filtering = filtered.length !== state.launches.length;
  const count = ready ? `${filtering ? `${num(rows.length)} of ` : ''}${plural(state.launches.length, 'launch', 'launches')} in the last ${GLASSES_DAYS} days` : '';
  return `<div class="adm-section adm-glasses">
    <div class="adm-toolbar adm-toolbar--logs">
      ${searchHtml({ name: 'glasses', label: 'Search person, phone, version or kind', value: state.q })}
      <label class="adm-switch">
        <input type="checkbox" class="adm-switch-input" data-adm-auto="glasses" data-focus-key="auto-refresh-glasses"${attr('checked', state.auto === true)}>
        <span class="adm-switch-track" aria-hidden="true"></span>
        <span class="adm-switch-label">Refresh every 30 seconds</span>
      </label>
    </div>
    <div class="adm-gl-summary" data-adm-region="glasses-summary">${ready ? summaryHtml(filtered) : ''}</div>
    <div class="adm-chip-groups" data-adm-region="glasses-chips">${ready ? chipGroups(state, state.launches, nameOf) : ''}</div>
    <div data-adm-region="glasses-results">
      ${count ? `<p class="adm-count" role="status">${esc(count)}</p>` : ''}
      ${resultsHtml(vm, rows, { nameOf, known })}
    </div>
  </div>`;
}
