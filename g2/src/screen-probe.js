// The pages of the Display test (probe.js holds its state). Invented content only. Pure.
// 1 Brightness: the five text levels and two border greys. 2 Glyphs: what the names of a trip need.
// 3 Rail: the drawn day view, to judge the pictures against the text rows, with what each send took.
// 4 List: where the focus starts and what a tap reports. 5 Taps: the raw gestures and their gaps.
import { fitter } from './text-fit.js';
import { WORDS, PROBE_WORDS as P, MARKS } from './words.js';
import { PROBE_PAGES, PROBE_LIST_ROWS, imageRows, eventRows } from './probe.js';
import { GAP, LINE, COLOR, RANK, column, text, list, page, head, foot, listHeight } from './layout.js';
// Every page is headed "Test n of 5" and its name, the page word first as on every screen.
import { dayScreen } from './screen-day.js';

const NAMES = Object.freeze({ brightness: P.brightness, glyphs: P.glyphs, rail: P.rail, list: P.list, taps: P.taps });
const LEVELS = [0, 1, 2, 3, 4];
const BORDERS = [6, 15];
const SHAPES = ['\u25a1', '\u25b2', '\u25b3', '\u25cb', '\u2605', '\u2606'].join(' ');
const GLYPHS = Object.freeze([
  [P.macron, 'ā ē ī ō ū Ō Ū'],
  [P.kana, 'ひらがな カタカナ'],
  [P.kanji, '東京駅 温泉 城'],
  [P.marks, Object.values(MARKS).join(' ')],
  [P.shapes, SHAPES],
  [P.digits, '0123456789 10:40'],
]);
const COLUMNS = Object.freeze({ labels: { x: 16, y: 34, w: 120 }, values: { x: 140, y: 34, w: 420 } });
const QUIET = Object.freeze({ clock: '', synced: '', syncFailed: false });

const title = (t, state, more = []) => head(t, [`${P.test} ${state.page + 1} ${WORDS.of} ${PROBE_PAGES.length}`, NAMES[PROBE_PAGES[state.page]], ...more]);
const hint = (t, words) => foot(t, words.map((entry) => [entry, RANK.keep]));

// Eight containers, so the hint stands in the header and the boxes carry their own label.
function brightnessPage(t, state) {
  return page('probe', [
    title(t, state, [WORDS.tapNext]),
    ...LEVELS.map((level) => text(2 + level, `level${level}`, { x: 16, y: 40 + level * LINE, w: 200, h: LINE }, `${P.level} ${level}`, { color: level, capture: level === 4 })),
    ...BORDERS.map((grey, i) => text(7 + i, `border${grey}`, { x: 260, y: 44 + i * 70, w: 180, h: 44 }, `${P.border} ${grey}`, { color: COLOR.bright, border: 2, borderColor: grey, radius: 8, pad: 5 })),
  ]);
}

function pairsPage(t, state, rows, hints) {
  const h = Math.max(1, rows.length) * LINE;
  return page('probe', [
    title(t, state),
    text(3, 'labels', { ...COLUMNS.labels, h }, column(rows.map(([label]) => label)), { color: COLOR.label }),
    text(4, 'values', { ...COLUMNS.values, h }, column(rows.map(([, value]) => value)), { color: COLOR.bright, capture: true }),
    hint(t, hints),
  ]);
}

// An invented winter day in the shape of the model: two rows passed, the next one boxed, four later.
const row = (key, time, rowTitle, facts, mark, passed = false) => ({ key, time, title: rowTitle, facts, mark, passed });
const RAIL_MODEL = Object.freeze({
  ...QUIET, countdown: 'In 35 min', nextIndex: 2, pips: { count: 6, shown: 1, today: 1 },
  day: { stateWord: 'Today', dateLine: 'Tue 9 Feb', dayOf: 'Day 2 of 6', isToday: true, isHome: true, prevDate: '', nextDate: '' },
  trip: { title: '', phase: 'live' },
  rows: [
    row('p1', '08:30', 'Luggage', ['Send by 08:30'], 'luggage', true),
    row('p2', '09:00', 'Zenkō-ji morning visit', [], 'place', true),
    row('p3', '10:40', 'Nagano to Matsumoto', ['JR East', 'About 50 min', 'Booked'], 'ride'),
    row('p4', '12:30', 'Soba lunch', ['Booked 12:30 for 2'], 'food'),
    row('p5', '14:00', 'Matsumoto Castle', [], 'place'),
    row('p6', '16:00', 'Nakamachi Kura Storehouse Street', [], 'place'),
    row('p7', '', 'Check in', ['Matsumoto Castle View Hotel'], 'stay'),
  ],
});

// Always drawn, whatever the rail setting: this page is how the pictures are judged.
function railPage(t, state, measure, look) {
  const spec = dayScreen(RAIL_MODEL, {}, measure, { rail: 'drawn', dim: look?.dim !== false });
  // The rows and the rail of a day under the header of the test (so no pips). The footer: the way
  // on first, then what each send took.
  const timings = imageRows(state).map((entry) => entry.value);
  const words = [WORDS.tapNext, [P.images, ...(timings.length ? timings : [P.waiting])].join(GAP)];
  const swap = { head: title(t, state), foot: hint(t, words) };
  return { ...spec, name: 'probe', pages: 1, page: 0, containers: spec.containers.map((box) => swap[box.name] ?? box), images: spec.images.filter((entry) => entry.name !== 'pips') };
}

function listPage(t, state) {
  const rows = Array.from({ length: PROBE_LIST_ROWS }, (unused, i) => `${P.row} ${i + 1}`);
  const items = [P.nextPage, ...rows];
  return page('probe', [
    title(t, state),
    list(3, 'list', { x: 0, y: 32, w: 576, h: listHeight(items.length) }, items, { itemWidth: 572 }),
    hint(t, [state.tapped ? `${P.tapped}${GAP}${state.tapped}` : P.tapRow]),
  ], [], { picks: items });
}

/**
 * @param {object} state  from probeStart or probeStep
 * @param {object} measure
 * @param {{ dim: boolean }} look  dim is honoured on the rail page; the rail there is always drawn
 */
export function probeScreen(state, measure, look) {
  const t = fitter(measure);
  const name = PROBE_PAGES[state.page] ?? PROBE_PAGES[0];
  if (name === 'glyphs') return pairsPage(t, state, GLYPHS, [WORDS.tapNext]);
  if (name === 'rail') return railPage(t, state, measure, look);
  if (name === 'list') return listPage(t, state);
  if (name === 'taps') {
    const rows = eventRows(state).map((entry) => [entry.label, entry.value]);
    return pairsPage(t, state, rows.length ? rows : [[P.events, WORDS.none]], [P.endTest]);
  }
  return brightnessPage(t, { ...state, page: 0 });
}
