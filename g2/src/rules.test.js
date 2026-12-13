// House rules for the plugin's own files: no banned glyph and no written-out ellipsis in any text
// or comment, the SDK in bridge.js alone and the font metrics in measure.js alone (a test that
// reached either would break the root suite on a clean checkout), and no real project address.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { originOf, supabaseUrlIn, feedOrigin } from '../scripts/feed-origin.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SKIP = new Set(['node_modules', 'dist', 'package-lock.json', 'app.json']);
const TEXT = /\.(js|mjs|json|html|css|md)$|^\.gitignore$|^\.npmrc$/;

function filesIn(dir) {
  return readdirSync(dir, { withFileTypes: true }).filter((entry) => !SKIP.has(entry.name)).flatMap((entry) => (
    entry.isDirectory() ? filesIn(`${dir}${entry.name}/`) : TEXT.test(entry.name) ? [`${dir}${entry.name}`] : []));
}
const FILES = filesIn(ROOT).map((path) => ({ path: path.slice(ROOT.length), text: readFileSync(path, 'utf8') }));
const SOURCES = FILES.filter((file) => file.path.startsWith('src/') && !file.path.endsWith('.test.js'));

const BANNED = [0x2014, 0x2013, 0x00b7, 0x2022, 0x2192, 0x2026, 0x2027, 0x2219, 0x25cf, 0x25e6, 0x2023, 0x2043];
const hasBanned = (text) => [...text].some((char) => BANNED.includes(char.codePointAt(0)) || /\p{Extended_Pictographic}/u.test(char));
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

  it('the rule can fail', () => {
    expect(hasBanned(`a ${String.fromCodePoint(0x2014)} b`)).toBe(true);
    expect(ELLIPSIS.test('Loading' + '.'.repeat(3))).toBe(true);
    expect(ELLIPSIS.test('[' + '.'.repeat(3) + 'rows]')).toBe(false);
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

  it('no committed file names a real project address, and app.json stays out of git', () => {
    expect(FILES.filter((file) => /[a-z0-9]{20}\.supabase\.co/.test(file.text)).map((file) => file.path)).toEqual([]);
    const ignored = FILES.find((file) => file.path === '.gitignore').text.split('\n');
    expect(ignored).toEqual(expect.arrayContaining(['node_modules', 'dist', '*.ehpk', 'app.json']));
    const template = JSON.parse(FILES.find((file) => file.path === 'app.template.json').text);
    expect(template.permissions).toEqual([expect.objectContaining({ name: 'network', whitelist: ['FEED_ORIGIN'] })]);
    expect(template.name.length).toBeLessThanOrEqual(20);
    expect(template.package_id).toMatch(/^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/);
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
