// An opened launch of the Glasses section: the verdict with its evidence, the two copy buttons, the
// requests by visibility, where it ran, the probe step by step and the timeline. Strings only; the
// rows are unauthenticated input, so every value goes through esc() or attr().
import { attr, cls, esc } from '../views/shared/html.js';
import { icon } from '../views/shared/icons.js';
import { num } from './admin-format.js';
import { VIS_WORDS } from './admin-glasses-model.js';
import { launchFacts, probeRow, repeatWords, timeline } from './admin-glasses-timeline.js';
import { chipsHtml, pillHtml, tagHtml } from './admin-parts.js';

/** Labelled facts in two aligned columns. */
export function factsHtml(facts, { wide = false } = {}) {
  const rows = facts.map((fact) => `<div class="adm-fact"><dt>${esc(fact.label)}</dt><dd>${esc(fact.value)}</dd></div>`).join('');
  return `<dl class="${cls('adm-facts', { 'adm-facts--wide': wide })}">${rows}</dl>`;
}

/** A verdict: the pill and the evidence that fired it. */
export function verdictHtml(verdict, { pill = true, pairs = false } = {}) {
  const lead = [{ label: 'Means', value: verdict.means }, { label: 'Next', value: verdict.next }].filter((fact) => fact.value);
  const rows = verdict.evidence.map((fact) => `<div class="adm-fact"><dt>${esc(fact.label)}</dt><dd>${esc(fact.value)}</dd></div>`).join('');
  return `<div class="adm-verdict">${pill ? pillHtml(verdict.label, verdict.tone) : ''}
      <dl class="adm-facts adm-facts--lead">${lead.map((fact) => `<div class="adm-fact"><dt>${esc(fact.label)}</dt><dd>${esc(fact.value)}</dd></div>`).join('')}</dl>
      <dl class="${cls('adm-facts', { 'adm-facts--pairs': pairs })}">${rows}</dl>
    </div>`;
}

function shareHtml(row) {
  if (!row.asked) return '<span class="adm-quiet">Not asked</span>';
  const share = Math.round((row.answered / row.asked) * 100);
  return `<span class="adm-share"><svg class="adm-meter" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect class="adm-meter-track" width="100" height="4"/><rect class="adm-meter-fill" width="${share}" height="4"/></svg><span class="adm-mono">${share}%</span></span>`;
}

/**
 * The heart of the section: position requests by whether the Even app's page was in front, against
 * whether the phone answered. A "Not known" row appears only when a request had no visibility.
 */
export function matrixHtml(counts, { label = 'Position requests by page visibility' } = {}) {
  const rows = ['visible', 'hidden', 'unknown'].filter((key) => key !== 'unknown' || counts.unknown.asked > 0).map((key) => {
    const row = counts[key];
    const missed = row.none + row.odd;
    return `<tr>
        <th scope="row">${esc(VIS_WORDS[key])}</th>
        <td class="adm-matrix-n"${attr('data-tone', row.answered ? 'ok' : null)}>${num(row.answered)}</td>
        <td class="adm-matrix-n"${attr('data-tone', missed ? 'bad' : null)}>${num(missed)}</td>
        <td class="adm-matrix-share">${shareHtml(row)}</td>
      </tr>`;
  }).join('');
  return `<table class="adm-matrix"${attr('aria-label', label)}>
      <thead><tr><th scope="col">Page</th><th scope="col">Answered</th><th scope="col">None</th><th scope="col">Share answered</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function probeHtml(launch) {
  if (!launch.probe.length) return '<p class="adm-quiet">No probe ran in this launch.</p>';
  const rows = launch.probe.map(probeRow).map((row) => `<tr>
      <th scope="row">${esc(row.step)}</th>
      <td>${pillHtml(row.outcome, row.tone)}</td>
      <td class="adm-mono">${esc(row.time)}</td>
      <td class="adm-mono adm-steps-limit">${esc(row.limit)}</td>
    </tr>`).join('');
  return `<table class="adm-steps" aria-label="Probe steps">
      <thead><tr><th scope="col">Step</th><th scope="col">Outcome</th><th scope="col">Time</th><th scope="col" class="adm-steps-limit">Limit</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function lineHtml(line) {
  const repeat = repeatWords(line);
  const facts = line.facts.map((fact) => `<span class="${cls('adm-tl-fact', { 'adm-tl-fact--raw': fact.raw })}"><span class="adm-tl-key">${esc(fact.label)}</span> ${esc(fact.about ? `about ${fact.value}` : fact.value)}</span>`).join('');
  const name = line.known ? `<span class="adm-tl-kind">${esc(line.label)}</span>` : `<span class="adm-tl-kind adm-tl-kind--raw">${esc(line.label)}</span>`;
  return `<li class="adm-tl-line"${attr('data-tone', line.mark?.tone ?? null)}>
      <span class="adm-tl-clock adm-mono">${esc(line.clock)}</span>
      <span class="adm-tl-what">${name}${line.mark ? pillHtml(line.mark.label, line.mark.tone) : ''}${line.known ? '' : tagHtml('New kind')}</span>
      <span class="adm-tl-where">${line.page ? tagHtml(line.page) : ''}${line.vis ? `<span class="adm-tag adm-tl-vis">${esc(line.vis)}</span>` : ''}</span>
      <span class="adm-tl-facts">${repeat ? `<span class="adm-tl-repeat">${esc(repeat)}</span>` : ''}${facts}</span>
    </li>`;
}

function timelineHtml(launch, mode) {
  const { lines, total, hidden, shown } = timeline(launch, mode);
  const notes = [
    mode === 'key' && hidden ? `${num(hidden)} of ${num(total)} events are bookkeeping or probe steps and left out` : '',
    shown > lines.length ? `The first ${num(lines.length)} of ${num(shown)} lines` : '',
    launch.cut ? 'This launch was cut at 2,000 events' : '',
  ].filter(Boolean).join('. ');
  const options = [{ key: 'key', label: 'Key events' }, { key: 'all', label: 'All events', count: total }];
  return `<section class="adm-launch-part adm-tl">
      <div class="adm-tl-head">
        <h3 class="adm-sub-title">Timeline</h3>
        ${chipsHtml({ name: 'gl-mode', label: 'Which events to show', active: mode === 'all' ? 'all' : 'key', options })}
      </div>
      ${lines.length ? `<ol class="adm-tl-list">${lines.map(lineHtml).join('')}</ol>` : '<p class="adm-quiet">No events in this launch.</p>'}
      ${notes ? `<p class="adm-quiet adm-tl-note">${esc(notes)}</p>` : ''}
    </section>`;
}

/** The opened launch, as the detail row of the launch table. */
export function launchDetailHtml(launch, { colspan, mode = 'key', copied = null, domId, now = null, timeZone }) {
  const { environment, counted } = launchFacts(launch, { now, timeZone });
  const button = (action, kind, label) => {
    const done = copied === `${kind}:${launch.id}`;
    return `<button type="button" class="ui-btn ui-btn--small adm-copy"${attr('data-adm-action', action)}${attr('data-adm-id', launch.id)}${attr('data-focus-key', `${action}-${launch.id}`)}>${icon(done ? 'check' : kind === 'json' ? 'file' : 'copy', 16)}<span>${done ? 'Copied' : label}</span></button>`;
  };
  return `<tr class="adm-detail-row" role="row"><td role="cell" colspan="${colspan}">
      <div class="adm-detail adm-detail--launch"${attr('id', domId)}>
        <div class="adm-launch-top">
          ${verdictHtml(launch.verdict, { pill: false, pairs: true })}
          <p class="adm-detail-actions adm-launch-actions">${button('copy-launch', 'summary', 'Copy summary')}${button('copy-launch-json', 'json', 'Copy as JSON')}</p>
        </div>
        <div class="adm-launch-cols">
          <section class="adm-launch-part"><h3 class="adm-sub-title">Requests</h3>${matrixHtml(launch.counts, { label: 'Position requests of this launch by page visibility' })}${factsHtml(counted, { wide: true })}</section>
          <section class="adm-launch-part"><h3 class="adm-sub-title">Probe</h3>${probeHtml(launch)}</section>
          <section class="adm-launch-part"><h3 class="adm-sub-title">Environment</h3>${factsHtml(environment, { wide: true })}</section>
        </div>
        ${timelineHtml(launch, mode)}
      </div>
    </td></tr>`;
}
