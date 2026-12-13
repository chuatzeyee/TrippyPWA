// Draws a page spec (screens.js) on the glasses through the bridge: one create at launch (and one
// more after the system closed the page), then a text upgrade when only words changed and a
// rebuild when the layout did. Draws run one at a time
// and only the latest spec waiting is drawn. A page the glasses refuse is replaced by one short
// fixed line, since a failed rebuild leaves the old page up.
const CREATED = 0;
const ALREADY_CREATED = 1;   // a second create (a dev hot reload): rebuild in its place, if that works

const frame = (box) => ({
  containerID: box.id, containerName: box.name, xPosition: box.x, yPosition: box.y, width: box.w, height: box.h,
  borderWidth: 0, paddingLength: 0, isEventCapture: box.capture ? 1 : 0,
});

/** A page spec as the plain object the SDK takes. */
export function toPage(spec) {
  const texts = spec.containers.filter((box) => box.kind === 'text');
  const lists = spec.containers.filter((box) => box.kind === 'list');
  return {
    containerTotalNum: spec.containers.length,
    textObject: texts.map((box) => ({ ...frame(box), content: box.content, ...(box.color === undefined ? {} : { textColor: box.color }) })),
    ...(lists.length ? { listObject: lists.map((box) => ({
      ...frame(box),
      itemContainer: { itemCount: box.items.length, itemWidth: box.w, isItemSelectBorderEn: 1, itemName: box.items },
    })) } : {}),
  };
}

export const FAILED_PAGE = Object.freeze({
  name: 'failed', pages: 1, page: 0,
  containers: [{ id: 1, name: 'failed', kind: 'text', x: 4, y: 0, w: 568, h: 27, content: 'Display   Failed', capture: true }],
});

const layoutOf = (box) => [box.id, box.name, box.kind, box.x, box.y, box.w, box.h, box.capture, box.color, ...(box.items ?? [])].join('|');
const sameLayout = (a, b) => a.containers.length === b.containers.length && a.containers.every((box, i) => layoutOf(box) === layoutOf(b.containers[i]));

/**
 * @param {{ create: Function, rebuild: Function, upgrade: Function }} bridge
 * @returns {{ draw: (spec: object) => Promise<boolean>, forget: () => void, close: () => void }}
 *   draw resolves false when the page could not be shown; forget makes the next draw a full
 *   rebuild; close says the page is gone, so the next draw creates it again
 */
export function createRenderer(bridge) {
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

  async function put(spec) {
    if (!created) {
      const result = await bridge.create(toPage(spec));
      if (result === CREATED) { created = true; return true; }
      if (result !== ALREADY_CREATED) return false;
      // "Already created" also comes back for other refusals (no glasses yet): only a rebuild that
      // works proves there is a page, and without one the next draw tries create again.
      if (await bridge.rebuild(toPage(spec)) !== true) return false;
      created = true;
      return true;
    }
    if (shown && sameLayout(shown, spec) && await upgrade(spec)) return true;
    return await bridge.rebuild(toPage(spec)) === true;
  }

  async function paint(spec) {
    try {
      if (await put(spec)) { shown = spec; return true; }
    } catch { /* drawn as a failure below */ }
    shown = null;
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
    return ok;
  }

  return {
    draw(spec) {
      wanted = spec;
      busy ??= pump().finally(() => { busy = null; });
      return busy;
    },
    forget() { shown = null; },
    close() { created = false; shown = null; wanted = null; },
  };
}
