import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { rankRides, rideBounds, rideList, shortestWait, waitText, withinPark, PARK_NEAR_M } from '../../supabase/functions/_shared/park-nav.mjs';

const load = (name) => JSON.parse(readFileSync(new URL(`./fixtures-park/${name}.json`, import.meta.url), 'utf8'));
const rides = rideList(load('uss-children'), load('uss-live'));   // real answers of 30 Dec 2026
const gate = { lat: 1.2541, lng: 103.8239 };

describe('the rides of a park', () => {
  it('lists every ride with a place and its queue, and no show', () => {
    expect(rides.length).toBe(18);   // one ride of the park is not in the live feed that day
    expect(rides.every((r) => Math.abs(r.lat - 1.255) < 0.01 && Math.abs(r.lng - 103.822) < 0.01)).toBe(true);
    expect(rides.filter((r) => r.wait !== null).length).toBeGreaterThan(10);
    expect(rides.some((r) => /Let It Snow/.test(r.name))).toBe(false);
  });

  it('offers the shortest queue first, the nearer of two equal ones first', () => {
    const ranked = rankRides(rides, gate);
    const waits = ranked.filter((r) => r.wait !== null).map((r) => r.wait);
    expect(waits).toEqual([...waits].sort((a, b) => a - b));
    expect(shortestWait(rides, gate).id).toBe(ranked[0].id);
    expect(ranked[0].metres).toBeGreaterThan(0);
    const pair = [{ id: 'far', name: 'Far', lat: 1.26, lng: 103.83, wait: 5, status: 'open' }, { id: 'near', name: 'Near', lat: 1.2542, lng: 103.824, wait: 5, status: 'open' },
      { id: 'shut', name: 'Shut', lat: 1.2541, lng: 103.8239, wait: null, status: 'closed' }, { id: 'open', name: 'Open', lat: 1.2541, lng: 103.8239, wait: null, status: 'open' }];
    expect(rankRides(pair, gate).map((r) => r.id)).toEqual(['near', 'far', 'open', 'shut']);
    expect(rankRides(pair, null).map((r) => r.metres)).toEqual([null, null, null, null]);
    expect(shortestWait([pair[2], pair[3]], gate)).toBeNull();
    expect(shortestWait([], gate)).toBeNull();
  });

  it('words a queue, boxes the rides and knows a visitor who is not at the park', () => {
    expect(waitText({ wait: 15, status: 'open' })).toBe('15 min');
    expect(waitText({ wait: null, status: 'down' })).toBe('Down');
    expect(waitText({ wait: null, status: 'unknown' })).toBe('');
    const [[south, west], [north, east]] = rideBounds(rides);
    expect(north).toBeGreaterThan(south);
    expect(east).toBeGreaterThan(west);
    expect(rideBounds([])).toBeNull();
    expect(withinPark(gate, rides[0])).toBe(true);
    expect(withinPark({ lat: 1.35, lng: 103.99 }, rides[0])).toBe(false);
    expect(withinPark(null, rides[0])).toBe(false);
    expect(PARK_NEAR_M).toBe(5000);
  });

  it('stands odd answers', () => {
    expect(rideList(null, null)).toEqual([]);
    expect(rideList({ children: [null, { id: 'a', entityType: 'ATTRACTION', name: 'No place' }, { id: 'b', entityType: 'ATTRACTION', name: 'Zero', location: { latitude: 0, longitude: 0 } },
      { id: 'c', entityType: 'ATTRACTION', name: 'Text – place', location: { latitude: 1, longitude: 2 } }] }, { liveData: [{ id: 'c', status: 'NEW_WORD', queue: { STANDBY: { waitTime: 5 } } }] }))
      .toEqual([{ id: 'c', name: 'Text, place', lat: 1, lng: 2, status: 'unknown', wait: null }]);
  });
});
