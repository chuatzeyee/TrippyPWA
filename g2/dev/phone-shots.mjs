// Pictures of the phone page, to look at before it ships: node dev/phone-shots.mjs [folder]
// Serves the page with Vite and puts a stub in place of the running plugin (src/main.js is
// answered with a few lines that hand phone.js a fake app whose status is a fixture). Writes a
// PNG for every state, at two widths, dark and light, to /tmp/phone-shots/round1 or the folder given.
// Needs puppeteer-core (a dev dependency of the folder above) and a Chrome (CHROME=/path to name one).
import { mkdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const OUT = process.argv[2] ?? '/tmp/phone-shots/round1';
const ONLY = process.argv[3] ?? '';   // a part of a file name: shoot those alone
const CHROME = process.env.CHROME ?? ['/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/usr/bin/chrome'].find(existsSync);
const puppeteer = createRequire(`${ROOT}../package.json`)('puppeteer-core');

const SIZES = [[390, 844], [320, 700]];
const SETTINGS = { v: 1, rail: 'drawn', tapGap: 250, dim: true, location: true, directions: true };
const TRIPS = [
  { id: 'one', title: 'Hokkaido in winter', start: '14 Dec', state: 'Day 3 of 9', shown: true, openable: true },
  { id: 'two', title: 'Seoul long weekend', start: '20 Mar', state: 'In 92 days', shown: false, openable: true },
  { id: 'three', title: 'Melbourne with the family', start: '25 May', state: 'Not stored', shown: false, openable: false },
];
const linked = (over = {}) => ({
  linked: true, refused: false, state: 'ready', syncing: false, syncFailed: false, tripTitle: 'Hokkaido in winter', dayLine: 'Day 3 of 9',
  synced: '09:58', stored: 'full', card: true, trips: TRIPS, choice: 'auto', settings: SETTINGS, trouble: '', probe: { running: false, rows: [] }, ...over,
});
const bare = { linked: false, refused: false, state: 'not-linked', syncing: false, syncFailed: false, synced: '', trips: [], choice: 'auto', settings: { ...SETTINGS, location: false, directions: false }, trouble: '', probe: { running: false, rows: [] } };
const PROBE = [['Display test', 'Done'], ['Image 1', '142 ms'], ['Image 2', '138 ms'], ['Image 3', '151 ms'], ['Location', 'On'], ['Fix', 'Yes'], ['First fix', '1.2 s'], ['Accuracy', '23 m'], ['Heading', '214°'], ['Age', '3 s']]
  .map(([label, value]) => ({ label, value }));

const press = (selector) => (page) => page.click(selector);
// Each state: the status the fake app reports, and what is pressed before the picture.
const STATES = [
  ['starting', null],
  ['not-linked', bare],
  ['linked', linked()],
  ['linked-about', linked(), press('#about > summary')],
  ['linked-more', linked(), press('#more > summary')],
  ['linked-location', linked(), press('.setting:nth-child(4) summary')],
  ['linked-directions', linked(), press('.setting:nth-child(5) summary')],
  ['linked-credits', linked(), press('#credits > summary')],
  ['linked-link', linked(), press('#link-section > summary')],
  ['linked-advanced', linked({ probe: { running: false, rows: PROBE } }), press('#advanced > summary')],
  ['link-error', bare, press('#link-form button')],
  ['link-hint', bare, press('#link-form summary')],
  ['unlink-armed', linked(), async (page) => { await page.click('#link-section > summary'); await page.click('#unlink'); }],
  ['sync-failed', linked({ syncFailed: true, trouble: 'failed', card: false }), press('#more > summary')],
  ['location-off', linked({ settings: { ...SETTINGS, location: false } })],
  ['long-title', linked({ tripTitle: 'Hokkaido in deep winter with the grandparents and the cousins' })],
];

// What stands in for src/main.js: the page, and a plugin that answers from the fixture.
const STUB = `import './style.css?import';
import { mountPhone, bindPhone } from './phone.js';
mountPhone();
const status = window.shotStatus;
// As main.js does: the page is bound first and the first status comes after, from the plugin.
if (status) setTimeout(bindPhone({
  status: () => status, refresh() {}, setSetting() {},
  link: async (value) => (value ? { ok: true } : { ok: false, reason: 'empty' }),
  unlink: async () => {}, chooseTrip: async () => ({ ok: true }), startProbe: async () => {}, endProbe: async () => {},
}), 60, status);`;

const server = await createServer({ root: ROOT, configFile: `${ROOT}vite.config.js`, logLevel: 'error', server: { port: 5179, strictPort: false } });
await server.listen();
const address = server.resolvedUrls.local[0];
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
mkdirSync(OUT, { recursive: true });
const written = [];
try {
  for (const scheme of ['dark', 'light']) {
    for (const [width, height] of SIZES) {
      for (const [name, status, act] of STATES) {
        if (!`${name}-${width}-${scheme}`.includes(ONLY)) continue;
        const page = await browser.newPage();
        await page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
        // Stills: with reduced motion nothing is caught half way. MOTION=1 shoots with the entrance, after it ended.
        await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }, { name: 'prefers-reduced-motion', value: process.env.MOTION ? 'no-preference' : 'reduce' }]);
        await page.evaluateOnNewDocument((given) => { window.shotStatus = given; }, status);
        await page.setRequestInterception(true);
        page.on('request', (request) => (request.url().endsWith('/src/main.js') ? request.respond({ contentType: 'text/javascript', body: STUB }) : request.continue()));
        await page.goto(address, { waitUntil: 'networkidle0' });
        await page.waitForFunction((bound) => !bound || document.querySelector('main').dataset.linked !== 'start', {}, Boolean(status));
        await page.evaluate(() => document.fonts.ready);
        if (act) await act(page);
        await new Promise((resolve) => { setTimeout(resolve, process.env.MOTION ? 2000 : 150); });
        const path = `${OUT}/${name}-${width}-${scheme}.png`;
        await page.screenshot({ path, fullPage: true });
        written.push(path);
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
  await server.close();
}
process.stdout.write(`${written.length} pictures in ${OUT}\n`);
