// Writes app.json (not committed) from app.template.json with the network allow-list set to the
// one origin the plugin reads. Run by `npm run pack`.
import { readFileSync, writeFileSync } from 'node:fs';
import { feedOrigin } from './feed-origin.mjs';

const origin = feedOrigin();
if (!origin.startsWith('https://')) {
  console.error('No https project address found. Set VITE_SUPABASE_URL in ../.env.local, and do not pack with G2_FEED_ORIGIN set to a local mock.');
  process.exit(1);
}
const template = JSON.parse(readFileSync(new URL('../app.template.json', import.meta.url), 'utf8'));
const permissions = template.permissions.map((entry) => (entry.name === 'network' ? { ...entry, whitelist: [origin] } : entry));
writeFileSync(new URL('../app.json', import.meta.url), `${JSON.stringify({ ...template, permissions }, null, 2)}\n`);
console.log('app.json written with one allowed origin.');
