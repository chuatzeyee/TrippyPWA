// Draws a page spec (views.js) on the glasses through the bridge: one create at launch (and one
// more after the system closed the page), then a text upgrade in place when only words changed and
// a rebuild when the layout did. Draws run one at a time and only the latest spec waiting is drawn.
// A page the glasses refuse is replaced by one short fixed line, since a failed rebuild leaves the
// old page up. Text always goes first; the pictures of the page follow through images.js and never
// hold a draw back.
import { createImageSender } from './images.js';

const CREATED = 0;
const ALREADY_CREATED = 1;   // a second create (a dev hot reload): rebuild in its place, if that works

const defined = (pairs) => Object.fromEntries(Object.entries(pairs).filter(([, value]) => value !== undefined));
const frame = (box) => ({
  containerID: box.id, containerName: box.name, xPosition: box.x, yPosition: box.y, width: box.w, height: box.h,
});
const boxed = (box) => ({
  ...frame(box), borderWidth: box.border ?? 0, ...defined({ borderColor: box.borderColor, borderRadius: box.radius }),
  paddingLength: box.pad ?? 0, isEventCapture: box.capture ? 1 : 0,
});

/** A page spec as the plain object the SDK takes. Images count as containers of the page. */
export function toPage(spec) {
  const texts = spec.containers.filter((box) => box.kind === 'text');
  const lists = spec.containers.filter((box) => box.kind === 'list');
  const images = spec.images ?? [];
  return {
    containerTotalNum: spec.containers.length + images.length,
    textObject: texts.map((box) => ({ ...boxed(box), content: box.content, ...(box.color === undefined ? {} : { textColor: box.color }) })),
    ...(lists.length ? { listObject: lists.map((box) => ({
      ...boxed(box),
      itemContainer: { itemCount: box.items.length, itemWidth: box.itemWidth ?? box.w, isItemSelectBorderEn: 1, itemName: box.items },
    })) } : {}),
    ...(images.length ? { imageObject: images.map(frame) } : {}),
  };
}

export const FAILED_PAGE = Object.freeze({
  name: 'failed', pages: 1, page: 0,
  containers: [{ id: 1, name: 'failed', kind: 'text', x: 4, y: 0, w: 568, h: 27, content: 'Display   Failed', capture: true }],
});

// Everything of a page but its words and the content of its pictures: when this is the same, the
// words can change in place.
const layoutOf = (box) => [
  box.id, box.name, box.kind, box.x, box.y, box.w, box.h, box.capture, box.color, box.border, box.borderColor, box.radius, box.pad, box.itemWidth,
  ...(box.items ?? []),
].join('|');
const layoutsOf = (spec) => [...spec.containers.map(layoutOf), ...(spec.images ?? []).map((image) => layoutOf({ ...image, kind: 'image' }))];
const sameLayout = (a, b) => { const left = layoutsOf(a); const right = layoutsOf(b); return left.length === right.length && left.every((entry, i) => entry === right[i]); };

/**
 * @param {{ create: Function, rebuild: Function, upgrade: Function, image?: Function }} bridge
 * @param {object} [given]  without a painter no picture is sent (the text of the page still is)
 * @param {{ paint: Function }} [given.painter]  canvas.js, or a fake
 * @param {(ms: number) => Promise<void>} [given.wait]
 * @param {() => number} [given.clock]  milliseconds
 * @param {(report: { id: number, name: string, ok: boolean, ms: number }) => void} [given.onImage]
 *   called for every picture that landed or failed (see imageTrouble in images.js)
 * @returns {{ draw: (spec: object) => Promise<boolean>, forget: () => void, close: () => void, settled: () => Promise<void> }}
 *   draw resolves once the text is up (false when the page could not be shown); forget makes the
 *   next draw a full rebuild; close says the page is gone, so the next draw creates it again;
 *   settled resolves when no draw and no picture is on its way
 */
export function createRenderer(bridge, { painter = null, wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); }), clock = () => Date.now(), onImage } = {}) {
  const sender = painter ? createImageSender(bridge, { painter, wait, clock, onImage }) : null;
  let created = false;
  let shown = null;
  let wanted = null;
  let busy = null;

  async function upgrade(spec) {
    for (const [i, box] of spec.containers.entries()) {
      if (box.kind !== 'text' || box.content === shown.containers[i].content) continue;
      if (await bridge.upgrade({ containerID: box.id, containerName: box.name, content: box.content }) !== true) return false;
    }
    return true;
  }

  // 'upgraded' when the words changed in place, 'rebuilt' when the page was made anew, '' on a refusal.
  async function put(spec) {
    if (!created) {
      sender?.forget();
      const result = await bridge.create(toPage(spec));
      if (result === CREATED) { created = true; return 'rebuilt'; }
      if (result !== ALREADY_CREATED) return '';
      // "Already created" also comes back for other refusals (no glasses yet): only a rebuild that
      // works proves there is a page, and without one the next draw tries create again.
      if (await bridge.rebuild(toPage(spec)) !== true) return '';
      created = true;
      return 'rebuilt';
    }
    if (shown && sameLayout(shown, spec) && await upgrade(spec)) return 'upgraded';
    // The page is made anew: the pictures of the old one stop here, and one on its way says nothing.
    sender?.forget();
    return await bridge.rebuild(toPage(spec)) === true ? 'rebuilt' : '';
  }

  async function paint(spec) {
    try {
      const how = await put(spec);
      if (how) {
        shown = spec;
        // Not awaited: the pictures follow the text.
        sender?.send(spec.images ?? [], { all: how === 'rebuilt' });
        return true;
      }
    } catch { /* drawn as a failure below */ }
    shown = null;
    sender?.forget();
    try {
      if (created) await bridge.rebuild(toPage(FAILED_PAGE));
    } catch { /* nothing more can be drawn */ }
    return false;
  }

  async function pump() {
    let ok = true;
    while (wanted) {
      const spec = wanted;
      wanted = null;
      ok = await paint(spec);
    }
    // Cleared here, in the same step that found nothing waiting: a draw asked for between the end
    // of the loop and a later callback would join a pump that has already stopped, and be lost.
    busy = null;
    return ok;
  }

  return {
    draw(spec) {
      wanted = spec;
      busy ??= pump();
      return busy;
    },
    forget() { shown = null; sender?.forget(); },
    close() { created = false; shown = null; wanted = null; sender?.forget(); },
    async settled() {
      // A picture that lands may ask for another draw, which sends again: wait until both are still.
      for (;;) {
        while (busy) await busy;
        const sending = sender?.settled();
        await sending;
        if (!busy && sender?.settled() === sending) return;
      }
    },
  };
}
