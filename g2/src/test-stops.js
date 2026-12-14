// The states of the Stop page the screen tests look at, over the invented winter trip, and what
// they read from a page. A test helper only.
import { fakeMeasure } from './test-kit.js';
import { detailScreen } from './views.js';
import { winterTrip } from './test-winter.js';
import { ICON } from './words.js';
import { winterAt, midMorning, longDay, otherDay, factsOf, DRAWN, VIEW, picture } from './test-models.js';

export const detail = (model, key, look = DRAWN, page = 0) => detailScreen(model, { ...VIEW, facts: factsOf(model, key), page }, fakeMeasure, look);
// Five facts with a mark each, one line a fact: more than one page holds.
export const FIVE = [['tips', 'Tips'], ['notes', 'Notes'], ['gettingThere', 'Getting there'], ['fare', 'Fare'], ['carrier', 'Carrier']].map(([key, label], i) => ({ key, label, value: `Value ${i + 1}` }));
export const FACE = { ...DRAWN, face: true };
export const RULE = ICON.rule.repeat(28);
export const heroText = (spec) => picture(spec, 'hero').ops.find((op) => op.op === 'text');
export const heroMark = (spec) => picture(spec, 'hero').ops.filter((op) => op.op !== 'text');
// Every state of the scope, by name: [model, row key, view, look].
export const noon = () => winterAt('2027-02-09', '12:10');
export const withRefs = () => winterAt('2027-02-09', '10:05', { feed: { linked: true, refs: true, trip: winterTrip() } });
export const day5 = () => winterAt('2027-02-09', '10:05', { date: '2027-02-12' });
export const STATES = {
  'timed, counting down': [midMorning(), 'train:b2'],
  passed: [midMorning(), 'stop:b1'],
  'another day': [otherDay(), 'stop:d10'],
  'no time, check in': [midMorning(), 'checkin:1'],
  'no time, passed check out': [noon(), 'checkout:0'],
  'luggage arrives': [winterAt('2027-02-10', '09:00'), 'arrive:0'],
  'luggage to send': [midMorning(), 'send:0'],
  'booked, with its reference': [withRefs(), 'stop:b3'],
  'a ride with its reference': [withRefs(), 'train:b2'],
  'title of two lines': [longDay(), 'stop:d3'],
  'facts page 2': [midMorning(), 'stop:b4', { page: 1 }],
  'Directions on': [midMorning(), 'stop:b4', { routable: true }],
  'the only stop of a day': [day5(), 'stop:e1'],
  'no facts': [longDay(), 'stop:d11'],
};
export const state = (name, look = DRAWN, measure = fakeMeasure) => { const [model, key, view = {}] = STATES[name]; return detailScreen(model, { ...VIEW, facts: factsOf(model, key), ...view }, measure, look); };
