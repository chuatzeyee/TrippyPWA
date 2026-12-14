// Stop detail and the fixed screens, in one look: a framed block with large words at the left (a
// picture in drawn mode, plain text in dots mode) and labelled pairs under it. Pure.
import { fitter } from './text-fit.js';
import { WORDS } from './words.js';
import { bigOps } from './art.js';
import { placeOf } from './day-pages.js';
import { HUD_WORDS as H } from '../../js/lib/hud-rows.js';
import { GAP, SLACK, COLOR, RANK, column, text, image, page, header, foot, pageWords, isDrawn } from './layout.js';

const FRAME = Object.freeze({ x: 2, y: 30, w: 572, h: 110 });
const FRAME_LOOK = Object.freeze({ border: 2, borderColor: 15, radius: 10 });
const BIG = Object.freeze({ x: 14, y: 38, w: 180, h: 48 });
const PILL = Object.freeze({ x: 14, y: 93, w: 150, h: 40, alone: 46, pad: 5 });
const WHEN = Object.freeze({ x: 16, y: 42, w: 180, h: 54 });
const BODY = Object.freeze({ x: 206, y: 42, w: 362, h: 81, wide: { x: 16, w: 552 }, lines: 3 });
const PAIRS = Object.freeze({ labels: { x: 16, y: 146, w: 186, h: 108 }, values: { x: 206, y: 146, w: 362, h: 108 }, lines: 4 });
const FIXED = Object.freeze({
  big: { x: 14, y: 40, w: 280, h: 48 }, under: { x: 16, y: 96, w: 270, h: 27 }, line: { x: 16, y: 56, w: 540, h: 27 },
  labels: { x: 16, y: 150, w: 84, h: 81 }, values: { x: 104, y: 150, w: 460, h: 81 }, lines: 3, size: 40,
});

// The page asked for, made real: one below zero is the last page (where a swipe up from the stop
// after it lands), one past the end the last page too.
const clampPage = (at, pages) => (Number.isInteger(at) && at < 0 ? pages - 1 : Math.min(Number.isInteger(at) ? at : 0, pages - 1));
// The widest the page word of the header may be before its short form is used: two spaces after it
// still reach the date column 112 px in ("Stop 8 of 8" is 100 px in the firmware font; a day of ten
// stops or more reads "Stop 10").
const PLACE_MAX = 100;

// Labelled rows in two columns. A value that wraps leaves blank lines under its label.
function pairLines(t, pairs, frames) {
  return pairs.flatMap(({ label, value }) => t.wrap(t.one(value), frames.values.w - SLACK)
    .map((words, i) => ({ label: i === 0 ? t.fit(t.one(label), frames.labels.w - 4) : '', words })));
}

function pairBoxes(lines, frames) {
  return [
    text(6, 'labels', frames.labels, column(lines.map((line) => line.label)), { color: COLOR.label }),
    text(7, 'values', frames.values, column(lines.map((line) => line.words)), { color: COLOR.bright, capture: true }),
  ];
}

// The title on one or two lines, then the facts, three lines in all. `said` holds the facts that
// stand there whole. How far off the stop lies (with Location on and a fix) is the first fact; a
// fact of the row it leaves no room for still shows as a pair below.
function bodyLines(t, facts, room) {
  const title = t.wrap(t.one(facts.title) || WORDS.stop, room).slice(0, 2).map((line) => t.fit(line, room));
  const rest = [facts.where, ...facts.facts].map(t.one).filter(Boolean).reduce((lines, fact) => {
    const joined = lines.length ? [...lines.at(-1), fact] : [];
    return joined.length && t.width(joined.join(GAP)) <= room ? [...lines.slice(0, -1), joined] : [...lines, [fact]];
  }, []).slice(0, BODY.lines - title.length);
  return { lines: [...title, ...rest.map((line) => t.fit(line.join(GAP), room))], said: rest.flat().filter((fact) => t.width(fact) <= room) };
}

// The pairs that say something the frame does not: a pair whose value is the large time, or a
// fact printed whole beside it, is left out.
function newPairs(t, facts, said) {
  const shown = new Set([t.one(facts.big), ...said].filter(Boolean));
  return facts.pairs.filter((pair) => !shown.has(t.one(pair.value)));
}

// The page word: where the row stands in the order of the day, "Stop 4 of 8". The form is one for
// the whole day: "Stop 20" on every stop of a day where the long form of any stop would pass its
// column. The pill says whether the row has passed or how far off it is.
function placeWords(t, facts) {
  const { n, of } = facts.position;
  if (!(n > 0)) return WORDS.stop;
  const long = (at) => `${WORDS.stop} ${at} ${WORDS.of} ${of}`;
  const widest = Math.max(...Array.from({ length: of }, (unused, i) => t.width(long(i + 1))));
  return widest <= PLACE_MAX ? long(n) : `${WORDS.stop} ${n}`;
}

// The left of the frame: the large time and the pill under it, or one text of two lines in dots mode.
function whenParts(t, facts, drawn) {
  const pill = t.fit(t.one(facts.pill), PILL.w - 2 * PILL.pad - SLACK);
  const big = t.one(facts.big);
  if (!drawn) {
    const lines = [big, pill].filter(Boolean);
    return { boxes: lines.length ? [text(4, 'when', WHEN, column(lines), { color: COLOR.bright })] : [], images: [] };
  }
  const y = big ? PILL.y : PILL.alone;
  return {
    boxes: pill ? [text(4, 'pill', { x: PILL.x, y, w: PILL.w, h: PILL.h }, pill, { color: COLOR.bright, border: 1, borderColor: 15, radius: 8, pad: PILL.pad })] : [],
    images: big ? [image(13, 'big', BIG, bigOps(big, BIG))] : [],
  };
}

// The footer: the swipe hint (only the one stop of a day says "One stop" in its place), the tap
// hint while a tap still leads somewhere (Route when the wearer has switched Directions on and the
// stop has a place: the tap then opens its walking route, on every page of the stop, and the swipe
// is the way on), the double tap hint, then the end of the day as a fact
// on the page that is one, and the page. On a stop the end mark gives way before the page.
// The double tap closes the stop to the day page under it, whichever list it was opened from, and
// the hint says where that is: Home when that page is Home, Back on any other day page.
function footParts(at, pages, facts, toHome, routable) {
  const first = !facts.prevKey && at === 0;
  const last = !facts.nextKey && at === pages - 1;
  const only = !facts.prevKey && !facts.nextKey;
  return [
    [only ? WORDS.oneStop : WORDS.swipeStops, RANK.keep],
    [routable ? WORDS.tapRoute : last ? '' : WORDS.tapNext, RANK.keep],
    [toHome ? WORDS.toHome : WORDS.back, RANK.keep],
    [only ? '' : first ? WORDS.firstStop : last ? WORDS.lastStop : '', RANK.end],
    [pageWords(at, pages), RANK.page],
  ];
}

/**
 * One row of the day in full.
 * @param {object} model  a HudModel in state 'ready'
 * @param {{ facts: object, page?: number, under?: number|null, routable?: boolean }} view
 *   facts from stopFacts (js/lib/hud-days.js) for the row on screen; a page below zero is the last;
 *   under: the page of the day view under the stop (null is its opening page); routable: a tap
 *   opens the walking route of the stop (app-route.js says when)
 * @returns {object} a page spec; `pages` and `page` say where the pairs stand. The values column
 *   takes the input: four fitted lines a page in a box of four lines, so it never scrolls itself
 */
export function detailScreen(model, view, measure, look) {
  const t = fitter(measure);
  const drawn = isDrawn(look);
  const { facts } = view;
  const when = whenParts(t, facts, drawn);
  const body = when.boxes.length || when.images.length ? BODY : { ...BODY, ...BODY.wide };
  const words = bodyLines(t, facts, body.w - SLACK);
  // With nothing new to say the lower half stays empty (its container still takes the input).
  const all = pairLines(t, newPairs(t, facts, words.said), PAIRS);
  const pages = Math.max(1, Math.ceil(all.length / PAIRS.lines));
  const at = clampPage(view.page, pages);
  const top = header(t, model, look, [placeWords(t, facts), model.day.dateLine, model.day.dayOf]);
  const containers = [
    ...top.boxes,
    text(3, 'frame', FRAME, ' ', FRAME_LOOK),
    ...when.boxes,
    text(5, 'body', { x: body.x, y: body.y, w: body.w, h: body.h }, column(words.lines), { color: COLOR.bright }),
    ...pairBoxes(all.slice(at * PAIRS.lines, (at + 1) * PAIRS.lines), PAIRS),
    foot(t, footParts(at, pages, facts, placeOf(model, view.under).home, view.routable === true)),
  ];
  return page('detail', containers, [...top.images, ...when.images], { pages, page: at });
}

/**
 * Not linked, no trip, sync failed or not stored: the model's fixed rows. The first row stands
 * large in the frame, the others as pairs under it. Headed Home: it is the root, where a double
 * tap exits; the large words say the state, and the mark beside the clock whether the last read
 * worked (there is no mark without a link). A tap reads the feed: Retry after a read failed, Sync
 * otherwise, and no tap hint on Not linked (there is nothing to read until the phone links).
 * The one sync word of the glasses stands here: "Syncing" while a read runs, the visible answer
 * to the tap that started it.
 * @param {{ fixed: Array<{ label: string, value: string }>, clock: string, state: string, syncFailed: boolean }} model
 * @param {{ syncing?: boolean }} view
 */
export function fixedScreen(model, view, measure, look) {
  const t = fitter(measure);
  const drawn = isDrawn(look);
  const [first = { label: WORDS.app, value: ' ' }, ...others] = model.fixed;
  const label = t.one(first.label);
  const value = t.one(first.value);
  const linked = model.state !== 'not-linked';
  const top = header(t, model, look, [H.home], { withPips: false });
  const under = drawn
    ? [text(4, 'under', FIXED.under, t.fit(label, FIXED.under.w - SLACK), { color: COLOR.label })]
    : [text(4, 'under', FIXED.line, t.fit([label, value].filter(Boolean).join(GAP), FIXED.line.w - SLACK), { color: COLOR.bright })];
  const containers = [
    ...top.boxes,
    text(3, 'frame', FRAME, ' ', FRAME_LOOK),
    ...under,
    ...pairBoxes(pairLines(t, others, FIXED).slice(0, FIXED.lines), FIXED),
    foot(t, [
      [linked ? (model.syncFailed ? WORDS.tapRetry : WORDS.tapSync) : '', RANK.keep], [WORDS.exit, RANK.keep],
      [linked && view.syncing ? WORDS.syncing : '', RANK.keep],
    ]),
  ];
  const big = drawn && value ? [image(13, 'big', FIXED.big, bigOps(value, { ...FIXED.big, size: FIXED.size }))] : [];
  return page('fixed', containers, [...top.images, ...big]);
}
