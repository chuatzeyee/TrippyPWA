// The Geoapify adapter: the address of the request and the reading of the answer. The fixtures
// are invented streets at invented coordinates, written in the GeoJSON shape of the service's
// reference (no live answer exists yet: the key is the owner's to make).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { ROUTE_KINDS } from './route-answer.mjs';
import { ROUTE_LIMITS } from './route-request.mjs';
import { GEOAPIFY_KINDS, geoapifyUrl, kindOf, readGeoapify, streetName } from './route-geoapify.mjs';

const fixtureText = (name) => readFileSync(new URL(`./fixtures/route-${name}.json`, import.meta.url), 'utf8');
const fixture = (name) => JSON.parse(fixtureText(name));
// A copy of a fixture with its first feature's properties, steps or geometry replaced.
const changed = (name, change) => {
  const data = fixture(name);
  change(data.features[0], data);
  return data;
};

// The whole list of instruction types in the service's reference, in its order.
const DOCUMENTED_TYPES = [
  'None', 'StartAt', 'StartAtRight', 'StartAtLeft', 'DestinationReached', 'DestinationReachedRight',
  'DestinationReachedLeft', 'Straight', 'SlightRight', 'Right', 'SharpRight', 'TurnAroundRight',
  'TurnAroundLeft', 'SharpLeft', 'Left', 'SlightLeft', 'ExitRight', 'ExitLeft', 'StayRight', 'StayLeft',
  'Merge', 'Roundabout', 'FerryEnter', 'FerryExit', 'Transit', 'TransitTransfer', 'TransitRemainOn',
  'TransitConnectionStart', 'TransitConnectionTransfer', 'TransitConnectionDestination',
  'PostTransitConnectionDestination', 'MergeRight', 'MergeLeft',
];
const NO_WALK = DOCUMENTED_TYPES.filter((type) => /^(Ferry|Transit|PostTransit)/.test(type));

describe('geoapifyUrl', () => {
  const KEY = 'invented-key-123';
  const url = geoapifyUrl({ lat: 12.5000049, lng: 34.5 }, { lat: -12.50181, lng: -134.502006 }, KEY);
  const parsed = new URL(url);

  it('asks the routing address of the service over https', () => {
    expect(parsed.origin + parsed.pathname).toBe('https://api.geoapify.com/v1/routing');
  });

  it('asks for a walk with typed manoeuvres, no ferries, metres, English and GeoJSON', () => {
    const query = Object.fromEntries(parsed.searchParams);
    expect(query).toEqual({
      waypoints: '12.50000,34.50000|-12.50181,-134.50201', mode: 'walk', details: 'instruction_details',
      avoid: 'ferries', units: 'metric', lang: 'en', format: 'geojson', apiKey: KEY,
    });
  });

  it('writes the coordinates latitude first at 5 decimals', () => {
    expect(url).toContain('waypoints=12.50000,34.50000%7C-12.50181,-134.50201&');
  });

  it('holds the key once, as apiKey, and escapes it', () => {
    expect(url.split(KEY).length).toBe(2);
    expect(url.endsWith(`&apiKey=${KEY}`)).toBe(true);
    expect(geoapifyUrl({ lat: 1, lng: 1 }, { lat: 2, lng: 2 }, 'a&mode=drive')).toContain('apiKey=a%26mode%3Ddrive');
  });
});

describe('kindOf', () => {
  it('maps every documented type to one of the twelve kinds, or to no walking route', () => {
    for (const type of DOCUMENTED_TYPES) {
      const kind = kindOf(type);
      if (NO_WALK.includes(type)) expect(kind, type).toBe(null);
      else expect(ROUTE_KINDS, type).toContain(kind);
    }
  });

  it('holds the table of the contract', () => {
    expect(GEOAPIFY_KINDS).toEqual({
      StartAt: 'start', StartAtRight: 'start', StartAtLeft: 'start',
      DestinationReached: 'arrive', DestinationReachedRight: 'arrive', DestinationReachedLeft: 'arrive',
      Straight: 'straight',
      SlightRight: 'slight-right', ExitRight: 'slight-right', StayRight: 'slight-right', MergeRight: 'slight-right',
      SlightLeft: 'slight-left', ExitLeft: 'slight-left', StayLeft: 'slight-left', MergeLeft: 'slight-left',
      Right: 'right', Left: 'left', SharpRight: 'sharp-right', SharpLeft: 'sharp-left',
      TurnAroundRight: 'back', TurnAroundLeft: 'back', Roundabout: 'roundabout', Merge: 'other', None: 'other',
    });
    expect(Object.keys(GEOAPIFY_KINDS).sort()).toEqual(DOCUMENTED_TYPES.filter((type) => !NO_WALK.includes(type)).sort());
    expect(Object.isFrozen(GEOAPIFY_KINDS)).toBe(true);
  });

  it('reads a missing or unknown type as other, also the name of an object method', () => {
    for (const type of [undefined, null, 7, '', 'Teleport', 'left', 'toString', 'constructor', '__proto__']) expect(kindOf(type), String(type)).toBe('other');
  });

  it('uses every kind but none twice over for left and right', () => {
    expect(new Set(Object.values(GEOAPIFY_KINDS))).toEqual(new Set(ROUTE_KINDS));
    expect(kindOf('Left')).toBe('left');
    expect(kindOf('Right')).toBe('right');
  });
});

describe('streetName', () => {
  it('takes the first street, trimmed', () => {
    expect(streetName(['  Tannery Lane ', 'Old Tannery Lane'])).toBe('Tannery Lane');
  });

  it('is empty without a list, with an empty list or with a first entry that is no text', () => {
    for (const streets of [undefined, null, 'Tannery Lane', [], [7], [null, 'Tannery Lane'], {}]) expect(streetName(streets)).toBe('');
  });

  it('removes control characters and line breaks', () => {
    const c = (code) => String.fromCharCode(code);
    expect(streetName([`Tan${c(0)}nery${c(13)}${c(10)}${c(9)}Lane${c(7)}${c(0x2028)}${c(0x2029)}${c(0x9f)}`])).toBe('Tan nery Lane');
  });

  it('keeps local scripts as sent', () => {
    expect(streetName(['柳小路通り'])).toBe('柳小路通り');
    expect(streetName(['ซอยมะม่วงหวาน 7'])).toBe('ซอยมะม่วงหวาน 7');
    expect(streetName(['شارع النخيل'])).toBe('شارع النخيل');
  });

  it('cuts at 80 characters, counting a character outside the basic plane as one', () => {
    expect(streetName(['x'.repeat(200)])).toBe('x'.repeat(80));
    const cut = streetName(['𠮷'.repeat(90)]);
    expect(Array.from(cut).length).toBe(80);
    expect(cut).toBe('𠮷'.repeat(80));
    expect(streetName([`${'x'.repeat(79)} yz`])).toBe('x'.repeat(79));
  });
});

describe('readGeoapify: an answer with a route', () => {
  it('reads the plain route into the shape of the contract', () => {
    expect(readGeoapify(200, fixtureText('plain'))).toEqual({
      ok: true,
      route: {
        metres: 417,
        seconds: 301,
        line: [[12.5, 34.5], [12.5004, 34.5], [12.5008, 34.5], [12.5012, 34.5], [12.5016, 34.5], [12.5016, 34.5005], [12.5016, 34.501], [12.5016, 34.5015], [12.5016, 34.502], [12.5018, 34.502]],
        steps: [
          { kind: 'start', at: 0, metres: 178, name: 'Larch Row' },
          { kind: 'right', at: 4, metres: 217, name: 'Tannery Lane' },
          { kind: 'slight-left', at: 8, metres: 22, name: '' },
          { kind: 'arrive', at: 9, metres: 0, name: '' },
        ],
      },
    });
  });

  it('reads the parsed value as it reads the text', () => {
    expect(readGeoapify(200, fixture('plain'))).toEqual(readGeoapify(200, fixtureText('plain')));
  });

  it('swaps longitude and latitude and rounds to 5 decimals', () => {
    const { route } = readGeoapify(200, fixture('plain'));
    expect(route.line[2]).toEqual([12.5008, 34.5]);
    expect(route.line[7]).toEqual([12.5016, 34.5015]);
    for (const [lat, lng] of route.line) {
      expect(lat).toBeLessThan(13);
      expect(lng).toBeGreaterThan(34);
    }
  });

  it('keeps names in Japanese and Thai, adds the missing arrive step and reads a step with no instruction as other', () => {
    const { route } = readGeoapify(200, fixtureText('scripts'));
    expect(route.steps).toEqual([
      { kind: 'start', at: 0, metres: 86, name: '柳小路通り' },
      { kind: 'sharp-right', at: 2, metres: 89, name: 'ซอยมะม่วงหวาน 7' },
      { kind: 'other', at: 4, metres: 43, name: '' },
      { kind: 'roundabout', at: 5, metres: 43, name: '月見橋' },
      { kind: 'arrive', at: 6, metres: 0, name: '' },
    ]);
    expect(route.line.length).toBe(7);
  });

  it('forces the first step to start at 0 and the last to arrive at the end of the line', () => {
    const data = changed('plain', (feature) => {
      const steps = feature.properties.legs[0].steps;
      steps[0] = { ...steps[0], from_index: 2, instruction: { type: 'Left', streets: ['Larch Row'] } };
      steps[3] = { ...steps[3], from_index: 7, distance: 5 };
    });
    const { route } = readGeoapify(200, data);
    expect(route.steps[0]).toEqual({ kind: 'start', at: 0, metres: 178, name: 'Larch Row' });
    expect(route.steps.at(-1)).toEqual({ kind: 'arrive', at: 9, metres: 0, name: '' });
    expect(route.steps.length).toBe(4);
  });

  it('never lets at decrease or leave the line, whatever the indexes say', () => {
    const data = changed('plain', (feature) => {
      const steps = feature.properties.legs[0].steps;
      steps[1].from_index = 6;
      steps[2].from_index = 3;
      steps.splice(3, 0, { from_index: 99, distance: 4, instruction: { type: 'Left' } }, { distance: 4, instruction: { type: 'Right' } }, { from_index: -4, distance: 4 }, { from_index: 7.5, distance: 4 });
    });
    const { route } = readGeoapify(200, data);
    expect(route.steps.map((step) => step.at)).toEqual([0, 6, 6, 9, 9, 9, 9, 9]);
  });

  it('reads a start or an arrive met on the way as other', () => {
    const data = changed('plain', (feature) => {
      const steps = feature.properties.legs[0].steps;
      steps[1].instruction.type = 'DestinationReached';
      steps[2].instruction.type = 'StartAt';
    });
    expect(readGeoapify(200, data).route.steps.map((step) => step.kind)).toEqual(['start', 'other', 'other', 'arrive']);
  });

  it('gives a start and an arrive when the service sent no steps at all', () => {
    for (const steps of [[], undefined, 'none', [null, 7]]) {
      const data = changed('plain', (feature) => { feature.properties.legs[0].steps = steps; });
      expect(readGeoapify(200, data).route.steps).toEqual([{ kind: 'start', at: 0, metres: 417, name: '' }, { kind: 'arrive', at: 9, metres: 0, name: '' }]);
    }
    const noLegs = changed('plain', (feature) => { delete feature.properties.legs; });
    expect(readGeoapify(200, noLegs).route.steps.length).toBe(2);
    const onlyArrive = changed('plain', (feature) => { feature.properties.legs[0].steps = feature.properties.legs[0].steps.slice(3); });
    expect(readGeoapify(200, onlyArrive).route.steps.map((step) => step.kind)).toEqual(['start', 'arrive']);
  });

  it('reads a plain LineString too', () => {
    const data = changed('plain', (feature) => { feature.geometry = { type: 'LineString', coordinates: feature.geometry.coordinates[0] }; });
    expect(readGeoapify(200, data)).toEqual(readGeoapify(200, fixture('plain')));
  });

  it('rounds the distance and the time, with a floor of 1 m and 0 s', () => {
    const data = changed('plain', (feature) => { feature.properties.distance = 0.2; feature.properties.time = -3; });
    const { route } = readGeoapify(200, data);
    expect(route.metres).toBe(1);
    expect(route.seconds).toBe(0);
  });

  it('changes nothing given', () => {
    const data = fixture('scripts');
    const before = JSON.stringify(data);
    readGeoapify(200, data);
    expect(JSON.stringify(data)).toBe(before);
  });
});

describe('readGeoapify: no walking route', () => {
  it('refuses a ferry on a step, a ferry type and a ferry on the route, each alone', () => {
    expect(readGeoapify(200, fixtureText('ferry'))).toEqual({ ok: false, reason: 'none' });
    const flagOnly = changed('plain', (feature) => { feature.properties.legs[0].steps[1].ferry = true; });
    expect(readGeoapify(200, flagOnly)).toEqual({ ok: false, reason: 'none' });
    const routeOnly = changed('plain', (feature) => { feature.properties.ferry = true; });
    expect(readGeoapify(200, routeOnly)).toEqual({ ok: false, reason: 'none' });
  });

  it('refuses every ferry and transit type', () => {
    for (const type of NO_WALK) {
      const data = changed('plain', (feature) => { feature.properties.legs[0].steps[2].instruction.type = type; });
      expect(readGeoapify(200, data), type).toEqual({ ok: false, reason: 'none' });
    }
  });

  it('reads an empty features list as no route', () => {
    expect(readGeoapify(200, '{"type":"FeatureCollection","features":[]}')).toEqual({ ok: false, reason: 'none' });
  });

  it('says far for a route over 200000 m and takes one of exactly 200000 m', () => {
    const over = changed('plain', (feature) => { feature.properties.distance = 200000.6; });
    expect(readGeoapify(200, over)).toEqual({ ok: false, reason: 'far' });
    const at = changed('plain', (feature) => { feature.properties.distance = ROUTE_LIMITS.routeM + 0.4; });
    expect(readGeoapify(200, at).route.metres).toBe(200000);
  });
});

describe('readGeoapify: statuses', () => {
  it('maps each status to its reason and never reads the body of a failure', () => {
    const cases = [[401, 'setup'], [403, 'setup'], [429, 'busy'], [400, 'none'], [404, 'none'], [422, 'none'], [500, 'service'], [502, 'service'], [503, 'service'], [204, 'service'], [301, 'service'], [0, 'service'], [undefined, 'service']];
    for (const [status, reason] of cases) {
      expect(readGeoapify(status, fixtureText('plain')), String(status)).toEqual({ ok: false, reason });
      expect(readGeoapify(status, null), String(status)).toEqual({ ok: false, reason });
    }
  });
});

describe('readGeoapify: a broken body', () => {
  it('says service for what is no route answer', () => {
    const broken = [
      null, undefined, 7, '', 'not json', '<html>', '[]', '"text"', '{}', '{"features":{}}', '{"features":[null]}', '{"features":[7]}',
      '{"features":[{}]}', '{"features":[{"properties":{"distance":10,"time":5}}]}', '{"statusCode":400,"error":"Bad Request"}',
    ];
    for (const body of broken) expect(readGeoapify(200, body), String(body)).toEqual({ ok: false, reason: 'service' });
  });

  it('says service for a line that is missing, too short or holds what is no point', () => {
    const lines = [undefined, [], [[]], [[[34.5, 12.5]]], [[[34.5, 12.5], [34.5, '12.6']]], [[[34.5, 12.5], [34.5]]], [[[34.5, 12.5], null]], [[[34.5, 12.5], [34.5, 91]]], [[[34.5, 12.5], [181, 12.5]]], [[[34.5, 12.5], [34.5, null]]]];
    for (const coordinates of lines) {
      const data = changed('plain', (feature) => { feature.geometry.coordinates = coordinates; });
      expect(readGeoapify(200, data), JSON.stringify(coordinates)).toEqual({ ok: false, reason: 'service' });
    }
    const noGeometry = changed('plain', (feature) => { delete feature.geometry; });
    expect(readGeoapify(200, noGeometry)).toEqual({ ok: false, reason: 'service' });
  });

  it('says service for a distance or a time that is no number', () => {
    for (const [key, value] of [['distance', undefined], ['distance', '417'], ['distance', -1], ['time', undefined], ['time', '300']]) {
      const data = changed('plain', (feature) => { feature.properties[key] = value; });
      expect(readGeoapify(200, data), `${key} ${value}`).toEqual({ ok: false, reason: 'service' });
    }
  });
});
