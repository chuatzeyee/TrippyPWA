// The settings of the plugin. Three are fallbacks for something only the real glasses can answer:
// the rail as pictures or as text marks, how close two taps may be, and whether rows that have
// passed are dimmed. The fourth, Location, is a consent: off until the wearer switches it on, and
// only then is the phone asked where it is (position.js). The fifth, Directions, is a second consent
// on top of it: off until switched on, and in force only while Location is on too (directionsOn).
// Only then may a walking route be asked for, which sends a position (route.js). The sixth,
// Diagnostics, is a consent of its own, for testers: off until switched on, and only then is
// anything noted or sent about how the phone answers (diag.js). A record stored
// before any of them existed has no such key and reads as off. Pure. Changed on the phone page, kept in storage, read on every draw.
export const SETTINGS_KEY = 'trippy.g2.settings';

const CHOICES = Object.freeze({ rail: ['drawn', 'dots'], tapGap: [250, 400], dim: [true, false], location: [false, true], directions: [false, true], diagnostics: [false, true] });
export const DEFAULT_SETTINGS = Object.freeze({ v: 1, rail: 'drawn', tapGap: 250, dim: true, location: false, directions: false, diagnostics: false });

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const known = (name, value) => (CHOICES[name].includes(value) ? value : DEFAULT_SETTINGS[name]);

/** The settings in a stored text; anything missing or unknown reads as its default. */
export function parseSettings(text) {
  try {
    const value = JSON.parse(typeof text === 'string' ? text : '');
    if (!isObject(value) || value.v !== 1) return DEFAULT_SETTINGS;
    return { v: 1, rail: known('rail', value.rail), tapGap: known('tapGap', value.tapGap), dim: known('dim', value.dim), location: known('location', value.location), directions: known('directions', value.directions), diagnostics: known('diagnostics', value.diagnostics) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/**
 * A copy with one setting changed. A form hands its values over as text, so "400" and "false" are
 * read as what they spell. An unknown name or value gives the same object back.
 */
export function withSetting(settings, name, value) {
  if (!Object.hasOwn(CHOICES, name)) return settings;
  const wanted = CHOICES[name].find((choice) => choice === value || String(choice) === value);
  return wanted === undefined ? settings : { ...settings, [name]: wanted };
}

/**
 * What every screen is handed. `trouble` is the verdict of this session's picture sends
 * ('failed' or 'slow', see imageTrouble in images.js): with one, the rail is dots whatever is stored.
 * `face` says the display face has loaded (face.js): until it has, large words are drawn in the
 * face they had before. It is no setting: it is found out at every launch.
 */
export const lookOf = (settings, trouble, face = false) => ({ rail: settings.rail === 'drawn' && !trouble ? 'drawn' : 'dots', dim: settings.dim, face: face === true });

/** Whether a walking route may be asked for: Directions is in force only with Location on too. */
export const directionsOn = (settings) => settings?.location === true && settings?.directions === true;
