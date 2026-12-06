// The UI copy rule for stored text: no en or em dashes, no middle dots, no bullets. It is applied where
// text is drawn (plain-screen.js for the page, pdf-export.js for the PDF) and never to what is saved: the
// app reads routes and flights out of saved text by its dashes, and a tick is keyed by an item's wording.
// Planner output and imported
// plans carry them ("Hotel Sosei Sapporo \u2013 MGallery", "21\u201323 Jan", "Fly to Sapporo \u00b7 Jingisukan").

/** Any glyph the copy rule bans: a figure, en or em dash, a horizontal bar, a middle dot, a bullet. */
export const BANNED_GLYPH = /[\u2012-\u2015\u00b7\u2022]/;

/**
 * A range between numbers or after AM/PM reads "21 to 23", a spaced dash, middle dot or bullet between
 * words becomes a comma, a bullet in front of a list item is dropped, any other dash is a hyphen.
 * The katakana dot and the degree sign are other characters and are left alone.
 * @param {unknown} value
 * @returns {string}
 */
export function plainDashes(value) {
  return String(value ?? '')
    // A bullet or dot that opens a text or a line marks a list item, and one that ends a text marks nothing.
    .replace(/^[\u00b7\u2022]\s*(?=\S)/, '')
    .replace(/\n[ \t]*[\u00b7\u2022][ \t]*(?=\S)/g, '\n')
    .replace(/^\s*\u2022\s*$/, '')
    .replace(/\s*[\u00b7\u2022]$/, '')
    .replace(/(\d|\b[AaPp][Mm])\s*[\u2012-\u2015]\s*(?=\d)/g, '$1 to ')
    // Airport codes joined by a dash are a route: SIN to CTS.
    .replace(/\b([A-Z]{3})\s*[\u2012-\u2015]\s*(?=[A-Z]{3}\b)/g, '$1 to ')
    .replace(/\s+[\u2012-\u2015\u00b7\u2022]\s+/g, ', ')
    .replace(/[\u2012-\u2015]/g, '-')
    // Catalan spells l\u00b7l (Paral\u00b7lel): that dot is part of the word, not a separator.
    .replace(/(l)?\s*[\u00b7\u2022]\s*(l)?/gi, (all, before, after) => (before && after && all.length === 3 ? all : `${before ?? ''}, ${after ?? ''}`))
    .replace(/(?:,\s*){2,}/g, ', ');
}
