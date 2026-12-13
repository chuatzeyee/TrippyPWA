import { describe, it, expect } from 'vitest';
import { deflateSync, inflateSync, crc32 } from 'node:zlib';
import { greyPng, toGrey16 } from './png.js';

const deflate = async (raw) => new Uint8Array(deflateSync(raw));

describe('greyPng', () => {
  it('writes an 8 bit grey PNG whose rows inflate back to the pixels', async () => {
    const grey = Uint8Array.from([0, 17, 34, 255, 238, 221]);
    const bytes = await greyPng(grey, 3, 2, deflate);
    const buffer = Buffer.from(bytes);
    expect(bytes.slice(0, 8)).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(buffer.toString('latin1', 12, 16)).toBe('IHDR');
    expect([buffer.readUInt32BE(16), buffer.readUInt32BE(20), buffer[24], buffer[25]]).toEqual([3, 2, 8, 0]);
    expect(buffer.readUInt32BE(29)).toBe(crc32(buffer.subarray(12, 29)));
    const length = buffer.readUInt32BE(33);
    expect(buffer.toString('latin1', 37, 41)).toBe('IDAT');
    expect([...inflateSync(buffer.subarray(41, 41 + length))]).toEqual([0, 0, 17, 34, 0, 255, 238, 221]);
    expect(buffer.readUInt32BE(41 + length)).toBe(crc32(buffer.subarray(37, 41 + length)));
    expect(buffer.toString('latin1', buffer.length - 8, buffer.length - 4)).toBe('IEND');
  });

  it('rounds a grey to the 16 levels of the glasses', () => {
    expect([0, 8, 9, 128, 250, 255, 300, -4].map(toGrey16)).toEqual([0, 0, 17, 136, 255, 255, 255, 0]);
  });
});
