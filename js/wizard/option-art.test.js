import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { optionArt, hasOptionArt, glyph } from './option-art.js';

describe('option drawings', () => {
  it('every interest of the wizard and both companions have one', () => {
    const source = readFileSync(new URL('./wizard.js', import.meta.url), 'utf8');
    const list = source.match(/const INTERESTS = \[([\s\S]*?)\];/)[1];
    const interests = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(interests.length).toBeGreaterThan(10);
    for (const name of [...interests, 'elders', 'children']) expect(hasOptionArt(name), name).toBe(true);
  });

  it('is hidden from screen readers, and empty for a name it does not know', () => {
    expect(optionArt('UNESCO Sites')).toMatch(/^<svg class="opt-art" viewBox="0 0 48 48" aria-hidden="true"/);
    expect(optionArt('<img onerror=1>')).toBe('');
    expect(optionArt('constructor')).toBe('');
  });

  it('every card of the wizard that held an emoji has a drawing, and the wizard holds no emoji', () => {
    const cards = ['dates', 'surprise', 'off-peak', 'peak', 'sweet-spot', 'backpacker', 'comfortable', 'luxury',
      'hostel', 'hotel', 'boutique', 'apartment', 'resort', 'ryokan', 'economy', 'premium', 'business',
      'morning', 'afternoon', 'evening', 'redeye', 'any-time', 'direct', '1 stop', 'any-route',
      'ferry', 'bus', 'train', 'drive', 'travelers', 'wallet', 'gauge', 'briefcase', 'target'];
    for (const name of cards) expect(hasOptionArt(name), name).toBe(true);
    const source = readFileSync(new URL('./wizard.js', import.meta.url), 'utf8');
    for (const [, name] of source.matchAll(/glyph\('([a-z]+)'/g)) expect(glyph(name), name).not.toBe('');
    expect(source).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{2604}\u{2606}-\u{26FF}\u{2708}\u{2728}]/u);
  });
});
