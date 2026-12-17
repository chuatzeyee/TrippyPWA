// Public transport for the glasses plugin: lines a timetable does not name. The feed Transitous
// holds for the Sapporo subway gives each ride the number of its trip where the line should be
// and no line name (seen 17 December 2026), so the line is read from where the run starts and
// ends. Pure (tested in route-transit-motis.test.mjs): nothing given is changed.
// ponytail: one city, three lines, by the names of six end stations. A run that turns short of
// both ends of its line (none is in the timetable seen) reads as no line; another city with the
// same gap would be another table here.

const SAPPORO_AGENCY = "札幌市交通局";

/** The lines of the Sapporo subway and the end stations of each, in Latin script and as the signs write them. */
export const SAPPORO_LINES = Object.freeze([
  Object.freeze({ line: "N", lineName: "Namboku Line", ends: Object.freeze(["asabu", "makomanai", "麻生", "真駒内"]) }),
  Object.freeze({ line: "T", lineName: "Tozai Line", ends: Object.freeze(["miyanosawa", "shinsapporo", "宮の沢", "新さっぽろ"]) }),
  Object.freeze({ line: "H", lineName: "Toho Line", ends: Object.freeze(["sakaemachi", "fukuzumi", "栄町", "福住"]) }),
]);

// "Shin-Sapporo", "SHINSAPPORO" and a name with its region in brackets all read alike.
const fold = (name) => (typeof name === "string" ? name.normalize("NFKC").replace(/[(（][^)）]*[)）]/g, "").toLowerCase().replace(/[\s\-']/g, "") : "");

/**
 * The line of a Sapporo subway run, from the names of the stations it starts and ends at.
 * @param {unknown} agency  the operator as the timetable names it
 * @param {unknown[]} ends  the first and the last stop of the run, either may be missing
 * @returns {{ line: string, lineName: string, mode: 'subway' } | null} null for another
 *   operator, or when the ends name no line or two
 */
export function sapporoLine(agency, ends) {
  if (typeof agency !== "string" || !agency.includes(SAPPORO_AGENCY) || !Array.isArray(ends)) return null;
  const names = ends.map(fold).filter((name) => name !== "");
  const found = SAPPORO_LINES.filter((entry) => names.some((name) => entry.ends.includes(name)));
  return found.length === 1 ? { line: found[0].line, lineName: found[0].lineName, mode: "subway" } : null;
}
