// A line of labelled facts fitted to a width by whole facts. Pure.
// A line of facts is facts three spaces apart ("Leaves 10:09   1 h 5 min   9 stops"). Cut like any
// text it may end in half a fact (a "9" where "9 stops" stood), a bare number that reads as something else. Here the
// last facts give way whole, and only a first fact too wide by itself (a long name) is cut, at a
// whole word.
import { GAP, spaced } from './layout.js';

/**
 * @param {{ width: (text: string) => number, one: (text: string) => string, words: (text: string, px: number) => string }} t  a fitter (text-fit.js)
 * @param {string} line  facts, `gap` between two
 * @param {number} px    the room
 * @returns {string} the facts from the first on that fit together; '' for no facts
 */
export function fitFacts(t, line, px, gap = GAP) {
  const facts = spaced(t, line, gap).split(gap).filter(Boolean);
  if (!facts.length) return '';
  const count = facts.findIndex((unused, i) => t.width(facts.slice(0, i + 1).join(gap)) > px);
  if (count < 0) return facts.join(gap);
  return count === 0 ? t.words(facts[0], px) : facts.slice(0, count).join(gap);
}

/**
 * The first of some forms of one line that fits whole (the long form of a time, then the short
 * one); when none does, the last form by whole facts.
 * @param {string[]} forms  the same facts, from the longest form to the shortest
 */
export function fitForms(t, forms, px, gap = GAP) {
  const whole = forms.map((form) => spaced(t, form, gap)).find((form) => form && t.width(form) <= px);
  return whole ?? fitFacts(t, forms.at(-1) ?? '', px, gap);
}
