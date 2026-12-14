// The only file that touches a canvas: it paints the drawing ops of art.js at run time, in the
// WebView, and returns the picture as PNG bytes for the bridge. Imported by main.js alone; tests
// use the fake painter of test-kit.js. White on black, in the 16 greys of the glasses.
import { greyPng, toGrey16 } from './png.js';
import { FACE_FAMILY } from './face.js';

// narrow: a condensed bold face where the WebView has one (iOS, Android, then desktop for the
// simulator). display: the bundled face of the large words, under the private family name face.js
// loads it by, drawn at its own weight; an op names it only once it has loaded (art-hero.js), and
// the narrow faces stand behind it all the same.
const NARROW = '"HelveticaNeue-CondensedBold", "Roboto Condensed", "Arial Narrow", "Liberation Sans Narrow", "Helvetica Neue", Arial, sans-serif';
const FACES = Object.freeze({
  narrow: NARROW,
  display: `"${FACE_FAMILY}", ${NARROW}`,
  sans: '"Helvetica Neue", Arial, sans-serif',
});
const SMALLEST_TEXT = 14;

const grey = (value) => `rgb(${value},${value},${value})`;

function roundedPath(ctx, x, y, w, h, radius) {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// An outline is drawn inside its box, so a shape never grows past the size the ops give it.
function shape(ctx, op, trace) {
  if (op.fill !== undefined && op.fill !== null) {
    trace(op.x, op.y, op.w, op.h, op.radius ?? 0);
    ctx.fillStyle = grey(op.fill);
    ctx.fill();
  }
  if (op.outline !== undefined && op.outline !== null) {
    const width = op.width ?? 1;
    trace(op.x + width / 2, op.y + width / 2, op.w - width, op.h - width, Math.max(0, (op.radius ?? 0) - width / 2));
    ctx.strokeStyle = grey(op.outline);
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function path(ctx, xy) {
  ctx.beginPath();
  ctx.moveTo(xy[0], xy[1]);
  for (let i = 2; i < xy.length; i += 2) ctx.lineTo(xy[i], xy[i + 1]);
}

function words(ctx, op) {
  const face = `${op.bold ? 'bold ' : ''}SIZEpx ${FACES[op.font] ?? FACES.sans}`;
  let size = op.size ?? 24;
  ctx.font = face.replace('SIZE', size);
  while (op.fit && size > SMALLEST_TEXT && ctx.measureText(op.text).width > op.fit) {
    size -= 2;
    ctx.font = face.replace('SIZE', size);
  }
  const anchor = op.anchor ?? 'la';
  ctx.textAlign = anchor[0] === 'm' ? 'center' : anchor[0] === 'r' ? 'right' : 'left';
  ctx.textBaseline = anchor[1] === 'm' ? 'middle' : anchor[1] === 's' ? 'alphabetic' : 'top';
  ctx.fillStyle = grey(op.fill ?? 255);
  ctx.fillText(op.text, op.x, op.y);
}

const DRAW = Object.freeze({
  rect: (ctx, op) => shape(ctx, op, (x, y, w, h, r) => roundedPath(ctx, x, y, w, h, r)),
  ellipse: (ctx, op) => shape(ctx, op, (x, y, w, h) => { ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, Math.max(0, w / 2), Math.max(0, h / 2), 0, 0, 2 * Math.PI); }),
  line: (ctx, op) => { path(ctx, op.xy); ctx.strokeStyle = grey(op.fill ?? 255); ctx.lineWidth = op.width ?? 1; ctx.stroke(); },
  poly: (ctx, op) => { path(ctx, op.xy); ctx.closePath(); ctx.fillStyle = grey(op.fill ?? 255); ctx.fill(); },
  text: words,
  // A pixel grid (art-brand.js): one pixel for every lit cell, so the mark is never smoothed.
  bits: (ctx, op) => {
    ctx.fillStyle = grey(op.fill ?? 255);
    op.rows.forEach((row, dy) => { for (let dx = 0; dx < row.length; dx += 1) if (row[dx] === '#') ctx.fillRect(op.x + dx, op.y + dy, 1, 1); });
  },
});

async function deflate(raw) {
  const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// A WebView without CompressionStream: the canvas's own PNG (colour with alpha) instead.
async function ownPng(canvas) {
  const blob = await new Promise((resolve, reject) => { canvas.toBlob((made) => (made ? resolve(made) : reject(new Error('no picture'))), 'image/png'); });
  return Array.from(new Uint8Array(await blob.arrayBuffer()));
}

export const painter = Object.freeze({
  /**
   * @param {{ w: number, h: number, ops: object[] }} picture
   * @returns {Promise<number[]>} PNG bytes
   */
  async paint({ w, h, ops }) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = grey(0);
    ctx.fillRect(0, 0, w, h);
    for (const op of ops) DRAW[op.op]?.(ctx, op);
    if (typeof CompressionStream !== 'function') return ownPng(canvas);
    const pixels = ctx.getImageData(0, 0, w, h).data;
    // The picture is grey, so one channel is the grey of the pixel.
    const greys = Uint8Array.from({ length: w * h }, (unused, i) => toGrey16(pixels[i * 4 + 1]));
    return greyPng(greys, w, h, deflate);
  },
});
