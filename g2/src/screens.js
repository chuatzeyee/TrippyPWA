// The glasses screens: Now (the rail of the day), Today (a native list) and Stop detail, plus the
// fixed screens. Pure: each takes the HUD model (js/lib/hud-model.js), what the plugin is showing
// (view) and the font metrics (measure), and returns a page spec that render.js draws.
// No SDK import, no clock, no storage. Columns are separate containers because the font is
// proportional. Every text stays within 8 lines and the byte limits of the display.
import { clipBytes, HUD_LIMITS } from '../../js/lib/hud-text.js';
import { fitter } from './text-fit.js';

/** Every fixed word of the plugin's own chrome (row words come from HUD_WORDS in the model). */
export const SCREEN_WORDS = Object.freeze({
  app: 'Trippy', earlier: 'Earlier', stops: 'Stops', details: 'Details', none: 'None', stop: 'Stop',
  tapToday: 'Tap Today', tapOpen: 'Tap Open', tapMore: 'Tap More', tapNext: 'Tap Next', tapRetry: 'Tap Retry',
  back: 'Double tap Back', exit: 'Double tap Exit', page: 'Page', of: 'of',
  synced: 'Synced', syncing: 'Syncing', syncFailed: 'Sync failed',
});
const S = SCREEN_WORDS;

const GAP = '   ';
const LINES = HUD_LIMITS.bodyLines;
// Room left at the right of a column, so the firmware never wraps a line this module fitted.
const SLACK = 8;
const FRAMES = Object.freeze({
  head: { x: 4, y: 0, w: 500, h: 27 },
  clock: { x: 512, y: 0, w: 60, h: 27 },
  times: { x: 4, y: 30, w: 60, h: 216 },
  rail: { x: 68, y: 30, w: 504, h: 216 },
  labels: { x: 4, y: 30, w: 124, h: 216 },
  values: { x: 132, y: 30, w: 440, h: 216 },
  list: { x: 0, y: 30, w: 576, h: 204 },
  foot: { x: 4, y: 258, w: 568, h: 27 },
});
const DIM = 2;
// The least room worth starting a fact in.
const FACT_MIN = 48;

// An empty text or an empty first line may be dropped by the firmware, so a blank is one space.
const column = (lines) => lines.map((line) => line || ' ').join('\n');
const text = (id, name, content, more = {}) => ({
  id, name, kind: 'text', ...FRAMES[name], content: clipBytes(content, HUD_LIMITS.textBytes) || ' ', capture: false, ...more,
});
const clampPage = (page, pages) => Math.min(Math.max(Number.isInteger(page) ? page : 0, 0), pages - 1);
const pageWords = (page, pages) => (pages > 1 ? `${S.page} ${page + 1} ${S.of} ${pages}` : '');

// The footer: hints, page, sync state and "Synced HH:MM". When it is too wide the part with the
// highest rank goes first; "Synced" (rank 0) always stays.
function footer(t, view, model, parts) {
  const state = view.syncing ? S.syncing : model.syncFailed ? S.syncFailed : '';
  const synced = view.synced ? `${S.synced} ${view.synced}` : '';
  let kept = [...parts, [state, 1], [synced, 0]].map(([words, rank]) => ({ words: t.one(words), rank })).filter((part) => part.words);
  const line = () => kept.map((part) => part.words).join(GAP);
  while (kept.length > 1 && t.width(line()) > FRAMES.foot.w - SLACK) {
    const worst = Math.max(...kept.map((part) => part.rank));
    kept = kept.filter((part, i) => i !== kept.findIndex((entry) => entry.rank === worst));
  }
  return text(9, 'foot', t.fit(line(), FRAMES.foot.w - SLACK), { color: DIM });
}

const chrome = (t, title, model) => [
  text(1, 'head', t.fit(title.map(t.one).filter(Boolean).join(GAP), FRAMES.head.w - SLACK)),
  text(2, 'clock', t.one(model.clock)),
];

// --- Now ---------------------------------------------------------------------------------------------

// One line for a row: the title and as many facts as fit. The next row may take a second line
// for the facts left over; for any other row they wait in its detail, and when not even the first
// fact fits whole its start is shown, so a row never stands without what it is about.
function rowLines(t, row, isNext) {
  const room = FRAMES.rail.w - SLACK;
  const title = t.one(row.title) || S.stop;
  const facts = row.facts.map(t.one).filter(Boolean);
  let line = t.fit(title, room);
  let used = 0;
  while (used < facts.length && t.width(`${line}${GAP}${facts[used]}`) <= room) {
    line = `${line}${GAP}${facts[used]}`;
    used += 1;
  }
  if (!isNext && used === 0 && facts.length) {
    if (room - t.width(`${line}${GAP}`) >= FACT_MIN) line = t.fit(`${line}${GAP}${facts[0]}`, room);
  }
  const first = { time: row.time, words: line };
  const rest = facts.slice(used).join(GAP);
  return isNext && rest ? [first, { time: '', words: t.fit(rest, room) }] : [first];
}

// The rail in the order of the Today list: what is still ahead, then "Earlier" and what has passed.
function railLines(t, model) {
  const entries = model.list.map(({ rowIndex }) => ({ row: model.rows[rowIndex], rowIndex })).filter((entry) => entry.row);
  if (!entries.length) return [{ time: '', words: `${S.stops}${GAP}${S.none}` }];
  const ahead = entries.filter((entry) => !entry.row.passed);
  const passed = entries.filter((entry) => entry.row.passed);
  const lines = (group) => group.flatMap(({ row, rowIndex }) => rowLines(t, row, rowIndex === model.nextIndex));
  return [...lines(ahead), ...(ahead.length && passed.length ? [{ time: '', words: S.earlier }] : []), ...lines(passed)];
}

/**
 * The root screen: the day line, the rail of the day in two columns, and the footer.
 * @param {object} model  a HudModel in state 'ready'
 * @param {{ page?: number, syncing?: boolean, synced?: string }} view
 * @param {object} measure
 */
export function nowScreen(model, view, measure) {
  const t = fitter(measure);
  const all = railLines(t, model);
  const pages = Math.max(1, Math.ceil(all.length / LINES));
  const page = clampPage(view.page, pages);
  const shown = all.slice(page * LINES, (page + 1) * LINES);
  const hint = model.list.length ? S.tapToday : S.tapRetry;
  return {
    name: 'now', pages, page,
    containers: [
      ...chrome(t, [model.trip.dayLine, model.trip.dateLine, model.trip.title], model),
      text(3, 'times', column(shown.map((line) => t.one(line.time)))),
      text(4, 'rail', column(shown.map((line) => line.words)), { capture: true }),
      footer(t, view, model, [[hint, 3], [S.exit, 5], [pageWords(page, pages), 4]]),
    ],
  };
}

// --- Today -------------------------------------------------------------------------------------------

/**
 * The rows of the day as a native list (the firmware moves the focus). `rowIndexes[i]` is the row
 * behind item i.
 */
export function listScreen(model, view, measure) {
  const t = fitter(measure);
  const entries = model.list.slice(0, HUD_LIMITS.listItems);
  const items = entries.map((entry) => clipBytes(t.fit(t.one(entry.label), FRAMES.list.w - 36), HUD_LIMITS.listItemBytes) || S.stop);
  return {
    name: 'list', pages: 1, page: 0, rowIndexes: entries.map((entry) => entry.rowIndex),
    containers: [
      ...chrome(t, [model.trip.dayLine, model.trip.dateLine, model.trip.dayTitle], model),
      { id: 3, name: 'list', kind: 'list', ...FRAMES.list, items, capture: true },
      footer(t, view, model, [[S.tapOpen, 3], [S.back, 4]]),
    ],
  };
}

// --- Stop detail and the fixed screens ---------------------------------------------------------------

// Labelled rows in two columns. A value that wraps leaves blank lines under its label.
function factLines(t, pairs) {
  return pairs.flatMap(({ label, value }) => t.wrap(t.one(value), FRAMES.values.w - SLACK)
    .map((words, i) => ({ label: i === 0 ? t.fit(t.one(label), FRAMES.labels.w - 4) : '', words })));
}

function factPage(t, name, title, pairs, view, model, hints) {
  const all = factLines(t, pairs);
  const pages = Math.max(1, Math.ceil(all.length / LINES));
  const page = clampPage(view.page, pages);
  const shown = all.slice(page * LINES, (page + 1) * LINES);
  return {
    name, pages, page,
    containers: [
      ...chrome(t, title, model),
      text(3, 'labels', column(shown.map((line) => line.label))),
      text(4, 'values', column(shown.map((line) => line.words)), { capture: true }),
      footer(t, view, model, [...hints(page, pages), [pageWords(page, pages), 4]]),
    ],
  };
}

/**
 * One row of the day in full.
 * @param {object} model
 * @param {{ rowIndex: number, page?: number, hasNext?: boolean, syncing?: boolean, synced?: string }} view
 */
export function detailScreen(model, view, measure) {
  const t = fitter(measure);
  const row = model.rows[view.rowIndex];
  const pairs = row.detail.length ? row.detail : [{ label: S.details, value: S.none }];
  const forward = (page, pages) => (page < pages - 1 ? S.tapMore : view.hasNext ? S.tapNext : S.tapToday);
  return factPage(t, 'detail', [row.time, row.title || S.stop], pairs, view, model, (page, pages) => [[forward(page, pages), 3], [S.back, 5]]);
}

/** Not linked, no trip, or sync failed: the model's fixed rows. */
export function fixedScreen(model, view, measure) {
  const t = fitter(measure);
  return factPage(t, 'fixed', [S.app], model.fixed, view, model, () => [[S.tapRetry, 3], [S.exit, 5]]);
}
