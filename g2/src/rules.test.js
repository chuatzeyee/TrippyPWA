// House rules for the plugin's own files: no banned glyph and no written-out ellipsis in any text
// or comment, the SDK in bridge.js alone and the font metrics in measure.js alone (a test that
// reached either would break the root suite on a clean checkout), and no real project address.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { originOf, supabaseUrlIn, feedOrigin } from '../scripts/feed-origin.mjs';
import { WORDS, PROBE_WORDS, ICON, SEP } from './words.js';
import { HUD_WORDS } from '../../js/lib/hud-rows.js';
import { ROUTE_WORDS } from '../../js/lib/hud-route.js';
import { PARK_WORDS } from '../../js/lib/hud-park.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
// app.json and public/widget/manifest.json are written at build time and name the project address.
const SKIP = new Set(['node_modules', 'dist', 'package-lock.json', 'app.json', 'manifest.json']);
const TEXT = /\.(js|mjs|json|html|css|md)$|^\.gitignore$|^\.npmrc$/;

function filesIn(dir) {
  return readdirSync(dir, { withFileTypes: true }).filter((entry) => !SKIP.has(entry.name)).flatMap((entry) => (
    entry.isDirectory() ? filesIn(`${dir}${entry.name}/`) : TEXT.test(entry.name) ? [`${dir}${entry.name}`] : []));
}
const FILES = filesIn(ROOT).map((path) => ({ path: path.slice(ROOT.length), text: readFileSync(path, 'utf8') }));
const SOURCES = FILES.filter((file) => file.path.startsWith('src/') && !file.path.endsWith('.test.js'));

const BANNED = [0x2014, 0x2013, 0x00b7, 0x2022, 0x2192, 0x2026, 0x2027, 0x2219, 0x25cf, 0x25e6, 0x2023, 0x2043];
const hasBanned = (text) => [...text].some((char) => BANNED.includes(char.codePointAt(0)) || /\p{Extended_Pictographic}/u.test(char));
// The icons of the footer, the focus and the sync mark (the owner's own idea for the dots): written
// as escapes in words.js alone, and allowed in the words that file builds from them.
const ICON_GLYPHS = Object.values(ICON).join('');
const withoutIcons = (words) => [...words].filter((char) => !ICON_GLYPHS.includes(char)).join('');
const ICON_ESCAPES = /\\u(25cf|25b2|25bc|2502|25b6|21d4|2573|2500)/i;
// Three dots in a row that are not the spread of JavaScript (which is followed by a name or a bracket).
const ELLIPSIS = /\.\.\.(?![\w$[({])/;

describe('copy rules', () => {
  it('scans the plugin', () => {
    expect(FILES.length).toBeGreaterThan(15);
    expect(SOURCES.map((file) => file.path)).toContain('src/bridge.js');
  });

  it('no banned glyph, emoji or ellipsis in any file', () => {
    expect(FILES.filter((file) => hasBanned(file.text)).map((file) => file.path)).toEqual([]);
    expect(FILES.filter((file) => ELLIPSIS.test(file.text)).map((file) => file.path)).toEqual([]);
  });

  it('the icons of the chrome are written in words.js alone, as escapes, and nowhere else in the plugin', () => {
    expect(SOURCES.filter((file) => ICON_ESCAPES.test(file.text)).map((file) => file.path)).toEqual(['src/words.js']);
    expect(Object.values(ICON).map((glyph) => [...glyph].map((char) => char.codePointAt(0).toString(16)).join(' '))).toEqual(['25cf', '25cf 25cf', '25b2 25bc', '2502', '25b6', '21d4', '2573', '2500', '2501']);
    // No sync word is left on the glasses but Syncing (a fixed screen, after a tap).
    expect(Object.values(WORDS).filter((words) => /sync/i.test(words) && words !== WORDS.tapSync)).toEqual(['Syncing']);
  });

  it('the rule can fail', () => {
    expect(hasBanned(`a ${String.fromCodePoint(0x2014)} b`)).toBe(true);
    expect(ELLIPSIS.test('Loading' + '.'.repeat(3))).toBe(true);
    expect(ELLIPSIS.test('[' + '.'.repeat(3) + 'rows]')).toBe(false);
  });
});

describe('the words on the glasses', () => {
  const CHROME = Object.entries({ ...WORDS, ...Object.fromEntries(Object.entries(PROBE_WORDS).map(([key, value]) => [`probe.${key}`, value])) });
  // The words of the route pages (js/lib/hud-route.js) are held to the same rule as the model's.
  // So are those of the Rides pages (js/lib/hud-park.js), but for the name of the feed, which is written as the feed writes it.
  const MODEL = [...Object.entries(HUD_WORDS), ...Object.entries(ROUTE_WORDS).map(([key, words]) => [`route.${key}`, words]), ...Object.entries(PARK_WORDS).filter(([key]) => key !== 'source').map(([key, words]) => [`park.${key}`, words])];

  it('are labelled facts and hints, never a sentence: a few words, no full stop, no question, no banned glyph', () => {
    const bad = [...CHROME, ...MODEL].filter(([, words]) => typeof words !== 'string' || !words || hasBanned(withoutIcons(words)) || /[.!?;:]|\s{2,}|^\s|\s$/.test(words) || words.split(' ').length > 5);
    // A model word never holds an icon: only the hints of the chrome do.
    expect(MODEL.filter(([, words]) => withoutIcons(words) !== words)).toEqual([]);
    expect(bad).toEqual([]);
    expect(PARK_WORDS.source).toBe('ThemeParks.wiki');
    expect(CHROME.length).toBeGreaterThan(40);
  });

  it('the double tap has three words with one meaning each, and the old ones are gone', () => {
    const double = CHROME.map(([, words]) => words).filter((words) => words.startsWith(`${ICON.double} `));
    expect(double.sort()).toEqual([`${ICON.double} Back`, `${ICON.double} Exit`, `${ICON.double} Home`, `${ICON.double} Skip`]);
    const all = [...CHROME, ...MODEL].map(([, words]) => words);
    for (const gone of ['Double tap Today', 'Tap Open day', 'Tap Show trip', 'Tap More', 'Tap Next stop', 'Tap Back', 'Next day']) expect(all).not.toContain(gone);
    // The gestures are icons now: no hint spells Swipe, Tap or Double tap, and no word says Synced.
    expect(Object.values(WORDS).filter((words) => /^(Swipe|Tap|Double tap) |Synced|Sync failed/.test(words))).toEqual([]);
  });

  it('every footer hint is its icon, one space and one word, and Home is written once, in the model', () => {
    const hints = CHROME.filter(([key]) => /^(swipe|tap|back$|exit$|toHome$)/.test(key));
    expect(hints.length).toBeGreaterThanOrEqual(10);
    const icon = (key) => (key.startsWith('swipe') ? ICON.swipe : key.startsWith('tap') ? ICON.tap : ICON.double);
    expect(hints.filter(([key, words]) => !new RegExp(`^${icon(key)} [A-Z][a-z]+$`).test(words))).toEqual([]);
    expect(SEP).toBe(` ${ICON.bar} `);
    expect(HUD_WORDS.home).toBe('Home');
    const written = SOURCES.filter((file) => /['"`]Home['"`]/.test(file.text)).map((file) => file.path);
    expect(written).toEqual([]);
  });
});

describe('boundaries', () => {
  const importsOf = (text) => [...text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((match) => match[1]);

  it('only bridge.js imports the SDK and only measure.js the font metrics', () => {
    const users = (name) => FILES.filter((file) => /\.m?js$/.test(file.path) && importsOf(file.text).some((spec) => spec.startsWith(name))).map((file) => file.path);
    expect(users('@evenrealities/even_hub_sdk')).toEqual(['src/bridge.js']);
    expect(users('@evenrealities/pretext')).toEqual(['src/measure.js']);
  });

  it('only main.js imports the bridge and the font metrics, and no test does', () => {
    const users = FILES.filter((file) => importsOf(file.text).some((spec) => /\/(bridge|measure)\.js$/.test(spec))).map((file) => file.path);
    expect(users).toEqual(['src/main.js']);
  });

  it('only canvas.js touches a canvas, and only main.js imports it', () => {
    const users = FILES.filter((file) => importsOf(file.text).some((spec) => /\/canvas\.js$/.test(spec))).map((file) => file.path);
    expect(users).toEqual(['src/main.js']);
    const painters = SOURCES.filter((file) => /OffscreenCanvas|createElement\(\s*['"]canvas|getContext\(/.test(file.text)).map((file) => file.path);
    expect(painters).toEqual(['src/canvas.js']);
  });

  it('only the phone page and the start-up touch the page, and only main.js the WebView storage', () => {
    const calls = (pattern) => SOURCES.filter((file) => pattern.test(file.text)).map((file) => file.path).sort();
    expect(calls(/\bdocument\./)).toEqual(['src/canvas.js', 'src/main.js', 'src/phone.js']);
    expect(calls(/localStorage|sessionStorage|indexedDB/)).toEqual(['src/main.js']);
  });

  it('the code of the link is stored under one key, written in store.js and data.js alone', () => {
    const writers = SOURCES.filter((file) => !file.path.startsWith('src/test-') && /KEYS\.link\b/.test(file.text)).map((file) => file.path).sort();
    expect(writers).toEqual(['src/data.js', 'src/store.js']);
  });

  it('the bare copy of the code for the Dashboard card is written in card.js, called from data.js alone', () => {
    const named = (pattern) => SOURCES.filter((file) => !file.path.startsWith('src/test-') && pattern.test(file.text)).map((file) => file.path).sort();
    expect(named(/trippy\.widget\./)).toEqual(['src/card.js']);
    expect(named(/\bsaveCard\(/)).toEqual(['src/card.js', 'src/data.js']);
    expect(named(/CARD_KEYS/)).toEqual(['src/card.js']);
  });

  it('the screens of the first version are gone, and every screen is drawn through views.js', () => {
    expect(FILES.map((file) => file.path)).not.toContain('src/screens.js');
    const app = FILES.find((file) => file.path === 'src/app.js').text;
    expect(importsOf(app)).toContain('./views.js');
    expect(importsOf(app).filter((spec) => /screen/.test(spec))).toEqual([]);
  });

  it('the store description fits the 2000 characters of the listing and says what Directions sends', () => {
    const listing = readFileSync(`${ROOT}listing/description.txt`, 'utf8');
    expect(listing.trimEnd().length).toBeLessThanOrEqual(2000);
    for (const fact of ['Directions: with Directions on too, a route to a stop when you ask', 'Your position stays on the phone unless you switch Directions on and ask for a route', 'Trippy does not store them', 'Powered by Geoapify. Map data', 'OpenStreetMap contributors.']) expect(listing, fact).toContain(fact);
    expect([...listing].filter((char) => BANNED.includes(char.codePointAt(0)))).toEqual([]);
  });

  it('no source file is longer than 400 lines', () => {
    expect(FILES.filter((file) => /^src\/.*\.js$/.test(file.path) && file.text.split('\n').length > 400).map((file) => file.path)).toEqual([]);
  });

  it('four files reach the network, the feed, the route request, the park request and Diagnostics, and nothing logs', () => {
    const calls = (pattern) => SOURCES.filter((file) => pattern.test(file.text)).map((file) => file.path).sort();
    expect(calls(/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/)).toEqual(['src/main.js']);
    expect(calls(/fetchImpl\(/)).toEqual(['src/diag.js', 'src/park-fetch.js', 'src/route-fetch.js', 'src/sync.js']);
    expect(calls(/console\./)).toEqual([]);
    // One call each, and the route request goes to one fixed path of the one origin, as a POST.
    const fetcher = FILES.find((file) => file.path === 'src/route-fetch.js').text;
    expect(fetcher.match(/fetchImpl\(/g)).toHaveLength(1);
    expect(fetcher).toContain("const PATH = '/functions/v1/trip-route';");
    expect(fetcher).toContain("fetchImpl(`${origin}${PATH}`, { method: 'POST', body, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal })");
    expect(fetcher).not.toMatch(/headers/);
    expect(FILES.find((file) => file.path === 'src/sync.js').text.match(/fetchImpl\(/g)).toHaveLength(1);
    // Diagnostics (1.1.8): one call, a POST to its own fixed path of the same origin, with no header.
    const diag = FILES.find((file) => file.path === 'src/diag.js').text;
    expect(diag.match(/fetchImpl\(/g)).toHaveLength(1);
    expect(diag).toContain("const PATH = '/functions/v1/trip-diag';");
    expect(diag).toContain("fetchImpl(`${origin}${PATH}`, { method: 'POST', body, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', keepalive: true, signal })");
    expect(diag).not.toMatch(/headers|setItem|getItem|localStorage|KEYS\.|console\./);
    // The rides of a theme park (1.2.0): one call, a POST to its own fixed path of the same origin, with no header.
    const park = FILES.find((file) => file.path === 'src/park-fetch.js').text;
    expect(park.match(/fetchImpl\(/g)).toHaveLength(1);
    expect(park).toContain("const PATH = '/functions/v1/trip-park';");
    expect(park).toContain("fetchImpl(`${origin}${PATH}`, { method: 'POST', body, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal })");
    expect(park).not.toMatch(/headers|setItem|getItem|localStorage|KEYS\.|console\./);
  });

  it('the rides of a park are fetched by rides.js alone, with the stop and the link and nothing of the phone', () => {
    const named = (pattern) => SOURCES.filter((file) => pattern.test(file.text)).map((file) => file.path).sort();
    expect(SOURCES.filter((file) => importsOf(file.text).some((spec) => /\/park-fetch\.js$/.test(spec))).map((file) => file.path)).toEqual(['src/app-route.js']);
    expect(named(/\bfetchPark\(/)).toEqual(['src/app-route.js', 'src/park-fetch.js', 'src/rides.js']);
    expect(FILES.find((file) => file.path === 'src/rides.js').text.match(/await fetchPark\(/g)).toHaveLength(1);
    // The body is the version, the link and the stop: four fields of the plan, and no other key.
    expect(FILES.find((file) => file.path === 'src/park-fetch.js').text).toContain('JSON.stringify({ v: 1, t: token, stop: { title: String(stop.title), venue: String(stop.venue), lat: stop.lat ?? null, lng: stop.lng ?? null } })');
    // It is asked for after a draw of its page and by its own tap: the effect 'rides', which is no ask of a route.
    const app = FILES.find((file) => file.path === 'src/app.js').text;
    expect(app).toContain("if (step.effect === 'rides') { await render(); return routing.rides(); }");
    expect(app.match(/routing\.rides\(/g)).toHaveLength(1);
    expect(FILES.find((file) => file.path === 'src/nav.js').text.match(/\? 'rides' : null/g)).toHaveLength(1);
    // None of the files of the rides reads the position, a switch or storage: a reading comes in
    // as `spot` from app-route.js, for the distance column alone, and the request is built without it.
    for (const name of ['rides.js', 'park-fetch.js', 'app-park.js', 'screen-rides.js']) {
      const code = FILES.find((file) => file.path === `src/${name}`).text.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
      expect([name, /position|locate|getAppLocation|\bfix\b|settings|setItem|getItem|localStorage|KEYS\.|console\./.test(code)]).toEqual([name, false]);
    }
    expect(FILES.find((file) => file.path === 'src/rides.js').text).not.toMatch(/spot/);
  });

  it('a route is fetched by route.js alone, and asked for by the one gesture', () => {
    const named = (pattern) => SOURCES.filter((file) => pattern.test(file.text)).map((file) => file.path).sort();
    // route-fetch.js is imported by the wiring alone, which hands it to route.js as its request.
    expect(SOURCES.filter((file) => importsOf(file.text).some((spec) => /\/route-fetch\.js$/.test(spec))).map((file) => file.path)).toEqual(['src/app-route.js']);
    expect(named(/\bfetchRoute\(/)).toEqual(['src/app-route.js', 'src/route-fetch.js', 'src/route.js']);
    const route = FILES.find((file) => file.path === 'src/route.js').text;
    expect(route.match(/await fetchRoute\(/g)).toHaveLength(1);
    // The request starts in ask(), which only the tap on the Route page reaches: the effect 'ask'.
    const app = FILES.find((file) => file.path === 'src/app.js').text;
    expect(app.match(/routing\.(ask|find)\(/g)).toBeNull();
    expect(app.match(/routing\[step\.effect\]\(/g)).toHaveLength(1);
    expect(app).toContain("if (step.effect === 'ask' || step.effect === 'transit' || step.effect === 'find' || step.effect === 'seek') { await render(); return routing[step.effect](); }");
    // A journey by public transport is fetched by transit.js alone, and asked for by its own gesture: the effect 'transit'.
    expect(named(/\bfetchTransit\(/)).toEqual(['src/app-route.js', 'src/route-fetch.js', 'src/transit.js']);
    expect(FILES.find((file) => file.path === 'src/transit.js').text.match(/await fetchTransit\(/g)).toHaveLength(1);
    expect(app.match(/routing\.transit\(/g)).toBeNull();
    expect(FILES.find((file) => file.path === 'src/nav.js').text.match(/\? 'transit' : null/g)).toHaveLength(1);
    expect(named(/\.ask\(\)/).filter((path) => !path.startsWith('src/test-'))).toEqual(['src/app-route.js', 'src/app.js']);
    expect(named(/'ask'/).filter((path) => path !== 'src/diag.js')).toEqual(['src/app.js', 'src/nav.js']);   // diag.js: the accuracy asked for is a field named ask
    // Nothing of the route or of a reading is stored: the route files name no storage.
    for (const name of ['route.js', 'route-fetch.js', 'app-route.js', 'screen-route.js', 'art-route.js']) {
      expect([name, /setItem|getItem|localStorage|KEYS\.|console\./.test(FILES.find((file) => file.path === `src/${name}`).text)]).toEqual([name, false]);
    }
  });

  it('the documents of 1.2.0 say what the rides send, to whom and what is kept', () => {
    const doc = FILES.find((file) => file.path === 'LOCATION.md').text;
    const section = doc.slice(doc.indexOf('## Rides of a theme park (1.2.0)'), doc.indexOf('## Diagnostics, off until switched on (1.1.8)')).replace(/\s+/g, ' ');
    expect(section.length).toBeGreaterThan(2000);
    for (const fact of ['`{ "v": 1, "t": <code of the link>, "stop": { "title", "venue", "lat", "lng" } }`', 'It holds no position of the phone', 'reads that park\'s public feed there (api.themeparks.wiki)', 'at most one request a minute', 'held in memory only', 'It differs in nothing else from the walk to a stop with no planned way', 'still asks to exit', '`Retry After 15 s`']) expect(section, fact).toContain(fact);
    const changes = readFileSync(`${ROOT}listing/changelog-1.2.0.txt`, 'utf8');
    expect(changes.length).toBeLessThanOrEqual(500);
    expect([hasBanned(changes), changes.startsWith('1.2.0: ')]).toEqual([false, true]);
    const release = readFileSync(`${ROOT}listing/RELEASE.md`, 'utf8').replace(/\s+/g, ' ');
    expect(release).toContain('the `trip-park` server function must be deployed, with `--no-verify-jwt`');
    expect(release).toContain(`the file is ${changes.length}.`);
  });

  it('the code of the link is never logged, shown or sent anywhere but the feed', () => {
    const all = FILES.filter((file) => /\.m?js$/.test(file.path) && !file.path.endsWith('.test.js'));
    expect(all.filter((file) => file.path.startsWith('src/') && /console\.|\balert\(|debugger/.test(file.text)).map((file) => file.path)).toEqual([]);
    // Only the files that keep, read or send the link name its code at all.
    const holders = SOURCES.filter((file) => !file.path.startsWith('src/test-') && /\btoken\b/i.test(file.text)).map((file) => file.path).sort();
    expect(holders).toEqual(['src/app-route.js', 'src/app.js', 'src/data.js', 'src/link.js', 'src/park-fetch.js', 'src/route-fetch.js']);
    // The route request carries it in the body alone: the address is the origin and one fixed path.
    expect(FILES.find((file) => file.path === 'src/route-fetch.js').text).toContain('JSON.stringify({ v: 1, t: token, from: pointOf(from), ');
  });

  it('no committed file names a real project address, and app.json stays out of git', () => {
    expect(FILES.filter((file) => /[a-z0-9]{20}\.supabase\.co/.test(file.text)).map((file) => file.path)).toEqual([]);
    const ignored = FILES.find((file) => file.path === '.gitignore').text.split('\n');
    expect(ignored).toEqual(expect.arrayContaining(['node_modules', 'dist', '*.ehpk', 'app.json', 'public/widget/manifest.json']));
    expect(FILES.map((file) => file.path)).toEqual(expect.arrayContaining(['widget.manifest.template.json', 'public/widget/layout.json']));
    const template = JSON.parse(FILES.find((file) => file.path === 'app.template.json').text);
    // Exactly two permissions: the one origin (the feed, and the route function on the same
    // origin: no second host), and the position of the phone (asked only after the wearer switches
    // Location on; sent only for a walking route asked for with Directions on).
    expect(template.permissions).toEqual([{ name: 'network', desc: expect.any(String), whitelist: ['FEED_ORIGIN'] }, { name: 'location', desc: expect.any(String) }]);
    expect(template.permissions[0].desc).toMatch(/The same server gives a route you ask for with Directions on, and ride queues at a theme park stop\./);
    expect(template.permissions[0].desc).toMatch(/Diagnostics, if on, go there\./);
    expect(template.permissions[1].desc).toMatch(/only after you switch Location on/);
    expect(template.permissions[1].desc).toMatch(/unless you also switch Directions on/);
    expect(template.permissions[1].desc).toMatch(/Trippy never stores it/);
    expect(template.permissions[1].desc).not.toMatch(/never sent/);
    expect(template.permissions.every((entry) => entry.desc.length <= 300)).toBe(true);
    // Dashboard widgets need Even app 2.5.0; the CLI would stamp the SDK's lower floor.
    expect([template.min_app_version, template.min_sdk_version]).toEqual(['2.5.0', '0.0.16']);
    expect(template.version).toBe(JSON.parse(FILES.find((file) => file.path === 'package.json').text).version);
    expect(template.name.length).toBeLessThanOrEqual(20);
    expect(template.package_id).toMatch(/^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/);
  });

  it('the position of the phone: one reading and one stream, in bridge.js alone, and the browser only in the probe of Diagnostics', () => {
    const named = (pattern) => SOURCES.filter((file) => pattern.test(file.text)).map((file) => file.path).sort();
    expect(named(/getAppLocation|AppLocationAccuracy/)).toEqual(['src/bridge.js']);
    expect(named(/startAppLocationUpdates|stopAppLocationUpdates|onAppLocationChanged/)).toEqual(['src/bridge.js']);
    // The browser is asked in one place: the probe of Diagnostics, which keeps the accuracy alone (diag.test.js).
    expect(named(/geolocation|watchPosition|getCurrentPosition/i)).toEqual(['src/diag.js']);
    expect(named(/watchPosition/)).toEqual([]);
    expect(FILES.find((file) => file.path === 'src/diag.js').text.match(/getCurrentPosition\(/g)).toHaveLength(1);
    const bridge = FILES.find((file) => file.path === 'src/bridge.js').text;
    // Two calls: the reading of position.js, and the probe of Diagnostics (other accuracies, and the raw call).
    expect(bridge.match(/even\.getAppLocation\(/g)).toHaveLength(2);
    expect(bridge).toContain("probe: (accuracy, timeoutMs, raw = false) => (raw ? even.callEvenApp('getAppLocation', { accuracy, timeoutMs }) : even.getAppLocation({ accuracy, timeoutMs })),");
    expect(named(/\.probe\(/).filter((path) => !path.startsWith('src/test-'))).toEqual(['src/app.js', 'src/diag.js']);
    expect(bridge).toContain('even.getAppLocation({ accuracy: AppLocationAccuracy.High, timeoutMs })');
    // The stream: one start, with exactly these options, one stop and one listener.
    for (const call of ['startAppLocationUpdates', 'stopAppLocationUpdates', 'onAppLocationChanged']) expect([call, bridge.match(new RegExp(`even\\.${call}\\(`, 'g'))?.length]).toEqual([call, 1]);
    expect(bridge).toContain('even.startAppLocationUpdates({ accuracy: AppLocationAccuracy.High, intervalMs, distanceFilter })');
    // The reading is asked for by the plugin's own wiring alone (and by the dev door of main.js).
    const callers = named(/\.locate\(|\blocate:/).filter((path) => !path.startsWith('src/test-'));
    expect(callers).toEqual(['src/app.js', 'src/bridge.js', 'src/diag.js', 'src/main.js']);   // diag.js hands the call of app.js to the bridge, and notes it when Diagnostics is on
    // The stream is started and stopped by position.js alone, when app-route.js says so, in one place.
    expect(named(/\bwatch\(|\bunwatch\??\.?\(/).filter((path) => !path.startsWith('src/test-'))).toEqual(['src/position.js']);
    expect(named(/\bposition\.stream\(/).filter((path) => !path.startsWith('src/test-'))).toEqual(['src/app-route.js']);
    const wiring = FILES.find((file) => file.path === 'src/app-route.js').text;
    expect(wiring.match(/position\.stream\(/g)).toHaveLength(2);
    expect(wiring.match(/position\.stream\(false\)/g)).toHaveLength(1);
    // Back at the front the stream of the Route page is started anew by position.js, in one place.
    expect(wiring.match(/position\.restart\(/g)).toHaveLength(1);
    expect(wiring).toContain('position.stream(up && STREAM_STATES.includes(route.current().state), L.stream);');
    expect(wiring).toContain("export const STREAM_STATES = Object.freeze(['ready', 'asking', 'up', 'off', 'no-position', 'weak', 'offline', 'failed']);");
    expect(wiring).toContain('position.stream(false);');
    expect(wiring).toContain("const up = !closed && top.view === 'route' && inForce();");
  });

  it('the reading is held in position.js, which imports nothing and is used by app.js and app-route.js alone', () => {
    const position = FILES.find((file) => file.path === 'src/position.js').text;
    expect(importsOf(position)).toEqual([]);
    const code = position.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(code).not.toMatch(/setItem|getItem|fetch|Storage|console|bridge|document|window|globalThis/);
    const users = SOURCES.filter((file) => importsOf(file.text).some((spec) => /\/position\.js$/.test(spec))).map((file) => file.path);
    expect(users.filter((path) => !['src/app.js', 'src/app-route.js'].includes(path))).toEqual([]);
    expect(users).toContain('src/app.js');
    // No other file of the plugin reads the reading: storage, the feed, the link and the card cannot.
    const readers = SOURCES.filter((file) => /position\.(current|stats)\(/.test(file.text)).map((file) => file.path);
    expect(readers).toEqual(['src/app-route.js', 'src/app.js']);
    for (const name of ['store.js', 'data.js', 'sync.js', 'link.js', 'card.js', 'phone.js']) {
      expect([name, /position|locate|latitude|longitude/i.test(FILES.find((file) => file.path === `src/${name}`).text)]).toEqual([name, false]);
    }
    // The phone page says the word in one place only: the line that tells what Directions sends.
    const view = FILES.find((file) => file.path === 'src/phone-view.js').text;
    const help = "  directionsHelp: 'Route to a stop, or to where a planned ride begins (on foot or by car), or a journey to a stop by public transport, when you ask for one on the glasses. A route or a start sends the position of this phone and of the stop or the start, through Trippy to Geoapify. A journey by public transport sends them through Trippy to Google, and to Transitous when Google gives no route. With no position to read, a route or a journey starts from the last one read within the hour, else from the stop before in your plan. A start is looked up by its name near the stop before it in your plan, or near this phone when the plan has none (by the last position read within the hour when there is none to read). Not stored by Trippy.',\n";
    expect(view).toContain(help);
    expect(view.replace(help, '')).not.toMatch(/position|locate|latitude|longitude|\blat\b|\blng\b/i);
    // Where a reading may go: into the model (app.js), through route.js into the one request, and
    // through start.js into a find when the plan has no place to look round, and through transit.js
    // into the one request for a journey by public transport.
    expect(SOURCES.filter((file) => /\bfix\(\)/.test(file.text)).map((file) => file.path)).toEqual(['src/route.js', 'src/start.js', 'src/transit.js']);
  });

  it('the invented reading for the simulator is a door of the dev server alone', () => {
    const main = FILES.find((file) => file.path === 'src/main.js').text;
    expect(main).toContain('const bridge = import.meta.env.DEV ? withDevFix(host) : host;');
    expect(main.match(/withDevFix\(/g)).toHaveLength(2);
    expect(SOURCES.filter((file) => /withDevFix|get\('fix'\)|get\('walk'\)/.test(file.text)).map((file) => file.path)).toEqual(['src/main.js']);
    // The invented walk lives in a function used only inside the same DEV test, so a build drops it.
    expect(main).toContain('const bridge = import.meta.env.DEV ? withDevFix(host) : host;');
    expect(main.match(/devWalk\(/g)).toHaveLength(2);
  });

  it('the dev server stays on this machine and serves only what the plugin imports', () => {
    const config = FILES.find((file) => file.path === 'vite.config.js').text;
    // Beside the pure modules, two files of the server's shared code: the list of theme park names and the one it imports.
    expect(config).toContain("fs: { strict: true, allow: ['.', '../js/lib', '../supabase/functions/_shared/park-guide.mjs', '../supabase/functions/_shared/chat-plan.mjs'] }");
    expect(config).not.toMatch(/host\s*:/);
    const imports = SOURCES.flatMap((file) => importsOf(file.text)).filter((spec) => spec.startsWith('../'));
    // One import beyond the pure modules, in one file: the server's list of theme park names (app-park.js hands it to the rows).
    expect(imports.filter((spec) => !spec.startsWith('../../js/lib/'))).toEqual(['../../supabase/functions/_shared/park-guide.mjs']);
    expect(SOURCES.filter((file) => file.text.includes('_shared/park-guide.mjs')).map((file) => file.path)).toEqual(['src/app-park.js']);
  });

  it('exact versions are pinned', () => {
    const pack = JSON.parse(FILES.find((file) => file.path === 'package.json').text);
    expect({ ...pack.dependencies, ...pack.devDependencies }).toEqual({
      '@evenrealities/even_hub_sdk': '0.0.16', '@evenrealities/pretext': '0.1.4',
      '@evenrealities/evenhub-cli': '0.3.1', '@evenrealities/evenhub-simulator': '0.9.5', vite: '8.4.2',
    });
  });
});

describe('the feed origin', () => {
  it('is the origin of an https address, or of http on this machine alone', () => {
    expect(originOf('https://abc.example.co/rest/v1/')).toBe('https://abc.example.co');
    expect(originOf('http://127.0.0.1:8787')).toBe('http://127.0.0.1:8787');
    for (const bad of ['http://abc.example.co', 'https://user:pass@abc.example.co', 'ftp://abc.example.co', 'nonsense', '', null]) expect(originOf(bad)).toBe('');
  });

  it('reads one line of an env file and nothing beside it', () => {
    const env = 'VITE_SUPABASE_ANON_KEY=secret\n VITE_SUPABASE_URL="https://abc.example.co"\r\nOTHER=1\n';
    expect(supabaseUrlIn(env)).toBe('https://abc.example.co');
    expect(supabaseUrlIn('OTHER=1')).toBe('');
    expect(feedOrigin({ env: {}, files: [] })).toBe('');
    expect(feedOrigin({ env: { G2_FEED_ORIGIN: 'http://localhost:8787' }, files: [] })).toBe('http://localhost:8787');
    expect(feedOrigin({ env: { VITE_SUPABASE_URL: 'https://abc.example.co/' }, files: [] })).toBe('https://abc.example.co');
  });
});
