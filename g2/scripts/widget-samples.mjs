// The sample content of the Dashboard card: what the Even app shows before the first answer of the
// function, what the Portal draws as the widget screenshot at upload (manifest.defaultData), and
// what the Add widget card of the Even app shows (widget/fixture.json). An invented trip, and it
// says so: the last line reads "Sample card" where a real card says "As of". Every text is 32
// UTF-8 bytes or less (the limit of initial content), and every picture is made from the brand
// grids the plugin and the function share.
// Run `node scripts/widget-samples.mjs` after a grid or a sample changes: it writes the samples
// into widget.manifest.template.json and public/widget/fixture.json (both committed);
// widget-manifest.test.mjs fails while they differ.
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { BRAND_GRIDS } from '../src/art-brand-grids.js';
import { greyPng } from '../src/png.js';

// The icons of the expanded view stand one under another in a strip, a row every 28 px.
const PITCH = 28;
const LIT = 255;

/** A grid as a base64 PNG, 8 bits a pixel (the form the glasses already take from the plugin). */
export async function gridPng(grid) {
  const w = grid[0].length;
  const grey = grid.flatMap((row) => Array.from(row, (cell) => (cell === '#' ? LIT : 0)));
  const bytes = await greyPng(grey, w, grid.length, async (raw) => deflateSync(raw, { level: 9 }));
  return Buffer.from(bytes).toString('base64');
}

/** The grids of a strip: one 24 px icon a row, rows 28 px apart; the last row is 24 px high. */
export function stripGrid(names) {
  const gap = Array.from({ length: PITCH - BRAND_GRIDS.blank.length }, () => BRAND_GRIDS.blank[0]);
  return names.flatMap((name, i) => [...(BRAND_GRIDS[name] ?? BRAND_GRIDS.blank), ...(i < names.length - 1 ? gap : [])]);
}

// Before the trip: the card and the expanded view of a trip twelve days off.
const UPCOMING = Object.freeze({
  text: {
    title: 'Kyoto in spring', k1: 'Starts', v1: 'In 12 days   Sat 3 Apr', k2: 'To book', v2: '3 of 8', k3: 'Book by', v3: '20 Mar Tea ceremony',
    facts: 'In 12 days   To book 3 of 8', r1: 'Flights   1 of 2 to book', r2: 'Stays   2 of 3 to book', r3: '20 Mar   Tea ceremony', r4: '25 Mar   Sushi counter', r5: '28 Mar   Rail pass',
    asof: 'Sample card',
  },
  icons: ['calendar', 'ticket', 'clock'], rows: ['flight', 'bed', 'ticket', 'ticket', 'ticket'],
});
// The same trip under way.
const LIVE = Object.freeze({
  text: {
    title: 'Kyoto in spring', k1: 'Day', v1: '2 of 6   Sun 4 Apr', k2: 'Next', v2: '13:00 Fushimi Inari', k3: 'Left', v3: '3 stops   4 days',
    facts: 'Day 2 of 6   Left 3 stops', r1: '13:00   Fushimi Inari', r2: '15:30   Tofukuji', r3: '18:30   Pontocho dinner', r4: 'Tomorrow   09:00 Arashiyama', r5: 'Tonight   Kamo River Inn',
    asof: 'Sample card',
  },
  icons: ['sun', 'pin', 'hourglass'], rows: ['pin', 'pin', 'pin', 'sunrise', 'bed'],
});

async function sample({ text, icons, rows }) {
  const [logo, i1, i2, i3] = await Promise.all([BRAND_GRIDS.lockup, ...icons.map((name) => BRAND_GRIDS[name])].map(gridPng));
  return { ...text, logo, i1, i2, i3, e1: await gridPng(stripGrid(rows.slice(0, 3))), e2: await gridPng(stripGrid(rows.slice(3, 5))) };
}

/** @returns {Promise<{ defaultData: object, fixture: object }>} the two samples, pictures included */
export async function widgetSamples() {
  return { defaultData: { config: {}, response: await sample(UPCOMING) }, fixture: { config: {}, response: await sample(LIVE) } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const at = (path) => new URL(path, import.meta.url);
  const out = (path, value) => writeFileSync(at(path), `${JSON.stringify(value, null, 2)}\n`);
  const samples = await widgetSamples();
  const template = JSON.parse(readFileSync(at('../widget.manifest.template.json'), 'utf8'));
  out('../widget.manifest.template.json', { ...template, defaultData: samples.defaultData });
  out('../public/widget/fixture.json', samples.fixture);
  console.log('Samples written to widget.manifest.template.json and public/widget/fixture.json.');
}
