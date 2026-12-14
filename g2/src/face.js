// The display face of the plugin: the large time and words of the glasses pages are drawn in a
// bundled font (src/fonts, Google Sans Flex under the SIL Open Font License, see README.md and
// public/fonts/OFL.txt). This loads it from the bytes in the bundle: no request leaves the phone.
// Pure, with the parts of the browser passed in. It never rejects and never waits past its limit:
// until it says true the pictures use the face they had before (art-hero.js).
// The family has a private name: a phone that has a face of the real name must not hide a load
// that failed, and the plugin does not present itself under that name.
export const FACE_FAMILY = 'Trippy Display';
/** What the font set is asked: the largest size the plugin draws. */
export const FACE_CHECK = `60px "${FACE_FAMILY}"`;
export const FACE_WAIT_MS = 400;

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// The bytes of the file: a data address or plain base64 (what the bundler inlines), or bytes as they are.
function bufferOf(bytes) {
  if (bytes instanceof ArrayBuffer) return bytes;
  if (ArrayBuffer.isView(bytes)) return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  if (typeof bytes !== 'string') throw new TypeError('no font');
  const text = atob(bytes.startsWith('data:') ? bytes.slice(bytes.indexOf(',') + 1) : bytes);
  if (!text) throw new TypeError('empty font');
  return Uint8Array.from(text, (char) => char.charCodeAt(0)).buffer;
}

/**
 * @param {object} given
 * @param {string|ArrayBuffer|Uint8Array} given.bytes  the font file
 * @param {Function} given.FontFace                    the constructor of the browser
 * @param {{ add: Function, check: Function }} given.fonts  the font set of the page
 * @param {number} [given.timeoutMs]                   how long the answer may take
 * @param {(ms: number) => Promise<unknown>} [given.wait]
 * @param {() => void} [given.onLate]  called once when the face loads after the limit has passed
 * @returns {Promise<boolean>} true only when the face is loaded and the font set confirms it
 */
export function loadDisplayFace({ bytes, FontFace, fonts, timeoutMs = FACE_WAIT_MS, wait = sleep, onLate = () => {} } = {}) {
  let done = false;
  let timedOut = false;
  const attempt = (async () => {
    if (typeof FontFace !== 'function' || typeof fonts?.add !== 'function' || typeof fonts?.check !== 'function') return false;
    const face = new FontFace(FACE_FAMILY, bufferOf(bytes), { weight: '400' });
    await face.load();
    fonts.add(face);
    return fonts.check(FACE_CHECK) === true;
  })().catch(() => false);
  attempt.then((ok) => {
    done = true;
    if (!ok || !timedOut) return;
    try { onLate(); } catch { /* a listener never undoes a load */ }
  });
  // The wait starts now, beside the load. A wait that cannot even start is a limit already passed.
  let waiting = null;
  try { waiting = wait(timeoutMs); } catch { /* no timer: no waiting */ }
  const limit = Promise.resolve(waiting).catch(() => null).then(() => { timedOut = !done; return false; });
  return Promise.race([attempt, limit]);
}
