import { describe, it, expect } from 'vitest';
import { DEFAULT_SETTINGS, SETTINGS_KEY, parseSettings, withSetting, lookOf } from './settings.js';

describe('the settings', () => {
  it('default to a drawn rail, a 250 ms tap gap, dim passed rows and Location off', () => {
    expect(SETTINGS_KEY).toBe('trippy.g2.settings');
    expect(DEFAULT_SETTINGS).toEqual({ v: 1, rail: 'drawn', tapGap: 250, dim: true, location: false });
    expect(DEFAULT_SETTINGS.location).toBe(false);
    for (const text of ['', null, 'nonsense', '[]', '{"v":2,"rail":"dots"}', '{"v":2,"location":true}']) expect(parseSettings(text)).toEqual(DEFAULT_SETTINGS);
  });

  it('read each stored value, and any other value as the default', () => {
    expect(parseSettings('{"v":1,"rail":"dots","tapGap":400,"dim":false,"location":true}')).toEqual({ v: 1, rail: 'dots', tapGap: 400, dim: false, location: true });
    expect(parseSettings('{"v":1,"rail":"lines","tapGap":300,"dim":"no","more":1}')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{"v":1,"tapGap":"400"}')).toEqual(DEFAULT_SETTINGS);
  });

  it('a record stored by version 0.3.1 reads as Location off, with its three settings kept', () => {
    expect(parseSettings('{"v":1,"rail":"dots","tapGap":400,"dim":false}')).toEqual({ v: 1, rail: 'dots', tapGap: 400, dim: false, location: false });
  });

  it('Location is on for the stored true alone: no other value switches it on', () => {
    for (const value of ['"true"', '1', '"on"', 'null', '{}', '"yes"']) expect([value, parseSettings(`{"v":1,"location":${value}}`).location]).toEqual([value, false]);
    expect(parseSettings('{"v":1,"location":true}').location).toBe(true);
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

  it('Location is switched by the text a form hands over, and by nothing else', () => {
    const on = withSetting(DEFAULT_SETTINGS, 'location', 'true');
    expect(on).toEqual({ ...DEFAULT_SETTINGS, location: true });
    expect(DEFAULT_SETTINGS.location).toBe(false);
    expect(withSetting(on, 'location', 'false')).toEqual(DEFAULT_SETTINGS);
    expect(withSetting(DEFAULT_SETTINGS, 'location', true).location).toBe(true);
    for (const value of ['on', 'yes', '1', 1, null, undefined, 'TRUE']) expect(withSetting(DEFAULT_SETTINGS, 'location', value)).toBe(DEFAULT_SETTINGS);
  });

  it('the look falls back to dots for the session when the pictures gave trouble, and holds nothing of Location', () => {
    expect(lookOf(DEFAULT_SETTINGS, '')).toEqual({ rail: 'drawn', dim: true });
    expect(lookOf(DEFAULT_SETTINGS, 'slow')).toEqual({ rail: 'dots', dim: true });
    expect(lookOf({ ...DEFAULT_SETTINGS, rail: 'dots', dim: false, location: true }, '')).toEqual({ rail: 'dots', dim: false });
  });
});
