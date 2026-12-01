// The park block on a theme park stop: the park's map (an image a vision check
// confirmed, linked from its owner with a credit, and the official map page or
// PDF), a suggested route, crowd tips and Express pass advice. Found once per
// park by the park-guide edge function and kept in trips.extras.parkGuides.
import { escapeHtml as esc } from '../data/day-builder.js';
import { to12h } from '../lib/locale.js';
import { isThemePark, parkKey, themeParks } from '../../supabase/functions/_shared/park-guide.mjs';

export { isThemePark, parkKey };

const safeHttps = (url) => (/^https:\/\//i.test(String(url || '')) ? String(url) : '');

/** The guide for this stop, or '' when it is not a park or nothing was found for it. */
export function parkGuideHtml(activity, guides) {
  return isThemePark(activity) ? parkBlockHtml(parkKey(activity), guides?.[parkKey(activity)]) : '';
}

/** The block for one park key: a hidden slot until its guide is looked for, '' when nothing was found. */
export function parkBlockHtml(key, g) {
  if (!g) return `<div class="td-park td-park--pending" data-park-key="${esc(key)}" hidden></div>`;
  const imageUrl = safeHttps(g.image?.url);
  const pageUrl = safeHttps(g.page?.url);
  const guide = g.guide || {};
  const route = Array.isArray(guide.route) ? guide.route : [];
  const crowds = Array.isArray(guide.crowds) ? guide.crowds : [];
  if (!imageUrl && !pageUrl && !route.length && !crowds.length && !guide.express) return '';
  const source = safeHttps(g.image?.page) || imageUrl;
  return `
    <details class="td-park" data-park-key="${esc(key)}">
      <summary class="td-park-summary">Park guide: ${[imageUrl || pageUrl ? 'map' : '', route.length ? 'route' : '', crowds.length ? 'crowds' : '', guide.express ? 'Express' : ''].filter(Boolean).join(', ')}</summary>
      ${imageUrl ? `
        <a class="td-park-map" href="${esc(imageUrl)}" target="_blank" rel="noopener noreferrer">
          <img src="${esc(imageUrl)}" alt="Map of ${esc(g.name)}" loading="lazy" referrerpolicy="no-referrer"
            ${g.image.width && g.image.height ? `width="${Number(g.image.width)}" height="${Number(g.image.height)}"` : ''}
            data-park-map-img>
        </a>
        <p class="td-park-credit">Map from <a href="${esc(source)}" target="_blank" rel="noopener noreferrer">${esc(g.image.domain || 'the web')}</a>. Tap to open it full size.</p>` : ''}
      ${pageUrl ? `<a class="td-park-official btn btn--sm btn--pill" href="${esc(pageUrl)}" target="_blank" rel="noopener noreferrer">Park map${/\.pdf(\?|$)/i.test(pageUrl) ? ' (PDF)' : ''}${g.page.domain ? ` on ${esc(g.page.domain)}` : ''}</a>` : ''}
      ${route.length ? `<h4 class="td-park-head">Suggested route</h4><ol class="td-park-route">${route.map(s => `<li>${esc(to12h(s))}</li>`).join('')}</ol>` : ''}
      ${crowds.length ? `<h4 class="td-park-head">Beat the crowds</h4>${crowds.map(s => `<p class="td-park-line">${esc(to12h(s))}</p>`).join('')}` : ''}
      ${guide.express ? `<h4 class="td-park-head">Express pass</h4><p class="td-park-line">${esc(to12h(guide.express))}</p>` : ''}
      ${route.length || crowds.length || guide.express ? '<p class="td-park-credit">Suggested by Trippy. Check the park\'s site for today\'s hours, closures and prices.</p>' : ''}
    </details>`;
}

/** Hide map images that no longer load (they are linked from their owners' sites). */
export function bindParkMapImages(container) {
  for (const img of container.querySelectorAll('img[data-park-map-img]')) {
    const hide = () => { img.closest('.td-park-map').hidden = true; };
    if (img.complete && img.naturalWidth === 0 && img.src) hide();
    else img.addEventListener('error', hide, { once: true });
  }
}

/** True when the trip has a park whose guide has not been looked for yet. */
export function needsParkGuides(trip) {
  const done = trip?.extras?.parkGuides || {};
  return themeParks(trip?.itinerary_days || []).some(p => !done[p.key]);
}

/**
 * Ask the server for the trip's missing park guides (it does three parks a
 * call; this loops while more remain, at most `maxCalls` times).
 * @returns {Promise<object|null>} every park guide of the trip, or null on failure
 */
export async function fetchParkGuides(tripId, { invoke, maxCalls = 4 } = {}) {
  const call = invoke || (async (...args) => (await import('../lib/supabase.js')).supabase.functions.invoke(...args));
  let guides = null;
  for (let i = 0; i < maxCalls; i++) {
    const { data, error } = await call('park-guide', { body: { tripId }, timeout: 120_000 });
    if (error || !data?.ok) return guides;
    guides = data.parkGuides || {};
    if (!data.remaining) break;
  }
  return guides;
}
