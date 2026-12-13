import { defineConfig } from 'vite'
import { feedOrigin } from './scripts/feed-origin.mjs'

// The plugin is its own small site: it is not part of the PWA build, its service worker or the
// Pages deploy. The feed origin is the only value taken from the environment (see feed-origin.mjs).
export default defineConfig(({ command }) => {
  const origin = feedOrigin()
  if (!origin && command === 'build') throw new Error('No project address: set VITE_SUPABASE_URL in ../.env.local')
  return {
    root: import.meta.dirname,
    base: './',
    envPrefix: 'G2_PUBLIC_',
    define: { __FEED_ORIGIN__: JSON.stringify(origin) },
    // Bound to this machine alone; `npm run dev:phone` opens it to the network for the QR step.
    // The server may read this folder and the pure modules the plugin imports, nothing else of the
    // checkout (the folder above holds real trips and notes).
    server: { port: 5174, strictPort: true, fs: { strict: true, allow: ['.', '../js/lib'] } },
    // trains.js and trip-extras.js use regex lookbehind, which Safari reads from 16.4 on.
    build: { outDir: 'dist', emptyOutDir: true, target: ['safari16.4', 'chrome111'] },
  }
})
