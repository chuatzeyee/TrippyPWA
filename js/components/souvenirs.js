// Souvenir ideas on the Spending tab: what to bring home, where to buy it and
// what it costs, from trips.extras.souvenirs (written by generation). The
// traveller's souvenir budget from the wizard heads the list when they set one.
import { escapeHtml as esc } from '../data/day-builder.js';
import { formatNumber } from '../lib/locale.js';

const GIFT_ICON = 'M20 6h-2.18c.11-.31.18-.65.18-1 0-1.66-1.34-3-3-3-1.05 0-1.96.54-2.5 1.35l-.5.67-.5-.68C10.96 2.54 10.05 2 9 2 7.34 2 6 3.34 6 5c0 .35.07.69.18 1H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-5-2c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zM9 4c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm11 15H4v-2h16v2zm0-5H4V8h5.08L7 10.83 8.62 12 11 8.76l1-1.36 1 1.36L15.38 12 17 10.83 14.92 8H20v6z';
const text = (v) => String(v ?? '').trim();

/** The section, or '' when the trip has no souvenir ideas. */
export function souvenirsHtml(trip, sym) {
  const items = (Array.isArray(trip?.extras?.souvenirs) ? trip.extras.souvenirs : [])
    .filter(s => s && typeof s === 'object' && text(s.name));
  if (!items.length) return '';
  const budget = Math.round(Number(trip.wizard_state?.budget?.souvenirs) || 0);
  return `
    <div class="td-savings-section td-souvenirs">
      <h3 class="td-spending-title"><svg class="td-icon" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${GIFT_ICON}"/></svg> Souvenir ideas</h3>
      ${budget > 0 ? `<p class="td-souvenirs-budget">Your souvenir budget: ${esc(sym)}${formatNumber(budget)} for the whole trip.</p>` : ''}
      <div class="td-savings-tips">
        ${items.map(s => `
          <div class="td-savings-tip">
            <span class="td-savings-tip-icon">${esc(text(s.icon) || '🎁')}</span>
            <div class="td-savings-tip-content">
              <div class="td-savings-tip-title">${esc(text(s.name))}</div>
              ${text(s.description) ? `<div class="td-savings-tip-desc">${esc(text(s.description))}</div>` : ''}
              ${text(s.where) ? `<div class="td-savings-tip-desc">Where: ${esc(text(s.where))}</div>` : ''}
              ${text(s.priceRange) ? `<div class="td-savings-tip-save">${esc(text(s.priceRange))}</div>` : ''}
            </div>
          </div>`).join('')}
      </div>
    </div>`;
}
