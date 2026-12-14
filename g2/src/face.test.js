// Loading the display face: true only when it is really there, false on every failure, never a throw.
import { describe, it, expect } from 'vitest';
import { loadDisplayFace, FACE_FAMILY, FACE_CHECK } from './face.js';

const DATA = `data:font/woff2;base64,${btoa('wOF2 invented bytes')}`;
const tick = () => new Promise((resolve) => { setTimeout(resolve, 0); });

function parts({ load = async (face) => face, check = () => true, throwOnNew = false } = {}) {
  const made = [];
  const added = [];
  const checks = [];
  class FakeFace {
    constructor(family, source, descriptors) {
      if (throwOnNew) throw new Error('no fonts here');
      Object.assign(this, { family, source, descriptors });
      made.push(this);
    }
    load() { return load(this); }
  }
  const fonts = { add: (face) => { added.push(face); }, check: (font) => { checks.push(font); return check(font); } };
  // A wait that never ends unless the test ends it.
  let end = () => {};
  const wait = (ms) => new Promise((resolve) => { end = () => resolve(ms); });
  return { made, added, checks, FontFace: FakeFace, fonts, wait, timeout: () => end() };
}

describe('loadDisplayFace', () => {
  it('makes one face under the private family name from the bytes, adds it and asks the font set', async () => {
    const kit = parts();
    await expect(loadDisplayFace({ bytes: DATA, FontFace: kit.FontFace, fonts: kit.fonts, wait: kit.wait })).resolves.toBe(true);
    expect(FACE_FAMILY).toBe('Trippy Display');
    expect(kit.made).toHaveLength(1);
    expect(kit.made[0]).toMatchObject({ family: 'Trippy Display', descriptors: { weight: '400' } });
    expect(new TextDecoder().decode(kit.made[0].source)).toBe('wOF2 invented bytes');
    expect(kit.added).toEqual(kit.made);
    expect(kit.checks).toEqual(['60px "Trippy Display"']);
    expect(FACE_CHECK).toBe('60px "Trippy Display"');
  });

  it('takes bytes as they are too', async () => {
    const kit = parts();
    const bytes = new Uint8Array([1, 2, 3]);
    await expect(loadDisplayFace({ bytes, FontFace: kit.FontFace, fonts: kit.fonts, wait: kit.wait })).resolves.toBe(true);
    expect(Array.from(new Uint8Array(kit.made[0].source))).toEqual([1, 2, 3]);
  });

  it('is false when the load is refused, when the constructor throws, and when the font set says no', async () => {
    const refused = parts({ load: async () => { throw new Error('bad font'); } });
    await expect(loadDisplayFace({ bytes: DATA, ...refused })).resolves.toBe(false);
    expect(refused.added).toEqual([]);
    const thrown = parts({ throwOnNew: true });
    await expect(loadDisplayFace({ bytes: DATA, ...thrown })).resolves.toBe(false);
    const unsure = parts({ check: () => false });
    await expect(loadDisplayFace({ bytes: DATA, ...unsure })).resolves.toBe(false);
    const broken = parts({ check: () => { throw new Error('no font set'); } });
    await expect(loadDisplayFace({ bytes: DATA, ...broken })).resolves.toBe(false);
  });

  it('is false, and makes no face, when the font file is missing or is no font data', async () => {
    for (const bytes of [undefined, null, '', 'data:font/woff2;base64,', 'not base64 at all !!', 42, {}]) {
      const kit = parts();
      await expect(loadDisplayFace({ bytes, FontFace: kit.FontFace, fonts: kit.fonts, wait: kit.wait })).resolves.toBe(false);
      expect([String(bytes), kit.made.length]).toEqual([String(bytes), 0]);
    }
  });

  it('is false without the parts of a browser, and with no argument at all', async () => {
    await expect(loadDisplayFace({ bytes: DATA })).resolves.toBe(false);
    await expect(loadDisplayFace({ bytes: DATA, FontFace: parts().FontFace })).resolves.toBe(false);
    await expect(loadDisplayFace()).resolves.toBe(false);
  });

  it('does not wait past its limit: false then, and a load that ends well later is reported once', async () => {
    let finish = () => {};
    const kit = parts({ load: (face) => new Promise((resolve) => { finish = () => resolve(face); }) });
    const late = [];
    const loading = loadDisplayFace({ bytes: DATA, FontFace: kit.FontFace, fonts: kit.fonts, wait: kit.wait, timeoutMs: 400, onLate: () => { late.push('late'); } });
    kit.timeout();
    await expect(loading).resolves.toBe(false);
    expect(late).toEqual([]);
    finish();
    await tick();
    expect(late).toEqual(['late']);
    expect(kit.added).toHaveLength(1);
    finish();
    await tick();
    expect(late).toEqual(['late']);
  });

  it('a load that ends in time is not reported as late, and a late failure is not reported at all', async () => {
    const quick = parts();
    const late = [];
    await expect(loadDisplayFace({ bytes: DATA, FontFace: quick.FontFace, fonts: quick.fonts, wait: quick.wait, onLate: () => { late.push('late'); } })).resolves.toBe(true);
    quick.timeout();
    await tick();
    expect(late).toEqual([]);
    let fail = () => {};
    const slow = parts({ load: () => new Promise((resolve, reject) => { fail = () => reject(new Error('bad')); }) });
    const loading = loadDisplayFace({ bytes: DATA, FontFace: slow.FontFace, fonts: slow.fonts, wait: slow.wait, onLate: () => { late.push('late'); } });
    slow.timeout();
    await expect(loading).resolves.toBe(false);
    fail();
    await tick();
    expect(late).toEqual([]);
  });

  it('a listener that throws changes nothing', async () => {
    let finish = () => {};
    const kit = parts({ load: (face) => new Promise((resolve) => { finish = () => resolve(face); }) });
    const loading = loadDisplayFace({ bytes: DATA, FontFace: kit.FontFace, fonts: kit.fonts, wait: kit.wait, onLate: () => { throw new Error('listener'); } });
    kit.timeout();
    await expect(loading).resolves.toBe(false);
    finish();
    await tick();
  });
});
