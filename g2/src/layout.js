// The parts every glasses screen shares: the header (logo, page word, status picture, clock), the
// footer and the small builders of a page spec. Pure: a screen passes the fitter of text-fit.js (`t`).
// The canvas is 576 by 288; a page holds at most 8 text or list containers and 4 images, and
// exactly one container takes the input. A blank line is one space (the firmware may drop an
// empty text), and every text is fitted here by pixels so the firmware never wraps or cuts it.
import { clipBytes, HUD_LIMITS } from '../../js/lib/hud-text.js';
import { HUD_WORDS as H } from '../../js/lib/hud-rows.js';
import { WORDS, ICON, SEP } from './words.js';
import { LOGO, STATUS, logoOps, statusOps, statusWidth } from './art-brand.js';

export const GAP = '   ';
export const LINE = HUD_LIMITS.lineHeight;
// Room left at the right of a column, so the firmware never wraps a line this module fitted.
export const SLACK = 8;
export const ITEM = Object.freeze({ px: 520, bytes: HUD_LIMITS.listItemBytes, rows: 5, rowHeight: 40 });
export const COLOR = Object.freeze({ bright: 4, plain: 3, label: 2, dim: 1 });

// Drawn mode, left to right, in the same places on every screen: the logo picture at x 2, the head
// text from x 32 with fixed columns (the page word, the date 112 px in, the day number 233 px in),
// the status picture ending at x 506 and the clock from x 512.
// Text mode (Rail set to Dots, or after a picture failed: no picture on the page): the head text
// starts at x 4 with the word Trippy, the columns follow 69 px in, and the clock text starts at
// x 486 with the sync mark before the time.
const HEAD = Object.freeze({ x: 32, y: 0, h: LINE, columns: [0, 112, 233], clear: 8 });
const HEAD_TEXT = Object.freeze({ x: 4, columns: [0, 69, 69 + 112, 69 + 233] });
const LOGO_AT = Object.freeze({ x: 2, y: 2, ...LOGO });
const STATUS_AT = Object.freeze({ end: 506, y: 4 });
const CLOCK = Object.freeze({ x: 512, y: 0, w: 60, h: LINE });
const CLOCK_TEXT = Object.freeze({ x: 486, y: 0, w: 86, h: LINE });
export const FOOT = Object.freeze({ x: 4, y: 259, w: 568, h: LINE, room: 560 });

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
// font is proportional), two at least, so each part starts within half a space of its place. A
// part past the last column (the typical range of a day) follows two spaces on.
// ponytail: if the glasses close a run of spaces, the order still reads right.
function inColumns(t, parts, columns) {
  const space = t.width(' ');
  return parts.reduce((line, part, i) => {
    if (!part) return line;
    if (!line) return part;
    const gap = i < columns.length ? Math.max(2, Math.round((columns[i] - t.width(line)) / space)) : 2;
    return `${line}${' '.repeat(gap)}${part}`;
  }, '');
}

// The head text: the parts in their columns, in a box of one width, up to `before` (the x of the
// status picture or of the clock), whatever its words: the width of a box is layout, and a box as
// wide as its words would have the page built anew when a digit of the page word changed. The
// last part is cut at a whole word when the line would pass its room.
function headBox(t, parts, { x, columns }, before, own = false) {
  // The Display test's header is the plugin's own words (an icon hint among them): no glyph check.
  const clean = own ? parts.map(String) : parts.map(t.one);
  const room = before - HEAD.clear - x;
  let words = inColumns(t, clean, columns);
  if (t.width(words) > room) {
    const last = clean.findLastIndex(Boolean);
    const lead = inColumns(t, [...clean.slice(0, last), 'x'], columns).slice(0, -1);
    const cut = t.words(clean[last], room - t.width(lead));
    words = cut ? `${lead}${cut}` : t.fit(words, room);
  }
  return text(1, 'head', { x, y: HEAD.y, w: before - x, h: HEAD.h }, words.trimEnd() || ' ', { color: COLOR.bright });
}

/** Whether the rail, the large words, the logo and the sync mark are drawn as pictures. */
export const isDrawn = (look) => look?.rail !== 'dots';

// The status picture: the pips and the sync mark, always ending at x 506. The pips are left out
// when the widest day number of the trip ("Day 13 of 13") would come within 8 px of them (then no
// page of the trip has pips, so they never come and go).
function statusImage(t, model, withPips) {
  const wanted = withPips && model.pips ? model.pips : null;
  const dayEnd = wanted ? HEAD.x + HEAD.columns[2] + t.width(`${H.day} ${wanted.count} ${H.of} ${wanted.count}`) : 0;
  const pips = wanted && STATUS_AT.end - statusWidth(wanted) - dayEnd >= HEAD.clear ? wanted : null;
  const w = statusWidth(pips);
  return image(10, 'status', { x: STATUS_AT.end - w, y: STATUS_AT.y, w, h: STATUS.h }, statusOps({ pips, failed: model.syncFailed === true }));
}

/**
 * Whether a head line stands whole in the room the header of this page has for it, so that its
 * last part would not be cut. A screen asks before it adds a part that must never be cut (a
 * temperature range cut short would be another, wrong, fact).
 */
export function headFits(t, model, look, parts, { withPips = true } = {}) {
  const drawn = isDrawn(look);
  const linked = model.state !== 'not-linked';
  const place = drawn ? HEAD : HEAD_TEXT;
  const before = drawn ? (linked ? statusImage(t, model, withPips).x : CLOCK.x) : (linked ? CLOCK_TEXT : CLOCK).x;
  const line = inColumns(t, (drawn ? parts : [WORDS.app, ...parts]).map(t.one), place.columns);
  return t.width(line) <= before - HEAD.clear - place.x;
}

/**
 * The top line of a page: the logo, the page word, then the date (or a title) and the day number,
 * each in its column; the pips and the sync mark; the clock. The sync mark is the broken one after
 * a read that failed (also while a stored copy is shown offline), and there is none without a link.
 * In text mode the word Trippy stands for the logo and a glyph before the time for the sync mark.
 * @param {object} model   a HudModel: clock, syncFailed, state and pips are read
 * @param {string[]} parts by column; an empty part leaves its column empty
 * @param {{ withPips?: boolean, bare?: boolean, logo?: boolean, columns?: number[] }} [given]
 *   bare: no clock and no sync mark (the Display test); logo false: the page word stands at the
 *   far left with no plane and no word Trippy before it (the Menu); columns: where the parts
 *   start, counted from the page word, in place of the fixed ones
 * @returns {{ boxes: object[], images: object[] }}
 */
export function header(t, model, look, parts, { withPips = true, bare = false, logo = true, columns = null } = {}) {
  const linked = !bare && model.state !== 'not-linked';
  const time = t.one(model.clock);
  const own = (place) => ({ ...place, ...(logo ? {} : { x: FOOT.x }), ...(columns ? { columns } : {}) });
  if (!isDrawn(look)) {
    const mark = linked ? (model.syncFailed === true ? ICON.syncBroken : ICON.sync) : '';
    const frame = mark ? CLOCK_TEXT : CLOCK;
    const box = headBox(t, logo ? [WORDS.app, ...parts] : parts, own(HEAD_TEXT), bare ? FOOT.x + FOOT.w : frame.x, bare);
    return { boxes: bare ? [box] : [box, text(2, 'clock', frame, mark ? `${mark} ${time}` : time, { color: COLOR.bright })], images: [] };
  }
  const status = linked ? [statusImage(t, model, withPips)] : [];
  const box = headBox(t, parts, own(HEAD), status[0]?.x ?? (bare ? FOOT.x + FOOT.w : CLOCK.x), bare);
  return {
    boxes: bare ? [box] : [box, text(2, 'clock', CLOCK, time, { color: COLOR.bright })],
    images: [...(logo ? [image(14, 'logo', LOGO_AT, logoOps())] : []), ...status],
  };
}

/** "Page 2 of 3", or '' for a single page. */
export const pageWords = (at, pages) => (pages > 1 ? `${WORDS.page} ${at + 1} ${WORDS.of} ${pages}` : '');

// A name that was cut must keep at least this many characters to be worth showing.
const CUT_MIN = 4;

/**
 * The ranks of the footer parts. When the line is too wide the part with the highest rank goes
 * first; a part ranked `keep` never goes (the icon hints of a day or a stop). On a day page that
 * order is: the trip name down to its first word, the end mark, that first word, the page, the
 * relative word. On a list the counts go first, then the page; the three hints stay, so every list
 * shows the same gestures (the swipe is the way to the next page of a long one). `hint` is a
 * gesture said only while nothing has to give way for it (the long press, off Home).
 */
export const RANK = Object.freeze({ keep: 0, relative: 1, page: 2, name: 3, end: 4, extra: 5, trip: 9, hint: 10 });

/**
 * The footer line, in one grammar on every screen: the swipe hint, the tap hint, the double tap
 * hint, then facts, with a bar between each so a hint keeps its place from screen to screen.
 * The words are the plugin's own (words.js) and are not checked for glyphs here: a part that is
 * trip data (the trip name) must be made drawable by the screen that passes it.
 * @param {Array<[string, number, boolean?]>} parts  [words, rank, cut]: a part with `cut` true (the
 *   trip name) is first cut at a whole word to the room left; when not even that fits, its first
 *   word stays on with the rank `name`, so the end mark gives way before it
 */
export function foot(t, parts) {
  const all = parts.map(([words, rank = RANK.keep, cut = false]) => ({ words: String(words ?? ''), rank, cut })).filter((part) => part.words.trim());
  const line = (kept) => kept.map((part) => part.words).join(SEP);
  let kept = all;
  while (t.width(line(kept)) > FOOT.room && kept.some((part) => part.rank > RANK.keep)) {
    const worst = Math.max(...kept.map((part) => part.rank));
    const at = kept.findLastIndex((entry) => entry.rank === worst);
    const others = kept.filter((part, i) => i !== at);
    const whole = kept[at].words;
    const short = kept[at].cut ? t.words(whole, FOOT.room - t.width(`${line(others)}${SEP}`)) : '';
    const atWord = [' ', undefined].includes(whole[short.length]);
    const stays = atWord && [...short].length >= CUT_MIN ? { words: short, rank: kept[at].rank } : { words: whole.split(' ')[0], rank: RANK.name };
    kept = kept[at].cut && [...stays.words].length >= CUT_MIN ? kept.map((part, i) => (i === at ? { ...stays, cut: false } : part)) : others;
  }
  return text(9, 'foot', { x: FOOT.x, y: FOOT.y, w: FOOT.w, h: FOOT.h }, t.fit(line(kept), FOOT.room), { color: COLOR.dim });
}
