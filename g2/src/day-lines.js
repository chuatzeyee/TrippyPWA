// The lines of a day page: what the plain day view (screen-day.js) and its select mode
// (screen-select.js) both show for a row, so a row reads the same in both. Pure.
import { WORDS, MARKS } from './words.js';
import { GAP } from './layout.js';

export const TOP = 30;
export const TIMES = Object.freeze({ x: 4, w: 56 });
export const NAMES = Object.freeze({ drawn: { x: 116, w: 456 }, dots: { x: 66, w: 506 } });
// The least room worth starting a fact in.
const FACT_MIN = 48;

// The words of a row: the title and the facts that fit. The next row keeps the facts left over for
// its second line; any other row shows the start of its first fact when not even that fits whole.
function rowWords(t, row, room, isNext) {
  const facts = row.facts.map(t.one).filter(Boolean);
  let line = t.words(t.one(row.title) || WORDS.stop, room);
  let used = 0;
  while (used < facts.length && t.width(`${line}${GAP}${facts[used]}`) <= room) {
    line = `${line}${GAP}${facts[used]}`;
    used += 1;
  }
  if (!isNext && used === 0 && facts.length && room - t.width(`${line}${GAP}`) >= FACT_MIN) line = t.fit(`${line}${GAP}${facts[0]}`, room);
  return { line, rest: facts.slice(used) };
}

/**
 * The text lines of some rows of a model: one a row, two for the next row (its countdown, how far
 * off it lies and the facts left over stand on the second).
 * @param {number[]} rowIndexes  rows of model.rows, in the order they are shown
 * @param {'passed'|'later'} state  what a row that is not the next one is
 * @returns {Array<{ key: string, time: string, words: string, state: string, mark: string, node: boolean }>}
 *   node: the line carries the mark of its row (the first line of a row)
 */
export function linesOf(t, model, rowIndexes, room, state) {
  return rowIndexes.flatMap((rowIndex) => {
    const row = model.rows[rowIndex];
    const isNext = rowIndex === model.nextIndex;
    const { line, rest } = rowWords(t, row, room, isNext);
    const first = { key: row.key, time: t.one(row.time), words: line, state: isNext ? 'next' : state, mark: row.mark, node: true };
    if (!isNext) return [first];
    const second = t.fit([t.one(model.countdown), t.one(row.where), ...rest].filter(Boolean).join(GAP), room);
    return [first, { key: row.key, time: '', words: second, state: 'next', mark: row.mark, node: false }];
  });
}

/** The rows of a page as it shows them: on today the ones that have passed, then the open ones. */
export function groupsOf(model, rowIndexes) {
  if (!model.day?.isToday) return { passed: [], open: rowIndexes };
  return { passed: rowIndexes.filter((rowIndex) => model.rows[rowIndex].passed), open: rowIndexes.filter((rowIndex) => !model.rows[rowIndex].passed) };
}

/**
 * A line as dots mode writes it: the mark of its row first; the second line of the next row is
 * moved in by spaces as wide as the mark (the font is proportional, so they are counted by pixels).
 */
export function markedLine(t, line) {
  const indent = ' '.repeat(Math.max(1, Math.round(t.width(`${MARKS.later} `) / t.width(' '))));
  return line.node ? `${MARKS[line.state]} ${line.words}` : `${indent}${line.words}`;
}

/** The room of a line of names, in pixels: in dots mode less the mark before it. */
export const namesRoom = (t, drawn, slack) => (drawn ? NAMES.drawn.w : NAMES.dots.w) - slack - (drawn ? 0 : Math.ceil(t.width(`${MARKS.later} `)));
