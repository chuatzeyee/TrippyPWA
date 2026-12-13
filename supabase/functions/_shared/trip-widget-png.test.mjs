// A greyscale PNG from a pixel grid. Invented grids only.
import { describe, it, expect } from 'vitest';
import { deflateSync, inflateSync } from 'node:zlib';
import { base64, gridPng, stack } from './trip-widget-png.mjs';

const GRID = ['#--#-----#', '-##-------', '----------', '#########-'];
const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const u32 = (bytes, at) => Buffer.from(bytes).readUInt32BE(at);

// The chunks of a PNG: its length, its four letters and its data, one after another.
function chunks(bytes) {
  const all = Buffer.from(bytes);
  const out = [];
  for (let at = 8; at < all.length;) {
    const size = all.readUInt32BE(at);
    out.push({ type: all.toString('latin1', at + 4, at + 8), data: all.subarray(at + 8, at + 8 + size) });
    at += 12 + size;
  }
  return out;
}
const rowsOf = (bytes) => inflateSync(Buffer.concat(chunks(bytes).filter((chunk) => chunk.type === 'IDAT').map((chunk) => chunk.data)));
// What the pixel rows of a grid are at 8 bits: a filter byte of 0, then 255 or 0 a pixel.
const raw8 = (grid) => Buffer.from(grid.flatMap((row) => [0, ...Array.from(row, (cell) => (cell === '#' ? 255 : 0))]));

describe('gridPng', () => {
  it('writes the signature and a header of the width, the height, 8 bits and grey', () => {
    const png = gridPng(GRID);
    expect(png.slice(0, 8)).toEqual(SIGNATURE);
    expect(chunks(png).map((chunk) => chunk.type)).toEqual(['IHDR', 'IDAT', 'IEND']);
    const header = chunks(png)[0].data;
    expect([u32(header, 0), u32(header, 4)]).toEqual([10, 4]);
    expect([...header.subarray(8)]).toEqual([8, 0, 0, 0, 0]);
    expect(png.every((byte) => Number.isInteger(byte) && byte >= 0 && byte <= 255)).toBe(true);
  });

  it('stores the rows as they are without a compressor, and they inflate back', () => {
    expect([...rowsOf(gridPng(GRID))]).toEqual([...raw8(GRID)]);
  });

  it('holds the same rows, in fewer bytes, with a compressor passed in', () => {
    const wide = Array.from({ length: 24 }, (unused, y) => (y % 2 ? '#'.repeat(100) : '.'.repeat(100)));
    const packed = gridPng(wide, { deflate: deflateSync });
    expect([...rowsOf(packed)]).toEqual([...raw8(wide)]);
    expect(packed.length).toBeLessThan(gridPng(wide).length / 10);
  });

  it('packs 8 pixels a byte at 1 bit, the last byte of a row filled with dark', () => {
    const png = gridPng(GRID, { depth: 1 });
    expect(chunks(png)[0].data[8]).toBe(1);
    expect([...rowsOf(png)]).toEqual([0, 0b10010000, 0b01000000, 0, 0b01100000, 0, 0, 0, 0, 0, 0b11111111, 0b10000000]);
  });

  it('splits a picture past 65535 bytes of rows into more than one stored block', () => {
    const big = Array.from({ length: 700 }, () => '#'.repeat(100));
    expect([...rowsOf(gridPng(big))]).toEqual([...raw8(big)]);
  });

  it('changes nothing it is given', () => {
    const grid = Object.freeze([...GRID]);
    gridPng(grid);
    expect(grid).toEqual(GRID);
  });
});

describe('stack', () => {
  const icon = (mark) => Array.from({ length: 24 }, () => mark.repeat(24));

  it('gives 80 rows for 3 icons and 52 for 2: one every 28, the last ending the strip', () => {
    const three = stack([icon('#'), icon('#'), icon('#')], 28);
    expect(three).toHaveLength(80);
    expect(stack([icon('#'), icon('#')], 28)).toHaveLength(52);
    expect(stack([icon('#')], 28)).toHaveLength(24);
    expect(three.every((row) => row.length === 24)).toBe(true);
    const lit = three.map((row) => row[0] === '#');
    expect(lit.slice(0, 24).every(Boolean) && lit.slice(28, 52).every(Boolean) && lit.slice(56, 80).every(Boolean)).toBe(true);
    expect(lit.slice(24, 28).some(Boolean) || lit.slice(52, 56).some(Boolean)).toBe(false);
  });
});

describe('base64', () => {
  it('equals what Buffer writes, for every length of tail', () => {
    for (let size = 0; size < 70; size += 1) {
      const bytes = Array.from({ length: size }, (unused, i) => (i * 37 + size * 11) % 256);
      expect(base64(bytes), String(size)).toBe(Buffer.from(bytes).toString('base64'));
    }
    expect(base64(gridPng(GRID))).toBe(Buffer.from(gridPng(GRID)).toString('base64'));
  });
});
