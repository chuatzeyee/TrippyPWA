// The Menu of a day page, as the owner approved it (specs/004-g2-glasses/mockups/select-mode,
// option J). Its header is its own: the page word at the far left with no plane before it, the
// date in the middle of the line, the sync mark and the clock; the day count and the pips are not
// in it. At the left stands the brand picture (art-menu.js: the plane and the wordmark, then
// "Day 4 of 6" and the pips); at the bottom left the items in a rounded box that ends where the
// footer line does and grows upward by a line for a third item and a fourth (it stays 16 px under
// the brand picture and its pips); at the right the facts of the
// day, a mark and a value a line, with no rule and no frame; the hints end at the right edge,
// beside the box. The left line and the pips say where a trip under way stands; before a trip and
// after it the line is the model's own word for the trip ("In 31 days", "Past plan") and no pips
// are drawn. A trip of one day, or of more days than the model gives pips for, has the line alone.
// The items are a list of two to four lines (list-focus.js): a move of the focus changes words
// only. What changes with the minute (the countdown, the clock) is text.
// Without pictures (Rail set to Dots, or after a picture failed) the same page is words alone:
// the word Trippy and the line where the picture stood, the facts with no marks, from the left
// edge of the hints. Pure.
// ponytail: the firmware has no alignment, so the date and the hints are placed by the measured
// width of their words; in text mode the date shares the box of the page word, set by spaces.
import { menuFor } from '../../js/lib/hud-model.js';
import { HUD_WORDS as H } from '../../js/lib/hud-rows.js';
import { HUD_LIMITS } from '../../js/lib/hud-text.js';
import { fitter } from './text-fit.js';
import { WORDS } from './words.js';
import { placeOf } from './day-pages.js';
import { listLines, startFocus } from './list-focus.js';
import { CARD_ICONS, cardIconOps } from './art-card.js';
import { BRAND, brandOps } from './art-menu.js';
import { BLANK } from './art-hero.js';
import { GAP, COLOR, LINE, RANK, SLACK, FOOT, column, spaced, text, image, page, header, foot, isDrawn } from './layout.js';

const FACT_LINES = 6;
const TOP = 38;
const RIGHT = FOOT.x + FOOT.w;
export const MENU = Object.freeze({
  head: { w: 120 },
  date: { w: 120 },
  // The box of the items: `end` is its bottom edge, `pad` the room over and under its lines.
  box: { x: 4, w: 170, end: 286, pad: 8, border: 1, borderColor: 8, radius: 10 },
  mark: { x: 14, w: 140 },
  items: { x: 39, w: 140, cell: 115, most: 4, least: 2 },
  marks: { x: 254, y: TOP },
  values: { x: 284, y: TOP },
  // The hints: a box 4 px wider than its words, never nearer the box of the items than `clear`.
  foot: { pad: 4, clear: 8 },
  dots: { brand: { x: 4, y: TOP, w: 230, lines: 3 }, values: { x: 256, y: TOP } },
});

// What the left says under the wordmark: the day count and the pips on a trip under way, the
// model's word for the trip before it and after it.
function standing(model) {
  const live = model.trip.phase === 'live';
  return { line: live ? model.day.dayOf : model.trip.dayLine, pips: live ? model.pips : null };
}

// The facts beside the marks: what the day is first, the next stop last with its name on the line
// under its time (the count of stops ahead carries its word), so the five marks stand on the first
// five lines (one picture). A fact with no value is left out and the lines close up. The Day line
// says the date, and how far off the day is unless it is today or the left says so already.
function factLines(t, model, room, said) {
  const by = Object.fromEntries(model.summary.filter(([label]) => label));
  const nextAt = model.summary.findIndex(([label]) => label === H.next);
  const name = nextAt >= 0 && model.summary[nextAt + 1]?.[0] === '' ? model.summary[nextAt + 1][1] : '';
  const off = model.day.isToday || model.day.stateWord === said ? '' : model.day.stateWord;
  const day = [model.day.dateLine, off].filter(Boolean).join(GAP);
  return [
    [H.trip, t.words(t.one(by[H.trip]), room)], [H.day, day], [H.typical, by[H.typical]], [H.ahead, by[H.ahead] ? `${H.ahead} ${by[H.ahead]}` : ''], [H.next, by[H.next]], ['', name],
  ].filter(([, value]) => value).map(([label, value]) => ({ label, words: t.fit(spaced(t, value), room) }));
}

// The items in their box: the focus text, the first column (it takes the input) and the box.
function itemBoxes(t, menu, focus) {
  const count = Math.min(Math.max(menu.length, MENU.items.least), MENU.items.most);
  const h = count * LINE;
  const frame = { x: MENU.box.x, y: MENU.box.end - h - 2 * MENU.box.pad, w: MENU.box.w, h: h + 2 * MENU.box.pad };
  const y = frame.y + MENU.box.pad;
  const made = listLines(t, { columns: [{ x: MENU.items.x, w: MENU.items.cell }], rows: menu.map((entry) => [t.one(entry.label)]), focus: startFocus(focus), lines: count });
  return {
    focus: made.focus, frame,
    boxes: [
      text(3, 'focus', { x: MENU.mark.x, y, w: MENU.mark.w, h }, made.focusLines, { color: COLOR.bright }),
      text(4, 'col0', { x: MENU.items.x, y, w: MENU.items.w, h }, made.columns[0], { color: COLOR.label, capture: true }),
      text(6, 'itemsBox', frame, ' ', { color: COLOR.label, border: MENU.box.border, borderColor: MENU.box.borderColor, radius: MENU.box.radius }),
    ],
  };
}

// The hints, ending at the right edge: the box starts where the measured words need it to, and
// never within `clear` of the box of the items (the words are cut before that).
function hintBox(t, boxEnd, launch) {
  const made = foot(t, [[WORDS.swipeMove, RANK.keep], [WORDS.tapOpen, RANK.keep], [launch ? WORDS.exit : WORDS.back, RANK.keep]]);
  const least = boxEnd + MENU.foot.clear;
  const words = t.fit(made.content, RIGHT - least - MENU.foot.pad);
  const w = Math.ceil(t.width(words)) + MENU.foot.pad;
  return { ...made, x: RIGHT - w, w, content: words || ' ' };
}

// The x at which words stand in the middle of the line.
const centred = (t, words) => Math.max(0, Math.round((HUD_LIMITS.width - t.width(words)) / 2));

/**
 * @param {object} model  a HudModel in state 'ready'
 * @param {{ page?: number|null, focus?: number, launch?: boolean }} view  page: the page of the day under the
 *   menu; launch: the Menu a launch opens on, which lists Home (in focus) over Home too
 * @param {object} measure
 * @param {{ rail: 'drawn'|'dots', face?: boolean }} look
 * @returns {object} a page spec; picks: the ids of the items (Home on a page that is not Home,
 *   then All days, Trips and Tutorial)
 */
export function menuScreen(model, view, measure, look) {
  const t = fitter(measure);
  const drawn = isDrawn(look);
  // Tutorial is the plugin's own item, the last of every Menu (tutorial.js).
  const menu = [...menuFor(model, placeOf(model, view.page).home && view.launch !== true), { id: 'tutorial', label: WORDS.tutorial }];
  const items = itemBoxes(t, menu, view.focus);
  const hints = hintBox(t, items.frame.x + items.frame.w, view.launch === true);
  const date = t.one(model.today || model.day.dateLine);
  const dateX = centred(t, date);
  const { line, pips } = standing(model);
  const more = { picks: menu.map((entry) => entry.id), focus: items.focus };
  const h = FACT_LINES * LINE;
  if (!drawn) {
    const top = header(t, model, look, [WORDS.menu, date], { withPips: false, logo: false, columns: [0, dateX - FOOT.x] });
    const at = MENU.dots;
    const facts = factLines(t, model, RIGHT - at.values.x - SLACK, line);
    return page('menu', [
      ...top.boxes, ...items.boxes,
      text(7, 'brandWords', { x: at.brand.x, y: at.brand.y, w: at.brand.w, h: at.brand.lines * LINE }, column([WORDS.app, '', t.fit(t.one(line), at.brand.w - SLACK)]), { color: COLOR.bright }),
      text(8, 'cardValues', { ...at.values, w: RIGHT - at.values.x, h }, column(Array.from({ length: FACT_LINES }, (unused, i) => facts[i]?.words ?? '')), { color: COLOR.bright }),
      hints,
    ], [], more);
  }
  const top = header(t, model, look, [WORDS.menu], { withPips: false, logo: false });
  const facts = factLines(t, model, RIGHT - MENU.values.x - SLACK, line);
  const marks = cardIconOps(facts.map((fact) => fact.label));
  return page('menu', [
    ...top.boxes.map((box) => (box.name === 'head' ? { ...box, w: MENU.head.w } : box)), ...items.boxes,
    text(7, 'date', { x: dateX, y: 0, w: Math.max(MENU.date.w, Math.ceil(t.width(date)) + SLACK), h: LINE }, date, { color: COLOR.bright }),
    text(8, 'cardValues', { ...MENU.values, w: RIGHT - MENU.values.x, h }, column(Array.from({ length: FACT_LINES }, (unused, i) => facts[i]?.words ?? '')), { color: COLOR.bright }),
    hints,
  ], [
    image(13, 'brand', { x: BRAND.x, y: BRAND.y, w: BRAND.w, h: BRAND.h }, brandOps({ face: look?.face === true, line: t.one(line), pips })),
    image(12, 'marks', { ...MENU.marks, w: CARD_ICONS.w, h: CARD_ICONS.lines * LINE }, marks.length ? marks : [BLANK]),
    ...top.images,
  ], more);
}
