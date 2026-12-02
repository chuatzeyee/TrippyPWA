// Offline evaluation of the venue photo chain (spec 002, research D6).
// Never writes to production: reads venues with a read-only query, runs the
// chain in Node, and writes results under previews/photo-eval/ (gitignored).
//
//   node scripts/photo-eval.mjs --build-set 200
//   node scripts/photo-eval.mjs --run baseline --chain current
//   node scripts/photo-eval.mjs --run g1 --chain new
//   node scripts/photo-eval.mjs --tally g1          # after marking sheet.html and exporting verdicts.json
//
// Keys come from .env.photo-eval (gitignored). Paid API answers (Serper,
// Tavily, Brave, Google Places, Naver) are cached by request in
// previews/photo-eval/cache/ so a re-run only pays for new queries.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import dns from 'node:dns/promises';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'previews/photo-eval');
const CACHE = path.join(OUT, 'cache');
const SET = path.join(OUT, 'set.json');

// ---------------------------------------------------------------- environment

function loadKeys() {
  const file = path.join(ROOT, '.env.photo-eval');
  if (!existsSync(file)) throw new Error('.env.photo-eval missing (copy .env.photo-eval.example)');
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = /^([A-Z_]+)=(.*)$/.exec(line.trim());
    if (m && m[2] && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

// The shared modules are written for Deno: give them its DNS call so safeFetch's SSRF check works.
globalThis.Deno ??= {
  resolveDns: (host, type) => (type === 'AAAA' ? dns.resolve6(host) : dns.resolve4(host)),
  env: { get: (k) => process.env[k] },
};

const PAID_HOSTS = /^(google\.serper\.dev|api\.tavily\.com|api\.search\.brave\.com|places\.googleapis\.com|openapi\.naver\.com|webservice\.recruit\.co\.jp)$/;
export const calls = {};
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === 'string' ? input : input.url;
  const host = new URL(url).hostname;
  if (!PAID_HOSTS.test(host)) return realFetch(input, init);
  // Cache key: URL and body only (never the key headers), so the cache holds no secrets.
  const safeUrl = url.replace(/([?&]key=)[^&]+/, '$1_');
  const key = createHash('sha256').update(`${init.method || 'GET'} ${safeUrl} ${init.body || ''}`).digest('hex');
  const file = path.join(CACHE, `${key}.json`);
  if (existsSync(file)) {
    const c = JSON.parse(readFileSync(file, 'utf8'));
    return new Response(c.body, { status: c.status, headers: { 'content-type': 'application/json' } });
  }
  calls[host] = (calls[host] || 0) + 1;
  const res = await realFetch(input, init);
  const body = await res.text();
  if (res.status < 500) writeFileSync(file, JSON.stringify({ status: res.status, body }));
  return new Response(body, { status: res.status, headers: { 'content-type': res.headers.get('content-type') || 'application/json' } });
};

// ---------------------------------------------------------------- build the set

function sql(query) {
  const tmp = path.join(OUT, 'query.sql');
  writeFileSync(tmp, query);
  const out = execFileSync('npx', ['-y', 'supabase', 'db', 'query', '--linked', '--read-only', '-f', tmp], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 });
  const json = JSON.parse(out);
  if (!Array.isArray(json.rows)) throw new Error(`query failed: ${json.error?.message || 'no rows'}`);
  return json.rows;
}

const VENUE_COLS = `a.id, a.venue_name, a.venue_address, a.category, a.latitude, a.longitude, a.photo_source,
  coalesce(t.wizard_state->>'destination', t.wizard_state->'destinations'->>0) as dest, t.created_at::date as created`;
const ELIGIBLE = `a.venue_name is not null and a.venue_name <> ''
  and lower(coalesce(a.category,'')) not in ('transport','flight','arrival','departure')`;

function buildSet(n) {
  const misses = Math.round(n * 0.6);
  const missRows = sql(`select ${VENUE_COLS} from activities a join itinerary_days d on d.id=a.day_id join trips t on t.id=d.trip_id
    where ${ELIGIBLE} and a.photo_source='none' and t.created_at >= '2026-11-15' order by md5(a.id::text) limit ${misses}`);
  const randRows = sql(`select ${VENUE_COLS} from activities a join itinerary_days d on d.id=a.day_id join trips t on t.id=d.trip_id
    where ${ELIGIBLE} and t.created_at >= '2026-11-15' and a.photo_source not in ('none','') order by md5(a.id::text || 'r') limit ${n - missRows.length}`);
  const venue = (r, group) => {
    let dest = null;
    try { dest = JSON.parse(r.dest); } catch { dest = r.dest ? { name: r.dest } : null; }
    const lat = Number(r.latitude), lng = Number(r.longitude);
    return {
      id: r.id, group, name: r.venue_name, address: r.venue_address || '', category: r.category || '',
      lat: Number.isFinite(lat) && lat !== 0 ? lat : null, lng: Number.isFinite(lng) && lng !== 0 ? lng : null,
      dest: dest ? { name: dest.name || '', lat: Number(dest.lat) || null, lng: Number(dest.lng) || null } : null,
      prodSource: r.photo_source, created: r.created,
    };
  };
  const set = [...missRows.map((r) => venue(r, 'miss')), ...randRows.map((r) => venue(r, 'random'))];
  writeFileSync(SET, JSON.stringify(set, null, 1));
  console.log(`set: ${set.length} venues (${missRows.length} past misses, ${randRows.length} random found) -> ${path.relative(ROOT, SET)}`);
}

// ---------------------------------------------------------------- chains

async function currentChain(v, keys) {
  const R = await import('../supabase/functions/_shared/photo-resolver.mjs');
  const W = await import('../supabase/functions/_shared/photo-web.mjs');
  let { lat, lng } = v;
  const bias = v.dest?.lat ? { lat: v.dest.lat, lng: v.dest.lng } : undefined;
  if (lat == null) {
    const geo = await R.geocodeVenue(v.name, { address: v.address, bias });
    if (geo) ({ lat, lng } = geo);
  }
  const city = String(v.address || '').split(',').pop()?.trim() || '';
  const cands = await R.resolvePhotoCandidates({ query: v.name, kind: 'venue', category: v.category, city, website: '', lat, lng, maxWidth: 960 });
  const NAME_MATCHED = new Set(['commons', 'openverse']);
  for (const c of cands.filter((x) => !NAME_MATCHED.has(x.source)).slice(0, 4)) {
    if (await realPhoto(c.url, R)) return { status: 'found', photo: c };
  }
  const place = { query: v.name, city, category: v.category, lat, lng };
  const fuzzy = cands.filter((c) => NAME_MATCHED.has(c.source)).slice(0, 3);
  if (fuzzy.length) {
    const ok = await W.visionPick(fuzzy, place, keys.gemini);
    if (ok && await realPhoto(ok.url, R)) return { status: 'found', photo: ok };
  }
  const web = await W.resolveWebPhoto(place, { serperKey: keys.serper, tavilyKey: keys.tavily, ...keys.gemini });
  if (web && (web.source !== 'maps' || await realPhoto(web.url, R))) return { status: 'found', photo: web };
  return { status: 'none' };
}

async function newChain(v, keys) {
  const R = await import('../supabase/functions/_shared/photo-resolver.mjs');
  const { resolveVenuePhoto } = await import('../supabase/functions/_shared/photo-venue.mjs');
  const enabled = process.env.PHOTO_SOURCES_ENABLED ? process.env.PHOTO_SOURCES_ENABLED.split(',').map((s) => s.trim()) : null;
  return resolveVenuePhoto(v, {
    keys, enabled,
    keepLicensed: async (c) => ((await realPhoto(c.url, R)) ? c.url : null),
    realPhoto: (url) => realPhoto(url, R),
  });
}

async function realPhoto(url, R) {
  try {
    const res = await R.safeFetch(url, {}, 12_000);
    if (!res?.ok) return false;
    const type = res.headers.get('content-type') || '';
    if (!type.startsWith('image/') || type.includes('svg')) { res.body?.cancel(); return false; }
    const bytes = await R.readCapped(res, R.MAX_IMAGE_BYTES);
    return !!bytes && R.looksLikePhoto(R.imageDims(bytes), bytes.byteLength, type);
  } catch { return false; }
}

// ---------------------------------------------------------------- run, sheet, tally

async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } }));
}

async function run(label, chain) {
  const set = JSON.parse(readFileSync(SET, 'utf8'));
  const keys = {
    serper: process.env.SERPER_API_KEY || '', tavily: process.env.TAVILY_API_KEY || '', brave: process.env.BRAVE_API_KEY || '',
    places: process.env.GOOGLE_PLACES_API_KEY || '', naverId: process.env.NAVER_CLIENT_ID || '', naverSecret: process.env.NAVER_CLIENT_SECRET || '',
    hotpepper: process.env.HOTPEPPER_API_KEY || '',
    gemini: { geminiKey: process.env.GEMINI_API_KEY || '', model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite' },
  };
  const fn = chain === 'new' ? newChain : currentChain;
  const results = new Array(set.length);
  let done = 0;
  await pool(set, 4, async (v, k) => {
    const t0 = Date.now();
    let r;
    try { r = await fn(v, keys); } catch (err) { r = { status: 'error', reasons: [String(err?.message || err).slice(0, 120)] }; }
    results[k] = { id: v.id, group: v.group, name: v.name, category: v.category, city: v.dest?.name || '', ms: Date.now() - t0,
      status: r.status, source: r.photo?.source || '', url: r.photo?.url || '', credit: r.photo?.credit || null, reasons: r.reasons || [] };
    if (++done % 20 === 0) process.stderr.write(`${done}/${set.length}\n`);
  });
  const dir = path.join(OUT, label);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'results.json'), JSON.stringify({ label, chain, at: new Date().toISOString(), calls, results }, null, 1));
  writeFileSync(path.join(dir, 'sheet.html'), sheet(label, results));
  report(label, results);
}

function report(label, results) {
  const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1)}%` : '-');
  console.log(`\n== ${label}`);
  for (const group of ['all', 'miss', 'random']) {
    const rs = results.filter((r) => group === 'all' || r.group === group);
    const found = rs.filter((r) => r.status === 'found').length;
    const by = (s) => rs.filter((r) => r.status === s).length;
    console.log(`${group.padEnd(7)} n=${rs.length} found=${found} (${pct(found, rs.length)}) none=${by('none')} retry=${by('retry')} error=${by('error')}`);
  }
  const src = {};
  for (const r of results) if (r.status === 'found') src[r.source] = (src[r.source] || 0) + 1;
  console.log('by source', src);
  console.log('paid API calls (uncached)', calls);
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function sheet(label, results) {
  const cards = results.map((r) => `<figure data-id="${esc(r.id)}" class="${esc(r.status)}">
  ${r.url ? `<img src="${esc(r.url)}" loading="lazy" referrerpolicy="no-referrer">` : '<div class="none">no photo</div>'}
  <figcaption><b>${esc(r.name)}</b><br>${esc(r.category)} in ${esc(r.city)}<br><small>${esc(r.group)} ${esc(r.source)} ${esc(r.reasons.join('; '))}</small>
  ${r.url ? '<div class="v"><button data-v="ok">Correct</button><button data-v="wrong">Wrong place</button><button data-v="poor">Poor photo</button></div>' : ''}</figcaption></figure>`).join('\n');
  return `<!doctype html><meta charset="utf-8"><title>photo eval ${esc(label)}</title>
<style>body{font:14px system-ui;margin:16px;background:#1b1a17;color:#eee}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}
figure{margin:0;background:#252320;border-radius:8px;overflow:hidden}img,.none{width:100%;aspect-ratio:4/3;object-fit:cover;display:block}.none{display:grid;place-items:center;color:#888}
figcaption{padding:8px}button{margin:4px 4px 0 0}figure[data-v=ok]{outline:3px solid #2a2}figure[data-v=wrong]{outline:3px solid #d33}figure[data-v=poor]{outline:3px solid #da3}</style>
<p>${esc(label)}: mark each photo, then <button id="exp">Export verdicts.json</button></p><main>${cards}</main>
<script>const K='eval-${esc(label)}';const st=JSON.parse(localStorage[K]||'{}');
for(const f of document.querySelectorAll('figure')){if(st[f.dataset.id])f.dataset.v=st[f.dataset.id];
f.addEventListener('click',e=>{const v=e.target.dataset.v;if(!v)return;st[f.dataset.id]=f.dataset.v=v;localStorage[K]=JSON.stringify(st);});}
exp.onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(st)]));a.download='verdicts.json';a.click();};</script>`;
}

function tally(label) {
  const dir = path.join(OUT, label);
  const { results } = JSON.parse(readFileSync(path.join(dir, 'results.json'), 'utf8'));
  const verdicts = JSON.parse(readFileSync(path.join(dir, 'verdicts.json'), 'utf8'));
  const marked = results.filter((r) => verdicts[r.id]);
  const ok = marked.filter((r) => verdicts[r.id] === 'ok').length;
  console.log(`${label}: ${ok}/${marked.length} correct and good (${((100 * ok) / Math.max(1, marked.length)).toFixed(1)}%)`);
  for (const r of marked.filter((x) => verdicts[x.id] !== 'ok')) console.log(`  ${verdicts[r.id]}: ${r.name} (${r.source})`);
}

// ---------------------------------------------------------------- main

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
mkdirSync(CACHE, { recursive: true });
if (args.includes('--build-set')) buildSet(Number(opt('--build-set')) || 200);
else if (args.includes('--run')) { loadKeys(); await run(opt('--run'), opt('--chain') || 'new'); }
else if (args.includes('--tally')) tally(opt('--tally'));
else console.log('usage: --build-set N | --run LABEL --chain current|new | --tally LABEL');
