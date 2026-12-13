// The Dashboard card as packed: the layout, the manifest, the samples and the icon against the
// documented limits of the Even app (Widgets doc of 2026-12-05), and against the server's own model
// of the answer, so the two cannot drift. The CLI accepts a 33 byte default, a default with a bound
// field missing and a sample picture it cannot decode, so those are checked here.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { widgetManifest, WIDGET_PATH } from './widget-manifest.mjs';
import { widgetSamples, stripGrid } from './widget-samples.mjs';
import { BRAND_GRIDS } from '../src/art-brand.js';
import { CARD_KEYS } from '../src/card.js';
import { WIDGET_KEYS, WIDGET_TEXT_KEYS, WIDGET_IMAGE_KEYS, widgetAnswer, widgetNotLinked } from '../../supabase/functions/_shared/trip-widget.mjs';
import { widgetTrip, at, SINGAPORE, TOKYO, WIDGET_TRIP_ID } from '../../supabase/functions/_shared/trip-widget.test-kit.mjs';
import { feedRequest, widgetQuery } from '../../supabase/functions/trip-calendar/glasses.mjs';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const TEMPLATE_TEXT = readFileSync(new URL('../widget.manifest.template.json', import.meta.url), 'utf8');
const layout = read('../public/widget/layout.json');
const ORIGIN = 'https://project.example';
const manifest = widgetManifest(JSON.parse(TEMPLATE_TEXT), ORIGIN);
const bytes = (text) => Buffer.byteLength(String(text), 'utf8');

const VIEWS = { card: { width: 352, height: 288 }, expanded: { width: 576, height: 288 } };
const LINE = 28;
const FIELDS = WIDGET_KEYS.filter((key) => key !== 'v' && key !== 'state');
const fixture = read('../public/widget/fixture.json');
const namesOf = (view) => layout[view].textObject.map((box) => box.containerName);
const picturesOf = (view) => layout[view].imageObject.map((box) => box.containerName);
const boxesOf = (view) => [...layout[view].textObject, ...layout[view].imageObject];

// A base64 PNG read back: its size and its pixels as a grid ('#' lit), for 8 bit grey without filters.
function readPng(base64) {
  const data = Buffer.from(base64, 'base64');
  if (data.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return null;
  const [w, h, depth, colour] = [data.readUInt32BE(16), data.readUInt32BE(20), data[24], data[25]];
  const parts = [];
  for (let at = 8; at < data.length;) {
    const size = data.readUInt32BE(at);
    if (data.subarray(at + 4, at + 8).toString('latin1') === 'IDAT') parts.push(data.subarray(at + 8, at + 8 + size));
    at += size + 12;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const grid = depth === 8 && colour === 0 && raw.length === (w + 1) * h
    ? Array.from({ length: h }, (unused, y) => Array.from(raw.subarray(y * (w + 1) + 1, (y + 1) * (w + 1)), (value) => (value ? '#' : '.')).join(''))
    : null;
  return { w, h, depth, colour, grid };
}
// The value a `$.name` path picks from an answer; undefined when the path is not that plain.
const picked = (answer, path) => (/^\$\.[A-Za-z0-9_]+$/.test(path) ? answer[path.slice(2)] : undefined);

// One answer of each state, from the server's model on its own invented trip.
const ANSWERS = {
  upcoming: widgetAnswer([widgetTrip()], { nowMs: at('2026-12-13', '14:05', SINGAPORE), zone: SINGAPORE }),
  live: widgetAnswer([widgetTrip()], { nowMs: at('2027-01-20', '13:02'), tripId: WIDGET_TRIP_ID, zone: SINGAPORE }),
  ended: widgetAnswer([widgetTrip()], { nowMs: at('2027-01-27', '09:10') }),
  'no-trip': widgetAnswer([], { nowMs: at('2026-12-13', '14:05') }),
  'not-linked': widgetNotLinked({ nowMs: at('2026-12-13', '14:05') }),
};

describe('layout.json', () => {
  it('has the two views and nothing else', () => {
    expect(Object.keys(layout).sort()).toEqual(['card', 'expanded']);
  });

  it.each(Object.keys(VIEWS))('%s: eight text boxes and four pictures, counted, named once, inside the view, text in whole lines', (view) => {
    const { textObject, imageObject, containerTotalNum, ...rest } = layout[view];
    expect(rest).toEqual({});
    expect(textObject).toHaveLength(8);
    expect(imageObject).toHaveLength(4);
    expect(containerTotalNum).toBe(textObject.length + imageObject.length);
    expect(new Set(boxesOf(view).map((box) => box.containerID)).size).toBe(12);
    expect(new Set(boxesOf(view).map((box) => box.containerName)).size).toBe(12);
    for (const box of boxesOf(view)) {
      for (const side of ['containerID', 'xPosition', 'yPosition', 'width', 'height']) expect(Number.isInteger(box[side])).toBe(true);
      expect(box.xPosition).toBeGreaterThanOrEqual(0);
      expect(box.yPosition).toBeGreaterThanOrEqual(0);
      expect(box.xPosition + box.width).toBeLessThanOrEqual(VIEWS[view].width);
      expect(box.yPosition + box.height).toBeLessThanOrEqual(VIEWS[view].height);
    }
    for (const box of textObject) {
      expect(Object.keys(box).sort()).toEqual(['containerID', 'containerName', 'content', 'height', 'width', 'xPosition', 'yPosition']);
      expect(box.height % LINE).toBe(0);
      expect(box.height).toBeGreaterThanOrEqual(LINE);
      expect(bytes(box.content)).toBeLessThanOrEqual(32);
    }
    // A picture box of the widget is 20 to 100 px a side, and has no content of its own.
    for (const box of imageObject) {
      expect(Object.keys(box).sort()).toEqual(['containerID', 'containerName', 'height', 'width', 'xPosition', 'yPosition']);
      for (const side of [box.width, box.height]) {
        expect(side).toBeGreaterThanOrEqual(20);
        expect(side).toBeLessThanOrEqual(100);
      }
    }
  });

  it.each(Object.keys(VIEWS))('%s: no box lies over another', (view) => {
    const boxes = boxesOf(view);
    const apart = (a, b) => a.xPosition + a.width <= b.xPosition || b.xPosition + b.width <= a.xPosition
      || a.yPosition + a.height <= b.yPosition || b.yPosition + b.height <= a.yPosition;
    const clashes = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => !apart(a, b)).map((b) => `${a.containerName} ${b.containerName}`));
    expect(clashes).toEqual([]);
  });

  it('the card holds the title, three labelled facts and the time; the expanded view the facts line and five rows', () => {
    expect(namesOf('card')).toEqual(['title', 'k1', 'v1', 'k2', 'v2', 'k3', 'v3', 'asof']);
    expect(namesOf('expanded')).toEqual(['title', 'facts', 'r1', 'r2', 'r3', 'r4', 'r5', 'asof']);
  });

  it('both views carry the Trippy logo, 100 by 24, at the top left; the card an icon beside each fact, the expanded view one beside the facts line and two strips beside the rows', () => {
    expect(picturesOf('card')).toEqual(['logo', 'i1', 'i2', 'i3']);
    expect(picturesOf('expanded')).toEqual(['logo', 'i1', 'e1', 'e2']);
    const box = (view) => Object.fromEntries(boxesOf(view).map((entry) => [entry.containerName, entry]));
    const [card, wide] = [box('card'), box('expanded')];
    for (const logo of [card.logo, wide.logo]) expect(logo).toMatchObject({ width: 100, height: 24, yPosition: 6 });
    for (const n of [1, 2, 3]) {
      expect(card[`i${n}`]).toMatchObject({ width: 24, height: 24, xPosition: card.logo.xPosition, yPosition: card[`k${n}`].yPosition + 2 });
      // A gutter between an icon and its label, as in the expanded view: they must not touch.
      expect(card[`k${n}`].xPosition - (card[`i${n}`].xPosition + 24)).toBeGreaterThanOrEqual(8);
      // The widest label (Tomorrow, 86 px in the firmware font) stays on one line.
      expect(card[`k${n}`].width).toBeGreaterThanOrEqual(90);
      // and stands clear of its value (8 px after the widest label), whose column still holds
      // "In 31 days   Wed 13 Jan" on one line (it wraps under 202 px).
      expect(card[`v${n}`].xPosition - (card[`k${n}`].xPosition + 86)).toBeGreaterThanOrEqual(8);
      expect(card[`v${n}`].width).toBeGreaterThanOrEqual(202);
    }
    expect(wide.i1).toMatchObject({ width: 24, height: 24, yPosition: wide.facts.yPosition + 2 });
    // A strip holds one 24 px icon every 28 px: three rows are 80 px, two are 52.
    expect(wide.e1).toMatchObject({ width: 24, height: 80, yPosition: wide.r1.yPosition + 2 });
    expect(wide.e2).toMatchObject({ width: 24, height: 52, yPosition: wide.r4.yPosition + 2 });
    expect([wide.r1, wide.r2, wide.r3, wide.r4, wide.r5].map((row) => row.yPosition - wide.r1.yPosition)).toEqual([0, 28, 56, 84, 112]);
  });

  it('on the card a label is one line and its value two, in one column', () => {
    const box = Object.fromEntries(layout.card.textObject.map((entry) => [entry.containerName, entry]));
    // A value of two lines ends clear of the last line of the card.
    expect(box.asof.yPosition - (box.v3.yPosition + box.v3.height)).toBeGreaterThanOrEqual(12);
    expect(box.k1.yPosition).toBeGreaterThanOrEqual(box.title.yPosition + box.title.height);
    for (const n of [1, 2, 3]) {
      expect(box[`k${n}`].height).toBe(LINE);
      expect(box[`v${n}`].height).toBe(2 * LINE);
      expect(box[`k${n}`].yPosition).toBe(box[`v${n}`].yPosition);
      expect(box[`v${n}`].xPosition).toBe(box.v1.xPosition);
    }
  });
});

describe('the manifest template', () => {
  it('names no project address and no code of a link', () => {
    expect(TEMPLATE_TEXT).not.toMatch(/https?:\/\//);
    expect(TEMPLATE_TEXT).not.toMatch(/[0-9a-f]{64}/);
    expect(TEMPLATE_TEXT.match(/FEED_ORIGIN/g)).toHaveLength(2);
  });

  it('is filled with an https origin only', () => {
    for (const bad of ['', 'http://127.0.0.1:8787', 'https://project.example/', 'project.example', null]) {
      expect(() => widgetManifest(JSON.parse(TEMPLATE_TEXT), bad)).toThrow();
    }
    expect(widgetManifest(JSON.parse(TEMPLATE_TEXT), 'http://127.0.0.1:8787', { preview: true }).data.endpoint).toBe(`http://127.0.0.1:8787${WIDGET_PATH}`);
    expect(JSON.stringify(manifest)).not.toContain('FEED_ORIGIN');
  });
});

describe('manifest.json', () => {
  it('points at the layout beside it', () => {
    expect(manifest.layout).toBe('layout.json');
  });

  it('asks one fixed https address every five minutes, with the fields older validators read', () => {
    expect(manifest.data.endpoint).toBe(`${ORIGIN}/functions/v1/trip-calendar/widget.json`);
    expect(new URL(manifest.data.endpoint).search).toBe('');
    expect(manifest.data.request.url).toBe(manifest.data.endpoint);
    expect(manifest.data.request.method).toBe('GET');
    expect(manifest.data.request.body).toBeUndefined();
    expect(Number.isInteger(manifest.data.interval)).toBe(true);
    expect(manifest.data.interval).toBeGreaterThanOrEqual(60);
    expect(manifest.data.interval).toBe(300);
    expect(manifest.interval).toEqual({ seconds: manifest.data.interval });
    expect(manifest.notify).toBeUndefined();
  });

  it('reads its three settings from the keys the plugin writes, none of them required', () => {
    expect(Object.keys(manifest.config)).toEqual(['t', 'trip', 'z']);
    expect(Object.values(manifest.config).map((entry) => entry.source.localStorage)).toEqual([CARD_KEYS.code, CARD_KEYS.trip, CARD_KEYS.zone]);
    for (const entry of Object.values(manifest.config)) expect(entry).toEqual({ type: 'string', source: { localStorage: expect.any(String) }, required: false });
    expect(manifest.defaultData.config).toEqual({});
  });

  it('sends each setting under the name the function reads', () => {
    expect(manifest.data.request.query).toEqual({ t: { from: 'config.t' }, trip: { from: 'config.trip' }, z: { from: 'config.z' } });
    const code = 'ab'.repeat(32);
    const asked = `${manifest.data.endpoint}?t=${code}&trip=${WIDGET_TRIP_ID}&z=${encodeURIComponent(TOKYO)}`;
    expect(feedRequest(asked)).toEqual({ kind: 'widget', token: code });
    expect(widgetQuery(asked)).toEqual({ tripId: WIDGET_TRIP_ID, zone: TOKYO });
    // Nothing stored yet: sent empty or left out, the request still reaches the card.
    for (const bare of [`${manifest.data.endpoint}?t=&trip=&z=`, manifest.data.endpoint]) {
      expect(feedRequest(bare)).toEqual({ kind: 'widget', token: '' });
      expect(widgetQuery(bare)).toEqual({ tripId: '', zone: '' });
    }
  });

  it('maps every field of the answer by its own name, and binds every box of both views, pictures too', () => {
    expect(FIELDS).toEqual([...WIDGET_TEXT_KEYS, ...WIDGET_IMAGE_KEYS]);
    expect([...WIDGET_IMAGE_KEYS]).toEqual(['logo', 'i1', 'i2', 'i3', 'e1', 'e2']);
    expect(Object.keys(manifest.data.responseMap)).toEqual(FIELDS);
    for (const field of FIELDS) expect(manifest.data.responseMap[field]).toBe(`$.${field}`);
    expect(Object.keys(manifest.bindings)).toEqual(FIELDS);
    for (const field of FIELDS) expect(manifest.bindings[field]).toEqual({ from: `data.${field}` });
    const boxes = new Set(Object.keys(VIEWS).flatMap((view) => boxesOf(view).map((box) => box.containerName)));
    expect(Object.keys(manifest.bindings).filter((name) => !boxes.has(name))).toEqual([]);
    expect([...boxes].filter((name) => !manifest.bindings[name])).toEqual([]);
  });
});

describe('the widget icon', () => {
  it('is named in the manifest by a bare file name, and is the 24 by 24 store icon beside the layout', () => {
    expect(manifest.icon).toBe('icon.png');
    const icon = readFileSync(new URL('../public/widget/icon.png', import.meta.url));
    expect(icon.equals(readFileSync(new URL('../icon.png', import.meta.url)))).toBe(true);
    expect([icon.readUInt32BE(16), icon.readUInt32BE(20)]).toEqual([24, 24]);
  });
});

describe('the samples: first paint and the Portal preview (defaultData), the Add widget card (fixture.json)', () => {
  const SAMPLES = { defaultData: manifest.defaultData, fixture };
  const sizeOf = (name) => {
    const box = Object.keys(VIEWS).flatMap(boxesOf).find((entry) => entry.containerName === name);
    return [box.width, box.height];
  };

  it('are the files the samples script writes: run node scripts/widget-samples.mjs after a grid or a sample changes', async () => {
    const made = await widgetSamples();
    expect(manifest.defaultData).toEqual(made.defaultData);
    expect(fixture).toEqual(made.fixture);
  });

  it.each(Object.keys(SAMPLES))('%s: every bound field is there and nothing else, with no settings', (name) => {
    expect(Object.keys(SAMPLES[name])).toEqual(['config', 'response']);
    expect(SAMPLES[name].config).toEqual({});
    expect(Object.keys(SAMPLES[name].response)).toEqual(FIELDS);
  });

  it.each(Object.keys(SAMPLES))('%s: every text is 1 to 32 bytes, invented, and says it is a sample', (name) => {
    const { response } = SAMPLES[name];
    for (const field of WIDGET_TEXT_KEYS) {
      expect(typeof response[field], field).toBe('string');
      expect(bytes(response[field]), field).toBeGreaterThanOrEqual(1);
      expect(bytes(response[field]), field).toBeLessThanOrEqual(32);
    }
    expect(response.asof).toBe('Sample card');
    expect(response.title).toBe('Kyoto in spring');
    expect(JSON.stringify(response)).not.toMatch(/https?:|[0-9a-f]{64}/);
  });

  it.each(Object.keys(SAMPLES))('%s: every picture is a grey PNG the size of its box (an invalid sample makes the whole widget vanish)', (name) => {
    for (const field of WIDGET_IMAGE_KEYS) {
      const value = SAMPLES[name].response[field];
      expect(value, field).toMatch(/^[A-Za-z0-9+/]+=*$/);
      const png = readPng(value);
      expect([field, png.w, png.h, png.depth, png.colour]).toEqual([field, ...sizeOf(field), 8, 0]);
    }
  });

  it('the sample before the trip shows the logo, the calendar, the ticket and the clock, and a strip of the row icons', () => {
    const { response } = manifest.defaultData;
    const grid = (field) => readPng(response[field]).grid;
    expect(grid('logo')).toEqual([...BRAND_GRIDS.lockup]);
    expect([grid('i1'), grid('i2'), grid('i3')]).toEqual([[...BRAND_GRIDS.calendar], [...BRAND_GRIDS.ticket], [...BRAND_GRIDS.clock]]);
    expect(grid('e1')).toEqual(stripGrid(['flight', 'bed', 'ticket']));
    expect(grid('e2')).toEqual(stripGrid(['ticket', 'ticket']));
    expect([response.k1, response.k2, response.k3]).toEqual(['Starts', 'To book', 'Book by']);
  });

  it('the fixture is the same trip under way: the sun, the pin and the hourglass, with Tonight as its last row', () => {
    const { response } = fixture;
    const grid = (field) => readPng(response[field]).grid;
    expect(grid('logo')).toEqual([...BRAND_GRIDS.lockup]);
    expect([grid('i1'), grid('i2'), grid('i3')]).toEqual([[...BRAND_GRIDS.sun], [...BRAND_GRIDS.pin], [...BRAND_GRIDS.hourglass]]);
    expect(grid('e1')).toEqual(stripGrid(['pin', 'pin', 'pin']));
    expect(grid('e2')).toEqual(stripGrid(['sunrise', 'bed']));
    expect([response.k1, response.k2, response.k3, response.r5]).toEqual(['Day', 'Next', 'Left', 'Tonight   Kamo River Inn']);
  });

  it('a strip stands one icon every 28 px, the last row 24 px high', () => {
    expect(stripGrid(['pin', 'bed', 'plus'])).toHaveLength(80);
    expect(stripGrid(['pin', 'bed'])).toHaveLength(52);
    expect(stripGrid(['pin', 'bed']).slice(28)).toEqual([...BRAND_GRIDS.bed]);
    expect(stripGrid(['pin', 'unknown']).slice(28)).toEqual([...BRAND_GRIDS.blank]);
  });
});

describe('the manifest against the answer of the function', () => {
  it('the model answers every state', () => {
    expect(Object.entries(ANSWERS).map(([state, answer]) => [state, answer.state])).toEqual(Object.keys(ANSWERS).map((state) => [state, state]));
  });

  it.each(Object.keys(ANSWERS))('%s: every mapped path finds display text within the live limit', (state) => {
    const answer = JSON.parse(JSON.stringify(ANSWERS[state]));
    expect(Object.keys(answer)).toEqual([...WIDGET_KEYS]);
    for (const field of WIDGET_TEXT_KEYS) {
      const text = picked(answer, manifest.data.responseMap[field]);
      expect(typeof text, `${state} ${field}`).toBe('string');
      expect(bytes(text)).toBeGreaterThanOrEqual(1);
      expect(bytes(text)).toBeLessThanOrEqual(512);
    }
    // Every picture path finds a PNG the size of the box it is bound to, never a missing key.
    for (const field of WIDGET_IMAGE_KEYS) {
      const png = readPng(picked(answer, manifest.data.responseMap[field]));
      const box = Object.keys(VIEWS).flatMap(boxesOf).find((entry) => entry.containerName === field);
      expect([state, field, png.w, png.h]).toEqual([state, field, box.width, box.height]);
    }
  });

  it('nothing the function sends for a box is left unmapped', () => {
    const mapped = new Set(Object.values(manifest.data.responseMap).map((path) => path.slice(2)));
    expect(WIDGET_KEYS.filter((key) => !mapped.has(key))).toEqual(['v', 'state']);
  });

  it('the cards in the spec come out of the mapped fields', () => {
    const shown = (answer, view) => namesOf(view).map((name) => picked(answer, manifest.data.responseMap[name]));
    expect(shown(ANSWERS.upcoming, 'card')).toEqual(['Northern Lakes Winter', 'Starts', 'In 31 days   Wed 13 Jan', 'To book', '7 of 10', 'Book by', '15 Dec Harbour Glass Museum timed entry tickets', 'As of 14:05 Sun 13 Dec']);
    expect(shown(ANSWERS.live, 'expanded').slice(0, 3)).toEqual(['Northern Lakes Winter', 'Day 8 of 14   Wed 20 Jan   Left 3 stops   6 days', '14:30   Old Brewery Museum and beer garden']);
    // The logo picture says Trippy now, so the title of a card without a trip is a blank.
    expect(shown(ANSWERS['not-linked'], 'card').slice(0, 3)).toEqual([' ', 'Glasses', 'Not linked']);
  });
});
