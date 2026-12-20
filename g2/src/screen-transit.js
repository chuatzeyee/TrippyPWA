// The journey by public transport to a stop (js/lib/hud-transit.js), in three looks. Pure.
//   The state page: the look of a Stop page (stop-look.js) with the state in large words (Ready,
//     Asking, No position, Offline, No route and so on), the stop and how far off it lies in a
//     straight line, and before every request what it would send and to whom: the position and the
//     stop, to Trippy and on to Google or Transitous. A page with no journey to show (no route,
//     offline, no position, a failure) says the plan's own way under the label Plan when the stop
//     has one. Busy, Failed and the wait between two asks read as on the Route page.
//   Journey: the whole journey large in minutes, Leave (with the wait until then), Arrive and
//     Rides beside it, and under the rule one aligned row for every walk, wait, ride and change:
//     its mark, the line code of a ride in a box, how long, and where it ends. The rows add up to
//     the total. Four rows a page; the swipe turns the pages.
//   Step: one step at a time. The verb large (Walk, Ride, Change) with the line code in a box, the
//     timetable facts of the step, a strip of the whole journey with the step in hand marked, and
//     under the rule Board, Toward and Alight with their station codes (To, Then, At for a walk or
//     a change).
// The header of these pages has no plane: the page word stands at the far left, as on the Menu.
// No position or Weak signal while the phone page is out of sight and no reading is held
// (transit.phone, from app-route.js) says first where one comes from: Phone, Open Even app.
// Every time is the timetable's, and the footer says so. Labelled facts only; every text is fitted
// here, a line of facts by whole facts (facts-fit.js): a time that does not fit in its long form
// stands in its short one ("1:05 h"), and a fact that still has no room is left out whole.
// The last walk of a journey ends at the stop itself: its title is handed to the model as `place`.
// A ride with no station codes, no local names and no stop to name before the last (a journey
// from Google) has the same rows with less in them; nothing stands empty.
// Without pictures (Rail set to Dots) the same facts stand as words.
import { fitter } from './text-fit.js';
import { fitFacts, fitForms } from './facts-fit.js';
import { WORDS } from './words.js';
import { ROUTE_WORDS as R } from '../../js/lib/hud-route.js';
import { TRANSIT_WORDS as W, TRANSIT_STATES, TRANSIT_LIMITS, journeyView, stepView, planRows } from '../../js/lib/hud-transit.js';
import { GAP, LINE, SLACK, COLOR, RANK, column, text, image, page, header, foot, pageWords, isDrawn } from './layout.js';
import { GRID, DOTS_GRID, VALUE_ROOM, whatRoom, whatStack, topWords, ruleBox, tableBoxes, heroImage } from './stop-look.js';
import { titleLines } from './stop-rows.js';
import { TRANSIT_ART as ART, totalOps, legsOps, verbOps, stripOps } from './art-transit.js';

// Before a request: what it sends and to whom, and that the times that come back are a timetable's.
const SENDS = Object.freeze([{ label: W.sends, value: W.sendsValue }, { label: W.to, value: W.toValue }, { label: W.times, value: W.timetable }]);
const QUIET = new Set(['asking', 'here', 'far']);
// The states a tap asks again in, and those that fall back to the plan's own way.
const RETRY = new Set(['busy', 'failed', 'offline', 'no-position', 'weak', 'none', 'setup']);
const PLANNED = new Set(['failed', 'offline', 'no-position', 'weak', 'none', 'setup']);
// The Journey page: the facts beside the total, and the columns under the rule.
const FACTS = Object.freeze({ labels: { x: GRID.axis, w: 76 }, values: { x: GRID.axis + 80, w: GRID.right - GRID.axis - 80 }, lines: 3 });
const ROWS = Object.freeze({ words: { x: DOTS_GRID.edge, w: GRID.axis - DOTS_GRID.edge - 4 }, time: { x: 140, w: 96 }, to: { x: GRID.axis, w: GRID.right - GRID.axis } });
const STEP_LINE = Object.freeze({ x: 282, y: GRID.top, w: GRID.right - 282 + 4, h: LINE });

const padded = (lines, count) => column(Array.from({ length: count }, (unused, i) => lines[i] ?? ''));
const head = (t, model, look, word, title) => header(t, model, look, [word, title], { withPips: false, logo: false });
const tableOf = (t, rows) => rows.slice(0, GRID.lines).map((row) => ({ label: row.label, words: fitFacts(t, row.value, VALUE_ROOM) })).filter((row) => row.words);

// The facts under the state word, four at most. The row that says when a tap asks again (Retry) is
// never the one that gives way: the plan's own way loses its last rows first (To is the stop of the
// page, named in its header).
function stateRows(view) {
  const { transit } = view;
  const away = view.away ? [{ label: W.away, value: view.away }] : [];
  const wait = RETRY.has(transit.state) && transit.askable === false ? [{ label: R.retry, value: R.retryAfter }] : [];
  if (transit.state === 'ready' || transit.state === 'asking') return [...away, ...SENDS];
  if (transit.state === 'far') return [...away, { label: R.limit, value: R.limitDrive }];
  if (transit.state === 'busy') return [{ label: R.limit, value: transit.busy?.limit ?? '' }, { label: R.again, value: transit.busy?.again ?? '' }, ...wait].filter((pair) => pair.value);
  const blind = transit.phone === true && (transit.state === 'no-position' || transit.state === 'weak');
  const lead = transit.state === 'failed' ? [{ label: R.service, value: R.noAnswer }] : blind ? [{ label: WORDS.phone, value: WORDS.openEven }] : [];
  const plan = PLANNED.has(transit.state) ? planRows(view.plan) : [];
  return [...lead, ...plan.slice(0, Math.max(0, GRID.lines - lead.length - wait.length)), ...wait];
}

function stateScreen(t, model, view, look) {
  const { facts, transit } = view;
  const drawn = isDrawn(look);
  const word = TRANSIT_STATES[transit.state] ?? R.failed;
  const room = whatRoom(drawn);
  const title = titleLines(t, t.one(facts.title) || WORDS.stop, room).lines;
  const where = t.fit(t.one(facts.where), room);
  const rows = tableOf(t, stateRows(view));
  const top = head(t, model, look, W.transit, facts.title);
  const tap = QUIET.has(transit.state) || transit.askable === false ? '' : transit.state === 'ready' ? WORDS.tapAsk : WORDS.tapRetry;
  const bottom = foot(t, [[tap, RANK.keep], [WORDS.back, RANK.keep], [tap === WORDS.tapAsk ? WORDS.sendsPosition : '', RANK.page]]);
  const more = { pages: 1, page: 0 };
  if (!drawn) return page('transit', [...top.boxes, ...topWords([word, ''], [...title, where]), ruleBox(rows.length > 0), ...tableBoxes(rows, DOTS_GRID.edge), bottom], [], more);
  const what = whatStack(title, '', where, { withPlace: false });
  const hero = heroImage({ text: word, form: 'word', mark: facts.mark, line: what.line, face: look?.face === true });
  return page('transit', [...top.boxes, ...what.boxes, ruleBox(rows.length > 0), ...tableBoxes(rows, GRID.edge), bottom], [hero, ...top.images], more);
}

// Journey: the total, the three facts beside it, and the rows of the page shown.
function journeyScreen(t, model, view, look, hasGlyph) {
  const { facts, transit } = view;
  const drawn = isDrawn(look);
  const made = journeyView(transit.journey, { hasGlyph, since: transit.since, place: t.one(facts.title) || WORDS.stop, from: transit.from ? { ...transit.from, name: t.one(transit.from.name ?? '') } : null });
  const at = Math.min(Math.max(Number.isInteger(view.page) ? view.page : 0, 0), made.pages - 1);
  const rows = made.rows.slice(at * TRANSIT_LIMITS.rows, (at + 1) * TRANSIT_LIMITS.rows);
  const top = head(t, model, look, W.journey, facts.title);
  const bottom = foot(t, [[made.pages > 1 ? WORDS.swipePages : '', RANK.keep], [WORDS.tapStep, RANK.keep], [WORDS.back, RANK.keep], [W.timetable, RANK.extra], [pageWords(at, made.pages), RANK.page]]);
  const cell = (words, place) => t.fit(t.one(words), place.w - SLACK);
  const col = (id, name, place, cells, more = {}) => text(id, name, { x: place.x, y: GRID.facts, w: place.w, h: GRID.lines * LINE }, padded(cells, GRID.lines), more);
  const under = [
    col(4, 'much', ROWS.time, rows.map((row) => fitForms(t, [row.time, row.short], ROWS.time.w - SLACK)), { color: COLOR.bright }),
    col(7, 'ends', ROWS.to, rows.map((row) => cell(row.to, ROWS.to)), { color: COLOR.bright, capture: true }),
  ];
  const more = { pages: made.pages, page: at };
  if (!drawn) {
    // In words alone: the total where the time of a stop stands, the facts as lines, the kind of a row as a word.
    const lines = made.facts.map((fact) => fitFacts(t, `${fact.label} ${fact.value}`, whatRoom(false)));
    // A page holds eight boxes: how long a row takes stands before its kind, in one column. The
    // kind gives way by whole words ("Bus" of "Bus Airport Express"), the time never.
    const kindOf = (row) => {
      const time = fitForms(t, [row.time, row.short], ROWS.words.w - SLACK);
      const kind = t.words(t.one(row.words), ROWS.words.w - SLACK - t.width(`${time}${GAP}`));
      return [time, kind].filter(Boolean).join(GAP);
    };
    const kinds = col(3, 'kinds', ROWS.words, rows.map(kindOf), { color: COLOR.bright });
    return page('transit', [...top.boxes, ...topWords([`${made.total} ${made.unit}`, ''], lines, { fill: true }), ruleBox(true), kinds, under[1], bottom], [], more);
  }
  const frame = (place) => ({ x: place.x, y: GRID.top, w: place.w, h: FACTS.lines * LINE });
  const beside = [
    text(3, 'labels', frame(FACTS.labels), padded(made.facts.map((fact) => fact.label), FACTS.lines), { color: COLOR.label }),
    text(5, 'values', frame(FACTS.values), padded(made.facts.map((fact) => fitFacts(t, fact.value, FACTS.values.w - SLACK)), FACTS.lines), { color: COLOR.bright }),
  ];
  const face = look?.face === true;
  const images = [image(13, 'total', ART.total, totalOps({ total: made.total, unit: made.unit, face })), image(12, 'legs', { x: ART.legs.x, y: ART.legs.y, w: ART.legs.w, h: ART.legs.h }, legsOps(rows, face)), ...top.images];
  return page('transit', [...top.boxes, ...beside, ruleBox(true), ...under, bottom], images, more);
}

// Step: the verb and its badge, the timetable facts, the strip, and the labelled rows.
function stepScreen(t, model, view, look, hasGlyph) {
  const { facts, transit } = view;
  const drawn = isDrawn(look);
  const made = stepView(transit.journey, view.step, { hasGlyph, place: t.one(facts.title) || WORDS.stop });
  const rows = tableOf(t, made.rows);
  const top = head(t, model, look, `${W.step} ${made.n} ${W.of} ${made.of}`, facts.title);
  const bottom = foot(t, [[made.of > 1 ? WORDS.swipeSteps : '', RANK.keep], [WORDS.tapJourney, RANK.keep], [WORDS.back, RANK.keep], [made.end, RANK.end], [W.timetable, RANK.extra]]);
  const more = { pages: 1, page: 0, step: made.n - 1 };
  if (!drawn) {
    const badge = [made.badge.label, made.badge.code, made.badge.words].filter(Boolean).join(' ');
    return page('transit', [...top.boxes, ...topWords([made.verb, t.fit(t.one(badge), DOTS_GRID.axis - DOTS_GRID.edge - 4 - SLACK)], [fitForms(t, [made.line, made.tight, made.bare], whatRoom(false))]), ruleBox(rows.length > 0), ...tableBoxes(rows, DOTS_GRID.edge), bottom], [], more);
  }
  const face = look?.face === true;
  const line = text(5, 'what', STEP_LINE, fitForms(t, [made.line, made.tight, made.bare], STEP_LINE.w - SLACK), { color: COLOR.bright });
  const images = [image(13, 'verb', ART.verb, verbOps({ verb: made.verb, badge: { ...made.badge, code: t.one(made.badge.code), words: t.one(made.badge.words) }, face })), image(12, 'strip', ART.strip, stripOps(made.strip, face)), ...top.images];
  return page('transit', [...top.boxes, line, ruleBox(rows.length > 0), ...tableBoxes(rows, GRID.edge), bottom], images, more);
}

/**
 * The journey by public transport to one stop.
 * @param {object} model  a HudModel in state 'ready'
 * @param {{ facts: object, step?: number, over?: boolean, page?: number, away?: string, plan?: object|null, transit: object }} view
 *   facts from stopFacts for the stop; transit: { state, journey, since, askable, busy } as
 *   app-route.js hands it (journey from readTransit, null without one; busy: { limit, again }|null);
 *   over: the Journey page is up, else the page of `step`; page: the page of the Journey rows;
 *   away: how far off the stop lies in words; plan: the plan's own way to the stop, when it has one
 * @returns {object} a page spec; `pages` and `page` say where the Journey rows stand, `step` which step is up
 */
export function transitScreen(model, view, measure, look) {
  const t = fitter(measure);
  if (view.transit.state !== 'up' || !view.transit.journey) return stateScreen(t, model, view, look);
  return view.over === false ? stepScreen(t, model, view, look, measure.hasGlyph) : journeyScreen(t, model, view, look, measure.hasGlyph);
}
