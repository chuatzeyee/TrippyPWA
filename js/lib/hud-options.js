// The planned ways to a stop, for the glasses: what the planner stored for a stop (transport_options,
// at most three of { mode, label, duration, cost }, all free text) read into labelled facts, the
// recommended one first. Pure: no clock, storage or network, and nothing given is changed.
// A plan names the boarding point in words only ("Bus 96 from Bourke St to Flinders"): the words
// after "from" of the first leg that is not a walk. That reading is a port of parseTransportLeg in
// js/components/trip-detail.js, so the glasses and the app read a label alike.
// An imported trip has no options but may say one way in four fields; that is one option when it
// names where to board, and no option otherwise.
// ponytail: only the first ride of a label is read. A chain in one label ("Bus 4 from A to B, then
// Tram 2 from B to C") shows its first leg; the app writes chains as separate options.
import { plainDashes } from './plain-text.js';

export const OPTION_MAX = 3;
const CAPS = Object.freeze({ word: 16, line: 60, place: 80, fact: 16 });
const WALK = /^(walk|walking|on foot|foot|bicycle|bike|cycle)$/;
const PUBLIC = /\b(tram|bus|train|metro|mrt|subway|ferry|transit|public|rail|railway|lrt|monorail|coach|boat|shinkansen|underground|tube|skytrain|streetcar|cable ?car|gondola|ropeway|funicular)\b/;
// Modes written as initials stay in capitals.
const INITIALS = new Set(['mrt', 'lrt', 'mtr', 'jr', 'bts', 'brt']);
const MODE_LEAD = /^(Tram|Bus|Train|Metro|MRT|Ferry|Subway|Line|Route)\s+/i;

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const cut = (value, max) => Array.from(typeof value === 'string' || typeof value === 'number' ? plainDashes(String(value)).replace(/\s+/g, ' ').trim() : '').slice(0, max).join('').trim();

/** walk, public or private for a mode word, as the app sorts them; transit and public are public. */
export function optionKind(mode) {
  const word = typeof mode === 'string' ? mode.toLowerCase().trim() : '';
  if (WALK.test(word)) return 'walk';
  return PUBLIC.test(word) ? 'public' : 'private';
}

// One leg of a label: { walk, service, from, to, rest }. Never throws.
function readLeg(text) {
  if (/^walk\b/i.test(text)) {
    const to = text.match(/^walk\s+to\s+(.+)/i);
    return { walk: true, service: '', from: '', to: to ? to[1].trim() : '', rest: to ? '' : text.replace(/^walk\s*/i, '') };
  }
  const lead = text.match(MODE_LEAD);
  const body = lead ? text.slice(lead[0].length) : text;
  const fromTo = body.match(/^(.*?)\s*\bfrom\s+(.+?)\s+to\s+(.+)$/i);
  if (fromTo) return { walk: false, service: `${lead?.[1] ?? ''} ${fromTo[1]}`.trim(), from: fromTo[2].trim(), to: fromTo[3].trim(), rest: '' };
  const fromOnly = body.match(/^(.*?)\s*\bfrom\s+(.+)$/i);
  if (fromOnly) return { walk: false, service: `${lead?.[1] ?? ''} ${fromOnly[1]}`.trim(), from: fromOnly[2].trim(), to: '', rest: '' };
  const toOnly = body.match(/^(.*?)\s*\bto\s+(.+)$/i);
  if (toOnly && (lead || /[a-z]{2}/i.test(toOnly[1]))) return { walk: false, service: `${lead?.[1] ?? ''} ${toOnly[1]}`.trim(), from: '', to: toOnly[2].trim(), rest: '' };
  return { walk: false, service: lead ? text : '', from: '', to: '', rest: lead ? '' : text };
}

// The legs of a label, in order: split where the app splits, the joining words dropped.
function legsOf(label) {
  return label.replace(/\.\s+(?=[A-Z])/g, ', ').replace(/[.\s]+$/, '').split(/,\s*(?=then\s|take\s|change\s+to\s|walk\s)/i)
    .map((part) => part.replace(/^(then\s+)?(change\s+to\s+|take\s+)?/i, '').trim()).filter(Boolean).map(readLeg);
}

// The line without the mode word before it, when the two say the same ("Bus" and "Bus 96": "96").
function withoutWord(line, word) {
  return word && line.toLowerCase().startsWith(`${word.toLowerCase()} `) ? line.slice(word.length + 1).trim() : line;
}

function optionOf(source) {
  const label = cut(source.label, 200);
  const legs = legsOf(label);
  // A way with no mode of its own takes the one its words open with ("Tram to the quay").
  const said = legs[0]?.walk ? 'walk' : label.match(MODE_LEAD)?.[1].toLowerCase() ?? '';
  const mode = cut(source.mode, CAPS.word) || (/^(line|route)$/.test(said) ? '' : said);
  if (!mode && !label) return null;
  const kind = optionKind(mode);
  const leg = (kind === 'walk' ? legs[0] : legs.find((entry) => !entry.walk)) ?? { service: '', from: '', to: '', rest: '' };
  const word = kind === 'walk' ? 'Walk' : !mode ? 'Ride' : INITIALS.has(mode.toLowerCase()) ? mode.toUpperCase() : `${mode[0].toUpperCase()}${mode.slice(1)}`;
  const line = cut(withoutWord(leg.service || leg.rest, word), CAPS.line);
  const from = cut(leg.from, CAPS.place);
  return {
    kind, word, mode: mode.toLowerCase(), line: line.toLowerCase() === word.toLowerCase() ? '' : line, from, to: cut(leg.to, CAPS.place),
    duration: cut(source.duration, CAPS.fact), cost: cut(source.cost, CAPS.fact), board: kind === 'public' ? from : '',
  };
}

/**
 * The planned ways to one stop, the recommended one first (the one of the stop's own transport_mode,
 * and of its transport_duration when two share the mode; else the first), the rest in stored order.
 * @param {object} stop  an activity as the feed carries it
 * @returns {Array<{ kind: 'walk'|'public'|'private', word: string, mode: string, line: string, from: string, to: string, duration: string, cost: string, board: string }>}
 *   at most three; word: the mode as a word ("Bus"); line: the service or what the label says
 *   beside it; board: the name of the boarding point, '' when the option names none or is no
 *   public transport. Never throws.
 */
export function stopOptions(stop) {
  if (!isObject(stop)) return [];
  const stored = (Array.isArray(stop.transport_options) ? stop.transport_options : []).filter(isObject).slice(0, OPTION_MAX);
  const mode = cut(stop.transport_mode, CAPS.word).toLowerCase();
  const own = { mode: stop.transport_mode, label: stop.getting_there, duration: stop.transport_duration, cost: stop.transport_cost };
  // ponytail: the one way of an imported stop counts only when it names a boarding point; a line
  // of free words with none ("Tram to the quay") stays a fact of the Stop page, and the tap there
  // keeps the direct walk. Lift this if imports start to carry real options.
  if (!stored.length) return [optionOf(own)].filter((option) => option?.board);
  const sources = stored;
  const same = sources.map((source, i) => (cut(source.mode, CAPS.word).toLowerCase() === mode && mode ? i : -1)).filter((i) => i >= 0);
  const best = same.find((i) => cut(sources[i].duration, CAPS.fact) === cut(stop.transport_duration, CAPS.fact)) ?? same[0] ?? 0;
  return [sources[best], ...sources.filter((unused, i) => i !== best)].filter(Boolean).map(optionOf).filter(Boolean);
}
