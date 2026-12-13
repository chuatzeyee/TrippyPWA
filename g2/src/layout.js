// The parts every glasses screen shares: the header line, the clock, the footer, the day pips and
// the small builders of a page spec. Pure: a screen passes the fitter of text-fit.js (`t`).
// The canvas is 576 by 288; a page holds at most 8 text or list containers and 4 images, and
// exactly one container takes the input. A blank line is one space (the firmware may drop an
// empty text), and every text is fitted here by pixels so the firmware never wraps or cuts it.
import { clipBytes, HUD_LIMITS } from '../../js/lib/hud-text.js';
import { HUD_WORDS as H } from '../../js/lib/hud-rows.js';
import { WORDS } from './words.js';
import { PIPS, pipsOps, pipsWidth } from './art.js';

export const GAP = '   ';
export const LINE = HUD_LIMITS.lineHeight;
// Room left at the right of a column, so the firmware never wraps a line this module fitted.
export const SLACK = 8;
export const ITEM = Object.freeze({ px: 520, bytes: HUD_LIMITS.listItemBytes, rows: 5, rowHeight: 40 });
export const COLOR = Object.freeze({ bright: 4, plain: 3, label: 2, dim: 1 });

// The header is one text with fixed columns: the page word at the left edge, the date of the day
// 120 px in (x 124), the day number 240 px in (x 244). The pips end at x 504, the clock starts at 512.
const HEAD = Object.freeze({ x: 4, y: 0, h: LINE, end: 508, columns: [0, 120, 240], pad: 12, clear: 8 });
const CLOCK = Object.freeze({ x: 512, y: 0, w: 60, h: LINE });
const FOOT = Object.freeze({ x: 4, y: 259, w: 568, h: LINE, room: 560 });
const PIPS_END = 504;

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

// The parts of a header in their columns. A column is reached by spaces counted in pixels (the
// font is proportional), two at least, so each part starts within half a space of its place.
// ponytail: if the glasses close a run of spaces, the order still reads right.
function inColumns(t, parts) {
  const space = t.width(' ');
  return parts.reduce((line, part, i) => {
    if (!part) return line;
    if (!line) return part;
    const gap = i < HEAD.columns.length ? Math.max(2, Math.round((HEAD.columns[i] - t.width(line)) / space)) : GAP.length;
    return `${line}${' '.repeat(gap)}${part}`;
  }, '');
}

/**
 * The header line: the page word first, then the date (or a title), then the day number, each in
 * its column, in a box just wide enough for them. The last part is cut at a whole word when the
 * line would pass its room.
 * @param {string[]} parts   by column; an empty part leaves its column empty
 * @param {number} [before]  the x the box must end at (the pips); the clock when left out
 */
export function head(t, parts, before = HEAD.end) {
  const clean = parts.map(t.one);
  const room = before - HEAD.clear - HEAD.x;
  let words = inColumns(t, clean);
  if (t.width(words) > room) {
    const last = clean.findLastIndex(Boolean);
    const lead = inColumns(t, [...clean.slice(0, last), 'x']).slice(0, -1);
    const cut = t.words(clean[last], room - t.width(lead));
    words = cut ? `${lead}${cut}` : t.fit(words, room);
  }
  const w = Math.min(Math.ceil(t.width(words)) + HEAD.pad, before - HEAD.x);
  return text(1, 'head', { x: HEAD.x, y: HEAD.y, w, h: HEAD.h }, words.trimEnd() || ' ', { color: COLOR.bright });
}

export const clock = (t, model) => text(2, 'clock', CLOCK, t.one(model.clock), { color: COLOR.bright });

/** "Page 2 of 3", or '' for a single page. */
export const pageWords = (at, pages) => (pages > 1 ? `${WORDS.page} ${at + 1} ${WORDS.of} ${pages}` : '');

/** The sync words that are news: "Syncing" while a read runs, else "Sync failed" after one failed. */
export function syncNews(view, model) {
  if (view.syncing) return WORDS.syncing;
  return model.syncFailed ? WORDS.syncFailed : '';
}

/** When the trip was last read ("Synced 10:02"); '' while a read runs or before the first one. */
export function syncedWords(view, model) {
  const at = view.synced ?? model.synced;
  return !view.syncing && at ? `${WORDS.synced} ${at}` : '';
}

// A name that was cut must keep at least this many characters to be worth showing.
const CUT_MIN = 4;

/**
 * The ranks of the footer parts. When the line is too wide the part with the highest rank goes
 * first; a part ranked `keep` never goes (the swipe word of a day or a stop, the tap and double
 * tap hints, Sync failed). On a day page that order is: the trip name down to its first word,
 * Syncing, the end mark, that first word, the page, the relative word.
 */
export const RANK = Object.freeze({ keep: 0, relative: 1, page: 2, name: 3, end: 4, extra: 5, swipe: 6, syncing: 8, trip: 9 });

/**
 * The footer line, in one grammar on every screen: the swipe word, the tap hint, the double tap
 * hint, then facts, always three spaces apart so a hint keeps its place from screen to screen.
 * @param {Array<[string, number, boolean?]>} parts  [words, rank, cut]: a part with `cut` true (the
 *   trip name) is first cut at a whole word to the room left; when not even that fits, its first
 *   word stays on with the rank `name`, so the end mark gives way before it
 */
export function foot(t, parts) {
  const all = parts.map(([words, rank = RANK.keep, cut = false]) => ({ words: spaced(t, words), rank, cut })).filter((part) => part.words);
  const line = (kept) => kept.map((part) => part.words).join(GAP);
  let kept = all;
  while (t.width(line(kept)) > FOOT.room && kept.some((part) => part.rank > RANK.keep)) {
    const worst = Math.max(...kept.map((part) => part.rank));
    const at = kept.findLastIndex((entry) => entry.rank === worst);
    const others = kept.filter((part, i) => i !== at);
    const whole = kept[at].words;
    const short = kept[at].cut ? t.words(whole, FOOT.room - t.width(`${line(others)}${GAP}`)) : '';
    const atWord = [' ', undefined].includes(whole[short.length]);
    const stays = atWord && [...short].length >= CUT_MIN ? { words: short, rank: kept[at].rank } : { words: whole.split(' ')[0], rank: RANK.name };
    kept = kept[at].cut && [...stays.words].length >= CUT_MIN ? kept.map((part, i) => (i === at ? { ...stays, cut: false } : part)) : others;
  }
  return text(9, 'foot', { x: FOOT.x, y: FOOT.y, w: FOOT.w, h: FOOT.h }, t.fit(line(kept), FOOT.room), { color: COLOR.dim });
}

/**
 * The day pips as an image that ends at x 504 on every screen of a trip, or nothing: in dots mode,
 * for a trip the model gives no pips, or when the widest day number of the trip ("Day 13 of 13")
 * would come within 8 px of them (then no page of the trip has pips, so they never come and go).
 */
export function pips(t, model, look) {
  if (look?.rail === 'dots' || !model.pips) return [];
  const { count } = model.pips;
  const w = pipsWidth(count);
  const x = PIPS_END - w;
  const dayEnd = HEAD.x + HEAD.columns[2] + t.width(`${H.day} ${count} ${H.of} ${count}`);
  if (x - dayEnd < HEAD.clear) return [];
  return [image(10, 'pips', { x, y: PIPS.y, w, h: PIPS.h }, pipsOps(model.pips))];
}

/**
 * The header of a page with the pips it has room to stand clear of.
 * @returns {{ box: object, images: object[] }}
 */
export function header(t, model, look, parts, { withPips = true } = {}) {
  const images = withPips ? pips(t, model, look) : [];
  return { box: head(t, parts, images[0]?.x), images };
}

/** Whether the rail and the large words are drawn as pictures. */
export const isDrawn = (look) => look?.rail !== 'dots';
