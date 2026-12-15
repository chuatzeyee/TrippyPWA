// The pages of the ways to a stop against the limits of the display, with the words a real plan
// stores: long costs, a line beside the mode, a start that was found, not found or refused.
import { describe, it, expect } from 'vitest';
import { fakeMeasure, shapedMeasure } from './test-kit.js';
import { specProblems } from './spec-check.js';
import { optionsScreen, optionScreen, startScreen } from './views.js';
import { WORDS } from './words.js';
import { seasonAt, factsOf, LOOKS, DRAWN, VIEW, box, lines, footParts } from './test-models.js';
import { stopOptions } from '../../js/lib/hud-options.js';

const hud = seasonAt('2027-02-09', '13:20');
const WAYS = stopOptions({ transport_mode: 'taxi', transport_options: [
  { mode: 'taxi', label: 'Taxi from Elm Park Station to Mount Teal', duration: '45 min', cost: '¥13,000-16,000' },
  { mode: 'wren', label: 'Wren Line from Elm Park Station to Pine Court Station', duration: '2 min', cost: '¥210' },
  { mode: 'walk', label: 'Walk to the front desk', duration: '1 min', cost: 'Free' },
] });
const facts = { ...factsOf(hud, 'stop:b4'), options: WAYS };
const start = (more) => ({ name: 'Elm Park Station', state: 'found', to: null, away: { metres: 1600, distance: '1.6 km', words: '1.6 km N' }, ways: ['walk', 'transit', 'drive'], why: null, retry: false, busy: null, sends: false, ...more });

describe('the list of ways', () => {
  it('never cuts a cost in the middle of a number: whole, or its first figure with a plus', () => {
    for (const measure of [fakeMeasure, shapedMeasure]) {
      const spec = optionsScreen(hud, { ...VIEW, facts, focus: 0 }, measure, DRAWN);
      const costs = spec.containers.flatMap((entry) => entry.content.split('\n')).filter((line) => line.includes('¥'));
      for (const cost of costs) expect(['¥13,000-16,000', '¥13,000+', '¥210']).toContain(cost.trim());
      expect(costs.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('holds the limits of the display in every look and both fonts, for the list, a ride and a walk as facts', () => {
    for (const look of LOOKS) for (const measure of [fakeMeasure, shapedMeasure]) {
      expect(specProblems(optionsScreen(hud, { ...VIEW, facts, focus: 1, startOpts: [1] }, measure, look), measure)).toEqual([]);
      for (const opt of [0, 2]) expect(specProblems(optionScreen(hud, { ...VIEW, facts, opt, why: { route: '', how: '' } }, measure, look), measure)).toEqual([]);
    }
  });

  it('a ride as facts says Pick up and no Route or Switch row', () => {
    const spec = optionScreen(hud, { ...VIEW, facts, opt: 0, why: { route: '', how: '' } }, fakeMeasure, DRAWN);
    expect(lines(spec, 'labels').map((line) => line.trim()).filter(Boolean)).toEqual([WORDS.pickUp, 'To']);
  });
});

describe('the Start page', () => {
  const page = (more, look = DRAWN, measure = fakeMeasure) => startScreen(hud, { ...VIEW, facts, opt: 1, start: start(more) }, measure, look);

  it('holds the limits of the display in every state, look and font', () => {
    const states = [{}, { ways: ['transit'] }, { state: 'asking', ways: [] }, { state: 'idle', ways: [], retry: true, sends: true }, { state: 'unfound', ways: [] }, { state: 'unfound', ways: [], retry: true, sends: true },
      { state: 'busy', ways: [], retry: true, busy: { limit: '30 an hour', again: '14:32' } }, { state: 'failed', ways: [], retry: true }, { state: 'off', ways: [], why: { route: 'Location off', how: 'Phone, this app, Location' } }];
    for (const more of states) for (const look of LOOKS) for (const measure of [fakeMeasure, shapedMeasure]) expect([more.state ?? 'found', look.rail, specProblems(page(more, look, measure), measure)]).toEqual([more.state ?? 'found', look.rail, []]);
  });

  it('says Sends position only where the tap sends one: not on a start reached by Transit alone', () => {
    expect(footParts(page({}))).toContain(WORDS.sendsPosition);
    expect(footParts(page({ ways: ['transit'], away: { metres: 1851000, distance: '1851 km', words: '1851 km NE' } }))).not.toContain(WORDS.sendsPosition);
    expect(footParts(page({ state: 'unfound', ways: [] }))).toEqual([WORDS.back]);
    // Not found round the wearer: the tap looks again from where the wearer now is, and says what it sends.
    expect(footParts(page({ state: 'unfound', ways: [], retry: true, sends: true }))).toEqual([WORDS.tapRetry, WORDS.back, WORDS.sendsPosition]);
  });

  it('Busy and Failed say what happened under the word, over where the way leads', () => {
    const busy = page({ state: 'busy', ways: [], retry: true, busy: { limit: '30 an hour', again: '14:32' } });
    expect([lines(busy, 'labels').map((line) => line.trim()).filter(Boolean), lines(busy, 'values').map((line) => line.trim()).filter(Boolean)]).toEqual([['Limit', 'Again', 'To'], ['30 an hour', '14:32', 'Pine Court Station']]);
    const failed = page({ state: 'failed', ways: [], retry: true });
    expect(lines(failed, 'values').map((line) => line.trim()).filter(Boolean)).toEqual(['No answer', 'Pine Court Station']);
    expect(box(failed, 'foot').content).toContain(WORDS.tapRetry);
  });
});
