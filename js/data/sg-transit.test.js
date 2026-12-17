import { describe, it, expect } from 'vitest';
import { SG_LINES, sgLinesBetween, sgTiles, isSingaporeTrip } from './sg-transit.js';

const codes = (leg) => sgTiles(leg).map((tile) => tile.text);

describe('Singapore line and bus tiles', () => {
  it('works out the lines between two stations', () => {
    expect(sgLinesBetween('Telok Ayer', 'Botanic Gardens')).toEqual(['DT']);
    expect(sgLinesBetween('Lavender', 'City Hall')).toEqual(['EW']);
    expect(sgLinesBetween('Bugis', 'Clarke Quay')).toEqual(['DT', 'NE']);
    expect(sgLinesBetween('Little India', 'Dhoby Ghaut')).toEqual(['NE']);
    expect(sgLinesBetween('Raffles Place', 'Bayfront')).toEqual(['NS', 'CC']);
    expect(sgLinesBetween('Changi Airport', 'City Hall')).toEqual(['EW']);
    expect(sgLinesBetween('Botanic Gardens MRT Station', 'dhoby ghaut mrt')).toEqual(['DT', 'NE']);
    expect(sgLinesBetween('Joo Chiat Rd', 'Bugis')).toEqual([]);
    expect(sgLinesBetween('Bugis', 'Bugis')).toEqual([]);
  });
  it('gives a rail leg its line tiles and a bus leg its numbers', () => {
    expect(codes({ service: 'MRT', from: 'Dhoby Ghaut', to: 'City Hall' })).toEqual(['NS']);
    expect(codes({ service: 'the MRT', from: 'City Hall', to: 'Clarke Quay' })).toEqual(['NS', 'NE']);
    expect(sgTiles({ service: 'MRT Circle Line', from: 'Dakota', to: 'Promenade' })).toEqual([{ text: 'CC', bg: '#FA9E0D', ink: '#1F1400', title: 'Circle Line' }]);
    expect(codes({ service: 'North-East Line', from: null, to: 'Sengkang' })).toEqual(['NE']);
    expect(codes({ service: 'MRT TEL', from: null, to: 'Maxwell' })).toEqual(['TE']);
    expect(codes({ service: 'Bus 195, 196, 198', from: 'Dempsey Hill', to: 'Orchard Road' })).toEqual(['195', '196', '198']);
    expect(codes({ service: 'Bus 7, 77, 106, 123 or 174', from: 'a', to: 'b' })).toEqual(['7', '77', '106', '123', '174']);
    expect(sgTiles({ service: 'Bus 14e', from: 'a', to: 'b' })[0]).toMatchObject({ text: '14E', bg: '#C4DE4B', title: 'Bus 14E' });
  });
  it('leaves the plain pill for anything it does not know', () => {
    for (const leg of [{ service: 'Walk', to: 'Bugis' }, { service: 'Grab', to: 'Bugis' }, { service: 'Bus', from: 'a', to: 'b' }, { service: 'MRT', from: 'Somewhere', to: 'Bugis' }, { service: 'Ferry', from: 'Bugis', to: 'Dakota' }, {}, null]) expect(sgTiles(leg)).toEqual([]);
  });
  it('keeps the pill when a leg says more than its mode, so no word is lost', () => {
    for (const service of ['Bus 36 towards Orchard (about 25 min, 12 stops)', 'Shuttle bus every 15 min', 'Bus 36 ($2.20)', 'Bus 2 stops', 'MRT + bus 14', 'Bus 2 or MRT', 'Airport train', 'Line 2', 'Sentosa Line cable car', 'all', 'Punggol MRT', 'MRT towards Punggol (NE line), alight at Serangoon']) {
      expect(sgTiles({ service, from: 'Orchard', to: 'Somerset' })).toEqual([]);
    }
  });
  it('reads every line a service names, and trusts the stations over a line that cannot carry them', () => {
    expect(codes({ service: 'MRT EWL/NSL', from: 'Bugis', to: 'Orchard' })).toEqual(['EW', 'NS']);
    expect(codes({ service: 'Circle line then Downtown line' })).toEqual(['CC', 'DT']);
    expect(codes({ service: 'MRT (North South Line)', from: 'Orchard', to: 'City Hall' })).toEqual(['NS']);
    expect(codes({ service: 'MRT North East Line', from: 'Bugis', to: 'Clarke Quay' })).toEqual(['DT', 'NE']);
    expect(codes({ service: 'MRT North South Line', from: 'Orchard', to: 'Chinatown' })).toEqual(['NS', 'NE']);
    expect(codes({ service: 'Bukit Panjang LRT', from: 'Phoenix', to: 'Petir' })).toEqual(['BP']);
    expect(codes({ service: 'MRT', from: 'Punggol', to: 'Dhoby Ghaut' })).toEqual(['NE']);
  });
  it('takes the route with fewer changes on a tie, the same both ways, through the newest stations', () => {
    expect(sgLinesBetween('Expo', 'Bayfront')).toEqual(['DT']);
    expect(sgLinesBetween('Newton', 'Chinatown')).toEqual(['DT']);
    expect(sgLinesBetween('Tampines', 'Changi Airport')).toEqual([...sgLinesBetween('Changi Airport', 'Tampines')].reverse());
    expect(sgLinesBetween('City Hall', 'Bayfront')).toEqual([...sgLinesBetween('Bayfront', 'City Hall')].reverse());
    expect(sgLinesBetween('Expo', 'Bayshore')).toEqual(['DT', 'TE']);
    expect(sgLinesBetween('Bedok South', 'Marina Bay')).toEqual(['TE']);
  });
  it('on a trip elsewhere gives tiles only to a named Singapore line between two of its stations', () => {
    const away = (leg) => sgTiles(leg, { local: false }).map((tile) => tile.text);
    expect(away({ service: 'MRT Downtown Line', from: 'Tampines East', to: 'Expo' })).toEqual(['DT']);
    expect(away({ service: 'MRT East West Line', from: 'Expo', to: 'Changi Airport' })).toEqual(['EW']);
    // Not proven: no line named, a station of another city, one end unknown, a line that does not serve the end, a bus.
    expect(away({ service: 'MRT', from: 'Chinatown', to: 'Stadium' })).toEqual([]);
    expect(away({ service: 'Metro Circle Line', from: 'Victoria', to: 'Embankment' })).toEqual([]);
    expect(away({ service: 'Circle Line', from: null, to: 'Promenade' })).toEqual([]);
    expect(away({ service: 'MRT North East Line', from: 'Bugis', to: 'Clarke Quay' })).toEqual([]);
    expect(away({ service: 'Bus 36', from: 'Orchard', to: 'Changi Airport' })).toEqual([]);
  });
  it('knows a Singapore trip', () => {
    expect(isSingaporeTrip({ destination: { flag: 'sg' } })).toBe(true);
    expect(isSingaporeTrip({ destination: { flag: 'jp' } })).toBe(false);
    expect(isSingaporeTrip({ multiCity: true, destinations: [{ flag: 'sg' }, { flag: 'my' }] })).toBe(false);
    expect(isSingaporeTrip(null)).toBe(false);
  });
  it('holds every interchange under one spelling', () => {
    const names = SG_LINES.flatMap((line) => line.runs.flat());
    const spellings = new Map();
    for (const name of names) spellings.set(name.toLowerCase().replace(/[^a-z]/g, ''), new Set([...(spellings.get(name.toLowerCase().replace(/[^a-z]/g, '')) || []), name]));
    expect([...spellings.values()].filter((set) => set.size > 1)).toEqual([]);
  });
});
