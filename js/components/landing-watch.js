// The landing's second action: a plain link to the intro reel, a page of its own in public/intro/.
// Words: landing.watchIntro and landing.watchIntroTime in the string tables. The static landing in
// index.html carries the English markup letter for letter (landing-watch.test.js).
import { t } from '../lib/i18n.js';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
const PLAY = '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
// One split-flap cell (the markup of flap() in dashboard.js) with the play mark where a letter would be.
const TILE = `<span class="flap-cell"><span class="flap-face">${PLAY}</span><span class="flap-top"><span class="flap-top-text">${PLAY}</span></span><span class="flap-bottom"><span class="flap-bottom-text">${PLAY}</span></span></span>`;

/** @param {(key: string) => string} [translate] @returns {string} */
export function watchIntroHtml(translate = t) {
  // ponytail: a relative address, like manifest.json and icons/ in index.html; the app is hash-routed, so the
  // document always sits at the base. index.html by name, because the dev server answers intro/ with the app.
  return `<a class="landing-watch" href="intro/index.html" data-watch-intro>${TILE}<span>${esc(translate('landing.watchIntro'))}</span> <span class="landing-watch-time">${esc(translate('landing.watchIntroTime'))}</span></a>`;
}
