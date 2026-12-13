// The Dashboard card as packed: the layout and the manifest against the documented limits of the
// Even app (Widgets doc of 2026-12-05), and against the server's own model of the answer, so the
// two cannot drift. The CLI accepts a 33 byte default and a default with a bound field missing,
// so those are checked here.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { widgetManifest, WIDGET_PATH } from './widget-manifest.mjs';
import { CARD_KEYS } from '../src/card.js';
import { WIDGET_KEYS, widgetAnswer, widgetNotLinked } from '../../supabase/functions/_shared/trip-widget.mjs';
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
const namesOf = (view) => layout[view].textObject.map((box) => box.containerName);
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

  it.each(Object.keys(VIEWS))('%s: one to eight text boxes, counted, named once, inside the view, in whole lines', (view) => {
    const { textObject, imageObject, containerTotalNum, ...rest } = layout[view];
    expect(rest).toEqual({});
    expect(imageObject).toEqual([]);
    expect(textObject.length).toBeGreaterThanOrEqual(1);
    expect(textObject.length).toBeLessThanOrEqual(8);
    expect(containerTotalNum).toBe(textObject.length);
    expect(new Set(textObject.map((box) => box.containerID)).size).toBe(textObject.length);
    expect(new Set(namesOf(view)).size).toBe(textObject.length);
    for (const box of textObject) {
      expect(Object.keys(box).sort()).toEqual(['containerID', 'containerName', 'content', 'height', 'width', 'xPosition', 'yPosition']);
      for (const side of ['containerID', 'xPosition', 'yPosition', 'width', 'height']) expect(Number.isInteger(box[side])).toBe(true);
      expect(box.xPosition).toBeGreaterThanOrEqual(0);
      expect(box.yPosition).toBeGreaterThanOrEqual(0);
      expect(box.xPosition + box.width).toBeLessThanOrEqual(VIEWS[view].width);
      expect(box.yPosition + box.height).toBeLessThanOrEqual(VIEWS[view].height);
      expect(box.height % LINE).toBe(0);
      expect(box.height).toBeGreaterThanOrEqual(LINE);
      expect(bytes(box.content)).toBeLessThanOrEqual(32);
    }
  });

  it.each(Object.keys(VIEWS))('%s: no box lies over another', (view) => {
    const boxes = layout[view].textObject;
    const apart = (a, b) => a.xPosition + a.width <= b.xPosition || b.xPosition + b.width <= a.xPosition
      || a.yPosition + a.height <= b.yPosition || b.yPosition + b.height <= a.yPosition;
    const clashes = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => !apart(a, b)).map((b) => `${a.containerName} ${b.containerName}`));
    expect(clashes).toEqual([]);
  });

  it('the card holds the title, three labelled facts and the time; the expanded view the facts line and five rows', () => {
    expect(namesOf('card')).toEqual(['title', 'k1', 'v1', 'k2', 'v2', 'k3', 'v3', 'asof']);
    expect(namesOf('expanded')).toEqual(['title', 'facts', 'r1', 'r2', 'r3', 'r4', 'r5', 'asof']);
  });

  it('on the card a label is one line and its value two, in one column', () => {
    const box = Object.fromEntries(layout.card.textObject.map((entry) => [entry.containerName, entry]));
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
    expect(manifest.icon).toBeUndefined();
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

  it('maps every field of the answer by its own name, and binds every box of both views', () => {
    expect(Object.keys(manifest.data.responseMap)).toEqual(FIELDS);
    for (const field of FIELDS) expect(manifest.data.responseMap[field]).toBe(`$.${field}`);
    expect(Object.keys(manifest.bindings)).toEqual(FIELDS);
    for (const field of FIELDS) expect(manifest.bindings[field]).toEqual({ from: `data.${field}` });
    const boxes = new Set([...namesOf('card'), ...namesOf('expanded')]);
    expect(Object.keys(manifest.bindings).filter((name) => !boxes.has(name))).toEqual([]);
    expect([...boxes].filter((name) => !manifest.bindings[name])).toEqual([]);
  });

  it('first paint: Trip Syncing, a blank as one space, nothing over 32 bytes, nothing personal', () => {
    const blank = Object.fromEntries(FIELDS.map((field) => [field, ' ']));
    expect(manifest.defaultData.response).toEqual({ ...blank, title: 'Trippy', k1: 'Trip', v1: 'Syncing' });
    for (const text of Object.values(manifest.defaultData.response)) {
      expect(bytes(text)).toBeGreaterThanOrEqual(1);
      expect(bytes(text)).toBeLessThanOrEqual(32);
    }
  });
});

describe('the manifest against the answer of the function', () => {
  it('the model answers every state', () => {
    expect(Object.entries(ANSWERS).map(([state, answer]) => [state, answer.state])).toEqual(Object.keys(ANSWERS).map((state) => [state, state]));
  });

  it.each(Object.keys(ANSWERS))('%s: every mapped path finds display text within the live limit', (state) => {
    const answer = JSON.parse(JSON.stringify(ANSWERS[state]));
    expect(Object.keys(answer)).toEqual([...WIDGET_KEYS]);
    for (const [field, path] of Object.entries(manifest.data.responseMap)) {
      const text = picked(answer, path);
      expect(typeof text, `${state} ${field}`).toBe('string');
      expect(bytes(text)).toBeGreaterThanOrEqual(1);
      expect(bytes(text)).toBeLessThanOrEqual(512);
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
    expect(shown(ANSWERS['not-linked'], 'card').slice(0, 3)).toEqual(['Trippy', 'Glasses', 'Not linked']);
  });
});
