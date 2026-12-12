// A one-shot note for Settings: the section to open at. Another page writes it and goes to
// #/settings; the Settings page takes it (and so clears it) when it is built.
// ponytail: a note in sessionStorage, not a route. '#/settings/calendar' would be a link someone
// could keep, but the router matches the whole path and nothing needs such a link yet.
export const SETTINGS_SECTION_KEY = 'trippy_settings_section';
const SECTION_RE = /^[a-z][a-z-]{0,30}$/;

function sessionStore() {
  try { return globalThis.sessionStorage ?? null; } catch { return null; }
}

/**
 * Asks the next Settings page to open at one section.
 * @param {string} key the section's data-st-section value, 'calendar' for one
 * @param {Storage|null} [storage] for tests
 */
export function askSettingsSection(key, storage = sessionStore()) {
  try { if (SECTION_RE.test(String(key))) storage?.setItem(SETTINGS_SECTION_KEY, key); } catch { /* storage is closed: Settings opens at its top */ }
}

/**
 * The section that was asked for, once: reading it clears it.
 * @param {Storage|null} [storage] for tests
 * @returns {string} '' when nothing usable was asked for
 */
export function takeSettingsSection(storage = sessionStore()) {
  try {
    const key = storage?.getItem(SETTINGS_SECTION_KEY) ?? '';
    if (key) storage.removeItem(SETTINGS_SECTION_KEY);
    return SECTION_RE.test(key) ? key : '';
  } catch {
    return '';
  }
}
