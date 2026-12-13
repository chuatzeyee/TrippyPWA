// The parts every glasses screen shares: the header line, the clock, the footer, the day pips and
// the small builders of a page spec. Pure: a screen passes the fitter of text-fit.js (`t`).
// The canvas is 576 by 288; a page holds at most 8 text or list containers and 4 images, and
// exactly one container takes the input. A blank line is one space (the firmware may drop an
// empty text), and every text is fitted here by pixels so the firmware never wraps or cuts it.
import { clipBytes, HUD_LIMITS } from '../../js/lib/hud-text.js';
import { WORDS } from './words.js';
import { PIPS, pipsOps, pipsWidth } from './art.js';

export const GAP = '   ';
const WIDE_GAP = '      ';
export const LINE = HUD_LIMITS.lineHeight;
// Room left at the right of a column, so the firmware never wraps a line this module fitted.
export const SLACK = 8;
export const ITEM = Object.freeze({ px: 520, bytes: HUD_LIMITS.listItemBytes, rows: 5, rowHeight: 40 });
export const COLOR = Object.freeze({ bright: 4, plain: 3, label: 2, dim: 1 });

const HEAD = Object.freeze({ x: 4, y: 0, h: LINE, room: 492 });
const CLOCK = Object.freeze({ x: 512, y: 0, w: 60, h: LINE });
const FOOT = Object.freeze({ x: 4, y: 259, w: 568, h: LINE, room: 560 });
const PIPS_END = 500;

/**
 * A line of facts kept apart by `gap`: each fact is made drawable on its own, so the gap survives
 * (making a whole line drawable would close it to one space).
 */
export const spaced = (t, words, gap = GAP) => String(words ?? '').split(gap).map(t.one).filter(Boolean).join(gap);

export const column = (lines) => lines.map((line) => line || ' ').join('\n');

/** A text container. `more` may carry color, border, borderColor, radius, pad and capture. */
export function text(id, name, frame, content, more = {}) {
  return { id, name, kind: 'text', ...frame, content: clipBytes(content, HUD_LIMITS.textBytes) || ' ', capture: false, ...more };
}

/** A native list; the items must already be fitted (see `item`). It always takes the input. */
export function list(id, name, frame, items, more = {}) {
  return { id, name, kind: 'list', ...frame, items, capture: true, ...more };
}

/** An image container with the ops canvas.js paints into it. */
export const image = (id, name, frame, ops) => ({ id, name, ...frame, ops });

export function page(name, containers, images = [], more = {}) {
  return { name, containers, images, pages: 1, page: 0, picks: [], ...more };
}

/** One native list item within the width and the bytes the firmware shows whole. */
export function item(t, parts) {
  return t.item({ ...parts, px: ITEM.px, bytes: ITEM.bytes }) || WORDS.stop;
}

export const listHeight = (count) => Math.min(Math.max(count, 1), ITEM.rows) * ITEM.rowHeight + 4;

/** The header line: its parts joined by three spaces, in a box just wide enough for them. */
export function head(t, parts) {
  const words = t.fit(parts.map(t.one).filter(Boolean).join(GAP), HEAD.room) || ' ';
  return text(1, 'head', { x: HEAD.x, y: HEAD.y, w: Math.ceil(t.width(words)) + 12, h: HEAD.h }, words, { color: COLOR.bright });
}

export const clock = (t, model) => text(2, 'clock', CLOCK, t.one(model.clock), { color: COLOR.bright });

/** "Page 2 of 3", or '' for a single page. */
export const pageWords = (at, pages) => (pages > 1 ? `${WORDS.page} ${at + 1} ${WORDS.of} ${pages}` : '');

// "Syncing" while a read runs; else "Sync failed" when the last one failed, then when the trip
// was last read.
function syncWords(view, model) {
  if (view.syncing) return WORDS.syncing;
  const at = view.synced ?? model.synced;
  return [model.syncFailed ? WORDS.syncFailed : '', at ? `${WORDS.synced} ${at}` : ''].filter(Boolean).join(GAP);
}

// A part of the footer that was cut must keep at least this many characters to be worth showing.
const CUT_MIN = 7;

/**
 * The footer line. `parts` are [words, rank, cut]: when the line is too wide the part with the
 * highest rank goes first; a part with `cut` true (the trip name) is first cut at a whole word to
 * the room left, and goes only when too little of it would stay. The parts stand six spaces apart
 * when that fits, else three.
 * @param {{ sync?: boolean }} [given]  sync false leaves the sync part out (it never goes otherwise)
 */
export function foot(t, view, model, parts, { sync = true } = {}) {
  const all = [...parts, [sync ? syncWords(view, model) : '', 0]].map(([words, rank, cut = false]) => ({ words: spaced(t, words), rank, cut })).filter((part) => part.words);
  const line = (kept, gap) => kept.map((part) => part.words).join(gap);
  let kept = all;
  while (kept.length > 1 && t.width(line(kept, GAP)) > FOOT.room) {
    const worst = Math.max(...kept.map((part) => part.rank));
    const at = kept.findLastIndex((entry) => entry.rank === worst);
    const others = kept.filter((part, i) => i !== at);
    const short = kept[at].cut ? t.words(kept[at].words, FOOT.room - t.width(`${line(others, GAP)}${GAP}`)) : '';
    kept = [...short].length >= CUT_MIN ? kept.map((part, i) => (i === at ? { ...part, words: short, cut: false } : part)) : others;
  }
  const wide = line(kept, WIDE_GAP);
  const words = t.width(wide) <= FOOT.room ? wide : t.fit(line(kept, GAP), FOOT.room);
  return text(9, 'foot', { x: FOOT.x, y: FOOT.y, w: FOOT.w, h: FOOT.h }, words, { color: COLOR.dim });
}

/** The ranks of the footer parts: the trip name gives way first, then the double tap hint. */
export const RANK = Object.freeze({ hint: 1, extra: 5, double: 8, trip: 9 });

/**
 * The day pips as an image right of the header, or nothing: in dots mode, for a trip the model
 * gives no pips, or when they would run into the clock.
 */
export function pips(headBox, model, look) {
  if (look?.rail === 'dots' || !model.pips) return [];
  const w = pipsWidth(model.pips.count);
  const x = headBox.x + headBox.w - 12 + 24;
  if (x + w > PIPS_END) return [];
  return [image(10, 'pips', { x, y: PIPS.y, w, h: PIPS.h }, pipsOps(model.pips))];
}

/** Whether the rail and the large words are drawn as pictures. */
export const isDrawn = (look) => look?.rail !== 'dots';
