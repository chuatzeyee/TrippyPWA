// The reading of the glasses diagnostics (table glasses_diag, migration 032): batches become
// launches, a launch becomes counts, and the counts become a verdict that carries its evidence.
// Pure. The rows are unauthenticated input (anyone holding a calendar link can post a batch), so
// every value is read by type and cut here; nothing is trusted to be the shape the plugin sends.
import { RULES, median, span, verdictOf, whole, words } from './admin-glasses-verdict.js';

export { RULES, span, verdictOf, words };
export const MAX_EVENTS = 2000;
const MAX_FACTS = 24;
const MAX_TEXT = 200;
/** No offset in a launch is believed past a day, and no figure past a thousand million. */
const MAX_AT = 86400000;
const MAX_NUMBER = 1e9;
// Control characters, line breaks and the marks that turn the reading direction: a posted text
// must stay one line of one fact, on the page and in the copied report.
const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]+/g;
const STAMP = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i;
const VIS = Object.freeze(['visible', 'hidden', 'unknown']);
export const VIS_WORDS = Object.freeze({ visible: 'Visible', hidden: 'Hidden', unknown: 'Not known' });

const isPlain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const clean = (value, max) => value.slice(0, max * 4).replace(UNSAFE, ' ').slice(0, max);
const bound = (value) => Math.max(-MAX_NUMBER, Math.min(MAX_NUMBER, Math.round(value)));
/** A short text for a value of any type: a text is cut, a number or a boolean is written, the rest is ''. */
export const text = (value, max = MAX_TEXT) => {
  if (typeof value === 'string') return clean(value, max);
  return whole(value) !== null ? String(bound(value)).slice(0, max) : typeof value === 'boolean' ? String(value) : '';
};

/** Epoch ms of a timestamp as the API or the SQL editor writes it ("2026-12-20 00:21:56.338109+00"), or null. */
export function stampMs(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.getTime();
  if (typeof value !== 'string') return null;
  const m = STAMP.exec(value.trim().slice(0, 48));
  if (!m) return null;
  const zone = m[8] && m[8].toUpperCase() !== 'Z' ? m[8] : '';
  const offset = zone ? (zone[0] === '-' ? -1 : 1) * (Number(zone.slice(1, 3)) * 60 + Number(zone.replace(':', '').slice(3, 5) || 0)) : 0;
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], Number(`0.${m[7] || 0}`) * 1000) - offset * 60000;
  return Number.isFinite(ms) ? Math.round(ms) : null;
}

/** A flat map of at most 24 short facts: text, whole numbers, booleans and null. Anything else reads "Not a plain value". */
export function flat(value) {
  const out = {};
  if (!isPlain(value)) return out;
  for (const [key, item] of Object.entries(value).slice(0, MAX_FACTS)) {
    const name = clean(String(key), 24);
    if (item === null || typeof item === 'boolean') out[name] = item;
    else if (typeof item === 'string') out[name] = clean(item, MAX_TEXT);
    else if (typeof item === 'number') out[name] = Number.isFinite(item) ? bound(item) : null;
    else out[name] = 'Not a plain value';
  }
  return out;
}

const tally = (map, key) => ({ ...map, [key]: (map[key] ?? 0) + 1 });
const bucket = () => ({ asked: 0, answered: 0, none: 0, odd: 0 });

/** The system and the phone out of the user agent the plugin sends ("Android 14; V2309A; wv; Chrome 131"). */
export function phoneOf(agent) {
  const parts = text(agent).split(';').map((part) => part.trim()).filter(Boolean);
  const named = parts.find((part) => /^(iOS|Android|HarmonyOS)\b/.test(part)) ?? '';
  const system = named.replace(/_/g, '.') || 'Not known';
  const model = parts.find((part) => part !== named && !/^(wv$|Chrome |WebKit |Version |Even)/.test(part)) ?? '';
  const engine = parts.filter((part) => /^(Chrome|WebKit) /.test(part)).join(', ');
  return { system, phone: model || (named.startsWith('iOS') ? 'iPhone' : 'Not known'), engine };
}

function eventOf(raw) {
  if (!isPlain(raw)) return null;
  const at = whole(raw.at);
  return { at: at !== null && at >= 0 && at <= MAX_AT ? at : null, k: text(raw.k, 40).trim() || 'event', d: flat(raw.d) };
}

/** How one position request ended: answered, none (null, threw) or odd (an answer the plugin rejected). */
function requestOf(d) {
  if (d.out === 'object') return d.latOk === false || d.lngOk === false || d.zero === true ? 'odd' : 'answered';
  return d.out === 'null' || d.out === 'threw' ? 'none' : 'odd';
}

/**
 * The counts of a run of events: the requests split by page visibility, the times, the probe, the
 * states. Sums of counts are counts, so the same shape describes one launch or all of them.
 */
export function countEvents(events) {
  const c = {
    events: events.length, asked: 0, answered: 0, none: 0, odd: 0, threw: 0, guards: 0,
    visible: bucket(), hidden: bucket(), unknown: bucket(),
    answerMs: [], accM: [], waitMs: [], limitMs: [], oddWhy: {}, location: [], skipOff: 0,
    probes: 0, probeSteps: 0, probeAnswered: 0, permission: {}, browser: {},
    states: {}, answers: {}, flushFails: {}, unknownKinds: {}, stream: null,
    streamCounts: 0, streamVis: 0, streamHid: 0, trials: 0, trialHeard: 0,
  };
  // stream.count carries running totals of one stream: the last of each stream is what it heard.
  let held = { vis: 0, hid: 0 };
  const closeStream = () => { c.streamVis += held.vis; c.streamHid += held.hid; held = { vis: 0, hid: 0 }; };
  let late = 0;
  let awaiting = false; // a request whose pos.end has not been read yet, and was odd
  for (const { k, d } of events) {
    if (k === 'locate') {
      const how = requestOf(d);
      const vis = d.vis === 'visible' || d.vis === 'hidden' ? d.vis : 'unknown';
      c.asked += 1; c[how] += 1; c[vis].asked += 1; c[vis][how] += 1;
      if (d.out === 'threw') c.threw += 1;
      if (how === 'answered') { if (whole(d.ms) !== null) c.answerMs.push(d.ms); if (whole(d.accM) !== null) c.accM.push(d.accM); }
      if (how === 'none') { if (whole(d.ms) !== null) c.waitMs.push(d.ms); if (whole(d.timeoutMs) !== null) c.limitMs.push(d.timeoutMs); }
      awaiting = how === 'odd';
    } else if (k === 'pos.end') {
      if (awaiting) c.oddWhy = tally(c.oddWhy, text(d.why, 24) || 'not said');
      awaiting = false;
    } else if (k === 'pos.guard') c.guards += 1;
    else if (k === 'pos.late') late += 1;
    else if (k === 'pos.skip') { if (d.why === 'off') c.skipOff += 1; }
    else if (k === 'diag.on') { if (typeof d.location === 'boolean') c.location.push(d.location); }
    else if (k === 'setting') { if (d.which === 'location') c.location.push(d.value === 'true'); }
    else if (k === 'flush.fail') c.flushFails = tally(c.flushFails, text(d.out, 24) || 'not said');
    else if (k === 'probe.start') c.probes += 1;
    else if (k === 'probe.permission') c.permission = tally(c.permission, text(d.out, 24) || 'not said');
    else if (k === 'probe.browser') c.browser = tally(c.browser, text(d.out, 24) || 'not said');
    else if (k === 'probe.stream') {
      // The stream tried out of sight for half a minute. "replaced" tells nothing either way.
      if (d.out !== 'replaced') { const heard = Math.max(0, whole(d.heard) ?? 0); c.trials += 1; c.trialHeard += heard; c.probeSteps += 1; if (heard > 0) c.probeAnswered += 1; }
    } else if (k === 'stream.count') {
      const now = { vis: Math.max(0, whole(d.visN) ?? 0), hid: Math.max(0, whole(d.hidN) ?? 0) };
      if (now.vis < held.vis || now.hid < held.hid) closeStream();
      held = now; c.streamCounts += 1;
    } else if (/^probe\.(?!end$)/.test(k)) { c.probeSteps += 1; if (d.out === 'object' || d.out === 'fix') c.probeAnswered += 1; }
    else if (/\.state$/.test(k)) c.states = tally(c.states, text(d.state, 24) || 'not said');
    else if (/\.check$/.test(k)) { /* the state line that follows says the same */ }
    else if (/\.answer$/.test(k)) c.answers = tally(c.answers, text(d.out, 24) || 'not said');
    else if (k.startsWith('stream.')) {
      if (k === 'stream.start') closeStream();
      const s = c.stream ?? { starts: 0, started: 0, stops: 0, heard: 0, kept: 0, quiet: 0, restarts: 0 };
      c.stream = {
        starts: s.starts + (k === 'stream.start'), started: s.started + (k === 'stream.start' && d.started === true),
        stops: s.stops + (k === 'stream.stop'), heard: s.heard + (k === 'stream.stop' ? whole(d.heard) ?? 0 : 0),
        kept: s.kept + (k === 'stream.stop' ? whole(d.kept) ?? 0 : 0), quiet: s.quiet + (k === 'stream.quiet'), restarts: s.restarts + (k === 'stream.restart'),
      };
      if (!KNOWN_KINDS.has(k)) c.unknownKinds = tally(c.unknownKinds, k);
    } else if (!KNOWN_KINDS.has(k)) c.unknownKinds = tally(c.unknownKinds, k);
  }
  // A request the host never answered leaves no locate row: it is one more request with no answer.
  closeStream();
  const silent = Math.max(0, c.guards - late);
  c.asked += silent; c.none += silent; c.unknown.asked += silent; c.unknown.none += silent;
  return c;
}

export const KNOWN_KINDS = new Set(['diag.on', 'setting', 'launch', 'flush.fail', 'locate', 'pos.ask', 'pos.skip', 'pos.guard', 'pos.late', 'pos.end',
  'stream.start', 'stream.first', 'stream.quiet', 'stream.restart', 'stream.stop', 'stream.count', 'vis.change', 'probe.start', 'probe.end']);

/** The counts of several launches added up. */
export function sumCounts(list) {
  const add = (a, b) => { const out = { ...a }; for (const [key, n] of Object.entries(b)) out[key] = (out[key] ?? 0) + n; return out; };
  const start = countEvents([]);
  return list.reduce((sum, c) => {
    const next = { ...sum };
    for (const key of ['events', 'asked', 'answered', 'none', 'odd', 'threw', 'guards', 'skipOff', 'probes', 'probeSteps', 'probeAnswered', 'streamCounts', 'streamVis', 'streamHid', 'trials', 'trialHeard']) next[key] = sum[key] + c[key];
    for (const key of VIS) next[key] = add(sum[key], c[key]);
    for (const key of ['answerMs', 'accM', 'waitMs', 'limitMs', 'location']) next[key] = [...sum[key], ...c[key]];
    for (const key of ['oddWhy', 'permission', 'browser', 'states', 'answers', 'flushFails', 'unknownKinds']) next[key] = add(sum[key], c[key]);
    next.stream = c.stream ? add(sum.stream ?? {}, c.stream) : sum.stream;
    return next;
  }, start);
}

/** The figures a page shows next to the counts. */
export function typical(c) {
  return { answerMs: median(c.answerMs), accM: median(c.accM), waitMs: median(c.waitMs), limitMs: median(c.limitMs), share: c.asked ? Math.round((c.answered / c.asked) * 100) : null, hiddenShare: c.asked ? Math.round((c.hidden.asked / c.asked) * 100) : null };
}

function launchOf(key, userId, sid, batches) {
  const ordered = batches.map((batch, index) => ({ batch, index })).sort((a, b) => {
    const sa = a.batch.seq ?? Infinity; const sb = b.batch.seq ?? Infinity;
    if (sa !== sb) return sa - sb;
    return ((a.batch.at ?? Infinity) - (b.batch.at ?? Infinity)) || a.index - b.index;
  }).map((entry) => entry.batch);
  // A batch sent twice (the plugin retries with the same number) repeats its events: one of each is kept.
  const seen = new Set();
  const events = [];
  let cut = false;
  for (const batch of ordered) {
    for (const raw of batch.events) {
      if (events.length >= MAX_EVENTS) { cut = true; break; }
      const event = eventOf(raw);
      if (!event) continue;
      const mark = `${event.at}|${event.k}|${JSON.stringify(event.d)}`;
      if (seen.has(mark)) continue;
      seen.add(mark);
      events.push(event);
    }
  }
  let last = 0;
  const inOrder = events.map((event, index) => { last = event.at ?? last; return { event, index, at: last }; })
    .sort((a, b) => a.at - b.at || a.index - b.index).map((entry) => entry.event);
  const env = flat(ordered.findLast((batch) => Object.keys(batch.env).length)?.env ?? {});
  const counts = countEvents(inOrder);
  const times = ordered.map((batch) => batch.at).filter((at) => at !== null);
  const durationMs = inOrder.reduce((max, event) => Math.max(max, event.at ?? 0), 0);
  const lastAt = times.length ? Math.max(...times) : null;
  const on = inOrder.find((event) => event.k === 'diag.on')?.d ?? null;
  return {
    id: key, userId, sid, shortId: sid.slice(0, 8) || 'unknown', ver: text(ordered.find((batch) => batch.ver)?.ver ?? env.ver, 24) || 'Not known',
    env, ...phoneOf(env.ua), tz: text(env.tz, 40), src: text(env.src, 40) || text(inOrder.find((event) => event.k === 'launch')?.d.src, 40),
    firstAt: times.length ? Math.min(...times) : null, lastAt, startedAt: lastAt === null ? null : lastAt - durationMs, durationMs,
    batches: ordered.length, cut, switches: on ? { location: on.location, directions: on.directions, linked: on.linked } : null,
    events: inOrder, kinds: [...new Set(inOrder.map((event) => event.k))], counts, typical: typical(counts), verdict: verdictOf(counts),
    probe: inOrder.filter((event) => /^probe\.(?!start$|end$)/.test(event.k)).map((event) => ({ step: event.k.slice(6), out: text(event.d.out, 24), ms: whole(event.d.ms), limitMs: whole(event.d.timeoutMs), type: text(event.d.type, 24), heard: whole(event.d.heard) })),
  };
}

/** Batches as launches, newest first. One launch is one (user_id, sid). */
export function groupLaunches(batches) {
  const groups = new Map();
  for (const row of Array.isArray(batches) ? batches : []) {
    if (!isPlain(row)) continue;
    const userId = text(row.user_id ?? row.u, 64) || 'unknown';
    const sid = text(row.sid, 64) || 'unknown';
    const key = `${userId}:${sid}`;
    const seq = whole(row.seq);
    const batch = { at: stampMs(row.created_at), seq: seq !== null && seq >= 0 ? seq : null, ver: text(row.ver, 24), env: isPlain(row.env) ? row.env : {}, events: Array.isArray(row.events) ? row.events : [] };
    const held = groups.get(key);
    if (held) held.batches.push(batch); else groups.set(key, { userId, sid, batches: [batch] });
  }
  return [...groups.entries()].map(([key, group]) => launchOf(key, group.userId, group.sid, group.batches))
    .sort((a, b) => (b.lastAt ?? -Infinity) - (a.lastAt ?? -Infinity));
}

const countBy = (launches, read) => {
  const map = new Map();
  for (const launch of launches) { const key = read(launch); map.set(key, (map.get(key) ?? 0) + 1); }
  return [...map.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : 1));
};

/** Everything across launches: the totals, the summed counts and their verdict, and who, what version and what system. */
export function summarise(launches) {
  const counts = sumCounts(launches.map((launch) => launch.counts));
  const verdicts = RULES.map((rule) => ({ key: rule.key, label: rule.label, tone: rule.tone, count: launches.filter((launch) => launch.verdict.key === rule.key).length })).filter((entry) => entry.count);
  return {
    launches: launches.length, people: new Set(launches.map((launch) => launch.userId)).size, counts, typical: typical(counts),
    verdict: launches.length ? verdictOf(counts) : null, verdicts,
    byPerson: countBy(launches, (launch) => launch.userId), byVersion: countBy(launches, (launch) => launch.ver), bySystem: countBy(launches, (launch) => launch.system),
  };
}

const fold = (value) => String(value ?? '').toLowerCase().trim();

/**
 * @param {Array<object>} launches
 * @param {{ q?: string, verdict?: string, person?: string|null, version?: string|null, system?: string|null }} filter
 *   `verdict` is a rule key or 'all'; the other three are a value of a row, or null for no filter (a row can hold any text, 'all' too)
 * @param {(userId: string) => string} [nameOf] so a search also finds the person's name
 */
export function filterLaunches(launches, { q = '', verdict = 'all', person = null, version = null, system = null } = {}, nameOf = () => '') {
  const needle = fold(q);
  return (launches ?? []).filter((launch) => {
    if (verdict !== 'all' && launch.verdict.key !== verdict) return false;
    if (person !== null && launch.userId !== person) return false;
    if (version !== null && launch.ver !== version) return false;
    if (system !== null && launch.system !== system) return false;
    if (!needle) return true;
    return [nameOf(launch.userId), launch.userId.slice(0, 8), launch.shortId, launch.phone, launch.system, launch.ver, launch.src, launch.tz, launch.verdict.label, ...launch.kinds]
      .some((value) => fold(value).includes(needle));
  });
}

/** What each column of the launch table sorts by. `ctx.nameOf` gives the person's name. */
export const GLASSES_SORTS = Object.freeze({
  verdict: (launch) => RULES.findIndex((rule) => rule.key === launch.verdict.key),
  time: (launch) => launch.lastAt,
  person: (launch, ctx) => fold(ctx?.nameOf?.(launch.userId) || launch.userId),
  answered: (launch) => launch.typical.share,
  hidden: (launch) => (launch.counts.hidden.asked ? launch.counts.hidden.answered / launch.counts.hidden.asked : null),
  duration: (launch) => launch.durationMs,
});
