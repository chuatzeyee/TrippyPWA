// The verdict of the glasses diagnostics: a small table of rules read from the top, each with the
// counts that fire it, what it means, what to do next and its evidence as labelled facts. Pure. The
// counts come from countEvents() in admin-glasses-model.js; a verdict never says more than they show.
export const MIN_EVENTS = 4;
/** A bad verdict needs this many requests with no answer; fewer reads "Some unanswered". */
export const MIN_MISSES = 3;
const MIN_PROBE_STEPS = 3;

export const whole = (value) => (typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null);

export const median = (list) => {
  if (!list.length) return null;
  const sorted = [...list].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
};

/** "12 ms", "2.0 s", "10 min 34 s". */
export function span(ms) {
  if (whole(ms) === null) return 'Not known';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1).replace(/^(\d{2,})\.0$/, '$1')} s`;
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

/** "no-position" and "glassesMenu" as words: "No position", "Glasses menu". */
export const words = (key) => { const w = String(key).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_.]+/g, ' ').trim().toLowerCase(); return w ? w.charAt(0).toUpperCase() + w.slice(1) : 'Not said'; };

const ODD_WORDS = { 'not-object': 'Not an object', 'not-number': 'Not a number', range: 'Out of range', zero: 'Zero and zero', late: 'Came late', dropped: 'Dropped' };
// The probe asks the WebView's own geolocation too: these are its answers in plain words.
const PERMISSION_WORDS = { prompt: 'Not yet granted', granted: 'Granted', denied: 'Denied', none: 'Not there', late: 'No answer in time', threw: 'Threw' };
const BROWSER_WORDS = { fix: 'Gave a reading', error: 'Error', late: 'Came after the limit', none: 'Not there' };

const fact = (label, value) => ({ label, value });
const said = (map, key) => (Object.hasOwn(map, key) ? map[key] : words(key));
const top = (map) => Object.entries(map).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
const ofAsked = (b) => (b.asked ? `${b.answered} of ${b.asked} answered` : 'Not asked');
const locationWord = (c) => (c.location.length ? (c.location.at(-1) ? 'On' : 'Off') : c.skipOff ? 'Off' : 'Not known');
/** Readings a stream gave while the phone page was out of sight (the two experiments of plugin 1.1.9). */
export const hiddenHeard = (c) => c.streamHid + c.trialHeard;

function visFacts(c) {
  return [fact('Visible', ofAsked(c.visible)), fact('Hidden', ofAsked(c.hidden)), ...(c.unknown.asked ? [fact('Not known', ofAsked(c.unknown))] : [])];
}
function streamFacts(c) {
  const out = [];
  if (c.streamCounts) out.push(fact('Stream hidden', `${c.streamHid} heard`), fact('Stream visible', `${c.streamVis} heard`));
  if (c.trials) out.push(fact('Stream trial', `${c.trialHeard} heard${c.trials > 1 ? ` in ${c.trials} trials` : ''}`));
  return out;
}
function probeFacts(c) {
  const out = [];
  if (c.probeSteps) out.push(fact('Probe', `${c.probeAnswered} of ${c.probeSteps} steps answered`));
  if (top(c.permission)) out.push(fact('Browser permission', said(PERMISSION_WORDS, top(c.permission))));
  if (top(c.browser)) out.push(fact('Browser position', said(BROWSER_WORDS, top(c.browser))));
  return out;
}
function waitFacts(c) {
  const out = [];
  if (c.waitMs.length) out.push(fact('Wait', span(median(c.waitMs))));
  if (c.limitMs.length) out.push(fact('Time limit', span(median(c.limitMs))));
  out.push(...streamFacts(c), ...probeFacts(c));
  if (c.threw) out.push(fact('Threw', `${c.threw} of ${c.asked}`));
  return out;
}

const onlyHiddenMissed = (c) => c.none > 0 && c.none === c.hidden.none && c.hidden.answered === 0;

/**
 * The verdict rules, read from the top: the first whose `when` holds names the launch. Each says
 * only what its counts show, and hands those counts back as labelled facts.
 */
export const RULES = Object.freeze([
  { key: 'not-enough', label: 'Not enough', kind: 'unsure', tone: 'quiet',
    means: 'Too few events to say anything', next: 'Keep the glasses page open for two minutes',
    when: (c) => c.asked === 0 && c.probeSteps === 0 && c.events < MIN_EVENTS && !c.location.length && !c.skipOff,
    facts: (c) => [fact('Events', String(c.events)), fact('Requests', '0')] },
  { key: 'probe-none', label: 'Probe got nothing', kind: 'bad', tone: 'bad',
    means: 'The Location test asked the phone every way and got no position', next: 'Check the Location permission of the Even app, then run the test again',
    when: (c) => c.asked === 0 && c.probeSteps >= MIN_PROBE_STEPS && c.probeAnswered === 0 && !c.browser.fix,
    facts: (c) => [...probeFacts(c), ...streamFacts(c), fact('Requests', '0')] },
  { key: 'probe-only', label: 'Probe only', kind: 'unsure', tone: 'quiet',
    means: 'Only the Location test ran, no page asked for a position', next: 'Open a day or a route on the glasses so the plugin asks',
    when: (c) => c.asked === 0 && c.probeSteps > 0,
    facts: (c) => [...probeFacts(c), ...streamFacts(c), fact('Requests', '0')] },
  { key: 'never-asked', label: 'Never asked', kind: 'unsure', tone: 'quiet',
    means: 'No page asked the phone for a position', next: 'Switch Location on in the plugin, then open a day or a route',
    when: (c) => c.asked === 0,
    facts: (c) => [fact('Location', locationWord(c)), fact('Requests', '0'), fact('Events', String(c.events)), ...streamFacts(c)] },
  { key: 'odd', label: 'Odd answer', kind: 'bad', tone: 'bad',
    means: 'The Even app answered something the plugin cannot use', next: 'Send the summary to the plugin author',
    when: (c) => c.odd > 0,
    facts: (c) => [fact('Rejected', `${c.odd} of ${c.asked}`), fact('Reason', said(ODD_WORDS, top(c.oddWhy))), ...visFacts(c)] },
  { key: 'stream-hidden', label: 'Stream reads while hidden', kind: 'unsure', tone: 'warn',
    means: 'Single requests get nothing in the background, a running stream still does', next: 'Make the stream the Location rule of the plugin',
    when: (c) => onlyHiddenMissed(c) && hiddenHeard(c) > 0,
    facts: (c) => [fact('Hidden', ofAsked(c.hidden)), ...streamFacts(c), fact('Visible', ofAsked(c.visible)), ...waitFacts(c).filter((entry) => !entry.label.startsWith('Stream'))] },
  { key: 'none-all', label: 'No reading at all', kind: 'bad', tone: 'bad',
    means: 'The phone gives no position, also with the Even app in front', next: 'Check the Location permission of the Even app and Location Services',
    when: (c) => c.answered === 0 && c.none >= MIN_MISSES && c.none !== c.hidden.none,
    facts: (c) => [...visFacts(c), ...waitFacts(c)] },
  { key: 'none-hidden', label: 'No reading while hidden', kind: 'bad', tone: 'bad',
    means: 'The phone gives no position while the Even app is in the background', next: 'Keep the Even app in front, or ask Even Realities for background location',
    when: (c) => onlyHiddenMissed(c) && c.none >= MIN_MISSES && hiddenHeard(c) === 0,
    facts: (c) => [fact('Hidden', ofAsked(c.hidden)), fact('Visible', ofAsked(c.visible)), ...waitFacts(c)] },
  { key: 'fine', label: 'Readings fine', kind: 'good', tone: 'ok',
    means: 'The phone answered every position request', next: 'Nothing to do',
    when: (c) => c.none === 0 && c.answered > 0,
    facts: (c) => [...visFacts(c), ...(c.answerMs.length ? [fact('Answer', span(median(c.answerMs)))] : []), ...(c.accM.length ? [fact('Accuracy', `${median(c.accM)} m`)] : []), ...streamFacts(c)] },
  { key: 'mixed', label: 'Some unanswered', kind: 'unsure', tone: 'warn',
    means: 'Some requests got no answer, too few or too mixed to name a cause', next: 'Collect more launches before deciding',
    when: () => true,
    facts: (c) => [...visFacts(c), ...waitFacts(c)] },
]);

/** The verdict of a set of counts: { key, label, kind, tone, means, next, evidence }. */
export function verdictOf(counts) {
  const rule = RULES.find((entry) => entry.when(counts));
  return { key: rule.key, label: rule.label, kind: rule.kind, tone: rule.tone, means: rule.means, next: rule.next, evidence: rule.facts(counts) };
}
