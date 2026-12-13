// Where the plugin reads the trip from: the origin of the Supabase project, taken from the same
// VITE_SUPABASE_URL the PWA builds with (../.env.local), so it is never written in a committed file.
// G2_FEED_ORIGIN overrides it for a local mock feed. Only that one line of the env file is read:
// the anon key beside it never enters this build.
import { readFileSync } from 'node:fs';

const KEY = 'VITE_SUPABASE_URL';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

/** The origin of an address, when it is https (or http on this machine); '' for anything else. */
export function originOf(address) {
  try {
    const url = new URL(String(address ?? '').trim());
    const safe = url.protocol === 'https:' || (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname));
    return safe && !url.username && !url.password ? url.origin : '';
  } catch {
    return '';
  }
}

/** The value of VITE_SUPABASE_URL in the text of an env file; '' when it has none. */
export function supabaseUrlIn(envText) {
  const line = String(envText ?? '').split(/\r?\n/).find((entry) => entry.trim().startsWith(`${KEY}=`));
  return line ? line.trim().slice(KEY.length + 1).trim().replace(/^(['"])(.*)\1$/, '$2') : '';
}

function readText(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
}

/**
 * The feed origin of this checkout.
 * @param {{ env?: Record<string, string|undefined>, files?: Array<string|URL> }} [given]
 * @returns {string} '' when nothing names one
 */
export function feedOrigin({ env = process.env, files = [new URL('../../.env.local', import.meta.url), new URL('../../.env', import.meta.url)] } = {}) {
  const named = env.G2_FEED_ORIGIN || env[KEY] || files.map((file) => supabaseUrlIn(readText(file))).find(Boolean) || '';
  return originOf(named);
}
