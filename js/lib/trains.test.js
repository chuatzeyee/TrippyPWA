import { describe, it, expect } from 'vitest';
import { trainLegs, opensOn } from './trains.js';

const JR = {
  slug: 'jr-hokkaido', name: 'JR Hokkaido', countries: ['Japan'], aliases: ['JR Hokkaido'], services: ['Hokuto', 'Kamui', 'Rapid Airport'],
  places: ['Sapporo', 'Hakodate', 'Otaru', 'New Chitose'], site: { name: 'Ekinet', url: 'https://www.eki-net.com/en/' }, counter: 'JR ticket offices',
  opens: { n: 1, unit: 'months', time: '10:00', zone: 'Japan time' }, opensNote: null, last: 'Until departure, if seats are left', price: 'fixed',
  seat: 'recommended', allReserved: ['Hokuto'], walkUp: ['Rapid Airport', 'Local'], pass: 'Hokkaido Rail Pass',
};
const EUROSTAR = {
  slug: 'eurostar', name: 'Eurostar', countries: ['United Kingdom', 'France'], aliases: ['Eurostar'], services: [], places: [], site: { name: 'Eurostar', url: 'https://www.eurostar.com/' }, counter: null,
  opens: null, opensNote: 'About 6 months ahead, varies', last: 'Until 30 minutes before', price: 'rises', seat: 'required', allReserved: [], walkUp: [], pass: null,
};
const operators = [JR, EUROSTAR];

const stop = (over) => ({ id: over.title, category: 'transport', title: '', venue_name: '', start_time: '', duration_minutes: 60, cost_amount: 0, cost_currency: 'JPY', cost_note: '', booking: {}, ...over });
const trip = (days, over = {}) => ({
  start_date: '2027-01-13', end_date: '2027-01-26', wizard_state: { destination: { name: 'Sapporo', country: 'Japan' } }, extras: {},
  itinerary_days: days.map(([n, date, ...activities]) => ({ day_number: n, date, activities })), ...over,
});
// The owner's Hokkaido plan, as its rows are saved.
const HOKKAIDO = trip([
  [1, '2027-01-13', stop({ title: 'MK fixed-fare taxi to Hotel Sosei', venue_name: 'New Chitose Airport', start_time: '17:00' })],
  [5, '2027-01-17', stop({ title: 'Send big cases ahead by Yamato', venue_name: 'Hotel Sosei front desk' })],
  [6, '2027-01-18',
    stop({ title: 'Jozankei bus back to Sapporo Station', venue_name: 'Jozankei', start_time: '09:30' }),
    stop({ title: 'JR Sapporo to Otaru', venue_name: 'Sapporo Station → Otaru Station', start_time: '11:00', duration_minutes: 40, cost_amount: 1500, cost_note: 'for two' })],
  [7, '2027-01-19', stop({ category: 'culture', title: 'JR to Yoichi, Nikka Yoichi Distillery', venue_name: 'Nikka Yoichi Distillery', duration_minutes: 195 })],
  [8, '2027-01-20', stop({ title: 'JR Otaru → Sapporo → Hakodate', venue_name: 'Otaru Station', start_time: '09:30', duration_minutes: 270, cost_amount: 20000, cost_note: 'for two (estimate)' })],
  [11, '2027-01-23', stop({ title: 'JR Hokuto Hakodate → Sapporo', venue_name: 'Hakodate Station', start_time: '11:00', duration_minutes: 225, cost_amount: 19000 })],
  [13, '2027-01-25', stop({ title: 'JR Rapid Airport to New Chitose', venue_name: 'Sapporo Station', start_time: '13:45', duration_minutes: 60, cost_amount: 2300 })],
]);
const legs = (plan = HOKKAIDO, today = '2026-12-06', list = operators) => trainLegs(plan, { today, operators: list });
const UK = { wizard_state: { destination: { name: 'London', country: 'United Kingdom' } } };
const FRANCE = { wizard_state: { destination: { name: 'Lyon', country: 'France' } } };
const ride = (title, minutes = 120) => [2, '2027-05-02', stop({ title, duration_minutes: minutes })];

describe('trainLegs', () => {
  it('finds the train rides among a plan\'s transport stops, in order, and nothing else', () => {
    expect(legs().map((leg) => [leg.day, leg.from, leg.to])).toEqual([
      [6, 'Sapporo Station', 'Otaru Station'], [8, 'Otaru', 'Hakodate'], [11, 'Hakodate', 'Sapporo'], [13, 'Sapporo Station', 'New Chitose'],
    ]);
    expect(legs(trip([]))).toEqual([]);
    expect(trainLegs(null, { today: '2026-12-06', operators })).toEqual([]);
  });
  it('reads the ends, the way through, the station, the service and the fare of a ride', () => {
    const [, through, hokuto, airport] = legs();
    expect(through).toMatchObject({ id: 'JR Otaru → Sapporo → Hakodate', date: '2027-01-20', depart: '09:30', minutes: 270, via: ['Sapporo'], station: '', service: '', fare: { amount: 20000, currency: 'JPY', note: 'for two (estimate)' } });
    // A venue that only repeats the place ("Hakodate Station" for Hakodate) is not said twice.
    expect(hokuto).toMatchObject({ service: 'Hokuto', station: '', via: [] });
    const [far] = legs(trip([[2, '2027-05-02', stop({ title: 'JR Hokuto Hakodate → Sapporo', venue_name: 'Goryokaku tram stop' })]]));
    expect(far.station).toBe('Goryokaku tram stop');
    expect(airport).toMatchObject({ service: 'Rapid Airport', station: '', fare: { amount: 2300, currency: 'JPY', note: '' } });
    const [named] = legs(trip([[2, '2027-05-02', stop({ title: 'Take the Eurostar from London St Pancras to Paris Gare du Nord (Standard)', duration_minutes: 140 })]], UK));
    expect(named).toMatchObject({ from: 'London St Pancras', to: 'Paris Gare du Nord', service: '' });
    // The operator's own short name is no service: "Nankai" under Nankai Railway says nothing.
    const NANKAI = { ...JR, slug: 'nankai', name: 'Nankai Railway', aliases: ['Nankai'], services: ['rapi:t'], places: [], allReserved: ['rapi:t'], walkUp: [] };
    const nankai = trip([ride('Nankai Namba to Koyasan'), ride('Nankai rapi:t Namba to Kansai Airport')]);
    expect(legs(nankai, '2026-12-06', [NANKAI]).map((leg) => [leg.service, leg.from, leg.to])).toEqual([['', 'Namba', 'Koyasan'], ['rapi:t', 'Namba', 'Kansai Airport']]);
  });
  it('names the operator by a service or by the places, and none when it cannot tell', () => {
    expect(legs().map((leg) => leg.operator?.slug)).toEqual(['jr-hokkaido', 'jr-hokkaido', 'jr-hokkaido', 'jr-hokkaido']);
    const abroad = trip([ride('Train Lyon to Marseille', 100)], FRANCE);
    expect(legs(abroad)[0].operator).toBe(null);
    expect(legs(abroad)[0]).toMatchObject({ kind: 'reserve', opens: null, state: 'open' });
  });
  it('reads a service name only for an operator of the countries the trip visits', () => {
    const NORTHERN = { ...EUROSTAR, slug: 'national-rail', name: 'National Rail', countries: ['United Kingdom'], aliases: ['National Rail'], services: ['Northern'] };
    const title = 'Northern Explorer train Auckland to Wellington';
    const there = (ws) => legs(trip([ride(title, 600)], { wizard_state: ws }), '2026-12-06', [NORTHERN])[0].operator?.slug;
    expect(there({ destination: { name: 'Auckland', country: 'New Zealand' } })).toBe(undefined);
    expect(there({ destination: { name: 'Leeds', country: 'united kingdom' } })).toBe('national-rail');
    expect(there({ destinations: [{ name: 'Paris', country: 'France' }, { name: 'Leeds', country: 'United Kingdom' }] })).toBe('national-rail');
    // A plan that names no country is read against every operator.
    expect(there({})).toBe('national-rail');
  });
  it('among a country\'s operators takes the one whose places the ride names, then the main one', () => {
    const EAST = { ...JR, slug: 'jr-east', name: 'JR East', aliases: ['JR East'], services: ['Hayabusa'], places: ['Tokyo', 'Sendai'], allReserved: ['Hayabusa'], walkUp: [] };
    const japan = trip([ride('JR Tokyo to Sendai'), ride('JR Hayabusa to Hakodate'), ride('JR Kyoto to Nara')]);
    expect(legs(japan, '2026-12-06', [JR, EAST]).map((leg) => leg.operator?.slug)).toEqual(['jr-east', 'jr-east', undefined]);
    // A service two operators run (the Nozomi) goes to the one whose places the ride names.
    const WEST = { ...JR, slug: 'jr-west', name: 'JR West', aliases: ['JR West'], services: ['Nozomi'], places: ['Osaka', 'Hiroshima'] };
    const CENTRAL = { ...JR, slug: 'jr-central', name: 'JR Central', aliases: ['JR Central'], services: ['Nozomi'], places: ['Tokyo', 'Kyoto', 'Osaka'] };
    const nozomi = trip([ride('Nozomi Tokyo to Kyoto'), ride('Nozomi Osaka to Hiroshima'), ride('Nozomi to Hakata')]);
    expect(legs(nozomi, '2026-12-06', [WEST, CENTRAL]).map((leg) => leg.operator?.slug)).toEqual(['jr-central', 'jr-west', 'jr-west']);
    const SBB = { ...EUROSTAR, slug: 'sbb', name: 'SBB', countries: ['Switzerland'], aliases: ['SBB'], main: true };
    const RHB = { ...EUROSTAR, slug: 'rhb', name: 'Rhaetian Railway', countries: ['Switzerland'], aliases: ['Rhaetian Railway'], services: ['Bernina Express'] };
    const swiss = trip([ride('Train Zurich to Lucerne'), ride('Bernina Express Chur to Tirano')], { wizard_state: { destination: { name: 'Zurich', country: 'Switzerland' } } });
    expect(legs(swiss, '2026-12-06', [RHB, SBB]).map((leg) => leg.operator?.slug)).toEqual(['sbb', 'rhb']);
  });
  it('tells a ride to reserve from one to walk up to', () => {
    expect(legs().map((leg) => [leg.kind, leg.reservedOnly])).toEqual([['walkup', false], ['reserve', false], ['reserve', true], ['walkup', false]]);
    const short = trip([ride('Eurostar Lille to Brussels', 35)], FRANCE);
    expect(legs(short)[0].kind).toBe('reserve');
    // An operator that also runs local trains: a short ride with no service named is taken for one.
    const SNCF = { ...EUROSTAR, slug: 'sncf', name: 'SNCF', countries: ['France'], aliases: ['SNCF'], services: ['TGV', 'TER'], allReserved: ['TGV'], walkUp: ['TER'], main: true };
    const france = trip([ride('Train Avignon to Arles', 20), ride('TGV Paris to Lyon', 55), ride('Train Lyon to Marseille', 100), ride('TER Nice to Monaco', 70)], FRANCE);
    expect(legs(france, '2026-12-06', [SNCF]).map((leg) => [leg.kind, leg.reservedOnly])).toEqual([['walkup', false], ['reserve', true], ['reserve', false], ['walkup', false]]);
  });
  it('says when sales open and where a ride stands today', () => {
    const [local, through] = legs();
    expect(local).toMatchObject({ opens: null, state: 'walkup' });
    expect(through).toMatchObject({ opens: '2026-12-20', state: 'soon', daysToOpen: 14 });
    expect(legs(HOKKAIDO, '2026-12-20')[1]).toMatchObject({ state: 'open', daysToOpen: 0 });
    expect(legs(HOKKAIDO, '2027-01-21')[1].state).toBe('past');
    const booked = trip([[8, '2027-01-20', stop({ title: 'JR Otaru → Hakodate', duration_minutes: 270, booking: { booked: true, ref: 'E123' } })]]);
    expect(legs(booked)[0]).toMatchObject({ state: 'booked', booked: true, ref: 'E123' });
  });
});

describe('trainLegs with the app\'s own operator list', () => {
  it('reads the owner\'s Hokkaido plan', () => {
    const real = trainLegs(HOKKAIDO, { today: '2026-12-06' });
    expect(real.map((leg) => [leg.operator?.slug, leg.kind, leg.reservedOnly, leg.state, leg.opens])).toEqual([
      ['jr-hokkaido', 'walkup', false, 'walkup', null], ['jr-hokkaido', 'reserve', false, 'soon', '2026-12-20'],
      ['jr-hokkaido', 'reserve', true, 'soon', '2026-12-23'], ['jr-hokkaido', 'walkup', false, 'walkup', null],
    ]);
    expect(real.map((leg) => leg.service)).toEqual(['', '', 'Hokuto', 'Rapid Airport']);
  });
  it('reads common rides in other countries', () => {
    const at = (country, ...rides) => trainLegs(trip(rides, { wizard_state: { destination: { name: 'x', country } } }), { today: '2026-12-06' }).map((leg) => [leg.operator?.slug, leg.kind, leg.reservedOnly]);
    expect(at('Japan', ride('Shinkansen Tokyo to Kyoto', 135), ride('Nozomi Shin-Osaka to Hiroshima', 85), ride('JR Kyoto to Nara', 45), ride('Skyliner Narita Airport to Ueno', 45), ride('Shonan-Shinjuku Line train Shinjuku to Kamakura', 60)))
      .toEqual([['jr-central', 'reserve', false], ['jr-west', 'reserve', false], ['jr-west', 'walkup', false], ['keisei', 'reserve', true], ['jr-east', 'reserve', false]]);
    expect(at('France', ride('TGV Paris to Lyon', 120), ride('Train Avignon to Arles', 20), ride('Eurostar Paris to London', 140)))
      .toEqual([['sncf', 'reserve', true], ['sncf', 'walkup', false], ['eurostar', 'reserve', true]]);
    expect(at('Switzerland', ride('Train Zurich to Lucerne', 50), ride('Glacier Express Zermatt to St. Moritz', 480)))
      .toEqual([['sbb', 'walkup', false], ['rhaetian-railway', 'reserve', true]]);
    expect(at('United Kingdom', ride('LNER train London to Edinburgh', 270), ride('Northern line to Camden', 20))).toEqual([['national-rail', 'reserve', false]]);
    expect(at('South Korea', ride('KTX Seoul to Busan', 160))).toEqual([['korail', 'reserve', false]]);
    expect(at('Mongolia', ride('Train Ulaanbaatar to Sainshand', 600))).toEqual([[undefined, 'reserve', false]]);
  });
  it('keeps a train whose own name holds a word for another way to travel, and still drops the bus', () => {
    const rides = (country, ...list) => trainLegs(trip(list, { wizard_state: { destination: { name: 'x', country } } }), { today: '2026-12-06' }).map((leg) => [leg.operator?.slug, leg.service, leg.to]);
    expect(rides('Japan', ride('Metro Hakone Kita-Senju to Hakone-Yumoto', 120), ride('Narita Express shuttle to Tokyo Station', 60), ride('Keisei bus Narita Airport to Tokyo Station', 70), ride('Odakyu Hakone Highway Bus Shinjuku to Togendai', 130)))
      .toEqual([['odakyu', 'Metro Hakone', 'Hakone-Yumoto'], ['jr-east', 'Narita Express', 'Tokyo Station']]);
    expect(rides('Malaysia', ride('Shuttle Tebrau JB Sentral to Woodlands', 5), ride('Hotel shuttle to KL Sentral', 20))).toEqual([['ktmb', 'Shuttle Tebrau', 'Woodlands']]);
    expect(rides('Ireland', ride('Intercity coach Dublin to Galway', 150))).toEqual([]);
  });
  it('does not guess a country\'s main operator on a trip through several countries', () => {
    const both = { wizard_state: { destinations: [{ name: 'Paris', country: 'France' }, { name: 'Kyoto', country: 'Japan' }] } };
    const read = (title) => trainLegs(trip([ride(title)], both), { today: '2026-12-06' })[0].operator?.slug;
    expect(read('Train Nagahama to Komatsu')).toBe(undefined);
    expect(read('Train Lyon to Marseille')).toBe(undefined);
    // A named train or a place the list knows still settles it.
    expect([read('TGV Lyon to Marseille'), read('JR Kyoto to Nara')]).toEqual(['sncf', 'jr-west']);
    // Two cities of one country are one country.
    const one = { wizard_state: { destinations: [{ name: 'Paris', country: 'France' }, { name: 'Lyon', country: 'france' }] } };
    expect(trainLegs(trip([ride('Train Lyon to Marseille')], one), { today: '2026-12-06' })[0].operator?.slug).toBe('sncf');
  });
});

describe('opensOn', () => {
  it('counts back days, weeks and months from the travel date', () => {
    expect(opensOn('2027-01-20', { n: 1, unit: 'months' })).toBe('2026-12-20');
    expect(opensOn('2027-01-20', { n: 29, unit: 'days' })).toBe('2026-12-22');
    expect(opensOn('2027-01-20', { n: 12, unit: 'weeks' })).toBe('2026-10-28');
  });
  it('opens on the first of the travel month when the month before has no such day', () => {
    expect(opensOn('2027-03-31', { n: 1, unit: 'months' })).toBe('2027-03-01');
    expect(opensOn('2027-01-20', null)).toBe(null);
    expect(opensOn('not a date', { n: 1, unit: 'months' })).toBe(null);
  });
});
