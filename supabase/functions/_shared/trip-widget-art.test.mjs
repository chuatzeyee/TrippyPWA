// The pictures of the Dashboard card: the grids, and the PNG made of them.
import { describe, it, expect } from 'vitest';
import { deflateSync, inflateSync } from 'node:zlib';
import { STRIP_PITCH, WIDGET_GRIDS, widgetPictures } from './trip-widget-art.mjs';

const ICONS = ['calendar', 'ticket', 'clock', 'warning', 'bed', 'flight', 'sun', 'pin', 'sunrise', 'hourglass', 'flag', 'suitcase', 'glasses', 'one', 'two', 'plus'];
const sizeOf = (picture) => { const bytes = Buffer.from(picture, 'base64'); return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]; };
// The pixel rows of a picture made here: one IDAT chunk, from byte 41 to the 16 bytes that end the file.
const pixels = (picture) => { const bytes = Buffer.from(picture, 'base64'); return inflateSync(bytes.subarray(41, bytes.length - 16)); };
const lit = (picture) => pixels(picture).filter((byte) => byte === 255).length;

describe('WIDGET_GRIDS', () => {
  it('holds the logo, the sixteen line icons and the blank, and nothing else', () => {
    expect(Object.keys(WIDGET_GRIDS)).toEqual(['lockup', ...ICONS, 'blank']);
  });

  it('is rectangular, of lit and dark cells only, and frozen', () => {
    for (const [name, grid] of Object.entries(WIDGET_GRIDS)) {
      expect(Object.isFrozen(grid), name).toBe(true);
      for (const row of grid) expect(row, name).toMatch(/^[#.]+$/);
      expect(new Set(grid.map((row) => row.length)).size, name).toBe(1);
    }
    expect(Object.isFrozen(WIDGET_GRIDS)).toBe(true);
  });

  it('draws the logo at 100 x 24 and every icon at 24 x 24', () => {
    expect([WIDGET_GRIDS.lockup[0].length, WIDGET_GRIDS.lockup.length]).toEqual([100, 24]);
    for (const name of [...ICONS, 'blank']) expect([WIDGET_GRIDS[name][0].length, WIDGET_GRIDS[name].length], name).toEqual([24, 24]);
  });

  it('lights something in every picture but the blank, and no two are the same', () => {
    for (const name of ['lockup', ...ICONS]) expect(WIDGET_GRIDS[name].join('').includes('#'), name).toBe(true);
    expect(WIDGET_GRIDS.blank.join('')).not.toContain('#');
    expect(new Set(Object.values(WIDGET_GRIDS).map((grid) => grid.join('\n'))).size).toBe(18);
  });
});

describe('widgetPictures', () => {
  const stored = widgetPictures();
  const packed = widgetPictures({ deflate: deflateSync });

  it('gives each grid as a base64 PNG of its size, with no prefix', () => {
    for (const art of [stored, packed]) {
      for (const [name, grid] of Object.entries(WIDGET_GRIDS)) {
        expect(art.picture(name), name).toMatch(/^iVBORw0KGgo[A-Za-z0-9+/]+=*$/);
        expect(sizeOf(art.picture(name)), name).toEqual([grid[0].length, grid.length]);
        expect(lit(art.picture(name)), name).toBe(grid.join('').split('#').length - 1);
      }
    }
  });

  it('gives the blank picture for a name that is not a grid', () => {
    for (const name of ['', 'nothing', 'constructor', 'toString', undefined, null, 7]) expect(stored.picture(name), String(name)).toBe(stored.picture('blank'));
  });

  it('stacks a strip of icons 28 rows apart: 24 x 80 for three, 24 x 52 for two', () => {
    expect(STRIP_PITCH).toBe(28);
    expect(sizeOf(stored.strip(['pin', 'pin', 'bed']))).toEqual([24, 80]);
    expect(sizeOf(packed.strip(['sunrise', 'bed']))).toEqual([24, 52]);
    const rows = pixels(stored.strip(['pin', '', 'bed']));
    const band = (from) => [...rows.subarray(from * 25, (from + 24) * 25)];
    expect(band(0)).toEqual([...pixels(stored.picture('pin'))]);
    expect(band(28)).toEqual([...pixels(stored.picture('blank'))]);
    expect(band(56)).toEqual([...pixels(stored.picture('bed'))]);
    expect(stored.strip(['', 'nothing', 'x'])).toBe(stored.strip(['blank', 'blank', 'blank']));
  });

  it('makes a picture once and gives the same string again', () => {
    expect(stored.picture('lockup')).toBe(stored.picture('lockup'));
    expect(stored.strip(['pin', 'bed', 'plus'])).toBe(stored.strip(['pin', 'bed', 'plus']));
    expect(Object.isFrozen(stored)).toBe(true);
  });

  it('is far smaller with a compressor, and holds the same pixels', () => {
    for (const name of Object.keys(WIDGET_GRIDS)) expect([...pixels(packed.picture(name))], name).toEqual([...pixels(stored.picture(name))]);
    const weight = (art) => Object.keys(WIDGET_GRIDS).reduce((sum, name) => sum + art.picture(name).length, 0);
    expect(weight(packed)).toBeLessThan(weight(stored) / 4);
  });

  it('stores the rows when the compressor throws, answers nothing or is not a function', () => {
    const broken = [() => { throw new Error('no zlib'); }, () => new Uint8Array(0), 'deflate', 7, {}];
    for (const deflate of broken) expect(widgetPictures({ deflate }).picture('pin')).toBe(stored.picture('pin'));
  });
});
