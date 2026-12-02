// Venue photo coverage on production, read-only (spec 002, US5).
//
//   node scripts/photo-coverage.mjs                 # trips created in the last 14 days
//   node scripts/photo-coverage.mjs --since 2026-11-15
//   node scripts/photo-coverage.mjs --trip <uuid>
//
// Found = a stored or linked photo; none, retry, street and never-looked-up are not.
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const trip = opt('--trip');
const since = opt('--since') || new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
if (trip && !/^[0-9a-f-]{36}$/i.test(trip)) { console.error('--trip must be a trip id'); process.exit(1); }
if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) { console.error('--since must be YYYY-MM-DD'); process.exit(1); }

function sql(query) {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'photo-cov-')), 'q.sql');
  writeFileSync(file, query);
  const out = JSON.parse(execFileSync('npx', ['-y', 'supabase', 'db', 'query', '--linked', '--read-only', '-f', file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  if (!Array.isArray(out.rows)) throw new Error(out.error?.message || 'query failed');
  return out.rows;
}

const where = trip ? `t.id = '${trip}'` : `t.created_at >= '${since}'`;
const rows = sql(`select coalesce(nullif(a.photo_source, ''), 'pending') as src, count(*)::int as n
  from activities a join itinerary_days d on d.id = a.day_id join trips t on t.id = d.trip_id
  where ${where} and coalesce(a.venue_name, '') <> ''
    and lower(coalesce(a.category, '')) not in ('transport', 'flight', 'arrival', 'departure')
  group by 1 order by 2 desc`);
const NOT_FOUND = new Set(['pending', 'none', 'retry', 'street']);
const total = rows.reduce((s, r) => s + r.n, 0);
const found = rows.filter((r) => !NOT_FOUND.has(r.src)).reduce((s, r) => s + r.n, 0);
const looked = total - (rows.find((r) => r.src === 'pending')?.n || 0);
console.log(trip ? `trip ${trip}` : `trips created since ${since}`);
console.log(`venues ${total}, looked up ${looked}, found ${found} (${looked ? ((100 * found) / looked).toFixed(1) : '-'}% of looked up)`);
for (const r of rows) console.log(`  ${r.src.padEnd(10)} ${r.n}`);
try {
  const usage = sql(`select source, calls, cap, state from photo_source_usage where month = date_trunc('month', now())::date order by source`);
  if (usage.length) console.log('this month:', usage.map((u) => `${u.source} ${u.calls}/${u.cap} ${u.state}`).join(', '));
} catch { /* migration 025 not applied yet */ }
