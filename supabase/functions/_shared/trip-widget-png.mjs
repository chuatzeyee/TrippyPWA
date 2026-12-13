// A greyscale PNG from a pixel grid, in plain JS, for the pictures of the Dashboard card of the
// glasses. Without a compressor the pixel rows go into stored (uncompressed) deflate blocks, so it
// is pure and synchronous and loads in Deno, Node and a browser alike; with one passed in
// (node:zlib deflateSync) the same picture is a few hundred bytes. No canvas, no clock, no
// storage, no network, and nothing given is changed.
const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const CRC = Array.from({ length: 256 }, (unused, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (bytes) => { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const u32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const chunk = (type, data) => { const body = [...[...type].map((ch) => ch.charCodeAt(0)), ...data]; return [...u32(data.length), ...body, ...u32(crc(body))]; };
function adler(bytes) { let a = 1; let b = 0; for (const v of bytes) { a = (a + v) % 65521; b = (b + a) % 65521; } return ((b << 16) | a) >>> 0; }

/** zlib stream of stored blocks (each at most 65535 bytes). */
function stored(raw) {
  const out = [0x78, 0x01];
  for (let at = 0; at < raw.length || at === 0; at += 65535) {
    const part = raw.slice(at, at + 65535);
    const last = at + 65535 >= raw.length ? 1 : 0;
    out.push(last, part.length & 255, part.length >>> 8, ~part.length & 255, (~part.length >>> 8) & 255, ...part);
  }
  return [...out, ...u32(adler(raw))];
}

/**
 * @param {string[]} grid  rows of equal length; '#' is lit, anything else dark
 * @param {{ depth?: 1|8, deflate?: (raw: Uint8Array) => ArrayLike<number> }} [given]
 *   depth 8 (one byte a pixel, 0 or 255) is the form the owner's glasses already take from the
 *   plugin; depth 1 is a sixth of the size and unproven in the Even app. deflate: a zlib stream
 *   compressor (node:zlib deflateSync); without one the rows are stored as they are.
 * @returns {number[]} the bytes of a greyscale PNG (colour type 0)
 */
export function gridPng(grid, { depth = 8, deflate = null } = {}) {
  const h = grid.length;
  const w = grid[0].length;
  const raw = [];
  for (const row of grid) {
    raw.push(0);   // filter: none
    if (depth === 8) { for (let x = 0; x < w; x += 1) raw.push(row[x] === '#' ? 255 : 0); continue; }
    for (let x = 0; x < w; x += 8) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit += 1) byte = (byte << 1) | (row[x + bit] === '#' ? 1 : 0);
      raw.push(byte);
    }
  }
  const packed = deflate ? Array.from(deflate(Uint8Array.from(raw))) : stored(raw);
  return [...SIGNATURE, ...chunk('IHDR', [...u32(w), ...u32(h), depth, 0, 0, 0, 0]), ...chunk('IDAT', packed), ...chunk('IEND', [])];
}

/**
 * Grids one under another (same width), for an icon strip: each starts `pitch` rows under the one
 * before, and the last one ends the strip, so 3 icons of 24 rows at 28 make 80 rows and 2 make 52.
 * @param {string[][]} grids
 * @param {number} pitch
 * @returns {string[]}
 */
export function stack(grids, pitch) {
  const dark = '-'.repeat(grids[0][0].length);
  const padded = (grid) => [...grid, ...Array.from({ length: Math.max(0, pitch - grid.length) }, () => dark)].slice(0, pitch);
  return [...grids.slice(0, -1).flatMap(padded), ...grids[grids.length - 1]];
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
/** Base64 without btoa or Buffer. */
export function base64(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[n >>> 18] + B64[(n >>> 12) & 63] + (i + 1 < bytes.length ? B64[(n >>> 6) & 63] : '=') + (i + 2 < bytes.length ? B64[n & 63] : '=');
  }
  return out;
}
