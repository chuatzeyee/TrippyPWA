// The facts of a Stop page as rows. Pure: a screen passes the fitter of text-fit.js (`t`) and the
// facts of stopFacts (js/lib/hud-days.js); the keys of the pairs come from the model, never from
// their label words.
//   The top: the title on one or two lines, and under a title of one line the place of the row
//     (its venue, the stay, the item, the operator, the address; where the bags go for an arrival).
//   The facts: how long it takes first, then the pairs the top does not say. In drawn mode each
//     has a mark where its label word stood, facts with one mark stand together and short ones
//     share a line; in dots mode each is one labelled line.
//   The pages: four lines each.
import { WORDS } from './words.js';
import { GAP } from './layout.js';
import { HUD_WORDS as H, nightsWords } from '../../js/lib/hud-rows.js';

export const PER_PAGE = 4;

// The mark of a fact by its key (art-icons.js; one and two are the circled digits of the brand).
const KEY_MARK = Object.freeze({
  length: 'clock', booking: 'ticket', state: 'ticket', seats: 'ticket', reference: 'ticket', venue: 'place', address: 'place', to: 'place',
  gettingThere: 'way', transport: 'way', tips: 'tip', notes: 'note', operator: 'ride', via: 'ahead', fare: 'money', cost: 'money', name: 'stay', nights: 'night',
  sendBy: 'bookby', send: 'bookby', arrives: 'bookby', day: 'bookby', item: 'bookby', from: 'from', carrier: 'luggage', step1: 'one', step2: 'two', demo: 'luggage',
});
// A fact whose mark does not say what the value is keeps its word in front ("Arrives Sun 13 Dec";
// "Seats No reservation", which bare beside "Booked" under the one ticket would read as its denial).
const WORDED = new Set(['sendBy', 'send', 'arrives', 'day', 'via', 'seats', 'transport']);
// The pairs the top block says in its own way: the large time, and the ride as the length.
const TOP_KEYS = new Set(['time', 'ride']);
const PLACE_KEYS = Object.freeze(['venue', 'name', 'item', 'operator', 'address']);
const NO_PLACE = Object.freeze({ key: '', value: '' });

/** The mark of a fact; the plain dot for a key with no mark of its own. */
export const markOf = (key) => KEY_MARK[key] ?? 'fact';

// A title of two lines, broken at the space that leaves the longer of the two shortest, so that no
// word stands alone under a full line ("Matsumoto Castle" over "keep and museum"). The lines as
// they were when no other break fits both in `room` (a word cut by glyphs has none).
function evened(t, lines, room) {
  const words = lines.join(' ').split(' ');
  const longer = (pair) => Math.max(...pair.map((line) => t.width(line)));
  return words.slice(1).map((unused, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])
    .filter((pair) => longer(pair) <= room)
    .reduce((best, pair) => (longer(pair) < longer(best) ? pair : best), lines);
}

/**
 * The title on one or two lines within `room`; two lines are broken where they are most alike. A
 * title too long for two fills the first and ends the second at a whole word, and `cut` is then
 * the whole title (the facts show it), else ''.
 */
export function titleLines(t, words, room) {
  const whole = t.one(words) || WORDS.stop;
  const lines = t.wrap(whole, room);
  if (lines.length === 2) return { lines: evened(t, lines, room), cut: '' };
  if (lines.length < 2) return { lines, cut: '' };
  const rest = lines.slice(1).join(' ');
  return { lines: [lines[0], t.words(rest, room) || t.fit(rest, room)], cut: whole };
}

/** The place of a row: the first of its pairs that names one, { key, value }; both '' without one. */
export function placeLine(t, facts) {
  // ponytail: a luggage arrival is known by the key of its row ("arrive:0"); give stopFacts the
  // kind of the row when a second kind needs a place of its own.
  const wanted = String(facts.key ?? '').startsWith('arrive:') ? ['to'] : PLACE_KEYS;
  for (const key of wanted) {
    const value = t.one(facts.pairs?.find((pair) => pair.key === key)?.value);
    if (value) return { key, value };
  }
  return NO_PLACE;
}

/**
 * The top block of a stop: its title, and the place when it stands whole under a title of one line.
 * @returns {{ title: string[], cut: string, said: { key: string, value: string } }}
 */
export function topOf(t, facts, room) {
  const title = titleLines(t, facts.title, room);
  const place = placeLine(t, facts);
  const said = title.lines.length === 1 && place.value && t.width(place.value) <= room ? place : NO_PLACE;
  return { title: title.lines, cut: title.cut, said };
}

/**
 * The facts under the rule, in order: a title that was cut, whole; how long the row takes; then
 * every pair the top does not already say.
 * @returns {Array<{ key: string, label: string, value: string, mark: string }>}
 */
export function factItems(t, facts, top) {
  const pairs = facts.pairs ?? [];
  const all = [
    ...(top.cut ? [{ key: 'title', label: WORDS.stop, value: top.cut, mark: facts.mark || 'place' }] : []),
    ...(facts.length ? [{ key: 'length', label: pairs.some((pair) => pair.key === 'ride') ? H.ride : H.time, value: facts.length }] : []),
    ...pairs.filter((pair) => !TOP_KEYS.has(pair.key) && pair.key !== top.said.key),
  ];
  return all.map((item) => ({ key: item.key ?? '', label: t.one(item.label), value: t.one(item.value), mark: item.mark ?? markOf(item.key) })).filter((item) => item.value);
}

// What a fact reads beside its mark.
function markedWords(item) {
  if (item.key === 'nights') return nightsWords(item.value) || item.value;
  return item.mark === 'fact' || WORDED.has(item.key) ? [item.label, item.value].filter(Boolean).join(' ') : item.value;
}

/**
 * The lines of the facts in drawn mode. Facts with one mark stand together, where the first of
 * them stands; short ones share a line while it fits `room`, a long one wraps onto lines with no
 * mark and shares with nothing.
 * @returns {Array<{ mark: string, head: boolean, words: string }>} head: the line starts a fact
 */
export function markedLines(t, items, room) {
  const worded = items.map((item) => ({ mark: item.mark, words: markedWords(item) }));
  return [...new Set(worded.map((item) => item.mark))].flatMap((mark) => worded.filter((item) => item.mark === mark).reduce((lines, item) => {
    const last = lines.at(-1);
    const joined = last?.whole ? `${last.words}${GAP}${item.words}` : '';
    if (joined && t.width(joined) <= room) return [...lines.slice(0, -1), { ...last, words: joined }];
    const wrapped = t.wrap(item.words, room);
    return [...lines, ...wrapped.map((words, i) => ({ mark, head: i === 0, words, whole: wrapped.length === 1 }))];
  }, [])).map(({ mark, head, words }) => ({ mark, head, words }));
}

/**
 * Pages of `per` lines. A fact of up to a page is never split (it moves whole to the next page), a
 * longer one flows on, and the first line of every page shows its mark. No lines: one empty page.
 */
export function pagesOf(lines, per = PER_PAGE) {
  const facts = lines.reduce((all, line) => (line.head || !all.length ? [...all, [line]] : [...all.slice(0, -1), [...all.at(-1), line]]), []);
  return facts.reduce((pages, fact) => {
    const moved = fact.length <= per && pages.at(-1).length + fact.length > per ? [...pages, []] : pages;
    return fact.reduce((made, line) => {
      const open = made.at(-1).length === per ? [...made, []] : made;
      const first = open.at(-1).length === 0;
      return [...open.slice(0, -1), [...open.at(-1), first ? { ...line, head: true } : line]];
    }, moved);
  }, [[]]);
}

/**
 * The facts in words alone (dots mode): one pair a line with its label, a value that wraps going
 * on under a blank label. No grouping, and the nights as the number the model gives. `head` marks
 * the first line of a pair, so pagesOf keeps a pair on one page as it does for the marked lines.
 * @returns {Array<{ label: string, words: string, head: boolean }>}
 */
export function wordLines(t, items, room, labelRoom) {
  return items.flatMap((item) => t.wrap(item.value, room).map((words, i) => ({ label: i === 0 ? t.fit(item.label, labelRoom) : '', words, head: i === 0 })));
}
