import { describe, it, expect } from 'vitest';
import { fakeBridge, fakeMeasure, fakeTime, fakePainter } from './test-kit.js';
import { createRenderer, toPage, FAILED_PAGE } from './render.js';
import { dayScreen, detailScreen } from './views.js';
import { winterAt, midMorning, factsOf, DRAWN, DOTS, VIEW } from './test-models.js';

const OLD_SPEC = {
  name: 'now', pages: 1, page: 0,
  containers: [
    { id: 1, name: 'head', kind: 'text', x: 4, y: 0, w: 500, h: 27, content: 'Day 2 of 5', capture: false },
    { id: 3, name: 'list', kind: 'list', x: 0, y: 30, w: 576, h: 204, items: ['One', 'Two'], capture: true },
    { id: 9, name: 'foot', kind: 'text', x: 4, y: 258, w: 568, h: 27, content: 'Synced', capture: false, color: 2 },
  ],
};

function setup(options = {}) {
  const time = fakeTime(1000);
  const bridge = fakeBridge({ time, ...options });
  const painter = fakePainter();
  const reports = [];
  const renderer = createRenderer(bridge, { painter, wait: time.wait, clock: time.clock, onImage: (report) => reports.push(report) });
  const since = (from) => bridge.calls.slice(from).map((call) => call.join(':'));
  return { time, bridge, painter, reports, renderer, since };
}
const day = (time, look = DRAWN) => dayScreen(winterAt('2027-02-09', time), VIEW, fakeMeasure, look);

describe('toPage', () => {
  it('gives a spec of the first version the page it always got', () => {
    expect(toPage(OLD_SPEC)).toEqual({
      containerTotalNum: 3,
      textObject: [
        { containerID: 1, containerName: 'head', xPosition: 4, yPosition: 0, width: 500, height: 27, borderWidth: 0, paddingLength: 0, isEventCapture: 0, content: 'Day 2 of 5' },
        { containerID: 9, containerName: 'foot', xPosition: 4, yPosition: 258, width: 568, height: 27, borderWidth: 0, paddingLength: 0, isEventCapture: 0, content: 'Synced', textColor: 2 },
      ],
      listObject: [{
        containerID: 3, containerName: 'list', xPosition: 0, yPosition: 30, width: 576, height: 204, borderWidth: 0, paddingLength: 0, isEventCapture: 1,
        itemContainer: { itemCount: 2, itemWidth: 576, isItemSelectBorderEn: 1, itemName: ['One', 'Two'] },
      }],
    });
  });

  it('carries borders, the item width and the image containers, and never a layer order', () => {
    const page = toPage(day('10:05'));
    expect(page.containerTotalNum).toBe(12);
    expect(page.textObject.find((box) => box.containerName === 'box')).toMatchObject({ borderWidth: 2, borderColor: 12, borderRadius: 8, content: ' ' });
    expect(page.imageObject).toEqual([
      { containerID: 14, containerName: 'logo', xPosition: 2, yPosition: 2, width: 24, height: 24 },
      { containerID: 10, containerName: 'status', xPosition: 382, yPosition: 4, width: 124, height: 20 },
      { containerID: 11, containerName: 'railA', xPosition: 62, yPosition: 30, width: 48, height: 111 },
      { containerID: 12, containerName: 'railB', xPosition: 62, yPosition: 141, width: 48, height: 111 },
    ]);
    expect(JSON.stringify(page)).not.toContain('zOrderIndex');
    expect(toPage(day('10:05', DOTS)).imageObject).toBeUndefined();
  });
});

describe('the renderer', () => {
  it('still draws the specs of the first version when made the old way', async () => {
    const bridge = fakeBridge();
    const renderer = createRenderer(bridge);
    expect(await renderer.draw(OLD_SPEC)).toBe(true);
    expect(await renderer.draw({ ...OLD_SPEC, containers: OLD_SPEC.containers.map((box) => (box.id === 1 ? { ...box, content: 'Day 3 of 5' } : box)) })).toBe(true);
    expect(await renderer.draw(day('10:05'))).toBe(true);
    await renderer.settled();
    expect(bridge.calls.map((call) => call.join(':'))).toEqual(['create', 'upgrade:head', 'rebuild']);
  });

  it('puts the text up first: a draw is done while its pictures are still on their way', async () => {
    const { renderer, since, reports, bridge } = setup();
    let open;
    const gate = new Promise((resolve) => { open = resolve; });
    const real = bridge.image.bind(bridge);
    bridge.image = async (data) => { await gate; return real(data); };
    expect(await renderer.draw(day('10:05'))).toBe(true);
    expect(since(0)).toEqual(['create']);
    expect(bridge.words().anames).toContain('Nagano to Matsumoto');
    open();
    await renderer.settled();
    expect(since(0)).toEqual(['create', 'image:logo', 'image:status', 'image:railA', 'image:railB']);
    expect(reports.map((report) => report.ok)).toEqual([true, true, true, true]);
  });

  it('a minute tick with the same layout only upgrades text and sends no picture', async () => {
    const { renderer, since, bridge } = setup();
    await renderer.draw(day('10:05'));
    await renderer.settled();
    const from = bridge.calls.length;
    await renderer.draw(day('10:06'));
    await renderer.settled();
    expect(since(from)).toEqual(['upgrade:clock', 'upgrade:anames']);
    expect(bridge.words().anames).toContain('In 34 min');
  });

  it('a row that passes moves the layout: one rebuild, then every picture again', async () => {
    const { renderer, since, bridge } = setup();
    await renderer.draw(day('10:05'));
    await renderer.settled();
    const from = bridge.calls.length;
    await renderer.draw(day('10:41'));
    await renderer.settled();
    expect(since(from)).toEqual(['rebuild', 'image:logo', 'image:status', 'image:railA', 'image:railB']);
  });

  it('after an upgrade in place only a picture whose content changed is sent', async () => {
    const { renderer, since, bridge } = setup();
    const model = midMorning();
    const detail = (key, more = {}) => detailScreen(model, { ...VIEW, facts: { ...factsOf(model, key), pairs: [], length: '', position: { n: 1, of: 2 }, ...more }, page: 0 }, fakeMeasure, DRAWN);
    await renderer.draw(detail('stop:b4'));
    await renderer.settled();
    const from = bridge.calls.length;
    // Another stop with the same facts: the time changes, the marks do not.
    await renderer.draw(detail('stop:b5'));
    await renderer.settled();
    expect(since(from).filter((call) => call.startsWith('image') || call === 'rebuild')).toEqual(['image:hero']);
    // With other facts the marks follow the time, and still nothing is made anew: a Stop page has one frame.
    const then = bridge.calls.length;
    await renderer.draw(detail('checkin:1', { length: 'About 1h' }));
    await renderer.settled();
    expect(since(then).filter((call) => call.startsWith('image') || call === 'rebuild')).toEqual(['image:hero', 'image:marks']);
  });

  it('a draw that changes nothing leaves the picture on its way alone: each is sent and reported once', async () => {
    const { renderer, since, reports, bridge } = setup();
    let open;
    const gate = new Promise((resolve) => { open = resolve; });
    const real = bridge.image.bind(bridge);
    bridge.image = async (data) => { bridge.calls.push(['asked', data.containerName]); await gate; return real(data); };
    await renderer.draw(day('10:05'));
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
    await renderer.draw(day('10:05'));
    await renderer.draw(day('10:05'));
    open();
    await renderer.settled();
    expect(since(0).filter((call) => call.startsWith('image'))).toEqual(['image:logo', 'image:status', 'image:railA', 'image:railB']);
    expect(reports.map((report) => report.name)).toEqual(['logo', 'status', 'railA', 'railB']);
  });

  it('forget makes the next draw a rebuild with its pictures, close a create', async () => {
    const { renderer, since, bridge } = setup();
    await renderer.draw(day('10:05'));
    await renderer.settled();
    renderer.forget();
    let from = bridge.calls.length;
    await renderer.draw(day('10:05'));
    await renderer.settled();
    expect(since(from)).toEqual(['rebuild', 'image:logo', 'image:status', 'image:railA', 'image:railB']);
    renderer.close();
    from = bridge.calls.length;
    await renderer.draw(day('10:05', DOTS));
    await renderer.settled();
    expect(since(from)).toEqual(['create']);
  });

  it('reports a failed picture, and the same day in dots mode then has none', async () => {
    const { renderer, reports, bridge, since } = setup();
    bridge.imageResult = false;
    await renderer.draw(day('10:05'));
    await renderer.settled();
    expect(reports.every((report) => report.ok === false)).toBe(true);
    expect(bridge.words().anames).toContain('Nagano to Matsumoto');
    const from = bridge.calls.length;
    await renderer.draw(day('10:05', DOTS));
    await renderer.settled();
    expect(since(from)).toEqual(['rebuild']);
    expect(bridge.page.imageObject).toBeUndefined();
  });

  it('only the latest spec waiting is drawn, and its pictures alone are reported', async () => {
    const { renderer, bridge, reports } = setup();
    const first = renderer.draw(day('10:05'));
    renderer.draw(day('10:06'));
    const last = renderer.draw(dayScreen(winterAt('2027-02-09', '10:05', { date: '2027-02-11' }), VIEW, fakeMeasure, DRAWN));
    await Promise.all([first, last]);
    await renderer.settled();
    expect(bridge.words().head).toContain('In 2 days');
    expect(bridge.calls.filter(([kind]) => kind === 'rebuild' || kind === 'create')).toHaveLength(2);
    expect(reports.length).toBeLessThanOrEqual(6);
  });

  it('a page the glasses refuse is replaced by the short failed line', async () => {
    const { renderer, bridge } = setup();
    await renderer.draw(day('10:05'));
    await renderer.settled();
    let refuse = true;
    const real = bridge.rebuild.bind(bridge);
    bridge.rebuild = async (page) => (refuse && page.containerTotalNum > 1 ? false : real(page));
    expect(await renderer.draw(day('10:41'))).toBe(false);
    expect(bridge.words()).toEqual({ failed: FAILED_PAGE.containers[0].content });
    refuse = false;
    expect(await renderer.draw(day('10:41'))).toBe(true);
    await renderer.settled();
    expect(bridge.pictures.size).toBe(4);
  });
});
