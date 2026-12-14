// The pages of the Display test (probe.js holds its state). Invented content only. Pure.
// 1 Brightness: the five text levels and two border greys. 2 Glyphs: what the names of a trip need,
// and the icons of the footer, the focus and the sync mark of text mode.
// 3 Rail: the drawn day view, to judge the pictures against the text rows, with what each send took.
// 4 Location: whether a reading of the phone's position came, how fast and how good (never the
// position itself). 5 List: where the focus starts and what a tap reports. 6 Taps: the raw gestures and their gaps.
import { fitter } from './text-fit.js';
import { WORDS, PROBE_WORDS as P, MARKS, ICON } from './words.js';
import { PROBE_PAGES, PROBE_LIST_ROWS, imageRows, eventRows, locationRows } from './probe.js';
import { GAP, LINE, COLOR, RANK, column, text, list, page, header, foot, listHeight } from './layout.js';
// Every page is headed "Test n of 6" and its name, the page word first as on every screen.
import { dayScreen } from './screen-day.js';

const NAMES = Object.freeze({ brightness: P.brightness, glyphs: P.glyphs, rail: P.rail, location: P.location, list: P.list, taps: P.taps });
const LEVELS = [0, 1, 2, 3, 4];
const BORDERS = [6, 15];
const SHAPES = ['\u25a1', '\u25b3', '\u25cb', '\u2605', '\u2606'].join(' ');
const GLYPHS = Object.freeze([
  [P.macron, 'ā ē ī ō ū Ō Ū'],
  [P.kana, 'ひらがな カタカナ'],
  [P.kanji, '東京駅 温泉 城'],
  [P.marks, Object.values(MARKS).join(' ')],
  [P.shapes, SHAPES],
  [P.digits, '0123456789 10:40'],
  [P.icons, [ICON.tap, ICON.double, ICON.swipe, ICON.bar, ICON.focus, ICON.sync, ICON.syncBroken].join(' ')],
]);
const COLUMNS = Object.freeze({ labels: { x: 16, y: 34, w: 120 }, values: { x: 140, y: 34, w: 420 } });
const QUIET = Object.freeze({ clock: '', synced: '', syncFailed: false, state: 'ready' });

// The header of a test page: the logo (the word Trippy in text mode), the page word and the name
// of the test; no clock and no sync mark.
const title = (t, state, look, more = []) => header(t, QUIET, look, [`${P.test} ${state.page + 1} ${WORDS.of} ${PROBE_PAGES.length}`, NAMES[PROBE_PAGES[state.page]], ...more], { bare: true });
const hint = (t, words) => foot(t, words.map((entry) => [entry, RANK.keep]));

// Eight containers, so the hint stands in the header and the boxes carry their own label.
function brightnessPage(t, state, look) {
  const top = title(t, state, look, [WORDS.tapNext]);
  return page('probe', [
    ...top.boxes,
    ...LEVELS.map((level) => text(2 + level, `level${level}`, { x: 16, y: 40 + level * LINE, w: 200, h: LINE }, `${P.level} ${level}`, { color: level, capture: level === 4 })),
    ...BORDERS.map((grey, i) => text(7 + i, `border${grey}`, { x: 260, y: 44 + i * 70, w: 180, h: 44 }, `${P.border} ${grey}`, { color: COLOR.bright, border: 2, borderColor: grey, radius: 8, pad: 5 })),
  ], top.images);
}

function pairsPage(t, state, look, rows, hints) {
  const h = Math.max(1, rows.length) * LINE;
  const top = title(t, state, look);
  return page('probe', [
    ...top.boxes,
    text(3, 'labels', { ...COLUMNS.labels, h }, column(rows.map(([label]) => label)), { color: COLOR.label }),
    text(4, 'values', { ...COLUMNS.values, h }, column(rows.map(([, value]) => value)), { color: COLOR.bright, capture: true }),
    hint(t, hints),
  ], top.images);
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
  const drawn = { rail: 'drawn', dim: look?.dim !== false };
  const spec = dayScreen(RAIL_MODEL, {}, measure, drawn);
  // The rows and the rail of a day under the header of the test (the logo, with no clock and no
  // status picture). The footer: the way on first, then what each send took.
  const top = title(t, state, drawn);
  const timings = imageRows(state).map((entry) => entry.value);
  const words = [WORDS.tapNext, [P.images, ...(timings.length ? timings : [P.waiting])].join(GAP)];
  const kept = spec.containers.filter((box) => !['head', 'clock', 'foot'].includes(box.name));
  return { ...spec, name: 'probe', pages: 1, page: 0, containers: [...top.boxes, ...kept, hint(t, words)], images: [...top.images, ...spec.images.filter((entry) => entry.name.startsWith('rail'))] };
}

function listPage(t, state, look) {
  const rows = Array.from({ length: PROBE_LIST_ROWS }, (unused, i) => `${P.row} ${i + 1}`);
  const items = [P.nextPage, ...rows];
  const top = title(t, state, look);
  return page('probe', [
    ...top.boxes,
    list(3, 'list', { x: 0, y: 32, w: 576, h: listHeight(items.length) }, items, { itemWidth: 572 }),
    hint(t, [state.tapped ? `${P.tapped}${GAP}${state.tapped}` : P.tapRow]),
  ], top.images, { picks: items });
}

/**
 * @param {object} state  from probeStart or probeStep
 * @param {object} measure
 * @param {{ dim: boolean }} look  dim is honoured on the rail page; the rail there is always drawn
 */
export function probeScreen(state, measure, look) {
  const t = fitter(measure);
  const name = PROBE_PAGES[state.page] ?? PROBE_PAGES[0];
  if (name === 'glyphs') return pairsPage(t, state, look, GLYPHS, [WORDS.tapNext]);
  if (name === 'rail') return railPage(t, state, measure, look);
  if (name === 'location') {
    const rows = locationRows(state).map((entry) => [entry.label, entry.value]);
    return pairsPage(t, state, look, rows.length ? rows : [[P.location, P.waiting]], [WORDS.tapNext]);
  }
  if (name === 'list') return listPage(t, state, look);
  if (name === 'taps') {
    const rows = eventRows(state).map((entry) => [entry.label, entry.value]);
    return pairsPage(t, state, look, rows.length ? rows : [[P.events, WORDS.none]], [P.endTest]);
  }
  return brightnessPage(t, { ...state, page: 0 }, look);
}
