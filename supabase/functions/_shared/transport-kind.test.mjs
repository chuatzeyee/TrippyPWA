// The one reading of a way's kind and of a ride stop, shared by the app, the glasses and the server.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { optionKind, isRideStop } from './transport-kind.mjs';

describe('transport kind', () => {
  it('is the same text for the app and the server', () => {
    const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
    expect(read('../../../js/lib/transport-kind.js')).toBe(read('./transport-kind.mjs'));
  });

  it('reads walk, public and private from a mode word', () => {
    expect(['walk', 'Bicycle', 'mrt', 'Bus', 'shinkansen', 'taxi', 'grab', '', null].map(optionKind))
      .toEqual(['walk', 'walk', 'public', 'public', 'public', 'private', 'private', 'private', 'private']);
  });

  it('knows a stop that is itself a journey', () => {
    expect(isRideStop({ title: 'Taxi to Harbour Airport T1' })).toBe(true);
    expect(isRideStop({ title: 'Lunch', category: 'Transport' })).toBe(true);
    expect(isRideStop({ title: 'Museum', transport_mode: 'train' })).toBe(true);
    expect(isRideStop({ title: 'Train Street cafe', category: 'food' })).toBe(false);
    expect(isRideStop({ title: 'Museum', transport_mode: 'walk' })).toBe(false);
    expect(isRideStop(null)).toBe(false);
  });
});
