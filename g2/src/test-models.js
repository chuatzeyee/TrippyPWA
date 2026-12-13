// Models of the invented winter trip at the moments the screen tests look at, and every look a
// screen can be asked for. A test helper only.
import { buildHud, stopFacts } from '../../js/lib/hud-model.js';
import { winterFeed, tokyo, TOKYO } from './test-winter.js';
import { ICON, SEP } from './words.js';

export const LOOKS = Object.freeze([
  { rail: 'drawn', dim: true }, { rail: 'drawn', dim: false }, { rail: 'dots', dim: true }, { rail: 'dots', dim: false },
]);
export const DRAWN = LOOKS[0];
export const DOTS = LOOKS[2];
export const VIEW = Object.freeze({ syncing: false, synced: '10:02' });

/** The winter trip at a Tokyo wall clock; `more` may carry date, showEnded, syncFailed or a trip override. */
export function winterAt(date, time, { trip = {}, ...more } = {}) {
  return buildHud({ feed: winterFeed(trip), now: tokyo(date, time), deviceZone: TOKYO, syncedAt: tokyo(date, '10:02'), ...more });
}

/** Day 2 at 10:05: one row passed out of order, the 10:40 train next. */
export const midMorning = () => winterAt('2027-02-09', '10:05');
/** Day 4 at 13:40: thirteen rows, more than the screen holds. */
export const longDay = () => winterAt('2027-02-11', '13:40');
/** Day 4 looked at from day 2. */
export const otherDay = () => winterAt('2027-02-09', '10:05', { date: '2027-02-11' });
/** A month before the trip. */
export const beforeTrip = () => winterAt('2027-01-08', '10:05');

export const factsOf = (model, key) => stopFacts(model, key);
export const box = (spec, name) => spec.containers.find((entry) => entry.name === name);
export const lines = (spec, name) => box(spec, name)?.content.split('\n') ?? [];
export const picture = (spec, name) => spec.images.find((entry) => entry.name === name);
/** The parts of the header of a page, column by column. */
export const headParts = (spec) => box(spec, 'head').content.split(/ {2,}/);
/** The parts of the footer of a page. */
export const footParts = (spec) => box(spec, 'foot').content.split(SEP);
/** The rows of a list page, the cells of a row two spaces apart, the focused one included. */
export function rowsOf(spec) {
  const first = lines(spec, 'focus').map((line, i) => (line.startsWith(ICON.focus) ? line.slice(ICON.focus.length + 1) : lines(spec, 'col0')[i]));
  return first.map((cell, i) => [cell, lines(spec, 'col1')[i], lines(spec, 'col2')[i]].map((entry) => (entry ?? '').trim()).filter(Boolean).join('  ')).filter(Boolean);
}
