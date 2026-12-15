// The one reading of a way's kind and of a ride stop, shared by the app, the glasses and the server.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { optionKind, modeWord, isRideStop, isJourneyStop, isFlightStop } from './transport-kind.mjs';

describe('transport kind', () => {
  it('is the same text for the app and the server', () => {
    const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
    expect(read('../../../js/lib/transport-kind.js')).toBe(read('./transport-kind.mjs'));
  });

  it('reads walk, public and private from a mode word', () => {
    expect(['walk', 'Bicycle', 'mrt', 'Bus', 'shinkansen', 'taxi', 'grab', '', null].map(optionKind))
      .toEqual(['walk', 'walk', 'public', 'public', 'public', 'private', 'private', 'private', 'private']);
  });

  it('reads a mode that is no known word from the label: the name of a line is public, never a private ride', () => {
    // The shapes a planner wrote: the line as the mode, the vehicle only in the label, or nowhere.
    const ways = [
      ['wren', 'Wren Line from Elm Park Station to Pine Court Station', 'public', 'train'],
      ['sandring line', 'Sandring Line from Mill Lane to Harbour St', 'public', 'train'],
      ['wren', 'Subway Wren Line from Elm Park to Pine Court', 'public', 'subway'],
      ['kx', 'KX Limited from Elm Park Station to Brook', 'public', 'train'],
      ['96', 'Bus 96 from Mill Lane to Harbour St', 'public', 'bus'],
      ['mk', 'MK Taxi from Elm Park Station to The Pine Court', 'private', 'taxi'],
      ['wren', 'Walk to the platform, then Wren Line from Elm Park Station to Brook', 'public', 'train'],
      ['stroll', 'Walk to the old quay', 'walk', 'walk'],
      ['wren', 'Wren from the quay', 'private', ''],
      ['', '', 'private', ''],
    ];
    expect(ways.map(([mode, label]) => [optionKind(mode, label), modeWord(mode, label)])).toEqual(ways.map(([, , kind, word]) => [kind, word]));
  });

  it('a known mode word decides alone, whatever the label says', () => {
    expect(optionKind('taxi', 'Taxi from Elm Park Station to the inn')).toBe('private');
    expect(optionKind('bus', 'Airport limousine from Terminal 1')).toBe('public');
    expect(optionKind('walk', 'Walk to Elm Park Station')).toBe('walk');
    expect([modeWord('Subway', 'x'), modeWord('MRT', ''), modeWord('grab', ''), modeWord('cable car', '')]).toEqual(['subway', 'mrt', 'grab', 'cable car']);
  });

  it('never gives a word of kind as the vehicle: public, private and transit are read from the label', () => {
    expect(modeWord('public', 'Tram 12 from Mill Lane to the quay')).toBe('tram');
    expect(modeWord('public', 'Line 2 from Mill Lane to the quay')).toBe('train');
    expect(modeWord('transit', 'Across town')).toBe('transit');
    expect(modeWord('private', 'Uber from the inn to the quay')).toBe('uber');
    expect(modeWord('private', 'Door to door')).toBe('');
  });

  it('knows a stop that is itself a journey: by its category or its title, never by how it is reached', () => {
    expect(isRideStop({ title: 'Taxi to Harbour Airport T1' })).toBe(true);
    expect(isRideStop({ title: 'Lunch', category: 'Transport' })).toBe(true);
    expect(isRideStop({ title: 'Flight KX12 to Northfield', category: 'flight' })).toBe(true);
    // A place reached by a ride is a place: the traveller stands there afterwards.
    for (const transport_mode of ['train', 'taxi', 'tram', 'metro', 'bus', 'wren']) expect(isRideStop({ title: 'Museum', category: 'culture', transport_mode })).toBe(false);
    expect(isRideStop({ title: 'Train Street cafe', category: 'food' })).toBe(false);
    expect(isRideStop(null)).toBe(false);
  });

  it('a journey is a flight, or a ride stop whose title names a vehicle and where to or from; an errand filed under transport is a place', () => {
    const journey = (title, category = 'transport') => isJourneyStop({ title, category });
    expect(['Taxi to Harbour Airport T1', 'Airport bus back to North Station', 'JR Brook \u2192 Northfield', 'Train: Brook > Northfield', 'Shinkansen Brook - Northfield', 'Airport transfer'].map((title) => journey(title))).toEqual([true, true, true, true, true, true]);
    expect([journey('KX12 home', 'flight'), isJourneyStop({ title: 'Taxi to the quay' })]).toEqual([true, true]);
    expect(['Store a case at the desk, send one to Brook', 'Land at Brook T1, red channel', 'Check out, leave bags at the inn', 'Lunch', 'Pick up the rental car to drive north'].map((title) => journey(title))).toEqual([false, false, false, false, false]);
    expect([journey('Museum by train to Brook', 'culture'), isJourneyStop(null)]).toEqual([false, false]);
  });

  it('knows a flight', () => {
    expect([isFlightStop({ category: 'Flight' }), isFlightStop({ category: 'transport' }), isFlightStop(null)]).toEqual([true, false, false]);
  });
});
