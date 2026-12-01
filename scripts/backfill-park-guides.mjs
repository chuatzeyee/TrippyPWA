// One-off backfill: park guides (map, route, crowds, Express) for trips made
// before the park-guide rollout. Finds trips with a theme park stop that has
// no extras.parkGuides entry yet and POSTs each to the deployed park-guide
// edge function (three parks a call; repeated while `remaining` > 0).
// Idempotent: a park already looked up is never searched again.
//
// Usage:
//   SUPABASE_ACCESS_TOKEN=$(cat ~/.supabase/access-token) \
//   SUPABASE_SERVICE_ROLE_KEY=<secret key: supabase projects api-keys --reveal, the sb_secret_ one> \
//   node scripts/backfill-park-guides.mjs [--dry-run]
import { themeParks } from '../supabase/functions/_shared/park-guide.mjs';

const PROJECT = 'hrbhwnscjeokaovoivmn';
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const DRY = process.argv.includes('--dry-run');
if (!TOKEN) { console.error('SUPABASE_ACCESS_TOKEN required (Management API)'); process.exit(1); }
if (!SERVICE_KEY && !DRY) { console.error('SUPABASE_SERVICE_ROLE_KEY required (to invoke park-guide)'); process.exit(1); }

const FN_URL = `https://${PROJECT}.supabase.co/functions/v1/park-guide`;
const MAX_CALLS_PER_TRIP = 4;

async function sql(query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${PROJECT}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) throw new Error(`SQL ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

// Every trip's stops, grouped by day; theme park detection is the same code the function uses.
const rows = await sql(`
  select t.id, t.title, coalesce(t.extras->'parkGuides', '{}'::jsonb) as guides, d.day_number, d.date,
         a.title as a_title, a.venue_name, a.category
  from trips t join itinerary_days d on d.trip_id = t.id join activities a on a.day_id = d.id
  where t.status is distinct from 'generating'
  order by t.id, d.day_number`);

const trips = new Map();
for (const r of rows) {
  const t = trips.get(r.id) || { id: r.id, title: r.title, guides: r.guides || {}, days: new Map() };
  const day = t.days.get(r.day_number) || { date: r.date, activities: [] };
  day.activities.push({ title: r.a_title, venue_name: r.venue_name, category: r.category });
  t.days.set(r.day_number, day);
  trips.set(r.id, t);
}
const todo = [...trips.values()]
  // Parks never looked up, and parks stored without any map (a search that failed).
  .map(t => ({ ...t, parks: themeParks([...t.days.values()]).filter(p => !t.guides[p.key] || (!t.guides[p.key].page && !t.guides[p.key].image)) }))
  .filter(t => t.parks.length);

console.log(`${todo.length} trip(s) with parks to look up`);
for (const t of todo) console.log(`  ${t.id} ${t.title}: ${t.parks.map(p => p.name).join(', ')}`);
if (DRY) process.exit(0);

let ok = 0, failed = 0;
for (const t of todo) {
  let done = false;
  for (let i = 0; i < MAX_CALLS_PER_TRIP && !done; i++) {
    const res = await fetch(FN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SERVICE_KEY}`, apikey: SERVICE_KEY },
      body: JSON.stringify({ tripId: t.id, retryNoMap: true }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.ok) { console.log(`  FAILED ${t.title} (${res.status} ${body.error || ''})`); failed++; break; }
    if (!body.remaining) {
      done = true; ok++;
      const found = Object.values(body.parkGuides || {}).map(g => `${g.name}: ${[g.image && 'map image', g.page && 'map page', g.guide && 'guide'].filter(Boolean).join(', ') || 'nothing found'}`);
      console.log(`  ok ${t.title}${body.searchProblem ? ` (search: ${body.searchProblem})` : ''}\n    ${found.join('\n    ')}`);
    }
  }
}
console.log(`Done: ${ok} ok, ${failed} failed`);
