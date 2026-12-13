// A greyscale PNG from grey pixels: 8 bits a pixel, no alpha, the form of picture the glasses were
// seen to take in the simulator. Pure but for the compressor, which is passed in (the WebView's
// CompressionStream in canvas.js, zlib in the tests).
const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const CRC_TABLE = Array.from({ length: 256 }, (unused, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc(bytes) {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const uint32 = (value) => [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];

function chunk(type, data) {
  const body = [...[...type].map((char) => char.charCodeAt(0)), ...data];
  return [...uint32(data.length), ...body, ...uint32(crc(body))];
}

/** The 16 greys of the glasses, as 8 bit values. */
export const toGrey16 = (value) => Math.round(Math.min(255, Math.max(0, value)) / 17) * 17;

/**
 * @param {ArrayLike<number>} grey  w * h values, 0 to 255, row by row
 * @param {number} w
 * @param {number} h
 * @param {(raw: Uint8Array) => Promise<Uint8Array>} deflate  zlib stream compression
 * @returns {Promise<number[]>} the bytes of the PNG
 */
export async function greyPng(grey, w, h, deflate) {
  const raw = new Uint8Array((w + 1) * h);
  for (let y = 0; y < h; y += 1) {
    // Each row starts with filter type 0 (none).
    for (let x = 0; x < w; x += 1) raw[y * (w + 1) + 1 + x] = grey[y * w + x];
  }
  const packed = await deflate(raw);
  const header = [...uint32(w), ...uint32(h), 8, 0, 0, 0, 0];
  return [...SIGNATURE, ...chunk('IHDR', header), ...chunk('IDAT', packed), ...chunk('IEND', [])];
}
