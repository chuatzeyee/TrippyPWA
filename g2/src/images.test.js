import { describe, it, expect } from 'vitest';
import { fakeBridge, fakeTime, fakePainter } from './test-kit.js';
import { createImageSender, imageTrouble, PACE_MS } from './images.js';

const PAGE = { imageObject: [10, 11, 12].map((id) => ({ containerID: id, containerName: `p${id}` })) };
const picture = (id, ops = [{ op: 'rect', x: id, y: 0, w: 2, h: 2, fill: 255 }]) => ({ id, name: `p${id}`, x: 0, y: 0, w: 48, h: 111, ops });

async function setup({ onImage } = {}) {
  const time = fakeTime(5000);
  const bridge = fakeBridge({ time });
  await bridge.rebuild(PAGE);
  const painter = fakePainter();
  const reports = [];
  const sender = createImageSender(bridge, { painter, wait: time.wait, clock: time.clock, onImage: onImage ?? ((report) => reports.push(report)) });
  const sent = () => bridge.calls.filter(([kind]) => kind === 'image').map(([, name]) => name);
  return { time, bridge, painter, reports, sender, sent };
}

describe('the image sender', () => {
  it('sends each picture once, in order, and reports how long each took', async () => {
    const { bridge, sender, reports, sent } = await setup();
    bridge.imageDelayMs = 140;
    await sender.send([picture(10), picture(11)], { all: true });
    expect(sent()).toEqual(['p10', 'p11']);
    expect(reports).toEqual([{ id: 10, name: 'p10', ok: true, ms: 140 }, { id: 11, name: 'p11', ok: true, ms: 140 }]);
    expect(bridge.pictures.get('p10')).toEqual([48, 111, expect.any(Number)]);
  });

  it('starts sends at least 100 ms apart', async () => {
    const { time, bridge, sender } = await setup();
    bridge.imageDelayMs = 30;
    await sender.send([picture(10), picture(11), picture(12)], { all: true });
    expect(time.waits).toEqual([PACE_MS - 30, PACE_MS - 30]);
    bridge.imageDelayMs = 250;
    time.waits.length = 0;
    await sender.send([picture(10), picture(11)], { all: true });
    expect(time.waits).toEqual([PACE_MS - 30]);
  });

  it('does not send an unchanged picture again, and paints a content only once', async () => {
    const { sender, painter, sent } = await setup();
    await sender.send([picture(10), picture(11)], { all: true });
    await sender.send([picture(10), picture(11)]);
    expect(sent()).toEqual(['p10', 'p11']);
    await sender.send([picture(10), picture(11, [{ op: 'rect', x: 1, y: 1, w: 9, h: 9, fill: 90 }])]);
    expect(sent()).toEqual(['p10', 'p11', 'p11']);
    expect(painter.painted).toHaveLength(3);
  });

  it('sends everything again after a rebuild, from the kept bytes', async () => {
    const { sender, painter, sent } = await setup();
    await sender.send([picture(10), picture(11)], { all: true });
    await sender.send([picture(10), picture(11)], { all: true });
    expect(sent()).toEqual(['p10', 'p11', 'p10', 'p11']);
    expect(painter.painted).toHaveLength(2);
    sender.forget();
    await sender.send([picture(10)]);
    expect(sent()).toHaveLength(5);
  });

  it('keeps the bytes of 24 contents at most', async () => {
    const { sender, painter } = await setup();
    for (let n = 0; n < 26; n += 1) await sender.send([picture(10, [{ op: 'rect', x: n, y: 0, w: 1, h: 1, fill: 255 }])]);
    expect(painter.painted).toHaveLength(26);
    await sender.send([picture(10, [{ op: 'rect', x: 0, y: 0, w: 1, h: 1, fill: 255 }])]);
    expect(painter.painted).toHaveLength(27);
    await sender.send([picture(10, [{ op: 'rect', x: 25, y: 0, w: 1, h: 1, fill: 255 }])]);
    expect(painter.painted).toHaveLength(27);
  });

  it('reports a refused send and tries that picture again next time', async () => {
    const { bridge, sender, reports, sent } = await setup();
    bridge.imageResult = false;
    await sender.send([picture(10)], { all: true });
    expect(reports).toEqual([{ id: 10, name: 'p10', ok: false, ms: 0 }]);
    bridge.imageResult = true;
    await sender.send([picture(10)]);
    expect(sent()).toEqual(['p10', 'p10']);
    expect(reports.at(-1).ok).toBe(true);
  });

  it('reports a painter or a bridge that throws as a failed send', async () => {
    const { bridge, sender, reports } = await setup();
    bridge.image = async () => { throw new Error('gone'); };
    await sender.send([picture(10)], { all: true });
    expect(reports).toEqual([{ id: 10, name: 'p10', ok: false, ms: 0 }]);
    const time = fakeTime();
    const broken = [];
    const other = createImageSender(bridge, { painter: { paint: async () => { throw new Error('no canvas'); } }, wait: time.wait, clock: time.clock, onImage: (report) => broken.push(report) });
    await other.send([picture(11)], { all: true });
    expect(broken).toEqual([{ id: 11, name: 'p11', ok: false, ms: 0 }]);
  });

  it('a newer page cancels the sends still waiting and silences the one on its way', async () => {
    const { bridge, sender, reports, sent } = await setup();
    let release;
    const real = bridge.image.bind(bridge);
    bridge.image = (data) => (data.containerName === 'p10' ? new Promise((resolve) => { release = () => resolve(false); bridge.calls.push(['image', 'p10']); }) : real(data));
    const first = sender.send([picture(10), picture(11)], { all: true });
    for (let turn = 0; turn < 20 && !release; turn += 1) await Promise.resolve();
    const second = sender.send([picture(12)], { all: true });
    release();
    await Promise.all([first, second]);
    expect(sent()).toEqual(['p10', 'p12']);
    expect(reports).toEqual([{ id: 12, name: 'p12', ok: true, ms: 0 }]);
  });

  it('a picture that landed is sent again when another is on its way to its container (Busy, Finding, Busy)', async () => {
    const { bridge, sender } = await setup();
    const a = picture(10, [{ op: 'rect', x: 1, y: 0, w: 2, h: 2, fill: 255 }]);
    const b = picture(10, [{ op: 'rect', x: 2, y: 0, w: 2, h: 2, fill: 255 }]);
    await sender.send([a], { all: true });
    const real = bridge.image.bind(bridge);
    let release;
    let held = 0;
    bridge.image = (data) => { held += 1; return held === 1 ? new Promise((resolve) => { release = () => resolve(real(data)); }) : real(data); };
    const second = sender.send([b]);
    for (let turn = 0; turn < 20 && !release; turn += 1) await Promise.resolve();
    // The answer came while B was on its way: the page wants A again.
    const third = sender.send([a]);
    release();
    await Promise.all([second, third]);
    expect(held).toBe(2);
    expect(bridge.pictures.get('p10')).toEqual(await (async () => { const fresh = await setup(); await fresh.sender.send([a], { all: true }); return fresh.bridge.pictures.get('p10'); })());
  });

  it('a picture painted in the fallback face is not taken for the same words in the display face', async () => {
    const { sender, painter, bridge } = await setup();
    const hero = (font) => picture(10, [{ op: 'text', ...font, text: '10:40', x: 28, y: 50, anchor: 'ls', size: 60, fit: 176, fill: 255 }]);
    await sender.send([hero({ font: 'narrow', bold: true })], { all: true });
    const fallback = bridge.pictures.get('p10');
    // The face loads: the same words are painted again and sent again.
    await sender.send([hero({ font: 'display' })]);
    expect(painter.painted).toHaveLength(2);
    expect(bridge.pictures.get('p10')).not.toBe(fallback);
    expect(painter.opsOf(bridge.pictures.get('p10'))[0].font).toBe('display');
    // A page in the old face again (a word the file has no letters for) gets the old bytes back, not the new ones.
    await sender.send([hero({ font: 'narrow', bold: true })]);
    expect(painter.painted).toHaveLength(2);
    expect(bridge.pictures.get('p10')).toBe(fallback);
  });

  it('cancel stops what waits, and a listener that throws stops nothing', async () => {
    const quiet = await setup({ onImage: () => { throw new Error('listener'); } });
    await quiet.sender.send([picture(10), picture(11)], { all: true });
    expect(quiet.sent()).toEqual(['p10', 'p11']);
    const { sender, sent } = await setup();
    const waiting = sender.send([picture(10), picture(11)], { all: true });
    sender.cancel();
    await waiting;
    await sender.settled();
    expect(sent()).toEqual([]);
  });
});

describe('imageTrouble', () => {
  const fold = (reports) => reports.reduce(imageTrouble, undefined);

  it('one failed send is enough', () => {
    expect(fold([{ ok: true, ms: 120 }, { ok: false, ms: 0 }]).verdict).toBe('failed');
  });

  it('two sends slower than a second, not one', () => {
    expect(fold([{ ok: true, ms: 1400 }, { ok: true, ms: 200 }]).verdict).toBe('');
    expect(fold([{ ok: true, ms: 1400 }, { ok: true, ms: 200 }, { ok: true, ms: 1001 }]).verdict).toBe('slow');
    expect(fold([{ ok: true, ms: 1000 }, { ok: true, ms: 1000 }]).verdict).toBe('');
  });

  it('a verdict stays', () => {
    expect(fold([{ ok: false, ms: 0 }, { ok: true, ms: 5000 }, { ok: true, ms: 5000 }]).verdict).toBe('failed');
  });
});
