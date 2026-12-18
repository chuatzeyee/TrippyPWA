// The entry file of trip-route runs on Deno only, so its text is what a test can hold: what it
// may log, which secret it reads and how, what it writes, and what it says about its deployment.
// The behaviour itself (order of the checks, every failure, the log) is tested on
// ../_shared/route-answer.mjs with fakes.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const source = read('./index.ts');
// The statements only: what a comment says is not what the code does.
const code = source.split('\n').filter((line) => !line.trim().startsWith('//')).join('\n');
const head = source.slice(0, source.indexOf('\nimport '));
const SHARED = ['route-request.mjs', 'route-geoapify.mjs', 'route-merge.mjs', 'route-answer.mjs', 'route-board.mjs', 'route-transit.mjs', 'route-transit-google.mjs', 'route-transit-motis.mjs', 'route-transit-lines.mjs', 'route-transit-ask.mjs', 'route-transit-metro.mjs'].map((name) => [name, read(`../_shared/${name}`)]);

describe('trip-route/index.ts: the log', () => {
  it('has one console call, the short name and code of logProblem', () => {
    const calls = code.match(/console\.\w+\([^\n]*/g) || [];
    expect(calls).toEqual(['console.error("trip-route:", what, typeof code === "string" || typeof code === "number" ? code : "");']);
  });

  it('calls logProblem nowhere itself: only routeAnswer gets it, as its log', () => {
    expect(code.match(/logProblem/g).length).toBe(2);
    expect(code).toContain('log: logProblem,');
  });

  it('never reads the address, the headers or a message of an error', () => {
    for (const word of ['req.url', 'req.headers', '.message', '.stack', '.details', '.hint', 'String(err', 'JSON.stringify']) expect(code, word).not.toContain(word);
    expect(code).not.toMatch(/catch \((\w+)/);
  });

  it('has no console call in the shared files at all', () => {
    for (const [name, text] of SHARED) expect(text, name).not.toMatch(/console\s*\./);
  });
});

describe('trip-route/index.ts: secrets and settings', () => {
  it('reads the key with Deno.env.get and an empty default, once', () => {
    expect(code).toContain('const GEOAPIFY_KEY = Deno.env.get("GEOAPIFY_KEY") || "";');
    expect(code.match(/GEOAPIFY_KEY/g).length).toBe(3);
    expect(code).toContain('key: GEOAPIFY_KEY,');
  });

  it('holds no key, no address of the service and no project address', () => {
    expect(code).not.toMatch(/apiKey/i);
    expect(code).not.toContain('geoapify.com');
    expect(code).not.toContain('supabase.co');
    expect(code).not.toMatch(/[0-9a-f]{32}/);
  });

  it('reads exactly five settings', () => {
    expect((code.match(/Deno\.env\.get\("([A-Z_]+)"\)/g) || []).sort()).toEqual(['Deno.env.get("GEOAPIFY_KEY")', 'Deno.env.get("GOOGLE_ROUTES_KEY")', 'Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")', 'Deno.env.get("SUPABASE_URL")', 'Deno.env.get("TRANSITOUS_OFF")']);
  });

  it('reads the key for Google the same way, hands it to routeAnswer alone, and asks Transitous unless switched off', () => {
    expect(code).toContain('const GOOGLE_ROUTES_KEY = Deno.env.get("GOOGLE_ROUTES_KEY") || "";');
    expect(code.match(/GOOGLE_ROUTES_KEY/g).length).toBe(3);
    expect(code).toContain('googleKey: GOOGLE_ROUTES_KEY,');
    expect(code).toContain('const TRANSITOUS_ON = (Deno.env.get("TRANSITOUS_OFF") || "") !== "1";');
    expect(code).toContain('transitous: TRANSITOUS_ON,');
    expect(code).toContain('now: () => Date.now(),');
    for (const word of ['googleapis', 'transitous.org', 'X-Goog']) expect(code, word).not.toContain(word);
  });

  it('makes the database client only when configured, so a missing setting answers "setup"', () => {
    expect(code).toContain('const admin = CONFIGURED ? createClient(');
    expect(code).toContain('configured: CONFIGURED,');
  });
});

describe('trip-route/index.ts: the database', () => {
  it('reads the owner of the link by its token and nothing more', () => {
    expect(code.match(/\.from\("([a-z_]+)"\)/g)).toEqual(['.from("calendar_feeds")']);
    expect(code).toContain('.select("user_id").eq("token", token).maybeSingle()');
  });

  it('writes nothing itself: no insert, update, upsert or delete, and no fetched stamp', () => {
    expect(code).not.toMatch(/\.(insert|update|upsert|delete)\(/);
    expect(source).not.toContain('last_fetched_at');
  });

  it('calls two database functions: the count of migration 030, and at a limit the read of migration 031', () => {
    expect(code.match(/\.rpc\([^)]*\)/g)).toEqual(['.rpc("route_ask", { p_user_id: userId })', '.rpc("route_again", { p_user_id: userId })']);
  });
});

describe('trip-route/index.ts: the metro timetable', () => {
  it('downloads one file of one private bucket, and hands only the loader to routeAnswer', () => {
    expect(code).toContain('const METRO_BUCKET = "transit-data";');
    expect(code).toContain('const METRO_FILE = "cn-metro.json";');
    expect(code.match(/\.storage\.[^\n;]*/g)).toEqual(['.storage.from(METRO_BUCKET).download(METRO_FILE)']);
    expect(code).toContain('metro: loadMetro,');
  });

  it('waits 2 seconds at most and no longer than the ask has left, and tries a failed load again after ten minutes', () => {
    expect(code).toContain('const METRO_WAIT_MS = 2000;');
    expect(code).toContain('const METRO_RETRY_MS = 600000;');
    expect(code).toContain('Math.max(0, Math.min(METRO_WAIT_MS, msLeft))');
    expect(code).toContain('if (Date.now() - metroFailedAt < METRO_RETRY_MS) return null;');
  });

  it('keeps only a file of version 1, and lets go of a download that is late', () => {
    expect(code).toContain('if (file?.v === 1) metroData = file;');
    expect(code).toContain('if (metroLoading === loading) metroLoading = null;');
  });
});

describe('trip-route/index.ts: the request', () => {
  it('reads the body with the cap of the contract, for POST alone, and never with req.text or req.json', () => {
    expect(code).toContain('req.method === "POST" ? await readCapped(req, ROUTE_LIMITS.bodyBytes) : null');
    expect(code).not.toMatch(/req\.(text|json|formData|arrayBuffer|blob)\(/);
    expect(code).toContain('if (size > maxBytes)');
  });

  it('makes no request of its own: fetch is handed to routeAnswer and called nowhere here', () => {
    expect(code).not.toMatch(/\bfetch\(/);
    expect(code).toContain('fetchImpl: fetch,');
  });
});

describe('trip-route/index.ts: what it imports and says', () => {
  it('imports the two libraries of the other functions and its own shared files, nothing from js/lib or trip-calendar', () => {
    const imports = [...code.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
    expect(imports).toEqual(['https://deno.land/std@0.168.0/http/server.ts', 'https://esm.sh/@supabase/supabase-js@2', '../_shared/route-answer.mjs', '../_shared/route-request.mjs']);
    for (const [name, text] of SHARED) {
      const own = [...text.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
      for (const path of own) expect(path, name).toMatch(/^\.\/route-(request|geoapify|merge|answer|board|transit|transit-google|transit-motis|transit-lines|transit-ask|transit-metro)\.mjs$/);
      expect(text, name).not.toMatch(/\bimport\s*\(/);
      expect(text, name).not.toMatch(/\brequire\s*\(/);
    }
  });

  it('says at its head that it deploys with --no-verify-jwt, and why', () => {
    expect(head).toContain('Deployed with --no-verify-jwt: the plugin holds no Supabase key and no session.');
    expect(head).toContain('is the only credential');
    expect(head).toContain('NEVER LOGGED');
  });

  it('keeps to the house rules: no dash, middle dot or ellipsis character, under 400 lines', () => {
    const folder = readdirSync(new URL('./', import.meta.url)).map((name) => [name, read(`./${name}`)]);
    for (const [name, text] of [...folder, ...SHARED]) {
      expect(text, name).not.toMatch(new RegExp(`[${[0x2013, 0x2014, 0xb7, 0x2022, 0x2026].map((c) => String.fromCharCode(c)).join('')}]`));
      expect(text.split('\n').length, name).toBeLessThan(400);
    }
  });
});

describe('trip-calendar is not touched by trip-route', () => {
  it('names neither the new function nor its table or secret', () => {
    const folder = new URL('../trip-calendar/', import.meta.url);
    for (const name of readdirSync(folder)) {
      const text = readFileSync(new URL(name, folder), 'utf8');
      for (const word of ['trip-route', 'route_ask', 'GEOAPIFY', 'route-answer', 'route-request', 'route-geoapify']) expect(text, `${name} ${word}`).not.toContain(word);
    }
  });
});
