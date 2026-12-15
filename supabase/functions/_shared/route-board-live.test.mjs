// The match of a boarding point by name against what the map really holds. Every pair below is
// a real answer of the deployed function on 15 December 2026: the name a plan asked for, and the
// name and place the map gave for it (public stations and stops only). The function returns the
// place it matched and not the raw answer of the service, so the features here are built from
// those recorded names and places; the other fields of a feature are as the service documents them.
// FOUND: found then, and must stay found. MISSED: answered "unfound" then for a name the map does
// hold under another spelling (seen in a second ask with the map's own spelling), and must be
// found now. A place of another name must still never be taken.
import { describe, it, expect } from 'vitest';
import { matchStop, readPlaces, nameTokens, categoriesOf, BOARD_LIMITS } from './route-board.mjs';

const FOUND = [
  ['Sapporo Station', 'Sapporo', 43.06864, 141.35092], ['Odori Station', 'Odori', 43.06072, 141.35532], ['Otaru Station', 'Otaru', 43.19758, 140.99337],
  ['Yoichi Station', 'Yoichi', 43.1869, 140.79479], ['New Chitose Airport Station', 'New Chitose Airport', 42.78781, 141.68087], ['Jujigai', 'Jujigai', 41.76432, 140.7193],
  ['Yunokawa-Onsen', 'Yunokawa-Onsen', 41.78002, 140.78516], ['Shin-Sapporo Station', 'Shin Sapporo', 43.03886, 141.47398], ['Goryōkaku Station', 'Goryōkaku', 41.80343, 140.73364],
  ['Nakajima-Koen Station', 'Nakajima-Koen', 43.04833, 141.35512], ['Ropeway-Iriguchi', 'Ropeway-Iriguchi', 43.03343, 141.33735], ['Otaru Ekimae', 'Otaru ekimae', 43.19738, 140.99498],
  ['Maruyama-Koen Station', 'Maruyama koen', 43.05576, 141.31945], ['Flinders Street Station', 'Flinders Street', -37.81842, 144.96648], ['Bourke Street Mall', 'Stop 3: Bourke Street Mall', -37.81355, 144.96282],
  ['Raffles Place MRT Station', 'Raffles Place', 1.28354, 103.85146], ['Shinjuku Station', 'Shinjuku', 35.69026, 139.70051], ["King's Cross St. Pancras", "King's Cross St Pancras", 51.53061, -0.12395],
];
// [asked as the plan words it, the map's name, lat, lng, why it was missed]
const MISSED = [
  ['Goryokaku Station', 'Goryōkaku', 41.80343, 140.73364, 'the map writes the long vowel with a macron'],
  ['Nakajimakoen Station', 'Nakajima-Koen', 43.04833, 141.35512, 'one word in the plan, two on the map'],
  ['Ropeway-Iriguichi', 'Ropeway-Iriguchi', 43.03343, 141.33735, 'one letter too many in the plan'],
  ['Otaru Station', 'Otaru ekimae', 43.19738, 140.99498, 'a bus from the station leaves from the stop in front of it'],
  ['Odori Station Exit 5', 'Odori', 43.06072, 141.35532, 'an exit is no part of the name'],
  ['Sapporo Station (Namboku Line)', 'Sapporo', 43.06864, 141.35092, 'a line in brackets is no part of the name'],
  ['Maruyama Kouen Station', 'Maruyama koen', 43.05576, 141.31945, 'another spelling of the long vowel'],
];
const at = (name, lat, lng, distance = 300) => ({ name, lat, lng, distance });

describe('names the map really holds', () => {
  it('every start found live on 15 December 2026 is still found, at the place the map gave', () => {
    for (const [asked, name, lat, lng] of FOUND) expect([asked, matchStop(asked, [at(name, lat, lng)], BOARD_LIMITS.findRadiusM)]).toEqual([asked, { name, lat, lng }]);
  });

  it('a name missed live over its spelling alone is found', () => {
    for (const [asked, name, lat, lng, why] of MISSED) expect([asked, why, matchStop(asked, [at(name, lat, lng)], BOARD_LIMITS.findRadiusM)]).toEqual([asked, why, { name, lat, lng }]);
  });

  it('a name in the local script with its station sign matches the local name of the place', () => {
    // Assumed, not recorded: that the map holds the local name beside the romanised one (it is
    // the name= filter of the service that works on it). The ask "大通駅" read unfound live.
    const feature = { properties: { name: 'Odori', lat: 43.06072, lon: 141.35532, name_international: { ja: '大通' } } };
    expect(readPlaces(200, { features: [feature] }, '大通駅', { lat: 43.0621, lng: 141.3544 }, 3000)).toMatchObject({ ok: true, to: { lat: 43.06072, lng: 141.35532 } });
  });

  it('the exact name wins over a looser one, however near the looser one lies', () => {
    const places = [at('Nakajimakoen', 1, 1, 50), at('Nakajima-Koen', 2, 2, 900), at('Nakajima-Koen-dori', 3, 3, 20)];
    expect(matchStop('Nakajima-Koen Station', places, 3000)).toEqual({ name: 'Nakajima-Koen', lat: 2, lng: 2 });
    expect(matchStop('Nakajimakoen Station', places, 3000)).toEqual({ name: 'Nakajimakoen', lat: 1, lng: 1 });
  });

  it('a place of another name is still never taken', () => {
    const never = [
      ['Shinjuku', 'Shinjuku-sanchome'], ['Sapporo Station', 'Shin Sapporo'], ['Odori Station', 'Nishi-Odori'], ['Kita 12 jo', 'Kita 13 jo'], ['Otaru Station', 'Minami-Otaru'],
      ['Hakodate Station', 'Hakodate Arena mae'], ['Harbour St', 'Harbour Street North'], ['Elm Park', 'Elm Bark'], ['Exit 5', 'Odori'], ['Mill Lane Exit 2', 'Hill Lane'],
    ];
    for (const [asked, name] of never) expect([asked, name, matchStop(asked, [at(name, 1, 1)], 3000)]).toEqual([asked, name, null]);
  });

  it('reads a name down to the words that tell', () => {
    expect(nameTokens('Hakodate-Eki-Mae')).toEqual(['hakodate']);
    expect(nameTokens('Hakodate Ekimae')).toEqual(nameTokens('Hakodate Station'));
    expect(nameTokens('Ōnuma-Kōen')).toEqual(['onuma', 'koen']);
    expect(nameTokens('Bay Street Platform 2')).toEqual(['bay', 'street']);
    expect(nameTokens('Golden Gate')).toEqual(['golden', 'gate']);
    expect(nameTokens('(North)')).toEqual(['north']);
    // The marks of kana are part of the letter, not a mark of romanisation.
    expect(nameTokens('すすきの駅')).toEqual(['すすきの']);
    expect(nameTokens('ガーデン')).toEqual(['ガーデン']);
  });

  it('the stations found live were asked for among rail alone', () => {
    for (const mode of ['train', 'subway', 'metro', 'mrt', 'underground']) expect(categoriesOf(mode, 'Odori Station')).toBe('public_transport.subway,public_transport.train,public_transport.light_rail');
  });
});
