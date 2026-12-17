// The Stop page and the fixed pages, in one look (stop-look.js): the time or a word large at the
// left, the title, the place and the distance at the right, one hairline, and under it the facts,
// each with a mark where its label word stood. In dots mode the same in text alone. Pure.
// The Stop page has the same eight boxes and four pictures in every state (a blank is one space;
// the head box is one width whatever the page word, see layout.js), so going from stop to stop
// changes words in place and never rebuilds the page. Each minute only text changes: the clock,
// the countdown and the distance.
import { fitter } from './text-fit.js';
import { WORDS } from './words.js';
import { listsWays } from './nav.js';
import { placeOf } from './day-pages.js';
import { HUD_WORDS as H } from '../../js/lib/hud-rows.js';
import { COLOR, RANK, page, header, foot, pageWords, isDrawn } from './layout.js';
import { GRID, DOTS_GRID, FACT_ROOM, VALUE_ROOM, LABEL_ROOM, COUNT_ROOM, whatRoom, whatStack, topWords, countBox, ruleBox, factsBox, tableBoxes, heroImage, marksImage } from './stop-look.js';
import { topOf, factItems, markedLines, pagesOf, wordLines } from './stop-rows.js';

// The mark that leads a fixed page, by the key of its first row (grids of the brand).
const LEAD = Object.freeze({ glasses: 'glasses', trip: 'suitcase', sync: 'sync' });

// The page asked for, made real: one below zero is the last page (where a swipe up from the stop
// after it lands), one past the end the last page too.
const clampPage = (at, pages) => (Number.isInteger(at) && at < 0 ? pages - 1 : Math.min(Number.isInteger(at) ? at : 0, pages - 1));
// The widest the page word of the header may be before its short form is used: two spaces after it
// still reach the date column 112 px in ("Stop 8 of 8" is 100 px in the firmware font; a day of ten
// stops or more reads "Stop 10").
const PLACE_MAX = 100;

// The page word: where the row stands in the order of the day, "Stop 4 of 8". The form is one for
// the whole day: "Stop 20" on every stop of a day where the long form of any stop would pass its
// column.
function placeWords(t, facts) {
  const { n, of } = facts.position;
  if (!(n > 0)) return WORDS.stop;
  const long = (at) => `${WORDS.stop} ${at} ${WORDS.of} ${of}`;
  const widest = Math.max(...Array.from({ length: of }, (unused, i) => t.width(long(i + 1))));
  return widest <= PLACE_MAX ? long(n) : `${WORDS.stop} ${n}`;
}

// The footer: the swipe hint (only the one stop of a day says "One stop" in its place), the tap
// hint while a tap still leads somewhere (Route when the wearer has switched Directions on and the
// stop has a place: the tap then opens its walking route, on every page of the stop, and the swipe
// is the way on; Options on a stop with planned ways there, or Route or Open for its one way), the double tap hint, then the end of the day as a fact
// on the page that is one, and the page. On a stop the end mark gives way before the page.
// The double tap closes the stop to the day page under it, whichever list it was opened from, and
// the hint says where that is: Home when that page is Home, Back on any other day page.
function footParts(at, pages, facts, toHome, tap) {
  const first = !facts.prevKey && at === 0;
  const last = !facts.nextKey && at === pages - 1;
  const only = !facts.prevKey && !facts.nextKey;
  return [
    [only ? WORDS.oneStop : WORDS.swipeStops, RANK.keep],
    [tap ?? (last ? '' : WORDS.tapNext), RANK.keep],
    [toHome ? WORDS.toHome : WORDS.back, RANK.keep],
    [only ? '' : first ? WORDS.firstStop : last ? WORDS.lastStop : '', RANK.end],
    [pageWords(at, pages), RANK.page],
  ];
}

// What the tap opens, when it is not the way forward: the ways to the stop (a list also for one
// way, when From here stands over it: listsWays of nav.js), its one way, its walk,
// or its journey by public transport when it lies beyond a walk.
function tapWords(view) {
  if (listsWays(view)) return WORDS.tapOptions;
  if (view.options === 1) return view.routeOpts?.includes(0) ? WORDS.tapRoute : WORDS.tapOpen;
  if (view.routable === true) return WORDS.tapRoute;
  return view.transitable === true ? WORDS.tapTransit : null;
}

/**
 * One row of the day in full.
 * @param {object} model  a HudModel in state 'ready'
 * @param {{ facts: object, page?: number, under?: number|null, routable?: boolean, options?: number, routeOpts?: number[] }} view
 *   facts from stopFacts (js/lib/hud-days.js) for the row on screen; a page below zero is the last;
 *   under: the page of the day view under the stop (null is its opening page); routable: a tap
 *   opens the walking route of the stop (app-route.js says when); transitable: it opens the
 *   journey by public transport
 * @param {{ rail: string, dim: boolean, face?: boolean }} look  dim greys the time of a row that
 *   has passed; face says the display face has loaded
 * @returns {object} a page spec; `pages` and `page` say where the facts stand. The box of the facts
 *   takes the input: four fitted lines a page in a box of four lines, so it never scrolls itself
 */
export function detailScreen(model, view, measure, look) {
  const t = fitter(measure);
  const drawn = isDrawn(look);
  const { facts } = view;
  const room = whatRoom(drawn);
  const top = topOf(t, facts, room);
  const items = factItems(t, facts, top);
  const where = t.fit(t.one(facts.where), room);
  const big = t.one(facts.big);
  // A row without a time says its day in a word where the time would stand; nothing is under it.
  const word = big ? '' : t.one(facts.word);
  const count = big ? t.one(facts.pill) : '';
  const head = header(t, model, look, [placeWords(t, facts), model.day.dateLine, model.day.dayOf]);
  const footOf = (at, pages) => foot(t, footParts(at, pages, facts, placeOf(model, view.under).home, tapWords(view)));
  if (!drawn) {
    const pages = pagesOf(wordLines(t, items, VALUE_ROOM, LABEL_ROOM));
    const at = clampPage(view.page, pages.length);
    const containers = [
      ...head.boxes,
      ...topWords([big || word, t.fit(count, LABEL_ROOM)], [...top.title, top.said.value, where]),
      ruleBox(pages[at].length > 0),
      ...tableBoxes(pages[at], DOTS_GRID.edge),
      footOf(at, pages.length),
    ];
    return page('detail', containers, [], { pages: pages.length, page: at });
  }
  const pages = pagesOf(markedLines(t, items, FACT_ROOM));
  const at = clampPage(view.page, pages.length);
  const shown = pages[at];
  const what = whatStack(top.title, top.said.value, where);
  const containers = [...head.boxes, ...what.boxes, countBox(t.fit(count, COUNT_ROOM)), ruleBox(shown.length > 0), factsBox(shown), footOf(at, pages.length)];
  const hero = heroImage({
    text: big || word, form: big ? 'time' : 'word', mark: facts.mark, line: what.line,
    dim: facts.passed === true && look?.dim === true, face: look?.face === true,
  });
  // In the order they are sent: the time first, then the marks, then the pictures of the header.
  return page('detail', containers, [hero, marksImage(shown), ...head.images], { pages: pages.length, page: at });
}

/**
 * Not linked, no trip, sync failed or not stored: the model's fixed rows. The value of the first
 * row stands large beside the mark of its key (the glasses, the suitcase of a trip, the sync mark,
 * broken after a read that failed); the others are facts under the rule, each by its mark. Headed
 * Home: it is the root, where a double tap exits, and the mark beside the clock says whether the
 * last read worked (there is no mark without a link). A tap reads the feed: Retry after a read
 * failed, Sync otherwise; on Not linked (nothing to read until the phone links) the tap takes the
 * demo trip, offered as a last fact by a suitcase and as the tap hint Demo. The one sync word of the glasses stands here: "Syncing" while a read runs, the visible
 * answer to the tap that started it. In dots mode the labels are words.
 * @param {{ fixed: Array<{ key?: string, label: string, value: string }>, clock: string, state: string, syncFailed: boolean }} model
 * @param {{ syncing?: boolean }} view
 */
export function fixedScreen(model, view, measure, look) {
  const t = fitter(measure);
  const drawn = isDrawn(look);
  const [first = { key: '', label: WORDS.app, value: ' ' }, ...others] = model.fixed;
  const value = t.one(first.value);
  const linked = model.state !== 'not-linked';
  const head = header(t, model, look, [H.home], { withPips: false });
  const items = factItems(t, { pairs: linked ? others : [...others, { key: 'demo', label: H.trip, value: WORDS.demoTrip }] }, { cut: '', said: { key: '' } });
  const bottom = foot(t, [
    [linked ? (model.syncFailed ? WORDS.tapRetry : WORDS.tapSync) : WORDS.tapDemo, RANK.keep], [WORDS.exit, RANK.keep],
    [linked && view.syncing ? WORDS.syncing : '', RANK.keep],
  ]);
  if (!drawn) {
    const rows = pagesOf(wordLines(t, items, VALUE_ROOM, LABEL_ROOM))[0];
    const containers = [
      ...head.boxes,
      ...topWords(['', t.fit(t.one(first.label), LABEL_ROOM)], ['', t.fit(value, VALUE_ROOM), ''], { whenColor: COLOR.label, fill: true }),
      ruleBox(rows.length > 0), ...tableBoxes(rows, DOTS_GRID.edge), bottom,
    ];
    return page('fixed', containers, []);
  }
  const shown = pagesOf(markedLines(t, items, FACT_ROOM))[0];
  const lead = first.key === 'sync' && model.syncFailed === true ? 'syncBroken' : LEAD[first.key] ?? '';
  // Nothing that changes each minute may stand in a picture: the sync row of a failed read ends
  // with the clock of this minute ("Failed 10:05"), which the header already says as text, so the
  // large word is the row without it.
  const clock = t.one(model.clock);
  const large = first.key === 'sync' && clock && value.endsWith(` ${clock}`) ? value.slice(0, -clock.length - 1) : value;
  const images = [
    ...(large ? [heroImage({ text: large, lead, face: look?.face === true }, true)] : []),
    ...(shown.length ? [marksImage(shown)] : []),
    ...head.images,
  ];
  return page('fixed', [...head.boxes, ruleBox(shown.length > 0), factsBox(shown), bottom], images);
}
