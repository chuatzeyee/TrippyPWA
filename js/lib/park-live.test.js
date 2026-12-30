import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { liveModel, nameTokens, parkCandidates, pickPark, readEntity, NEAR_KM } from '../../supabase/functions/_shared/park-live.mjs';

const load = (name) => JSON.parse(readFileSync(new URL(`./fixtures-park/${name}.json`, import.meta.url), 'utf8'));
const { destinations } = load('destinations');   // real answers of api.themeparks.wiki, 30 Dec 2026
const idOf = (name, resort) => destinations.filter((d) => !resort || d.name === resort).flatMap((d) => d.parks).find((p) => p.name === name).id;
const USS = idOf('Universal Studios Singapore');
const USJ = idOf('Universal Studios Japan');
const PARIS = idOf('Disneyland Park', 'Disneyland Paris');
const ANAHEIM = idOf('Disneyland Park', 'Disneyland Resort');
const PLACES = {
  [USS]: { lat: 1.254, lng: 103.8239, timezone: 'Asia/Singapore' },
  [USJ]: { lat: 34.6654, lng: 135.4323, timezone: 'Asia/Tokyo' },
  [idOf('Universal Studios Hollywood')]: { lat: 34.138, lng: -118.353, timezone: 'America/Los_Angeles' },
  [idOf('Universal Studios Beijing')]: { lat: 39.853, lng: 116.676, timezone: 'Asia/Shanghai' },
  [idOf('Universal Studios Florida')]: { lat: 28.475, lng: -81.468, timezone: 'America/New_York' },
  [PARIS]: { lat: 48.8722, lng: 2.7758, timezone: 'Europe/Paris' },
  [ANAHEIM]: { lat: 33.8121, lng: -117.919, timezone: 'America/Los_Angeles' },
};
const pick = (stop) => pickPark(stop, parkCandidates(stop, destinations), PLACES);

describe('which park a stop is', () => {
  it('reads the telling words of a name', () => {
    expect(nameTokens('LEGOLAND® Korea Resort')).toEqual(['legoland', 'korea']);
    expect(nameTokens('Parc Astérix')).toEqual(['parc', 'asterix']);
    expect(nameTokens(null)).toEqual([]);
  });

  it('finds a park named in full, in the title or the venue', () => {
    expect(pick({ title: 'Full day at Universal Studios Singapore', venue_name: 'Resorts World Sentosa', latitude: 1.2540, longitude: 103.8238 })?.id).toBe(USS);
    expect(pick({ title: 'Thrill rides', venue_name: 'Universal Studios Japan', latitude: '34.6657', longitude: '135.4320' })?.id).toBe(USJ);
  });

  it('tells parks of one name apart by where the stop is', () => {
    expect(pick({ title: 'Disneyland Park', venue_name: 'Disneyland Paris', latitude: 48.87, longitude: 2.78 })?.id).toBe(PARIS);
    expect(pick({ title: 'Disneyland Park', venue_name: 'Disneyland', latitude: 33.81, longitude: -117.92 })?.id).toBe(ANAHEIM);
    expect(pick({ title: 'A day of rides', venue_name: 'Universal Studios', latitude: 34.66, longitude: 135.43 })?.id).toBe(USJ);
  });

  it('gives no park rather than a wrong one', () => {
    // A park of that name, but not near the stop.
    expect(pick({ title: 'Universal Studios Singapore', venue_name: '', latitude: 35.68, longitude: 139.76 })).toBeNull();
    // No place for the stop and two parks of the name.
    expect(pick({ title: 'Disneyland Park', venue_name: '' })).toBeNull();
    // Not a park at all, and a park the service does not have.
    expect(pick({ title: 'Lunch at Maxwell Food Centre', venue_name: 'Maxwell Food Centre', latitude: 1.28, longitude: 103.84 })).toBeNull();
    expect(pick({ title: 'LEGOLAND Malaysia', venue_name: 'LEGOLAND Malaysia Resort', latitude: 1.4274, longitude: 103.6315 })).toBeNull();
    // One telling word in common with a park (Ocean Park): never taken without a place, nor far from it.
    expect(pick({ title: 'Ocean view walk', venue_name: 'The Park' })).toBeNull();
    expect(pick({ title: 'Ocean view walk', venue_name: 'The Park', latitude: 1.3, longitude: 103.8 })).toBeNull();
    expect(parkCandidates({}, destinations)).toEqual([]);
    expect(parkCandidates({ title: 'x' }, null)).toEqual([]);
  });

  it('takes a park with no place for the stop only when its full name is there and is the only one', () => {
    expect(pick({ title: 'Universal Studios Singapore', venue_name: '' })?.id).toBe(USS);
    expect(pick({ title: 'Universal Studios Singapore', venue_name: '', latitude: 0, longitude: 0 })?.id).toBe(USS);
  });

  it('reads the place of a park, and refuses one without a place or a time zone', () => {
    expect(readEntity({ location: { latitude: 1.254, longitude: 103.8239 }, timezone: 'Asia/Singapore' })).toEqual({ lat: 1.254, lng: 103.8239, timezone: 'Asia/Singapore' });
    expect(readEntity({ location: { latitude: null, longitude: null }, timezone: 'Asia/Singapore' })).toBeNull();
    expect(readEntity({ location: { latitude: 1, longitude: 2 }, timezone: '<script>' })).toBeNull();
    expect(readEntity(null)).toBeNull();
    expect(NEAR_KM).toBeGreaterThan(5);
  });
});

describe('what the live feed says', () => {
  const live = load('uss-live');
  const schedule = load('uss-schedule');
  const noon = Date.parse('2026-12-30T12:20:00+08:00');

  it('gives hours, queue times longest first and the next shows', () => {
    const model = liveModel(live, schedule, { now: noon, date: '2026-12-31', today: '2026-12-30' });
    expect(model.today).toEqual({ open: Date.parse('2026-12-30T10:00:00+08:00'), close: Date.parse('2026-12-30T21:00:00+08:00') });
    expect(model.visit).toEqual({ open: Date.parse('2026-12-31T10:00:00+08:00'), close: Date.parse('2026-12-31T21:00:00+08:00') });
    expect(model.openNow).toBe(true);
    expect(model.rides.length).toBe(17);
    const waits = model.rides.filter((r) => r.wait !== null).map((r) => r.wait);
    expect(waits).toEqual([...waits].sort((a, b) => b - a));
    expect(model.shows.length).toBeGreaterThan(0);
    expect(model.shows.every((s) => s.next >= noon)).toBe(true);
    expect(model.shows.map((s) => s.next)).toEqual([...model.shows.map((s) => s.next)].sort((a, b) => a - b));
    expect(model.updated).toBeGreaterThan(Date.parse('2026-12-30T00:00:00Z'));
  });

  it('says closed outside the hours, and has no visit row on the day itself or beyond the schedule', () => {
    const late = liveModel(live, schedule, { now: Date.parse('2026-12-30T23:00:00+08:00'), date: '2026-12-30', today: '2026-12-30' });
    expect(late.openNow).toBe(false);
    expect(late.visit).toBeNull();
    expect(late.shows).toEqual([]);
    expect(liveModel(live, schedule, { now: noon, date: '2027-06-01', today: '2026-12-30' }).visit).toBeNull();
  });

  it('stands odd answers', () => {
    const odd = { liveData: [null, { name: '' }, { name: 'A', entityType: 'ATTRACTION', status: 'OPERATING', queue: { STANDBY: { waitTime: 'soon' } } },
      { name: 'B', entityType: 'ATTRACTION', status: 'DOWN' }, { name: 'C', entityType: 'ATTRACTION', status: 'SOMETHING_NEW' },
      { name: 'D', entityType: 'ATTRACTION', status: 'OPERATING', queue: { STANDBY: { waitTime: 99999 } } }, { name: 'E', entityType: 'SHOW', status: 'OPERATING', showtimes: 'x' }] };
    const model = liveModel(odd, null, { now: noon, today: '2026-12-30' });
    expect(model.rides).toEqual([{ name: 'A', wait: null, status: 'Open' }, { name: 'B', wait: null, status: 'Down' }, { name: 'D', wait: null, status: 'Open' }]);
    expect(model.today).toBeNull();
    expect(model.openNow).toBe(true);
    expect(liveModel(null, null, { now: noon, today: '2026-12-30' })).toMatchObject({ rides: [], shows: [], openNow: false, updated: null });
  });
});
