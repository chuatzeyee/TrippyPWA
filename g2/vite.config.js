import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import { feedOrigin } from './scripts/feed-origin.mjs'

// The version of the plugin, for the tutorial (src/tutorial.js): a new release plays it once.
const pack = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
const version = pack.version
// The version of the SDK the plugin was built with, for Diagnostics (src/diag.js).
const sdk = pack.dependencies['@evenrealities/even_hub_sdk']

// The plugin is its own small site: it is not part of the PWA build, its service worker or the
// Pages deploy. The feed origin is the only value taken from the environment (see feed-origin.mjs).
export default defineConfig(({ command }) => {
  const origin = feedOrigin()
  if (!origin && command === 'build') throw new Error('No project address: set VITE_SUPABASE_URL in ../.env.local')
  return {
    root: import.meta.dirname,
    base: './',
    envPrefix: 'G2_PUBLIC_',
    define: { __FEED_ORIGIN__: JSON.stringify(origin), __PLUGIN_VERSION__: JSON.stringify(version), __SDK_VERSION__: JSON.stringify(sdk) },
    // Bound to this machine alone; `npm run dev:phone` opens it to the network for the QR step.
    // The server may read this folder and the pure modules the plugin imports, nothing else of the
    // checkout (the folder above holds real trips and notes). Two files of the server's shared code
    // are among those modules: the list of theme park names (js/lib/hud-rows.js reads it) and the one it imports.
    server: { port: 5174, strictPort: true, fs: { strict: true, allow: ['.', '../js/lib', '../supabase/functions/_shared/park-guide.mjs', '../supabase/functions/_shared/chat-plan.mjs'] } },
    // trains.js and trip-extras.js use regex lookbehind, which Safari reads from 16.4 on.
    build: { outDir: 'dist', emptyOutDir: true, target: ['safari16.4', 'chrome111'] },
  }
})
