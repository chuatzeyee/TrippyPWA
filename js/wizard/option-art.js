// Line drawings for the options of the planning wizard: one for each interest and one for each
// kind of companion. Each is the inside of a 48 by 48 SVG, drawn with the ink of the tile; the parts
// of class "oa" are filled with the accent and those of class "os" are drawn in it. Static markup written here, never built from input.
const A = 'class="oa"';
const S = 'class="os"';

const ART = Object.freeze({
  'Museums': `<path ${A} d="M6 18 24 8l18 10Z"/><path d="M6 18 24 8l18 10ZM8 22h32M12 22v13M20 22v13M28 22v13M36 22v13M7 36h34M5 40h38"/>`,
  'UNESCO Sites': `<path ${A} d="M20.500 19v-7h7v7Z"/><path d="M5 40h38M9 40v-7h30v7M14 33v-7h20v7M18 26v-7h12v7M20.500 19v-7h7v7M19 12h10M21.500 40V26M26.500 40V26"/>`,
  'Markets': `<path ${A} d="M8 18l3-8h26l3 8Z"/><path d="M8 18l3-8h26l3 8M8 18a4 4 0 0 0 8 0 4 4 0 0 0 8 0 4 4 0 0 0 8 0 4 4 0 0 0 8 0M11 22v18M37 22v18M11 31h26M7 40h34"/><circle cx="18" cy="28" r="2.5"/><circle cx="24" cy="28" r="2.5"/><circle cx="30" cy="28" r="2.5"/>`,
  'Nature': `<circle ${A} cx="17" cy="18" r="9"/><circle cx="17" cy="18" r="9"/><path d="M17 20v20M17 27l4-4M32 12l6 10H26ZM32 20l7 12H25ZM32 32v8M5 40h38"/>`,
  'Temples': `<path ${A} d="M18 15q2.500-1 3.500-6h5q1 5 3.500 6ZM12 26q4-1 5.500-6h13q1.500 5 5.500 6ZM7 38q5-1 7.500-7h19q2.500 6 7.500 7Z"/><path d="M24 5v4M18 15q2.500-1 3.500-6h5q1 5 3.500 6ZM19.500 15v5M28.500 15v5M12 26q4-1 5.500-6h13q1.500 5 5.500 6ZM15.500 26v5M32.500 26v5M7 38q5-1 7.500-7h19q2.500 6 7.500 7ZM13 38v3M35 38v3M5 41h38"/>`,
  'Beaches': `<path ${A} d="M10 25a14 14 0 0 1 28 0Z"/><path d="M10 25a14 14 0 0 1 28 0ZM24 11v27M17 25a7 14 0 0 1 14 0M5 40q4-3 8 0t8 0 8 0 8 0 6-1"/><circle cx="40" cy="9" r="3"/>`,
  'Hiking': `<path ${A} d="M19 6l6.500 2.500L19 11Z"/><path d="M4 40 19 14l9 16 4-6 12 16ZM19 14V6l6.500 2.500L19 11M14.600 21.600l4.400 3 4.300-3"/><path stroke-dasharray="1.500 3" d="M11 40c1-5 8-4 10-9"/>`,
  'Photography': `<rect x="6" y="16" width="36" height="22" rx="4"/><path d="M17 16l2-5h10l2 5"/><circle cx="24" cy="27" r="7"/><circle ${A} cx="24" cy="27" r="3.200"/><path d="M36 21.500h.01"/>`,
  'Cooking Classes': `<path ${A} d="M15 31h18v6H15Z"/><path d="M15 27a7 7 0 1 1 3.500-13 6.500 6.500 0 0 1 11 0A7 7 0 1 1 33 27M15 27v10h18V27M15 31h18M20 24v3M24 23v4M28 24v3"/>`,
  'Live Music': `<ellipse ${A} cx="14" cy="34" rx="4.500" ry="3.500"/><ellipse ${A} cx="31" cy="30" rx="4.500" ry="3.500"/><ellipse cx="14" cy="34" rx="4.500" ry="3.500"/><ellipse cx="31" cy="30" rx="4.500" ry="3.500"/><path d="M18.500 34V13l17-4v21M18.500 19l17-4"/>`,
  'Sports': `<circle ${A} cx="24" cy="24" r="15"/><circle cx="24" cy="24" r="15"/><path d="M9 24h30M24 9v30M13.500 13.500q9 10.500 0 21M34.500 13.500q-9 10.500 0 21"/>`,
  'Wellness': `<path ${A} d="M24 11c5 6 5 15 0 21-5-6-5-15 0-21Z"/><path d="M24 11c5 6 5 15 0 21-5-6-5-15 0-21ZM24 32c-8 0-13-5-14-12 7 0 12 4 14 12ZM24 32c8 0 13-5 14-12-7 0-12 4-14 12ZM9 38h30"/>`,
  'Architecture': `<path ${A} d="M13 24a11 11 0 0 1 22 0Z"/><path d="M13 24a11 11 0 0 1 22 0M24 13V7M10 24h28M12 24v16M36 24v16M20 40v-7a4 4 0 0 1 8 0v7M16 29v5M32 29v5M5 40h38"/>`,
  'Street Art': `<circle ${A} cx="27" cy="11" r="1.600"/><circle ${A} cx="32.500" cy="7.500" r="2.200"/><circle ${A} cx="33" cy="14.500" r="2.200"/><circle ${A} cx="40" cy="5" r="3"/><circle ${A} cx="41" cy="13" r="3"/><rect x="11" y="19" width="16" height="22" rx="2.500"/><path d="M14 19v-4h10v4M17 15V9h4v6M11 26h16M11 34h16"/>`,
  'Local Workshops': `<path ${A} d="M15.400 22h17.200a8 8 0 0 1 .400 3H15a8 8 0 0 1 .400-3Z"/><path d="M19 10h10M20.500 10c0 5-5.500 8-5.500 14 0 5 3.500 8 9 8s9-3 9-8c0-6-5.500-9-5.500-14M15.400 22h17.200M15 25h18M8 35h32M12 35l2 6h20l2-6"/>`,
  'Coffee & Cafes': `<path ${A} d="M10 20h24v7a10 10 0 0 1-10 10h-4a10 10 0 0 1-10-10Z"/><path d="M10 20h24v7a10 10 0 0 1-10 10h-4a10 10 0 0 1-10-10ZM34 22h3a4 4 0 0 1 0 8h-3.500M8 41h28M17 15c-2-2 2-4 0-6M24 15c-2-2 2-4 0-6"/>`,
  'Wine & Bars': `<path ${A} d="M15.600 15h16.800c-1 5-4 8-8.400 8s-7.400-3-8.400-8Z"/><path d="M15 8h18c0 9-3 15-9 15s-9-6-9-15ZM24 23v14M17 39h14"/>`,
  'Vinyl Records': `<circle cx="21" cy="26" r="15"/><circle cx="21" cy="26" r="9.500"/><circle ${A} cx="21" cy="26" r="4.500"/><path d="M21 26h.01M41 7v11l-8 9"/><circle cx="41" cy="7" r="2"/>`,
  elders: `<circle cx="19" cy="10.500" r="4.500"/><path d="M12 41V28c0-5.500 3-9 8-9 4 0 7 3 7 8v14M27 28l6 2"/><path ${S} d="M33 41V27a3.500 3.500 0 0 1 7 0v2"/>`,
  children: `<circle ${A} cx="33" cy="13" r="7.500"/><circle cx="33" cy="13" r="7.500"/><circle cx="16" cy="24" r="5.500"/><path d="M10 41v-5a6 6 0 0 1 12 0v5M22 34l6-4M33 20.500V22M33 22q0 5-5 8"/>`,
});

/** The drawing of an option as an SVG element, or '' for a name with no drawing. */
export function optionArt(name) {
  const inner = Object.hasOwn(ART, name) ? ART[name] : '';
  return inner ? `<svg class="opt-art" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${inner}</svg>` : '';
}

/** Whether a name has a drawing (for the test that no interest is left without one). */
export const hasOptionArt = (name) => Object.hasOwn(ART, name);
