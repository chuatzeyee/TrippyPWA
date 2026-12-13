// Stop detail and the fixed screens, in one look: a framed block with large words at the left (a
// picture in drawn mode, plain text in dots mode) and labelled pairs under it. Pure.
import { fitter } from './text-fit.js';
import { WORDS } from './words.js';
import { bigOps } from './art.js';
import { GAP, LINE, SLACK, COLOR, RANK, column, text, image, page, head, clock, foot, pips, pageWords, isDrawn } from './layout.js';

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

const clampPage = (at, pages) => Math.min(Math.max(Number.isInteger(at) ? at : 0, 0), pages - 1);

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
// stand there whole.
function bodyLines(t, facts, room) {
  const title = t.wrap(t.one(facts.title) || WORDS.stop, room).slice(0, 2).map((line) => t.fit(line, room));
  const rest = facts.facts.map(t.one).filter(Boolean).reduce((lines, fact) => {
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

// Where the row stands: among the rows ahead or the earlier ones on today, in the day otherwise.
function placeWords(model, facts) {
  const { n, of } = facts.position;
  if (!(n > 0)) return '';
  if (!model.day.isToday) return `${WORDS.stop} ${n} ${WORDS.of} ${of}`;
  const ahead = of - model.earlier;
  return n <= ahead ? `${WORDS.ahead} ${n} ${WORDS.of} ${ahead}` : `${WORDS.earlier} ${n - ahead} ${WORDS.of} ${of - ahead}`;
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

function forward(at, pages, facts) {
  if (at < pages - 1) return WORDS.tapMore;
  return facts.nextKey ? WORDS.tapNextStop : WORDS.tapBack;
}

/**
 * One row of the day in full.
 * @param {object} model  a HudModel in state 'ready'
 * @param {{ facts: object, page?: number, syncing?: boolean, synced?: string }} view
 *   facts from stopFacts (js/lib/hud-days.js) for the row on screen
 * @returns {object} a page spec; `pages` and `page` say where the pairs stand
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
  const headBox = head(t, [model.day.stateWord, model.day.dateLine, placeWords(model, facts)]);
  const containers = [
    headBox,
    clock(t, model),
    text(3, 'frame', FRAME, ' ', FRAME_LOOK),
    ...when.boxes,
    text(5, 'body', { x: body.x, y: body.y, w: body.w, h: body.h }, column(words.lines), { color: COLOR.bright }),
    ...pairBoxes(all.slice(at * PAIRS.lines, (at + 1) * PAIRS.lines), PAIRS),
    foot(t, view, model, [[forward(at, pages, facts), RANK.hint], [WORDS.back, RANK.double], [pageWords(at, pages), RANK.extra]], { sync: false }),
  ];
  return page('detail', containers, [...pips(headBox, model, look), ...when.images], { pages, page: at });
}

/**
 * Not linked, no trip, sync failed or not stored: the model's fixed rows. The first row stands
 * large in the frame, the others as pairs under it.
 * @param {{ fixed: Array<{ label: string, value: string }>, clock: string, synced: string, syncFailed: boolean }} model
 */
export function fixedScreen(model, view, measure, look) {
  const t = fitter(measure);
  const drawn = isDrawn(look);
  const [first = { label: WORDS.app, value: ' ' }, ...others] = model.fixed;
  const label = t.one(first.label);
  const value = t.one(first.value);
  const top = drawn
    ? [text(4, 'under', FIXED.under, t.fit(label, FIXED.under.w - SLACK), { color: COLOR.label })]
    : [text(4, 'under', FIXED.line, t.fit([label, value].filter(Boolean).join(GAP), FIXED.line.w - SLACK), { color: COLOR.bright })];
  const containers = [
    head(t, [WORDS.app]),
    clock(t, model),
    text(3, 'frame', FRAME, ' ', FRAME_LOOK),
    ...top,
    ...pairBoxes(pairLines(t, others, FIXED).slice(0, FIXED.lines), FIXED),
    foot(t, view, model, [[WORDS.tapRetry, RANK.hint], [WORDS.exit, RANK.double]]),
  ];
  return page('fixed', containers, drawn && value ? [image(13, 'big', FIXED.big, bigOps(value, { ...FIXED.big, size: FIXED.size }))] : []);
}
