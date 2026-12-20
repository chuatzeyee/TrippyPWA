// A launch of the glasses plugin as lines a person can read: one line per event with its clock
// offset, a plain name, the page, the visibility and the few facts that matter for that kind, in a
// fixed order. Runs of the same event fold into one line. Also the plain text report of a launch.
// Pure; every value was already read by type and cut in admin-glasses-model.js.
import { formatDate, formatDateTime, formatTime } from './admin-format.js';
import { KNOWN_KINDS, VIS_WORDS, span, text, words } from './admin-glasses-model.js';

export const MAX_LINES = 300;
const MAX_RAW_FACTS = 12;

const KIND_WORDS = Object.freeze({
  'diag.on': 'Diagnostics on', setting: 'Switch changed', launch: 'Launch', 'flush.fail': 'Send failed', locate: 'Position request',
  'pos.ask': 'Asks for a reading', 'pos.skip': 'Does not ask', 'pos.guard': 'No answer in 12 s', 'pos.late': 'Late answer', 'pos.end': 'Request ended',
  'stream.start': 'Stream start', 'stream.first': 'Stream, first reading', 'stream.quiet': 'Stream quiet', 'stream.restart': 'Stream restart', 'stream.stop': 'Stream stop',
  'stream.count': 'Stream count', 'vis.change': 'Page visibility', 'probe.stream': 'Probe, stream trial',
  'probe.start': 'Probe starts', 'probe.end': 'Probe ends', 'probe.raw': 'Probe, raw call', 'probe.medium': 'Probe, medium', 'probe.low': 'Probe, low',
  'probe.high': 'Probe, high', 'probe.permission': 'Probe, permission', 'probe.browser': 'Probe, browser',
});
const OUT_WORDS = Object.freeze({ object: 'Reading', null: 'None', threw: 'Threw', late: 'Late', none: 'Not there', fix: 'Fix', error: 'Error', granted: 'Granted', denied: 'Denied', prompt: 'Prompt', ok: 'Sent', offline: 'Offline', failed: 'Failed', busy: 'Busy', stopped: 'Stopped', refused: 'Refused', unlinked: 'Not linked', ran: 'Ran', replaced: 'Replaced' });
const WHY_WORDS = Object.freeze({
  'pos.skip': { off: 'Location off', flying: 'One is under way', gap: 'Asked a moment ago' },
  'probe.start': { null: 'A request gave nothing', threw: 'A request threw', guard: 'No answer in 12 s', tap: 'Tapped' },
});
const BAD_OUT = new Set(['null', 'threw', 'late', 'error', 'denied', 'offline', 'failed', 'refused', 'unlinked', 'stopped']);
const BAD_STATE = new Set(['no-position']);
const WARN_STATE = new Set(['weak', 'far']);
const QUIET_KINDS = new Set(['pos.ask', 'pos.skip', 'pos.end', 'stream.first']);
// The page and the visibility have their own columns; the rest is the shape of a reading, which the answer already tells.
const SILENT = new Set(['pg', 'vis', 'n', 'head', 'tsAgeMs', 'len', 'json']);

const onOff = (value) => (value === true ? 'On' : value === false ? 'Off' : 'Not known');
const yesNo = (value) => (value === true ? 'Yes' : value === false ? 'No' : 'Not known');
const outWord = (value) => (Object.hasOwn(OUT_WORDS, value) ? OUT_WORDS[value] : words(value));
const ms = (value) => (typeof value === 'number' ? span(value) : null);

// The facts of an event, in the one order every line keeps. `measure` marks a figure that differs
// from one repeat to the next, so it does not stop two lines from folding.
const FACTS = Object.freeze([
  ['out', 'Answer', outWord], ['state', 'State', words], ['check', 'Check', words], ['why', 'Why', (v, k) => (Object.hasOwn(WHY_WORDS, k) && Object.hasOwn(WHY_WORDS[k], v) ? WHY_WORDS[k][v] : v === '' ? null : words(v))],
  ['kept', 'Kept', (v) => (typeof v === 'boolean' ? yesNo(v) : String(v))], ['ms', 'Time', ms, true], ['timeoutMs', 'Limit', ms], ['accM', 'Accuracy', (v) => (typeof v === 'number' ? `${v} m` : null), true],
  ['ask', 'Asked', words], ['probing', 'During probe', (v) => (v === true ? 'Yes' : null)], ['type', 'Type', (v, k, d) => (d.out === v || v === 'object' ? null : String(v))],
  ['err', 'Error', String], ['msg', 'Message', String], ['errCode', 'Code', String], ['code', 'Code', String], ['status', 'Status', (v) => (v ? String(v) : null)], ['reason', 'Reason', words],
  ['location', 'Location', onOff], ['directions', 'Directions', onOff], ['linked', 'Linked', yesNo], ['which', 'Switch', words], ['value', 'Value', String], ['src', 'Source', words],
  ['fix', 'Fix', yesNo], ['used', 'Used', words], ['wide', 'Wide', yesNo], ['prior', 'Stop before', yesNo], ['ageMs', 'Age', ms, true], ['lastAgeMs', 'Last good', ms, true],
  ['started', 'Started', yesNo], ['intervalMs', 'Every', ms], ['distanceFilter', 'Distance', (v) => `${v} m`], ['heard', 'Heard', String], ['visN', 'Heard visible', String], ['hidN', 'Heard hidden', String], ['quietMs', 'Quiet', ms, true], ['gapMs', 'Gap', ms],
  ['latOk', 'Latitude', (v) => (v === false ? 'Not valid' : null)], ['lngOk', 'Longitude', (v) => (v === false ? 'Not valid' : null)], ['zero', 'Zero and zero', (v) => (v === true ? 'Yes' : null)], ['keys', 'Keys', (v, k) => (k === 'locate' ? null : String(v))],
]);

const NAMED = new Set(FACTS.map(([field]) => field));

/** "0:24.2", "10:33.9": minutes, seconds and tenths since the launch. */
export function clock(at) {
  if (typeof at !== 'number') return 'Not known';
  const tenths = Math.floor(at / 100);
  const seconds = Math.floor(tenths / 10) % 60;
  return `${Math.floor(tenths / 600)}:${String(seconds).padStart(2, '0')}.${tenths % 10}`;
}

/** The name of a kind for the page, and whether the page knows it. A page kind ("start.state") is named by its page. */
export function kindWord(kind) {
  if (Object.hasOwn(KIND_WORDS, kind)) return { label: KIND_WORDS[kind], known: true };
  const paged = /^([a-z]+)\.(state|check|answer)$/.exec(kind);
  if (paged) return { label: `${words(paged[1])} ${paged[2]}`, known: true };
  const step = /^probe\.([a-z]+)$/.exec(kind);
  if (step) return { label: `Probe, ${step[1]}`, known: true };
  return { label: kind, known: false };
}

const isKnown = (kind) => KNOWN_KINDS.has(kind) || kindWord(kind).known;

function markOf(kind, d) {
  if (kind === 'locate' || kind.startsWith('probe.') || kind.endsWith('.answer')) {
    if (kind === 'locate' && d.out === 'object' && (d.latOk === false || d.lngOk === false || d.zero === true)) return { label: 'Rejected', tone: 'bad' };
    if (kind === 'probe.stream' && d.out === 'ran') return d.heard > 0 ? null : { label: 'None', tone: 'bad' };
    return BAD_OUT.has(d.out) ? { label: outWord(d.out), tone: 'bad' } : null;
  }
  if (kind === 'pos.guard' || kind === 'flush.fail') return { label: kind === 'pos.guard' ? 'None' : 'Failed', tone: 'bad' };
  const said = d.state ?? d.check;
  if (BAD_STATE.has(said)) return { label: words(said), tone: 'bad' };
  if (WARN_STATE.has(said)) return { label: words(said), tone: 'warn' };
  if (kind === 'stream.quiet' || kind === 'stream.restart') return { label: 'Quiet', tone: 'warn' };
  return null;
}

function lineOf(event) {
  const { k, d } = event;
  const known = isKnown(k);
  const facts = [];
  for (const [field, label, say, measure] of known ? FACTS : []) {
    if (!Object.hasOwn(d, field) || d[field] === null) continue;
    const value = say(d[field], k, d);
    if (value !== null && value !== '') facts.push({ label, value: String(value), measure: measure === true });
  }
  // A field this page has no word for (a newer plugin, an unknown kind) is shown as it came.
  const raw = Object.entries(d).filter(([field]) => !SILENT.has(field) && !(known && NAMED.has(field))).slice(0, MAX_RAW_FACTS);
  for (const [field, value] of raw) facts.push({ label: field, value: value === null ? 'null' : String(value), measure: false, raw: true });
  const vis = d.vis === 'visible' || d.vis === 'hidden' ? VIS_WORDS[d.vis] : '';
  const mark = markOf(k, d);
  // The pill already says the answer or the state: the fact is not written twice.
  const said = mark ? facts.filter((entry) => !(entry.value === mark.label && ['Answer', 'State', 'Check'].includes(entry.label))) : facts;
  return {
    at: event.at, clock: clock(event.at), kind: k, label: kindWord(k).label, known, key: !QUIET_KINDS.has(k),
    out: text(d.out, 24), page: text(d.pg, 24).trim() ? words(text(d.pg, 24)) : '', vis, mark, facts: said, count: 1, every: null,
    same: JSON.stringify([k, d.pg ?? '', vis, facts.filter((fact) => !fact.measure).map((fact) => [fact.label, fact.value])]),
  };
}

/** Neighbours that say the same thing become one line: "5 times, every 75 s", with the middle figure of each measure. */
function folded(lines) {
  const out = [];
  let run = [];
  const close = () => {
    if (!run.length) return;
    const [first] = run;
    if (run.length === 1) { out.push(first); run = []; return; }
    const ats = run.map((line) => line.at).filter((at) => typeof at === 'number');
    const every = ats.length > 1 ? Math.round((ats.at(-1) - ats[0]) / (ats.length - 1)) : null;
    const middle = run[Math.floor(run.length / 2)];
    out.push({ ...first, count: run.length, every, facts: first.facts.map((fact, i) => (fact.measure && middle.facts[i]?.label === fact.label ? { ...middle.facts[i], about: true } : fact)) });
    run = [];
  };
  for (const line of lines) {
    if (run.length && run[0].same !== line.same) close();
    run = [...run, line];
  }
  close();
  return out;
}

/**
 * The lines of a launch. `mode` 'key' leaves out the bookkeeping of position.js (asks, skips, ends:
 * the request line says the same); 'all' keeps every event. Unknown kinds are always shown.
 * @returns {{ lines: Array<object>, total: number, hidden: number, shown: number }}
 */
export function timeline(launch, mode = 'key') {
  const all = (launch?.events ?? []).map(lineOf);
  const wanted = mode === 'all' ? all : withProbesFolded(all.filter((line) => line.key));
  const lines = folded(wanted.lines ?? wanted);
  return { lines: lines.slice(0, MAX_LINES), total: all.length, hidden: mode === 'all' ? 0 : all.length - wanted.kept, shown: lines.length };
}

const HOST_STEP = /^probe\.(?!start$|end$|permission$|browser$)/;
const stepAnswered = (line) => line.out === 'object' || line.out === 'fix' || (line.kind === 'probe.stream' && line.out === 'ran' && !line.mark);

/**
 * In the key events a probe is one line: its steps are in the Probe table of the launch, so the
 * line where it ends says how many of the steps asked of the Even app answered. A probe that never
 * ended (the launch was cut) keeps its steps.
 */
function withProbesFolded(lines) {
  const out = [];
  let steps = null;
  for (const line of lines) {
    if (line.kind === 'probe.start') { if (steps) out.push(...steps); steps = []; out.push(line); continue; }
    if (!steps) { out.push(line); continue; }
    if (line.kind.startsWith('probe.') && line.kind !== 'probe.end') { steps.push(line); continue; }
    if (line.kind !== 'probe.end') { out.push(line); continue; }
    const host = steps.filter((step) => HOST_STEP.test(step.kind) && step.out !== 'replaced');
    const answered = host.filter(stepAnswered).length;
    const fact = { label: 'Steps', value: `${answered} of ${host.length} answered`, measure: false };
    out.push({ ...line, facts: [fact, ...line.facts], mark: host.length && !answered ? { label: 'None', tone: 'bad' } : line.mark, same: `${line.same}|${fact.value}` });
    steps = null;
  }
  if (steps) out.push(...steps);
  return { lines: out, kept: out.length };
}

/** "5 times, every 75 s" for a folded line, '' for a single one. */
export function repeatWords(line) {
  if (line.count < 2) return '';
  return line.every ? `${line.count} times, every ${span(line.every)}` : `${line.count} times`;
}

const tallyWords = (map) => Object.entries(map).map(([key, n]) => `${words(key)}${n > 1 ? ` (${n})` : ''}`).join(', ');

/** The labelled facts of a launch that are not its verdict: where it ran and what it counted. */
export function launchFacts(launch, { now = null, timeZone } = {}) {
  const env = launch.env;
  const c = launch.counts;
  const t = launch.typical;
  const at = launch.startedAt === null ? null : new Date(launch.startedAt);
  const utc = at ? `${formatDate(at, { timeZone: 'UTC' })}, ${formatTime(at, { timeZone: 'UTC' })} UTC` : 'Not known';
  // On the page the start reads in the zone of the table beside it, then in UTC; the copied report is for someone elsewhere, so UTC alone.
  const started = now && at ? [['Started', formatDateTime(at, now, { timeZone })], ['Started UTC', utc]] : [['Started', utc]];
  const environment = [
    ...started, ['Last heard', launch.lastAt === null ? 'Not known' : now ? formatDateTime(new Date(launch.lastAt), now, { timeZone }) : `${formatDate(new Date(launch.lastAt), { timeZone: 'UTC' })}, ${formatTime(new Date(launch.lastAt), { timeZone: 'UTC' })} UTC`], ['Ran for', span(launch.durationMs)], ['Phone', launch.phone], ['System', launch.system], ['Engine', launch.engine || 'Not known'],
    ['Plugin', launch.ver], ['SDK', text(env.sdk, 24) || 'Not known'], ['Glasses', text(env.device, 24).toUpperCase() || 'Not known'], ['Source', launch.src ? words(launch.src) : 'Not known'],
    ['Time zone', launch.tz || 'Not known'], ['Language', text(env.lang, 24) || 'Not known'], ['Online', yesNo(env.online)], ['Geolocation', env.geo === true ? 'In the WebView' : env.geo === false ? 'Not in the WebView' : 'Not known'],
    ['Location', onOff(launch.switches?.location)], ['Directions', onOff(launch.switches?.directions)], ['Linked', yesNo(launch.switches?.linked)],
  ].map(([label, value]) => ({ label, value }));
  const counted = [
    ...(t.answerMs !== null ? [['Answer time', span(t.answerMs)]] : []), ...(t.accM !== null ? [['Accuracy', `${t.accM} m`]] : []),
    ...(c.guards ? [['No answer in 12 s', String(c.guards)]] : []),
    ...(Object.keys(c.states).length ? [['Page states', tallyWords(c.states)]] : []), ...(Object.keys(c.answers).length ? [['Server answers', tallyWords(c.answers)]] : []),
    ...(Object.keys(c.flushFails).length ? [['Send failures', tallyWords(c.flushFails)]] : []),
    ...(c.stream ? [['Stream', `${c.stream.starts} started, ${c.stream.heard} heard, ${c.stream.kept} kept, ${c.stream.quiet + c.stream.restarts} quiet`]] : []),
    ...(c.streamCounts ? [['Stream heard', `${c.streamVis} visible, ${c.streamHid} hidden`]] : []),
    ...(Object.keys(c.unknownKinds).length ? [['New kinds', Object.entries(c.unknownKinds).map(([key, n]) => `${key} (${n})`).join(', ')]] : []),
    ['Events', `${c.events} in ${launch.batches} ${launch.batches === 1 ? 'batch' : 'batches'}${launch.cut ? ', cut' : ''}`],
  ].map(([label, value]) => ({ label, value }));
  return { environment, counted };
}

// The two steps that ask the WebView itself read in plain words, as in the evidence of the verdict.
const STEP_WORDS = Object.freeze({ permission: { prompt: 'Not yet granted' }, browser: { late: 'After the limit', fix: 'Reading' } });
const stepWord = (step) => (Object.hasOwn(STEP_WORDS, step.step) && Object.hasOwn(STEP_WORDS[step.step], step.out) ? STEP_WORDS[step.step][step.out] : outWord(step.out));

/** One probe step in words: { step, outcome, tone, time, limit }. */
export function probeRow(step) {
  const trial = step.step === 'stream' && step.out === 'ran';
  const bad = trial ? !(step.heard > 0) : BAD_OUT.has(step.out);
  const good = trial ? step.heard > 0 : ['object', 'fix', 'granted'].includes(step.out);
  return { step: words(step.step), outcome: trial ? `${step.heard ?? 0} heard` : step.out ? stepWord(step) : 'Not said', tone: bad ? 'bad' : good ? 'ok' : 'quiet', time: step.ms === null ? '' : span(step.ms), limit: step.limitMs === null ? '' : span(step.limitMs) };
}

const pad = (label) => `${label}:`.padEnd(22);

/**
 * A launch as plain text for a message to the plugin author or to Even Realities: the verdict, its
 * evidence, where it ran and what it counted. No account, no name: the short launch id alone.
 */
export function summaryText(launch) {
  const { environment, counted } = launchFacts(launch);
  const probe = launch.probe.map(probeRow).map((row) => `${row.step} ${row.outcome.toLowerCase()}${row.time ? ` ${row.time}` : ''}`).join(', ');
  return [
    'Trippy glasses diagnostics',
    `${pad('Launch')}${launch.shortId}`,
    `${pad('Verdict')}${launch.verdict.label}`,
    `${pad('Means')}${launch.verdict.means}`,
    `${pad('Next')}${launch.verdict.next}`,
    ...launch.verdict.evidence.map((fact) => `${pad(fact.label)}${fact.value}`),
    '',
    ...environment.map((fact) => `${pad(fact.label)}${fact.value}`),
    '',
    `${pad('Requests')}${launch.counts.asked} asked, ${launch.counts.answered} answered`,
    ...counted.map((fact) => `${pad(fact.label)}${fact.value}`),
    ...(probe ? [`${pad('Probe')}${probe}`] : []),
  ].join('\n');
}

/** The launch as indented JSON for the clipboard: its events and counts, the account left as its first eight characters. */
export function launchJson(launch) {
  const { id, userId, events, verdict, counts, ...rest } = launch;
  void id;
  try {
    return JSON.stringify({ ...rest, person: userId.slice(0, 8), verdict: { label: verdict.label, kind: verdict.kind, evidence: verdict.evidence }, counts, events }, null, 2);
  } catch { return '{}'; }
}
