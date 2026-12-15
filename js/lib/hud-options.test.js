// The planned ways to a stop as the glasses read them. Invented stops only.
import { describe, it, expect } from 'vitest';
import { stopOptions } from './hud-options.js';

const OPTIONS = [
  { mode: 'walk', label: 'Walk 450 m', duration: '6 min', cost: 'Free' },
  { mode: 'bus', label: 'Bus 96 from Mill Lane to Harbour St', duration: '12 min', cost: '$3' },
  { mode: 'mrt', label: 'Walk to Mill Lane, then MRT Blue Line from Mill Lane Station to Harbour', duration: '9 min', cost: '$2' },
];

describe('stopOptions', () => {
  it('reads each option into facts, the recommended one first, the boarding point from the first ride', () => {
    const made = stopOptions({ transport_mode: 'bus', transport_duration: '12 min', transport_options: OPTIONS });
    expect(made.map((option) => option.word)).toEqual(['Bus', 'Walk', 'MRT']);
    expect(made[0]).toEqual({ kind: 'public', word: 'Bus', mode: 'bus', line: '96', from: 'Mill Lane', to: 'Harbour St', duration: '12 min', cost: '$3', board: 'Mill Lane', pickup: '' });
    expect(made[1]).toMatchObject({ kind: 'walk', line: '450 m', board: '' });
    expect(made[2]).toMatchObject({ kind: 'public', line: 'Blue Line', board: 'Mill Lane Station' });
  });

  it('names no boarding point where the plan names none, and never for a private ride', () => {
    const made = stopOptions({ transport_options: [{ mode: 'transit', label: 'Public transit (~1.2 km)', duration: '~5 min', cost: 'Check local fares' }, { mode: 'taxi', label: 'Taxi from Mill Lane to Harbour St' }] });
    expect(made.map((option) => [option.kind, option.board])).toEqual([['public', ''], ['private', '']]);
  });

  it('makes one option of an imported stop that names where to board, none of one that does not, and keeps three at most', () => {
    expect(stopOptions({ transport_mode: 'tram', getting_there: 'Tram 4 from Old Market to Quay', transport_cost: '$2' })).toMatchObject([{ word: 'Tram', line: '4', board: 'Old Market', cost: '$2' }]);
    expect(stopOptions({ transport_mode: 'tram', getting_there: 'Tram to the quay' })).toEqual([]);
    expect(stopOptions({ title: 'x' })).toEqual([]);
    expect(stopOptions({ transport_options: 'bus' })).toEqual([]);
    expect(stopOptions({ transport_options: [...OPTIONS, ...OPTIONS, null, 7] })).toHaveLength(3);
  });

  it('reads a way whose mode is the name of a line as public: Train, the line beside it, a boarding point, no pick-up', () => {
    const made = stopOptions({ transport_mode: 'wren', transport_duration: '2 min', transport_options: [
      { mode: 'taxi', label: 'Taxi from The Pine Court to Cedar Shrine', duration: '8 min', cost: '¥1,200-1,500' },
      { mode: 'wren', label: 'Wren Line from Elm Park Station to Pine Court Station', duration: '2 min', cost: '¥210' },
    ] });
    // The way of the stop's own mode is still the first, though that mode is no vehicle.
    expect(made[0]).toEqual({ kind: 'public', word: 'Train', mode: 'train', line: 'Wren Line', from: 'Elm Park Station', to: 'Pine Court Station', duration: '2 min', cost: '¥210', board: 'Elm Park Station', pickup: '' });
    expect(made[1]).toMatchObject({ kind: 'private', word: 'Taxi', mode: 'taxi', board: '', pickup: 'The Pine Court' });
  });

  it('never shows a word of kind as the vehicle', () => {
    const made = stopOptions({ transport_options: [{ mode: 'public', label: 'Tram 12 from Mill Lane to the quay' }, { mode: 'private', label: 'Door to door' }, { mode: 'Private', label: 'Uber from the inn to the quay' }] });
    expect(made.map((option) => [option.kind, option.word, option.mode])).toEqual([['public', 'Tram', 'tram'], ['private', 'Ride', ''], ['private', 'Uber', 'uber']]);
  });

  it('a flight has no walk: one stored on it is left out, any other way stays', () => {
    const gate = { mode: 'walk', label: 'Walk to departure gate', duration: '5 min', cost: 'Free' };
    expect(stopOptions({ category: 'flight', title: 'KX12 to Northfield', transport_mode: 'walk', transport_options: [gate] })).toEqual([]);
    expect(stopOptions({ category: 'Flight', transport_options: [gate, { mode: 'taxi', label: 'Taxi from the inn to Northfield Airport' }] }).map((option) => option.word)).toEqual(['Taxi']);
    // The same walk on a stop that is no flight is a way like any other.
    expect(stopOptions({ category: 'food', transport_options: [gate] })).toHaveLength(1);
  });
});
