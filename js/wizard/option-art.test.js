import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { optionArt, hasOptionArt } from './option-art.js';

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
});
