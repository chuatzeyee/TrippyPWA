// The lazy update of a connected iCloud calendar as js/main.js wires it. main.js starts the whole app
// when it is loaded, so it cannot be run here: this reads its source and holds the four places the
// hook must stay in. What the hook itself does is tested in js/data/calendar-repository.test.js.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = readFileSync(fileURLToPath(new URL('./main.js', import.meta.url)), 'utf8');
/** The text from a marker to the end of the block that starts there (the first line that closes at the marker's indent). */
function blockAfter(marker) {
  const at = source.indexOf(marker);
  if (at < 0) return '';
  const lineStart = source.lastIndexOf('\n', at) + 1;
  const indent = /^\s*/.exec(source.slice(lineStart))[0];
  const end = source.indexOf(`\n${indent}}`, at);
  return end < 0 ? '' : source.slice(at, end);
}

describe('main.js and the iCloud calendar', () => {
  it('takes both functions from the calendar repository', () => {
    expect(source).toMatch(/import \{[^}]*\blazySyncIcloud\b[^}]*\} from '\.\/data\/calendar-repository\.js'/);
    expect(source).toMatch(/import \{[^}]*\bsetIcloudFlag\b[^}]*\} from '\.\/data\/calendar-repository\.js'/);
  });
  it('asks for an update at every signed-in start', () => {
    expect(blockAfter('function startUserSession(')).toMatch(/\blazySyncIcloud\(\)/);
  });
  it('asks again when the connection returns', () => {
    const line = source.split('\n').find((text) => text.includes("addEventListener('online'") && text.includes('syncPrefs'));
    expect(line).toMatch(/\blazySyncIcloud\(\)/);
  });
  it('asks again when the app is brought back, and only then', () => {
    const block = blockAfter("document.addEventListener('visibilitychange', () => {\n  if (document.visibilityState !== 'visible') return;\n  syncPrefs(");
    expect(block).toMatch(/\blazySyncIcloud\(\)/);
    expect(block.indexOf("!== 'visible') return")).toBeLessThan(block.indexOf('lazySyncIcloud'));
  });
  it('forgets the connection of the account that signs out', () => {
    const block = blockAfter('async function onUserChanged(');
    const signedOut = block.slice(block.indexOf('if (!userId) {'), block.indexOf('return;', block.indexOf('if (!userId) {')));
    expect(signedOut).toMatch(/setIcloudFlag\(null, false\)/);
  });
  it('never waits for the update', () => {
    expect(source).not.toMatch(/await\s+lazySyncIcloud/);
  });
});
