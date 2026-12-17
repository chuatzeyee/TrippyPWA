// Google Routes for the glasses: the one request, and what is read from its answers. The
// fixtures are live answers of 17 December 2026 between public places (a station and an airport
// in Singapore, a station and a garden there, a square and a tower in Lisbon), trimmed of what
// is not read. The three answers for Sapporo, Tokyo and Shanghai were each the body {}.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { GOOGLE_ENDPOINT, GOOGLE_FIELD_MASK, GOOGLE_VEHICLES, googleDrafts, googleRequest, readGoogle, secondsOf } from './route-transit-google.mjs';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/transit/google-${name}.json`, import.meta.url), 'utf8'));
const NOW = Date.parse('2026-12-17T07:14:00Z');
const KEY = 'invented-key-71c0';
const FROM = { lat: 12.5000749, lng: 34.5000351 };
const TO = { lat: 12.50183, lng: 34.50204 };

describe('googleRequest', () => {
  const request = googleRequest(FROM, TO, KEY);

  it('is one POST to computeRoutes with the key and the field mask in headers', () => {
    expect(request.url).toBe('https://routes.googleapis.com/directions/v2:computeRoutes');
    expect(GOOGLE_ENDPOINT).toBe(request.url);
    expect(request.init.method).toBe('POST');
    expect(request.init.headers).toEqual({ 'Content-Type': 'application/json', 'X-Goog-Api-Key': KEY, 'X-Goog-FieldMask': GOOGLE_FIELD_MASK });
    expect(request.url).not.toContain(KEY);
  });

  it('asks for transit in English between the two points at 5 decimals, and nothing more', () => {
    expect(JSON.parse(request.init.body)).toEqual({
      origin: { location: { latLng: { latitude: 12.50007, longitude: 34.50004 } } },
      destination: { location: { latLng: { latitude: 12.50183, longitude: 34.50204 } } },
      travelMode: 'TRANSIT',
      languageCode: 'en',
    });
    expect(request.init.body).not.toContain(KEY);
  });

  it('asks for the fields that are read and no line on the map', () => {
    expect(GOOGLE_FIELD_MASK).toBe('routes.duration,routes.distanceMeters,routes.legs.steps.travelMode,routes.legs.steps.distanceMeters,routes.legs.steps.staticDuration,routes.legs.steps.transitDetails');
    expect(GOOGLE_FIELD_MASK).not.toMatch(/polyline|\*/);
  });
});

describe('secondsOf', () => {
  it('reads a duration as the service writes it', () => {
    expect(secondsOf('1043s')).toBe(1043);
    expect(secondsOf('12.6s')).toBe(12);
    for (const value of ['', '12', 's', '-4s', 12, null, '99999999s']) expect(secondsOf(value)).toBeNull();
  });
});

describe('readGoogle: the live answers', () => {
  it('Tampines to Changi Airport: a walk, bus 27 for 5 stops, a walk', () => {
    expect(readGoogle(fixture('sg-tampines-changi'), NOW)).toEqual({
      source: 'google', minutes: 23, leave: '15:18', arrive: '15:41', wait: 4,
      steps: [
        { kind: 'walk', metres: 193, minutes: 3, to: 'Opp Tampines Stn/Int' },
        {
          kind: 'ride', mode: 'bus', line: '27', lineName: 'Hougang Ctrl Int - Hougang Ctrl Int',
          board: { name: 'Opp Tampines Stn/Int', local: '', code: '' }, alight: { name: 'Changi Airport Ter 3', local: '', code: '' },
          toward: 'Hougang Ctrl Int', stops: 5, minutes: 18, leaves: '15:21', arrives: '15:39', before: '',
        },
        { kind: 'walk', metres: 127, minutes: 2, to: '' },
      ],
    });
  });

  it('Bugis to Gardens by the Bay: the 41 m to the stop are not a step, then bus 133 and one walk of eight parts', () => {
    expect(readGoogle(fixture('sg-bugis-gardens'), NOW)).toEqual({
      source: 'google', minutes: 22, leave: '15:15', arrive: '15:37', wait: 1,
      steps: [
        {
          kind: 'ride', mode: 'bus', line: '133', lineName: 'Ang Mo Kio Int - Shenton Way Ter',
          board: { name: 'Bugis Stn Exit B', local: '', code: '' }, alight: { name: 'Bayfront Stn Exit B/MBS', local: '', code: '' },
          toward: 'Shenton Way Ter', stops: 7, minutes: 13, leaves: '15:15', arrives: '15:28', before: '',
        },
        { kind: 'walk', metres: 661, minutes: 9, to: '' },
      ],
    });
  });

  it('Rossio to the Tower of Belem: a bus and a tram that meet at one stop, on the clock of Lisbon', () => {
    const transit = readGoogle(fixture('lisbon-belem'), NOW);
    expect(transit).toMatchObject({ source: 'google', minutes: 40, leave: '07:24', arrive: '08:04', wait: 10 });
    expect(transit.steps.map((step) => step.kind)).toEqual(['walk', 'ride', 'ride', 'walk']);
    expect(transit.steps[0]).toEqual({ kind: 'walk', metres: 55, minutes: 1, to: 'Rossio' });
    expect(transit.steps[1]).toMatchObject({ mode: 'bus', line: '732', toward: 'Caselas', stops: 13, leaves: '07:25', arrives: '07:42', board: { name: 'Rossio' }, alight: { name: 'Hosp. Egas Moniz' } });
    expect(transit.steps[2]).toMatchObject({ mode: 'tram', line: '15E', lineName: 'Pç. Figueira - Algés', toward: 'Algés (Jardim)', stops: 6, minutes: 10, leaves: '07:46', arrives: '07:56', alight: { name: 'Lg. Princesa' } });
    expect(transit.steps[3]).toEqual({ kind: 'walk', metres: 515, minutes: 7, to: '' });
  });

  it('agrees with the duration the service states, to the minute the clocks round to', () => {
    for (const name of ['sg-tampines-changi', 'sg-bugis-gardens', 'lisbon-belem']) {
      const data = fixture(name);
      const stated = secondsOf(data.routes[0].duration) / 60;
      expect(Math.abs(readGoogle(data, NOW).minutes - stated), name).toBeLessThan(1.5);
    }
  });

  it('Sapporo, Tokyo and Shanghai: the body {} is no journey, so the next source is asked', () => {
    expect(fixture('empty')).toEqual({});
    for (const place of ['sapporo_maruyama', 'tokyo_sensoji', 'shanghai_yu']) expect(readGoogle(JSON.parse('{}'), NOW), place).toBeNull();
    expect(googleDrafts({})).toBeNull();
  });

  it('changes nothing it was given', () => {
    const data = fixture('lisbon-belem');
    const before = JSON.stringify(data);
    readGoogle(data, NOW);
    expect(JSON.stringify(data)).toBe(before);
  });
});

describe('readGoogle: answers that are not what was asked for', () => {
  const real = () => fixture('sg-tampines-changi');
  const withRide = (change) => {
    const data = real();
    change(data.routes[0].legs[0].steps[4].transitDetails, data.routes[0].legs[0].steps);
    return data;
  };

  it('is null for anything that holds no route', () => {
    for (const data of [null, undefined, '', 'routes', 7, [], { routes: [] }, { routes: null }, { routes: [null] }, { routes: [{}] }, { routes: [{ legs: 'x' }] }, { routes: [{ legs: [] }] }, { routes: [{ legs: [{ steps: [null] }] }] }, { error: { code: 403 } }]) {
      expect(readGoogle(data, NOW), JSON.stringify(data)).toBeNull();
    }
  });

  it('is null for a route on foot alone, or by a way that is neither a walk nor a ride', () => {
    expect(readGoogle({ routes: [{ legs: [{ steps: [{ travelMode: 'WALK', distanceMeters: 900, staticDuration: '700s' }] }] }] }, NOW)).toBeNull();
    expect(readGoogle(withRide((_, steps) => steps.push({ travelMode: 'DRIVE', distanceMeters: 900, staticDuration: '70s' })), NOW)).toBeNull();
    expect(readGoogle(withRide((_, steps) => { steps[4] = { travelMode: 'TRANSIT' }; }), NOW)).toBeNull();
  });

  it('is null when a ride lacks its stops, its times, its time zone or its count of stops', () => {
    const breaks = [
      (ride) => { delete ride.stopDetails; },
      (ride) => { ride.stopDetails.departureStop = {}; },
      (ride) => { ride.stopDetails.arrivalStop.name = '   '; },
      (ride) => { ride.stopDetails.departureTime = 'soon'; },
      (ride) => { delete ride.stopDetails.arrivalTime; },
      (ride) => { delete ride.localizedValues; },
      (ride) => { ride.localizedValues.departureTime.timeZone = 'Not/AZone'; },
      (ride) => { delete ride.stopCount; },
      (ride) => { ride.stopCount = '5'; },
      (ride) => { ride.stopDetails.arrivalTime = '2026-12-17T07:00:00Z'; },
    ];
    breaks.forEach((change, index) => expect(readGoogle(withRide(change), NOW), `break ${index}`).toBeNull());
  });

  it('reads a ride with no line, an unknown vehicle and no headsign as far as it goes', () => {
    const transit = readGoogle(withRide((ride) => { delete ride.transitLine; delete ride.headsign; }), NOW);
    expect(transit.steps[1]).toMatchObject({ mode: 'other', line: '', lineName: '', toward: '' });
    const odd = readGoogle(withRide((ride) => { ride.transitLine.vehicle.type = 'constructor'; ride.transitLine.nameShort = 'Downtown Line'; }), NOW);
    expect(odd.steps[1]).toMatchObject({ mode: 'other', line: '' });
  });

  it('a short name too long for a code is the name of the line when the service says no other', () => {
    const named = readGoogle(withRide((ride) => { ride.transitLine.nameShort = 'Airport Express'; delete ride.transitLine.name; }), NOW);
    expect(named.steps[1]).toMatchObject({ line: '', lineName: 'Airport Express' });
    const both = readGoogle(withRide((ride) => { ride.transitLine.nameShort = 'Airport Express'; ride.transitLine.name = 'Larch Loop'; }), NOW);
    expect(both.steps[1]).toMatchObject({ line: '', lineName: 'Larch Loop' });
    const trip = readGoogle(withRide((ride) => { ride.transitLine.nameShort = '4411502'; delete ride.transitLine.name; }), NOW);
    expect(trip.steps[1]).toMatchObject({ line: '', lineName: '' });
  });

  it('reads where the run ends from the headsign: the last part of one that names both ends, no kind of service before it', () => {
    const toward = (headsign) => readGoogle(withRide((ride) => { ride.headsign = headsign; }), NOW).steps[1].toward;
    expect(toward('Larch Row to Alder Depot')).toBe('Alder Depot');
    expect(toward('(Local) Alder Depot')).toBe('Alder Depot');
    expect(toward('Alder Depot')).toBe('Alder Depot');
  });

  it('says for the minutes of a ride the span of its two clocks', () => {
    for (const name of ['sg-tampines-changi', 'sg-bugis-gardens', 'lisbon-belem']) {
      for (const step of readGoogle(fixture(name), NOW).steps.filter((entry) => entry.kind === 'ride')) {
        const [leaves, arrives] = [step.leaves, step.arrives].map((clock) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3)));
        expect(step.minutes, `${name} ${step.line}`).toBe(arrives - leaves);
      }
    }
  });

  it('keeps hostile text plain and capped, and never more than 8 steps', () => {
    const hostile = readGoogle(withRide((ride) => {
      ride.headsign = `<b>${'A'.repeat(300)}</b>\u202e`;
      ride.stopDetails.departureStop.name = 'OPP TAMPINES\nSTN \u2192 INT';
      ride.transitLine.name = { toString: () => 'x' };
    }), NOW);
    expect(hostile.steps[1].board.name).toBe('Opp Tampines Stn Int');
    expect(hostile.steps[0].to).toBe('Opp Tampines Stn Int');
    expect(Array.from(hostile.steps[1].toward).length).toBe(80);
    expect(hostile.steps[1].lineName).toBe('');
    const many = real();
    const ride = many.routes[0].legs[0].steps[4];
    many.routes[0].legs[0].steps = Array.from({ length: 9 }, () => ride);
    expect(readGoogle(many, NOW)).toBeNull();
  });

  it('knows every vehicle type as one of the modes of the wire', () => {
    for (const mode of Object.values(GOOGLE_VEHICLES)) expect(['subway', 'train', 'bus', 'tram', 'ferry']).toContain(mode);
    expect(GOOGLE_VEHICLES).toMatchObject({ BUS: 'bus', SUBWAY: 'subway', TRAM: 'tram', HEAVY_RAIL: 'train', FERRY: 'ferry' });
  });
});
