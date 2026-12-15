// The planner held to what the glasses can use (0.10.0): the faults an audit of a filled trip
// found, each as an invented stop and an invented model answer of the same shape.
import { describe, it, expect } from 'vitest';
import { flatStops, needsOf, originOf, buildPrompt, cleanOptions, noneOf, writeOf, isJourney, SCHEMA, MODES, OPTION_CAPS } from './transport-fill.mjs';
import { optionKind } from './transport-kind.mjs';
import { categoriesOf, rideMode } from './route-board.mjs';

const stop = (id, sort_order, title, more = {}) => ({ id, sort_order, title, transport_options: [], getting_there: '', transport_mode: '', transport_duration: '', transport_cost: '', ...more });
const HERE = { venue_address: '1 Mill Lane', latitude: 43.06, longitude: 141.35 };
const DAY = [
  stop('a', 0, 'Taxi to Northfield Airport T1', { category: 'transport' }),
  stop('b', 1, 'KX12 to Brook via Elm Park', { category: 'flight', ...HERE }),
  stop('c', 2, 'Land at Brook T1, red channel', { category: 'transport', ...HERE }),
  stop('d', 3, 'Airport bus back to North Station', { category: 'transport' }),
  stop('e', 4, 'Store a case at the inn, send one to Brook', { category: 'transport', ...HERE }),
  stop('f', 5, 'Grilled lamb dinner', { category: 'food', transport_mode: 'taxi', ...HERE }),
  stop('g', 6, 'Saturday dinner in Brook', { category: 'food' }),
  stop('h', 7, 'Night view', { category: 'sightseeing', ...HERE }),
];
const flat = flatStops([{ day_number: 1, date: '2027-05-01', activities: DAY }]);
const at = (id) => flat.findIndex((entry) => entry.stop.id === id);
const promptFor = (ids) => buildPrompt({ flat, batch: ids.map(at), stays: [], home: 'Lisbon', destination: 'Brook', currency: 'JPY', elders: false });
const lineOf = (prompt, id) => prompt.split('\n').find((line) => line.startsWith(`i=${at(id)} `)) ?? '';
const answer = (id, options, recommended = 'public') => ({ stops: [{ i: at(id), recommended, options }] });
const way = (mode, label, duration = '8 min', cost = '¥210') => ({ mode, label, duration, cost });

describe('a flight', () => {
  it('is never asked for and never written: the way to the airport is the stop before it', () => {
    expect(needsOf(flat).map((i) => flat[i].stop.id)).toEqual(['a', 'c', 'd', 'e', 'f', 'g', 'h']);
    const { prompt, asked } = promptFor(['a', 'b', 'c']);
    expect(asked).toEqual([at('a'), at('b'), at('c')]);   // buildPrompt asks what it is given; needsOf is the gate
    expect(needsOf(flat)).not.toContain(at('b'));
    expect(prompt).not.toContain('departure airport or terminal');
  });

  it('after it the traveller stands where it lands, and after an errand filed under transport at the place of the errand', () => {
    expect(originOf(at('c'), flat, [], '')).toEqual({ kind: 'ride', name: 'where the journey "KX12 to Brook via Elm Park" ends' });
    expect(originOf(at('d'), flat, [], '')).toMatchObject({ kind: 'stop', name: 'Land at Brook T1, red channel', lat: 43.06 });
    expect(originOf(at('f'), flat, [], '')).toMatchObject({ kind: 'stop', name: 'Store a case at the inn, send one to Brook' });
    // A dinner reached by taxi is a place: the stop after it starts there, not "where the journey ends".
    expect(originOf(at('g'), flat, [], '')).toMatchObject({ kind: 'stop', name: 'Grilled lamb dinner', lat: 43.06 });
  });
});

describe('a journey whose title joins two places with a mark', () => {
  const leg = (id, title) => stop(id, 0, title, { category: 'transport', latitude: 43.19, longitude: 140.99 });
  const next = stop('z', 1, 'Check in: Harbour Inn', { category: 'hotel', latitude: 41.77, longitude: 140.72 });
  const TITLES = ['JR Elm Park \u2192 Brook \u2192 Northfield', 'JR Limited Express Northfield \u2192 Brook', 'Shinkansen Brook - Northfield', 'Train: Brook > Northfield', 'Bus Brook -> Northfield', 'Ferry Brook \u2013 Northfield', 'Airport transfer', 'JR Brook to Elm Park'];

  it('is a journey: the stop after it starts where the journey ends, never at the station it left from', () => {
    for (const title of TITLES) {
      const made = flatStops([{ day_number: 1, date: '2027-05-01', activities: [leg('y', title), next] }]);
      expect([title, isJourney(made[0].stop)]).toEqual([title, true]);
      const origin = originOf(1, made, [], '');
      expect([title, origin.kind, origin.lat]).toEqual([title, 'ride', undefined]);
    }
  });

  it('is told so in the prompt, and a walk the model gives for it is dropped', () => {
    const made = flatStops([{ day_number: 1, date: '2027-05-01', activities: [stop('x', 0, 'Breakfast', { ...HERE }), leg('y', TITLES[0])] }]);
    const { prompt } = buildPrompt({ flat: made, batch: [1], stays: [], home: '', destination: 'Brook', currency: 'JPY', elders: false });
    expect(prompt).toContain('THIS STOP IS THE JOURNEY');
    const kept = cleanOptions({ stops: [{ i: 1, recommended: 'public', options: [way('walk', 'Walk to Elm Park Station'), way('train', 'Train JR from Elm Park Station to Northfield Station')] }] }, [1], made).get(1);
    expect(kept.map((option) => option.mode)).toEqual(['train']);
  });

  it('an errand filed under transport stays a place, also when it names a vehicle after an errand word', () => {
    for (const title of ['Check out, leave bags at the inn', 'Pack: one case rides the express tomorrow', 'Customs tax-refund kiosk, then check in', 'Pick up the rental car - north depot', 'Buy train tickets to Brook', 'Train station lockers']) expect([title, isJourney({ title, category: 'transport' })]).toEqual([title, false]);
  });
});

describe('a stop the model answers with no way', () => {
  it('is counted, so a run that rightly fills nothing is not a failure; a stop the answer does not name is not', () => {
    const asked = [at('c'), at('e'), at('h')];
    const data = { stops: [
      { i: at('c'), recommended: 'walk', options: [] },
      { i: at('e'), recommended: 'walk', options: [way('walk', 'Walk to the front desk', '2 min', 'Free')] },
      { i: 99, recommended: 'walk', options: [] },
      { i: at('c'), recommended: 'walk', options: [] },
    ] };
    const cleaned = cleanOptions(data, asked, flat);
    expect([cleaned.size, noneOf(data, asked, cleaned)]).toEqual([0, 2]);
    const some = { stops: [{ i: at('h'), recommended: 'walk', options: [way('walk', 'Walk to the night view', '9 min', 'Free')] }, { i: at('c'), recommended: 'walk', options: [] }] };
    expect(noneOf(some, asked, cleanOptions(some, asked, flat))).toBe(1);
    expect([noneOf(null, asked, new Map()), noneOf({ stops: 'x' }, asked, new Map())]).toEqual([0, 0]);
  });
});

describe('what the model is told', () => {
  it('a journey is one only when its title names a vehicle and where to: an errand under transport is not', () => {
    expect(DAY.map((entry) => [entry.id, isJourney(entry)])).toEqual([['a', true], ['b', true], ['c', false], ['d', true], ['e', false], ['f', false], ['g', false], ['h', false]]);
    const { prompt } = promptFor(['a', 'c', 'd', 'e', 'f']);
    expect(['a', 'c', 'd', 'e', 'f'].map((id) => lineOf(prompt, id).includes('THIS STOP IS THE JOURNEY'))).toEqual([true, false, true, false, false]);
    expect(lineOf(prompt, 'a')).toContain('never a walk');
  });

  it('a stop that stores no place is asked for no walk', () => {
    const { prompt } = promptFor(['g', 'h']);
    expect([lineOf(prompt, 'g').includes('NO PLACE KNOWN'), lineOf(prompt, 'h').includes('NO PLACE KNOWN')]).toEqual([true, false]);
  });

  it('the mode is a vehicle from a fixed list, in the schema and in words', () => {
    expect(SCHEMA.properties.stops.items.properties.options.items.properties.mode.enum).toEqual([...MODES]);
    const { prompt } = promptFor(['h']);
    expect(prompt).toContain(`"mode" is the VEHICLE and one of: ${MODES.join(', ')}.`);
    expect(prompt).toContain('NEVER the name of a line');
    // Every word of the list is one the kind reading and the route function know.
    for (const mode of MODES) {
      expect([mode, mode.length <= OPTION_CAPS.mode, optionKind(mode) === 'private' ? rideMode(mode) : true]).toEqual([mode, true, true]);
      if (optionKind(mode) === 'public') expect([mode, categoriesOf(mode, 'x')]).not.toEqual([mode, categoriesOf('', 'x')]);
    }
  });

  it('the first leg from where the traveller is, one spelling for a station, no walk to a gate or a desk', () => {
    const { prompt } = promptFor(['h']);
    expect(prompt).not.toContain('main leg only');
    expect(prompt).toContain('where the traveller gets on FIRST');
    expect(prompt).toContain('write the same station the same way every time');
    expect(prompt).toContain('NEVER a walk to a gate, a desk');
    expect(prompt).not.toContain('one walk option with duration "1 min"');
  });
});

describe('what is kept of the answer', () => {
  const kept = (id, options, recommended) => cleanOptions(answer(id, options, recommended), [at(id)], flat).get(at(id)) ?? [];

  it('a line name as the mode becomes the vehicle, so the taxi beside it is kept and the recommended one is first', () => {
    const ways = kept('h', [way('taxi', 'Taxi from Grilled lamb dinner to Night view', '6 min', '¥900-1,200'), way('wren', 'Wren Line from Elm Park Station to Pine Court Station', '2 min')], 'public');
    expect(ways).toEqual([way('train', 'Wren Line from Elm Park Station to Pine Court Station', '2 min'), way('taxi', 'Taxi from Grilled lamb dinner to Night view', '6 min', '¥900-1,200')]);
    // The one-way fields take the vehicle too, never the line.
    expect(writeOf(DAY[7], ways).patch.transport_mode).toBe('train');
  });

  it('words of kind and odd modes are read from the label; a ride that names no vehicle is a taxi', () => {
    const ways = kept('h', [way('public', 'Tram 12 from Mill Lane to the quay'), way('private', 'Door to door from the inn'), way('Subway', 'Subway Red Line from A to B')], 'public');
    expect(ways.map((entry) => entry.mode)).toEqual(['tram', 'taxi', 'subway']);
  });

  it('drops a walk to a gate, a desk, a room or a kind of place, and keeps a walk to a named place', () => {
    const walks = ['Walk to departure gate', 'Walk to Harbour Inn front desk', 'Walk to room', 'Walk to restaurant', 'Walk to the hotel lobby', 'Walk to Gate B12', 'Walk to your room'];
    expect(walks.map((label) => kept('h', [way('walk', label, '5 min', 'Free')], 'walk').length)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    // A real place whose name ends in such a word stays: a shop called a Room, a ferry terminal, a city gate.
    const real = ['Walk to North Ferry Terminal', 'Walk to Vinyl Store Room', 'Walk to Night view', 'Walk 450 m', 'Walk to Old Town Gate', 'Walk to Sushi Hana counter', 'Walk to The Lobby Bar'];
    expect(real.map((label) => kept('h', [way('walk', label, '5 min', 'Free')], 'walk').length)).toEqual([1, 1, 1, 1, 1, 1, 1]);
  });

  it('drops every walk on a journey and on a stop that stores no place, and keeps the other ways', () => {
    const options = [way('walk', 'Walk to Brook', '10 min', 'Free'), way('taxi', 'Taxi from the inn to Brook')];
    expect(kept('a', options, 'walk').map((entry) => entry.mode)).toEqual(['taxi']);
    expect(kept('g', options, 'walk').map((entry) => entry.mode)).toEqual(['taxi']);
    expect(kept('h', options, 'walk').map((entry) => entry.mode)).toEqual(['walk', 'taxi']);
    // A stop whose only way was such a walk gets nothing written.
    expect(cleanOptions(answer('g', [options[0]], 'walk'), [at('g')], flat).size).toBe(0);
  });
});
