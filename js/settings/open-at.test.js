// The one-shot note that tells Settings which section to open at (js/settings/open-at.js).
import { describe, it, expect } from 'vitest';
import { SETTINGS_SECTION_KEY, askSettingsSection, takeSettingsSection } from './open-at.js';

function fakeStorage(start = {}) {
  const kept = new Map(Object.entries(start));
  return {
    getItem: (key) => (kept.has(key) ? kept.get(key) : null),
    setItem: (key, value) => { kept.set(key, String(value)); },
    removeItem: (key) => { kept.delete(key); },
    kept,
  };
}
const closedStorage = {
  getItem() { throw new Error('closed'); },
  setItem() { throw new Error('closed'); },
  removeItem() { throw new Error('closed'); },
};

describe('the Settings section to open at', () => {
  it('is handed over once', () => {
    const storage = fakeStorage();
    askSettingsSection('calendar', storage);
    expect(storage.kept.get(SETTINGS_SECTION_KEY)).toBe('calendar');
    expect(takeSettingsSection(storage)).toBe('calendar');
    expect(takeSettingsSection(storage)).toBe('');
  });
  it('answers nothing for a value that is not a section name', () => {
    expect(takeSettingsSection(fakeStorage({ [SETTINGS_SECTION_KEY]: '"] , body' }))).toBe('');
  });
  it('never throws with storage closed or missing', () => {
    expect(() => askSettingsSection('calendar', closedStorage)).not.toThrow();
    expect(takeSettingsSection(closedStorage)).toBe('');
    expect(takeSettingsSection(null)).toBe('');
  });
});

