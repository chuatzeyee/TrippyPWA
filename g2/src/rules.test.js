// House rules for the plugin's own files: no banned glyph and no written-out ellipsis in any text
// or comment, the SDK in bridge.js alone and the font metrics in measure.js alone (a test that
// reached either would break the root suite on a clean checkout), and no real project address.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { originOf, supabaseUrlIn, feedOrigin } from '../scripts/feed-origin.mjs';
import { WORDS, PROBE_WORDS, ICON, SEP } from './words.js';
import { HUD_WORDS } from '../../js/lib/hud-rows.js';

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
const ICON_ESCAPES = /\\u(25cf|25b2|25bc|2502|25b6|21d4|2573)/i;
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
    expect(Object.values(ICON).map((glyph) => [...glyph].map((char) => char.codePointAt(0).toString(16)).join(' '))).toEqual(['25cf', '25cf 25cf', '25b2 25bc', '2502', '25b6', '21d4', '2573']);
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
  const MODEL = Object.entries(HUD_WORDS);

  it('are labelled facts and hints, never a sentence: a few words, no full stop, no question, no banned glyph', () => {
    const bad = [...CHROME, ...MODEL].filter(([, words]) => typeof words !== 'string' || !words || hasBanned(withoutIcons(words)) || /[.!?;:]|\s{2,}|^\s|\s$/.test(words) || words.split(' ').length > 5);
    // A model word never holds an icon: only the hints of the chrome do.
    expect(MODEL.filter(([, words]) => withoutIcons(words) !== words)).toEqual([]);
    expect(bad).toEqual([]);
    expect(CHROME.length).toBeGreaterThan(40);
  });

  it('the double tap has three words with one meaning each, and the old ones are gone', () => {
    const double = CHROME.map(([, words]) => words).filter((words) => words.startsWith(`${ICON.double} `));
    expect(double.sort()).toEqual([`${ICON.double} Back`, `${ICON.double} Exit`, `${ICON.double} Home`]);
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

  it('no source file is longer than 400 lines', () => {
    expect(FILES.filter((file) => /^src\/.*\.js$/.test(file.path) && file.text.split('\n').length > 400).map((file) => file.path)).toEqual([]);
  });

  it('nothing but sync.js reaches the network, and nothing logs', () => {
    const calls = (pattern) => SOURCES.filter((file) => pattern.test(file.text)).map((file) => file.path).sort();
    expect(calls(/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/)).toEqual(['src/main.js']);
    expect(calls(/fetchImpl\(/)).toEqual(['src/sync.js']);
    expect(calls(/console\./)).toEqual([]);
  });

  it('the code of the link is never logged, shown or sent anywhere but the feed', () => {
    const all = FILES.filter((file) => /\.m?js$/.test(file.path) && !file.path.endsWith('.test.js'));
    expect(all.filter((file) => file.path.startsWith('src/') && /console\.|\balert\(|debugger/.test(file.text)).map((file) => file.path)).toEqual([]);
    // Only the files that keep, read or send the link name its code at all.
    const holders = SOURCES.filter((file) => !file.path.startsWith('src/test-') && /\btoken\b/i.test(file.text)).map((file) => file.path).sort();
    expect(holders).toEqual(['src/app.js', 'src/data.js', 'src/link.js']);
  });

  it('no committed file names a real project address, and app.json stays out of git', () => {
    expect(FILES.filter((file) => /[a-z0-9]{20}\.supabase\.co/.test(file.text)).map((file) => file.path)).toEqual([]);
    const ignored = FILES.find((file) => file.path === '.gitignore').text.split('\n');
    expect(ignored).toEqual(expect.arrayContaining(['node_modules', 'dist', '*.ehpk', 'app.json', 'public/widget/manifest.json']));
    expect(FILES.map((file) => file.path)).toEqual(expect.arrayContaining(['widget.manifest.template.json', 'public/widget/layout.json']));
    const template = JSON.parse(FILES.find((file) => file.path === 'app.template.json').text);
    // Exactly two permissions: the one origin of the feed, and the position of the phone (asked
    // only after the wearer switches Location on). The position has no origin to go to.
    expect(template.permissions).toEqual([{ name: 'network', desc: expect.any(String), whitelist: ['FEED_ORIGIN'] }, { name: 'location', desc: expect.any(String) }]);
    expect(template.permissions[1].desc).toMatch(/only after you switch Location on/);
    expect(template.permissions[1].desc).toMatch(/never sent or stored/);
    expect(template.permissions.every((entry) => entry.desc.length <= 300)).toBe(true);
    // Dashboard widgets need Even app 2.5.0; the CLI would stamp the SDK's lower floor.
    expect([template.min_app_version, template.min_sdk_version]).toEqual(['2.5.0', '0.0.16']);
    expect(template.version).toBe(JSON.parse(FILES.find((file) => file.path === 'package.json').text).version);
    expect(template.name.length).toBeLessThanOrEqual(20);
    expect(template.package_id).toMatch(/^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/);
  });

  it('the position of the phone: one call, in bridge.js alone, and never a stream or the browser', () => {
    const named = (pattern) => SOURCES.filter((file) => pattern.test(file.text)).map((file) => file.path).sort();
    expect(named(/getAppLocation|AppLocationAccuracy/)).toEqual(['src/bridge.js']);
    expect(named(/geolocation|startAppLocationUpdates|stopAppLocationUpdates|onAppLocationChanged|watchPosition|getCurrentPosition/i)).toEqual([]);
    const bridge = FILES.find((file) => file.path === 'src/bridge.js').text;
    expect(bridge.match(/getAppLocation/g)).toHaveLength(1);
    expect(bridge).toContain('even.getAppLocation({ accuracy: AppLocationAccuracy.High, timeoutMs })');
    // The reading is asked for by the plugin's own wiring alone (and by the dev door of main.js).
    const callers = named(/\.locate\(|\blocate:/).filter((path) => !path.startsWith('src/test-'));
    expect(callers).toEqual(['src/app.js', 'src/bridge.js', 'src/main.js']);
  });

  it('the reading is held in position.js, which imports nothing and is used by app.js alone', () => {
    const position = FILES.find((file) => file.path === 'src/position.js').text;
    expect(importsOf(position)).toEqual([]);
    const code = position.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(code).not.toMatch(/setItem|getItem|fetch|Storage|console|bridge|document|window|globalThis/);
    const users = SOURCES.filter((file) => importsOf(file.text).some((spec) => /\/position\.js$/.test(spec))).map((file) => file.path);
    expect(users).toEqual(['src/app.js']);
    // No other file of the plugin reads the reading: storage, the feed, the link and the card cannot.
    const readers = SOURCES.filter((file) => /position\.(current|stats)\(/.test(file.text)).map((file) => file.path);
    expect(readers).toEqual(['src/app.js']);
    for (const name of ['store.js', 'data.js', 'sync.js', 'link.js', 'card.js', 'phone.js', 'phone-view.js']) {
      expect([name, /position|locate|latitude|longitude/i.test(FILES.find((file) => file.path === `src/${name}`).text)]).toEqual([name, false]);
    }
  });

  it('the invented reading for the simulator is a door of the dev server alone', () => {
    const main = FILES.find((file) => file.path === 'src/main.js').text;
    expect(main).toContain('const bridge = import.meta.env.DEV ? withDevFix(host) : host;');
    expect(main.match(/withDevFix\(/g)).toHaveLength(2);
    expect(SOURCES.filter((file) => /withDevFix|get\('fix'\)/.test(file.text)).map((file) => file.path)).toEqual(['src/main.js']);
  });

  it('the dev server stays on this machine and serves only what the plugin imports', () => {
    const config = FILES.find((file) => file.path === 'vite.config.js').text;
    expect(config).toContain("fs: { strict: true, allow: ['.', '../js/lib'] }");
    expect(config).not.toMatch(/host\s*:/);
    const imports = SOURCES.flatMap((file) => importsOf(file.text)).filter((spec) => spec.startsWith('../'));
    expect(imports.filter((spec) => !spec.startsWith('../../js/lib/'))).toEqual([]);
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
