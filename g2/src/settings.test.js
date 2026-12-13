import { describe, it, expect } from 'vitest';
import { DEFAULT_SETTINGS, SETTINGS_KEY, parseSettings, withSetting, lookOf } from './settings.js';

describe('the three settings', () => {
  it('default to a drawn rail, a 250 ms tap gap and dim passed rows', () => {
    expect(SETTINGS_KEY).toBe('trippy.g2.settings');
    expect(DEFAULT_SETTINGS).toEqual({ v: 1, rail: 'drawn', tapGap: 250, dim: true });
    for (const text of ['', null, 'nonsense', '[]', '{"v":2,"rail":"dots"}']) expect(parseSettings(text)).toEqual(DEFAULT_SETTINGS);
  });

  it('read each stored value, and any other value as the default', () => {
    expect(parseSettings('{"v":1,"rail":"dots","tapGap":400,"dim":false}')).toEqual({ v: 1, rail: 'dots', tapGap: 400, dim: false });
    expect(parseSettings('{"v":1,"rail":"lines","tapGap":300,"dim":"no","more":1}')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{"v":1,"tapGap":"400"}')).toEqual(DEFAULT_SETTINGS);
  });

  it('change one at a time into a new object, refusing unknown names and values', () => {
    const next = withSetting(DEFAULT_SETTINGS, 'tapGap', 400);
    expect(next).toEqual({ ...DEFAULT_SETTINGS, tapGap: 400 });
    expect(DEFAULT_SETTINGS.tapGap).toBe(250);
    expect(withSetting(next, 'tapGap', '250')).toEqual(DEFAULT_SETTINGS);   // a form hands text over
    expect(withSetting(next, 'dim', 'false')).toEqual({ ...next, dim: false });
    expect(withSetting(next, 'rail', 'neon')).toBe(next);
    expect(withSetting(next, 'colour', 'red')).toBe(next);
  });

  it('the look falls back to dots for the session when the pictures gave trouble', () => {
    expect(lookOf(DEFAULT_SETTINGS, '')).toEqual({ rail: 'drawn', dim: true });
    expect(lookOf(DEFAULT_SETTINGS, 'slow')).toEqual({ rail: 'dots', dim: true });
    expect(lookOf({ ...DEFAULT_SETTINGS, rail: 'dots', dim: false }, '')).toEqual({ rail: 'dots', dim: false });
  });
});
