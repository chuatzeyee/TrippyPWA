// Writes the two files that name the project address (neither is committed): app.json from
// app.template.json with the network allow-list set to the one origin the plugin reads, and
// public/widget/manifest.json from widget.manifest.template.json with the endpoint of the
// Dashboard card on that same origin. Run by `npm run pack`, and with --preview by
// `npm run dev:phone`, where a local mock feed is allowed (Widget preview takes http).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { feedOrigin } from './feed-origin.mjs';
import { widgetManifest } from './widget-manifest.mjs';

const preview = process.argv.includes('--preview');
const origin = feedOrigin();
if (!origin || (!preview && !origin.startsWith('https://'))) {
  console.error('No https project address found. Set VITE_SUPABASE_URL in ../.env.local, and do not pack with G2_FEED_ORIGIN set to a local mock.');
  process.exit(1);
}
const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const write = (path, value) => writeFileSync(new URL(path, import.meta.url), `${JSON.stringify(value, null, 2)}\n`);

const template = json('../app.template.json');
const permissions = template.permissions.map((entry) => (entry.name === 'network' ? { ...entry, whitelist: [origin] } : entry));
write('../app.json', { ...template, permissions });
mkdirSync(new URL('../public/widget/', import.meta.url), { recursive: true });
write('../public/widget/manifest.json', widgetManifest(json('../widget.manifest.template.json'), origin, { preview }));
console.log('app.json and public/widget/manifest.json written with one origin.');
