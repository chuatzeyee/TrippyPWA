// The UI copy rule for stored text: no en or em dashes, no middle dots. Planner output and imported
// plans carry them ("Hotel Sosei Sapporo \u2013 MGallery", "21\u201323 Jan", "Fly to Sapporo \u00b7 Jingisukan").

/**
 * A range between numbers reads "21 to 23", a spaced dash or middle dot between words becomes a comma,
 * any other dash a hyphen.
 * @param {unknown} value
 * @returns {string}
 */
export function plainDashes(value) {
  return String(value ?? '')
    .replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, '$1 to $2')
    .replace(/\s+[\u2013\u2014\u00b7]\s+/g, ', ')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s*\u00b7\s*/g, ', ');
}
