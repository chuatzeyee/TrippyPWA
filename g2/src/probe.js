// The Display test: five pages the owner walks through on the real glasses to answer what the
// simulator cannot (brightness levels, glyphs, picture speed and alignment, where a list starts,
// how taps arrive). Pure: a state, a step for each input, and the rows the phone page shows.
// Entered and left from the phone page; the content is invented, never a trip.
import { PROBE_WORDS as P } from './words.js';

export const PROBE_PAGES = Object.freeze(['brightness', 'glyphs', 'rail', 'list', 'taps']);
export const PROBE_LIST_ROWS = 6;
// The first item of the list page moves on, so a tap with the focus where it starts is the way on.
export const PROBE_NEXT_ITEM = 0;
const RAIL_PAGE = 2;
const LIST_PAGE = 3;
const TAPS_PAGE = 4;
const KEPT_EVENTS = 6;
const GESTURES = Object.freeze({ tap: P.tap, double: P.double, up: P.up, down: P.down });

/** @returns {{ page: number, images: object[], tapped: string, events: object[], lastAt: number|null, done: boolean }} */
export function probeStart() {
  return { page: 0, images: [], tapped: '', events: [], lastAt: null, done: false };
}

// A page change. The rail page starts with no timings, so each visit times its own pictures.
// The taps page starts with no gesture before it, so its first row reads First.
const goTo = (state, at) => ({ ...state, page: at, images: at === RAIL_PAGE ? [] : state.images, lastAt: at === TAPS_PAGE ? null : state.lastAt });

function imageStep(state, report) {
  // The logo of the other pages is no rail picture: only the rail page times its sends.
  if (state.page !== RAIL_PAGE) return state;
  const entry = { id: report.id, ok: report.ok === true, ms: Math.max(0, Math.round(Number(report.ms) || 0)) };
  return { ...state, images: [...state.images.filter((other) => other.id !== entry.id), entry].sort((a, b) => a.id - b.id) };
}

function gestureStep(state, input, nowMs) {
  const timed = { ...state, lastAt: nowMs };
  if (state.page === TAPS_PAGE) {
    const gap = state.lastAt === null ? null : Math.max(0, Math.round(nowMs - state.lastAt));
    return { ...timed, events: [...state.events, { type: input.type, gap }].slice(-KEPT_EVENTS), done: input.type === 'down' };
  }
  if (input.type === 'double') return goTo(timed, Math.max(0, state.page - 1));
  if (input.type !== 'tap') return timed;
  if (state.page !== LIST_PAGE) return goTo(timed, state.page + 1);
  // On the list page only the list's own tap counts, as on every list of the plugin.
  if (input.source !== 'list') return timed;
  return input.index === PROBE_NEXT_ITEM ? goTo(timed, TAPS_PAGE) : { ...timed, tapped: `${P.row} ${input.index}` };
}

/**
 * @param {object} state  from probeStart or an earlier step
 * @param {object} input  a glasses input as events.js reads it ({ type, source, index }), unfiltered
 *   (no tap gap applied), or { image: { id, ok, ms } } for a picture the renderer reported
 * @param {number} nowMs  epoch ms
 * @returns {object} the next state; `done` once the test was ended by a swipe down on the last page
 */
export function probeStep(state, input, nowMs) {
  if (!input || state.done) return state;
  if (input.image) return imageStep(state, input.image);
  return Object.hasOwn(GESTURES, input.type) ? gestureStep(state, input, nowMs) : state;
}

/** "Image 1" and what its send took, for each picture of the rail page. */
export function imageRows(state) {
  return state.images.map((entry, i) => ({ label: `${P.image} ${i + 1}`, value: entry.ok ? `${entry.ms} ${P.ms}` : P.failed }));
}

/** The gestures seen on the Taps page, with the time since the one before. */
export function eventRows(state) {
  return state.events.map((entry) => ({ label: GESTURES[entry.type], value: entry.gap === null ? P.first : `${entry.gap} ${P.ms}` }));
}

/** What the test has found so far, as labelled rows for the phone page. */
export function probeResults(state) {
  return [
    { label: P.title, value: `${state.page + 1} of ${PROBE_PAGES.length}` },
    ...imageRows(state),
    ...(state.tapped ? [{ label: P.list, value: state.tapped }] : []),
    ...eventRows(state),
  ];
}
