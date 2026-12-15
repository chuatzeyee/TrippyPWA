// Sends the pictures of a page to the glasses, after its text is up. One at a time, starts at least
// 100 ms apart (the pace the Even docs ask for). The bytes of a picture are kept by its content, and
// a picture already on the glasses, or on its way there, with the same content is not sent again.
// A newer page cancels the sends still waiting; only a page made anew (a rebuild) silences the one
// on its way. Every other send that ends is reported, so the plugin can fall back to dots.
export const PACE_MS = 100;
export const SLOW_MS = 1000;
const KEPT = 24;

const keyOf = (image) => `${image.w}|${image.h}|${JSON.stringify(image.ops)}`;

/**
 * Whether the pictures are worth keeping this session: one failed send, or two slower than a
 * second, says no. Pure: fold every report of onImage into the state.
 * @param {{ slow: number, verdict: ''|'failed'|'slow' }} [state]
 * @param {{ ok: boolean, ms: number }} report
 */
export function imageTrouble(state = { slow: 0, verdict: '' }, report) {
  if (state.verdict) return state;
  if (!report.ok) return { ...state, verdict: 'failed' };
  const slow = state.slow + (report.ms > SLOW_MS ? 1 : 0);
  return { slow, verdict: slow >= 2 ? 'slow' : '' };
}

/**
 * @param {{ image: (data: object) => Promise<boolean> }} bridge
 * @param {object} given
 * @param {{ paint: (picture: { w: number, h: number, ops: object[] }) => Promise<number[]> }} given.painter
 * @param {(ms: number) => Promise<void>} given.wait
 * @param {() => number} given.clock  milliseconds
 * @param {(report: { id: number, name: string, ok: boolean, ms: number }) => void} [given.onImage]
 */
export function createImageSender(bridge, { painter, wait, clock, onImage = () => {} }) {
  const kept = new Map();   // content -> bytes
  const shown = new Map();  // container id -> content now on the glasses
  let run = 0;              // raised by every newer list of pictures: stops the sends not yet started
  let made = 0;             // raised when the page was made anew: a send on its way then says nothing
  let flying = null;        // { id, key } of the send on its way to the page now up
  let lastStart = -Infinity;
  let busy = Promise.resolve();

  async function bytesOf(image, key) {
    if (kept.has(key)) return kept.get(key);
    const bytes = await painter.paint({ w: image.w, h: image.h, ops: image.ops });
    kept.set(key, bytes);
    if (kept.size > KEPT) kept.delete(kept.keys().next().value);
    return bytes;
  }

  async function sendOne(image, mine) {
    const key = keyOf(image);
    const page = made;
    let ok = false;
    let ms = 0;
    let started = false;
    try {
      const imageData = await bytesOf(image, key);
      const early = PACE_MS - (clock() - lastStart);
      if (early > 0) await wait(early);
      if (mine !== run) return;
      lastStart = clock();
      flying = { id: image.id, key };
      started = true;
      ok = await bridge.image({ containerID: image.id, containerName: image.name, imageData }) === true;
      ms = clock() - lastStart;
    } catch {
      ok = false;
    }
    // A page that was made anew meanwhile says nothing about pictures: its container may be gone.
    // Nor does a picture that could not be painted for a list no longer wanted.
    if (page !== made || (!started && mine !== run)) return;
    flying = null;
    if (ok) shown.set(image.id, key);
    try {
      onImage({ id: image.id, name: image.name, ok, ms });
    } catch { /* a listener never stops the sends */ }
  }

  function renew() {
    run += 1;
    made += 1;
    flying = null;
    shown.clear();
  }

  return {
    /**
     * Sends what the page needs. `all` after a rebuild (the glasses hold no picture any more);
     * without it only a picture whose content changed, or that never landed, is sent, and one
     * already on its way with the same content is left to land. A picture that landed and is being
     * replaced by one on its way is sent again when it is wanted again.
     */
    send(images, { all = false } = {}) {
      if (all) renew();
      else run += 1;
      const mine = run;
      // A picture on its way to a container is what that container will hold: the one that landed
      // there before counts as shown only while nothing else is on its way to it.
      const todo = images.filter((image) => (flying?.id === image.id ? flying.key !== keyOf(image) : shown.get(image.id) !== keyOf(image)));
      busy = busy.then(async () => {
        for (const image of todo) {
          if (mine !== run) return;
          // It may have landed while this list waited its turn.
          if (shown.get(image.id) === keyOf(image)) continue;
          await sendOne(image, mine);
        }
      });
      return busy;
    },
    /** Stops the sends still waiting (one already on its way lands and is reported). */
    cancel() { run += 1; },
    /** The glasses hold no picture any more. */
    forget: renew,
    /** Resolves when nothing is being sent. */
    settled: () => busy,
  };
}
