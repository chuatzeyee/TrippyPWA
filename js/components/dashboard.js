import { navigate, reloadCurrentRoute } from '../router.js';
import { logger } from '../lib/logger.js';
import { hasLocalSession } from '../lib/supabase.js';
import { escapeHtml } from '../data/day-builder.js';
import { getAllTrips } from '../data/registry.js';
import { DESTINATIONS } from '../wizard/destinations.js';
import { formatNumber, formatWeekdayDate, formatCityList } from '../lib/locale.js';
import { convert, canConvert } from '../data/currencies.js';
import { getHomeCurrency } from '../data/user-prefs.js';
import { isSquareMode, onSquareModeChange } from '../lib/square-mode.js';
import { prefersReducedMotion } from '../lib/motion.js';
import { activeViewId } from '../views/registry.js';
import { buildDeckHtml, mountCardDeck } from '../lib/card-deck.js';
import { listCoverCopies } from '../lib/trip-cover.js';
import { estimateGenerationMinutes } from '../lib/trip-extras.js';
import { signInConsentHtml } from '../auth/signin-consent.js';
import { watchIntroHtml } from './landing-watch.js';

// Human label for each trip stage. Maps the internal status to friendly copy
// (the dashboard mockup uses "Live" for an in-progress trip).
const STAGE_LABEL = {
  planning: 'Planning',
  upcoming: 'Upcoming',
  active: 'Live',
  past: 'Past',
  generating: 'Planning',
  failed: 'Failed',
};

// Whole days from today until the trip starts (null if no date or already begun).
function daysUntil(trip) {
  if (!trip.dates?.start) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(trip.dates.start + 'T00:00:00');
  const diff = Math.round((start - today) / 86400000);
  return diff > 0 ? diff : null;
}

// Short countdown string for the badge ("11 days", "Tomorrow", "Today").
function countdownLabel(trip, status) {
  if (status === 'active') return 'Today';
  const d = daysUntil(trip);
  if (d === null) return '';
  if (d === 1) return 'Tomorrow';
  return `${d} days`;
}

// Async renders must only write into #app while the dashboard is still the route.
function isDashboardRoute() {
  const path = location.hash.replace(/^#/, '').split('?')[0];
  return path === '' || path === '/';
}

let _authModule = null;
async function getAuth() {
  if (!_authModule) _authModule = await import('../auth/auth.js');
  return _authModule;
}

function flagImg(code, size = 20) {
  if (!code || !/^[a-z]{2}(-[a-z]{2,3})?$/.test(code)) return '';
  const w = size <= 20 ? 40 : 80;
  return `<img src="https://flagcdn.com/w${w}/${code}.png" width="${size}" height="${Math.round(size * 0.75)}" alt="" style="border-radius:2px; object-fit:cover;">`;
}

function getTripStatus(trip) {
  if (!trip.dates?.start) return 'planning';
  const now = new Date();
  const start = new Date(trip.dates.start + 'T00:00:00');
  const end = new Date(trip.dates.end + 'T23:59:59');
  if (now < start) return 'upcoming';
  if (now <= end) return 'active';
  return 'past';
}

function formatDates(trip) {
  if (!trip.dates?.start) return 'Dates TBD';
  const dateStr = formatWeekdayDate(trip.dates.start);
  const dayCount = trip.dayCount || 0;
  return `${dateStr}${dayCount > 0 ? `, ${dayCount} ${dayCount === 1 ? 'day' : 'days'}` : ''}`;
}

// Show the trip total converted into the traveler's home currency, e.g.
// "CHF1,108" with "≈ S$1,650" beneath it. Hidden when home == trip currency or
// when we have no rate for either currency.
function tripCardHomeTotal(budget) {
  const home = getHomeCurrency();
  if (!home?.code) return '';
  const tripCode = budget.currencyCode || 'USD';
  if (home.code === tripCode) return '';
  if (!canConvert(home.code) || !canConvert(tripCode)) return '';
  const converted = convert(budget.total, tripCode, home.code);
  return `<span class="trip-card-budget-home">&asymp; ${escapeHtml(home.symbol || '')}${formatNumber(converted)}</span>`;
}

const COVER_GRADIENT = 'background: linear-gradient(135deg, var(--terracotta-light), var(--teal-light))';
// Wikimedia's standard thumbnail widths; other widths may be refused.
const COVER_WIDTHS = [500, 960, 1280];

// A v2 cover (picked by the server) has a 1280px copy and a large one: cards
// load the small copy and only big, dense screens the large one. Older covers
// are usually ~250px Wikipedia thumbnails (".../250px-Name.jpg"): offer a few
// widths and let the browser pick one for the card size and pixel density. If
// a width larger than the original is refused, the error handler in
// renderDashboard falls back to the original URL (data-fallback).
function coverImg(url, { cls, sizes, lazy, copies = null }) {
  if (!url) return '';
  const sized = !copies && /\/\d+px-/.test(url);
  const at = (w) => url.replace(/\/\d+px-/, `/${w}px-`);
  const srcset = copies
    ? `${copies.small.url} ${copies.small.w}w, ${copies.large.url} ${copies.large.w}w`
    : sized ? COVER_WIDTHS.map(w => `${at(w)} ${w}w`).join(', ') : '';
  const src = copies ? copies.small.url : sized ? at(COVER_WIDTHS[0]) : url;
  // A v2 cover is cropped at its picked height (older covers stay centred).
  const focus = copies && Number.isFinite(copies.focusY) ? ` style="--cover-focus-y: ${copies.focusY}%"` : '';
  return `<img class="${cls}" src="${escapeHtml(src)}"${focus}
    ${srcset ? `srcset="${escapeHtml(srcset)}" sizes="${sizes}"` : ''}
    data-fallback="${escapeHtml(url)}" alt="" ${lazy ? 'loading="lazy"' : ''} decoding="async">`;
}

// Database emoji is user text; a flag fallback is our own markup.
function tripEmojiHtml(trip) {
  if (trip.emoji) return escapeHtml(trip.emoji);
  return flagImg(trip.flag, 20) || '🌍';
}

// A real link over the whole card, so trips open with the keyboard (Enter) and
// screen readers announce them. Buttons inside the card sit above it.
function tripLink(trip) {
  return `<a class="trip-card-link" href="#/trip/${encodeURIComponent(trip.id)}" aria-label="${escapeHtml(`Open ${trip.title}`)}"></a>`;
}

function renderTripCard(trip, index) {
  const isGenerating = trip.status === 'generating';
  const isFailed = trip.status === 'failed';
  const status = isGenerating ? 'generating' : isFailed ? 'failed' : getTripStatus(trip);

  return `
    <article class="trip-card ${isGenerating ? 'trip-card--generating' : ''} ${isFailed ? 'trip-card--failed' : ''} animate-in" style="animation-delay: ${index * 60}ms" data-trip-id="${escapeHtml(trip.id)}">
      ${isGenerating || isFailed ? '' : tripLink(trip)}
      <div class="trip-card-hero" style="${COVER_GRADIENT}">
        ${coverImg(trip.coverImage, { cls: 'trip-card-cover', sizes: '(max-width: 640px) 100vw, 420px', lazy: true, copies: trip.coverCopies })}
        <span class="trip-card-emoji">${tripEmojiHtml(trip)}</span>
        ${isGenerating ? '<div class="trip-card-gen-shimmer"></div>' : ''}
        <span class="trip-card-stage trip-card-stage--${status}">
          <span class="status-dot status-dot--${status}"></span>${STAGE_LABEL[status] || 'Planning'}
        </span>
        ${!isGenerating && !isFailed && countdownLabel(trip, status) ? `<span class="trip-card-countdown">${countdownLabel(trip, status)}</span>` : ''}
      </div>
      <div class="trip-card-body">
        <h3 class="trip-card-title">${escapeHtml(trip.title)}</h3>
        <div class="trip-card-meta">
          <span>${formatDates(trip)}</span>
          ${trip.shared ? '<span class="trip-card-shared">Shared with you</span>' : ''}
        </div>
        ${isGenerating ? `
          <div class="trip-card-gen-status">
            <span class="trip-card-gen-dots"><span></span><span></span><span></span></span>
            <span class="trip-card-gen-label">Planning your itinerary</span>
            <span class="trip-card-gen-eta">Usually about ${estimateGenerationMinutes(trip.dayCount)} minutes <span class="trip-card-gen-elapsed" data-gen-elapsed></span></span>
          </div>
        ` : isFailed ? `
          <div class="trip-card-gen-status">
            <span style="color: var(--terracotta); font-size: 0.85rem;">Generation failed. Try again?</span>
            <div class="trip-card-fail-actions">
              <button class="btn btn--secondary btn--sm btn--pill" data-retry-trip="${escapeHtml(trip.id)}">Retry</button>
              ${trip.shared ? '' : `<button class="btn btn--ghost btn--sm btn--pill" data-delete-trip="${escapeHtml(trip.id)}">Delete</button>`}
            </div>
          </div>
        ` : trip.budget?.total ? `
          <div class="trip-card-budget">
            <span class="trip-card-budget-amount">${escapeHtml(trip.budget.currencySymbol || '$')}${formatNumber(trip.budget.total)}</span>
            ${tripCardHomeTotal(trip.budget)}
          </div>
        ` : '<div class="trip-card-budget">Budget TBD</div>'}
        ${status === 'active' ? `<button class="trip-card-now-btn" data-now-trip="${escapeHtml(trip.id)}">Current Activity &rarr;</button>` : ''}
      </div>
    </article>
  `;
}

// Pick the trip to feature in the hero: the soonest upcoming or currently-active
// trip. Returns its index in `trips`, or -1 if none qualifies (then no hero).
function pickFeaturedIndex(trips) {
  let best = -1;
  let bestScore = Infinity;
  trips.forEach((t, i) => {
    if (t.status === 'generating' || t.status === 'failed') return;
    const st = getTripStatus(t);
    if (st === 'active') { if (-1 < bestScore) { best = i; bestScore = -1; } return; }
    if (st === 'upcoming') {
      const d = daysUntil(t);
      if (d !== null && d < bestScore) { best = i; bestScore = d; }
    }
  });
  return best;
}

// Large featured trip card for the top of the dashboard.
function renderFeaturedHero(trip) {
  const status = trip.status === 'generating' ? 'generating'
    : trip.status === 'failed' ? 'failed' : getTripStatus(trip);
  const countdown = countdownLabel(trip, status);
  const budget = trip.budget?.total
    ? `${escapeHtml(trip.budget.currencySymbol || '$')}${formatNumber(trip.budget.total)}`
    : '';
  return `
    <article class="trip-hero animate-in" data-trip-id="${escapeHtml(trip.id)}" style="${COVER_GRADIENT}">
      ${coverImg(trip.coverImage, { cls: 'trip-hero-cover', sizes: '(max-width: 1024px) 100vw, 80vw', lazy: false, copies: trip.coverCopies })}
      <div class="trip-hero-scrim"></div>
      ${tripLink(trip)}
      <div class="trip-hero-top">
        <span class="trip-card-stage trip-card-stage--${status}">
          <span class="status-dot status-dot--${status}"></span>${STAGE_LABEL[status] || 'Planning'}
        </span>
        ${countdown ? `<span class="trip-hero-countdown">${countdown}</span>` : ''}
      </div>
      <div class="trip-hero-body">
        <span class="trip-hero-label">Next trip</span>
        <h2 class="trip-hero-title">${escapeHtml(trip.title)}</h2>
        <div class="trip-hero-meta">
          <span>${formatDates(trip)}</span>
          ${budget ? `<span class="trip-hero-budget">${budget}</span>` : ''}
        </div>
      </div>
    </article>
  `;
}

// Renders the trips area: a featured hero + bento grid for normal screens
// (.scroll-only), and a one-trip-per-card deck for square screens (.square-only).
// Both are emitted; CSS shows whichever matches the mode.
function renderTripsSection(trips) {
  if (trips.length === 0) return '';
  const featuredIdx = pickFeaturedIndex(trips);
  const heroTrip = featuredIdx >= 0 ? trips[featuredIdx] : null;
  const rest = trips.filter((_, i) => i !== featuredIdx);

  const scroll = `
    <div class="scroll-only">
      ${heroTrip ? renderFeaturedHero(heroTrip) : ''}
      <div class="trip-grid trip-grid--bento">
        ${rest.map((t, i) => renderTripCard(t, i)).join('')}
      </div>
    </div>
  `;

  // Square deck: hero trip first (rendered as a normal card), then the rest.
  const ordered = heroTrip ? [heroTrip, ...rest] : trips;
  const deck = `<div class="square-only">${buildDeckHtml(
    ordered.map(t => renderTripCard(t, 0)),
    { deckClass: 'trip-deck', label: 'Your trips' }
  )}</div>`;

  return scroll + deck;
}

function renderNoTrips() {
  return `
    <div class="dashboard-no-trips">
      <div class="dashboard-no-trips-icon">✈️</div>
      <h2 class="dashboard-no-trips-title">Your next adventure starts here</h2>
      <p class="dashboard-no-trips-text">Tell us where and how you like to travel, and we'll craft a day by day plan in minutes.</p>
      <button class="btn btn--primary btn--lg btn--pill" data-action="new-trip">+ Plan your first trip</button>
      <button class="btn btn--ghost btn--lg btn--pill dashboard-import-btn" data-action="import-trip">Import trip</button>
      <p class="dashboard-no-trips-hint">Already booked? Bring your flights, hotels and plans in from your emails or notes.</p>
    </div>`;
}

// The trip list couldn't be fetched: say so instead of showing "no trips".
function renderLoadError() {
  return `
    <div class="dashboard-no-trips dashboard-load-error" role="alert">
      <h2 class="dashboard-no-trips-title">We couldn't load your trips</h2>
      <p class="dashboard-no-trips-text">Check your connection and try again. Your saved trips are not affected.</p>
      <button class="btn btn--primary btn--lg btn--pill" data-action="retry-trips">Try again</button>
    </div>`;
}

function renderStaleNote() {
  return `
    <p class="dashboard-stale-note" role="status">
      We couldn't reach Trippy, so these are the trips we loaded earlier.
      <button class="btn btn--ghost btn--sm btn--pill" data-action="retry-trips">Try again</button>
    </p>`;
}

// A stored session that still couldn't be confirmed after a while.
function renderReconnect() {
  return `
    <div class="dashboard container">
      <div class="dashboard-no-trips dashboard-load-error" data-dashboard-waiting role="alert">
        <h1 class="dashboard-no-trips-title">We can't reach Trippy right now</h1>
        <p class="dashboard-no-trips-text">Your sign-in needs a connection to refresh. Check your connection and try again, or sign in again.</p>
        <button class="btn btn--primary btn--lg btn--pill" data-action="retry-session">Try again</button>
        <button class="btn btn--ghost btn--lg btn--pill" data-action="sign-in">Sign in again</button>
      </div>
    </div>`;
}

function renderAuthDashboard(trips, { loadError = false, stale = false } = {}) {
  const featured = ['Tokyo', 'Paris', 'Bali', 'Bangkok', 'Barcelona', 'Melbourne', 'Seoul', 'Istanbul', 'New York', 'Kyoto', 'Taipei'];
  const dests = featured.map(n => DESTINATIONS.find(d => d.name === n)).filter(Boolean);
  const body = trips.length > 0
    ? `${stale ? renderStaleNote() : ''}${renderTripsSection(trips)}`
    : loadError ? renderLoadError() : renderNoTrips();

  return `
    <div class="dashboard-merged">
      <div class="dashboard-merged-body">
        <div class="dashboard-header">
          <h1 class="dashboard-greeting">Where to next?</h1>
          <div class="dashboard-header-actions">
            <button class="btn btn--ghost btn--lg btn--pill dashboard-import-btn" data-action="import-trip">Import trip</button>
            <button class="btn btn--primary btn--lg btn--pill dashboard-new-trip-btn" data-action="new-trip">+ Plan a Trip</button>
          </div>
        </div>
        ${body}
        <section class="dashboard-dest-picks">
          <h3 class="landing-section-title">Popular destinations</h3>
          <div class="dest-circle-grid">
            ${dests.map(d => `
              <div class="dest-circle" data-city="${escapeHtml(d.name)}" role="button" tabindex="0" aria-label="Plan a trip to ${escapeHtml(d.name)}">
                <img class="dest-circle-img" src="${escapeHtml(d.image)}" alt="${escapeHtml(d.name)}" loading="lazy" decoding="async">
                <span class="dest-circle-label">
                  ${d.flag ? `<img src="https://flagcdn.com/w40/${d.flag}.png" width="14" height="10" alt="" style="border-radius:2px; object-fit:cover;">` : ''}
                  ${escapeHtml(d.name)}
                </span>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    </div>
  `;
}

function renderEmpty() {
  const featured = ['Tokyo', 'Paris', 'Bali', 'Bangkok', 'Barcelona', 'Melbourne', 'Seoul', 'Istanbul', 'New York', 'Kyoto', 'Taipei'];
  const dests = featured.map(n => DESTINATIONS.find(d => d.name === n)).filter(Boolean);
  const flap = ch => `<span class="flap-cell"><span class="flap-face">${ch}</span><span class="flap-top"><span class="flap-top-text">${ch}</span></span><span class="flap-bottom"><span class="flap-bottom-text">${ch}</span></span></span>`;

  return `
    <div class="dashboard-empty">
      <div class="landing-scanlines"></div>
      <div class="landing-bg">
        <div class="landing-grid-dots"></div>
      </div>
      <section class="landing-hero">
        <div class="landing-coords">1.3521&deg;N 103.8198&deg;E | SIN to anywhere</div>
        <div class="landing-logo">
          <svg class="landing-logo-plane" width="36" height="36" viewBox="0 0 24 24" fill="currentColor"><path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>
          <span class="landing-logo-flaps landing-glitch" data-text="TRIPPY">${'TRIPPY'.split('').map(flap).join('')}</span>
        </div>
        <h1 class="landing-headline">
          <span class="landing-hl-your">Your</span>
          <span class="landing-hl-city">${'next'.split('').map(flap).join('')}</span>
          <span class="landing-hl-accent">adventure<span class="landing-cursor"></span></span>
        </h1>
        <p class="landing-tagline">Trip planning in minutes, not hours.<br>Pick a destination, set your style and we'll craft your plans.</p>
        <div class="landing-cta">
          <div class="landing-actions">
            <button class="btn btn--primary btn--lg btn--pill landing-cta-btn" data-action="new-trip"><svg class="landing-cta-google" width="20" height="20" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09a6.97 6.97 0 010-4.17V7.07H2.18a11.01 11.01 0 000 9.86l3.66-2.84z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg> Sign in to start planning</button>
            ${watchIntroHtml()}
          </div>
          ${signInConsentHtml()}
        </div>
        <div class="landing-proof">
          <span class="landing-proof-item"><strong>${DESTINATIONS.length}+</strong> destinations</span>
          <span class="landing-proof-dot"></span>
          <span class="landing-proof-item"><strong>7</strong> continents</span>
          <span class="landing-proof-dot"></span>
          <span class="landing-proof-item"><span class="landing-ai-badge"><span class="landing-ai-dot"></span> AI-Powered</span></span>
        </div>
        <button class="landing-scroll-hint" onclick="this.closest('.landing-hero').nextElementSibling.scrollIntoView({behavior:'smooth'})">
          <span class="landing-scroll-hint-label">Scroll for more</span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6z"/></svg>
        </button>
      </section>

      <section class="landing-features landing-reveal">
        <div class="landing-feature">
          <div class="landing-feature-icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M7.5 5.6L10 7 8.6 4.5 10 2 7.5 3.4 5 2l1.4 2.5L5 7zm12 9.8L17 14l1.4 2.5L17 19l2.5-1.4L22 19l-1.4-2.5L22 14zM22 2l-2.5 1.4L17 2l1.4 2.5L17 7l2.5-1.4L22 7l-1.4-2.5zm-7.63 5.29a1 1 0 00-1.41 0L1.29 18.96a1 1 0 000 1.41l2.34 2.34c.39.39 1.02.39 1.41 0L16.7 11.05a1 1 0 000-1.41l-2.33-2.35z"/></svg></div>
          <h3 class="landing-feature-title">AI Itineraries</h3>
          <p class="landing-feature-desc">Day-by-day plans with activities, timings, dining spots, and insider tips</p>
        </div>
        <div class="landing-feature">
          <div class="landing-feature-icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M21 18v1c0 1.1-.9 2-2 2H5c-1.11 0-2-.9-2-2V5c0-1.1.89-2 2-2h14c1.1 0 2 .9 2 2v1h-9c-1.11 0-2 .9-2 2v8c0 1.1.89 2 2 2h9zm-9-2h10V8H12v8zm4-2.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/></svg></div>
          <h3 class="landing-feature-title">Smart Budgets</h3>
          <p class="landing-feature-desc">Real cost estimates in local currency for flights, stays, food, and activities</p>
        </div>
        <div class="landing-feature">
          <div class="landing-feature-icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M12 10.9c-.61 0-1.1.49-1.1 1.1s.49 1.1 1.1 1.1c.61 0 1.1-.49 1.1-1.1s-.49-1.1-1.1-1.1zM12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm2.19 12.19L6 18l3.81-8.19L18 6l-3.81 8.19z"/></svg></div>
          <h3 class="landing-feature-title">Your Style</h3>
          <p class="landing-feature-desc">Pace, cuisine, nightlife, exploration. Every trip adapts to how you travel</p>
        </div>
        <div class="landing-feature">
          <div class="landing-feature-icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zm6.93 6h-2.95c-.32-1.25-.78-2.45-1.38-3.56 1.84.63 3.37 1.91 4.33 3.56zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2 0 .68.06 1.34.14 2H4.26zm.82 2h2.95c.32 1.25.78 2.45 1.38 3.56-1.84-.63-3.37-1.9-4.33-3.56zm2.95-8H5.08c.96-1.66 2.49-2.93 4.33-3.56C8.81 5.55 8.35 6.75 8.03 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66c-.09-.66-.16-1.32-.16-2 0-.68.07-1.35.16-2h4.68c.09.65.16 1.32.16 2 0 .68-.07 1.34-.16 2zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95c-.96 1.65-2.49 2.93-4.33 3.56zM16.36 14c.08-.66.14-1.32.14-2 0-.68-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38z"/></svg></div>
          <h3 class="landing-feature-title">${DESTINATIONS.length}+ Destinations</h3>
          <p class="landing-feature-desc">From Tokyo to Reykjavik, with cultural tips, visa info, and local insights</p>
        </div>
      </section>

      <section class="landing-steps landing-reveal">
        <h3 class="landing-section-title">How it works</h3>
        <div class="landing-steps-row">
          <div class="landing-step">
            <span class="landing-step-num">1</span>
            <h4 class="landing-step-title">Choose</h4>
            <p class="landing-step-desc">Pick a destination and your travel dates</p>
          </div>
          <div class="landing-step-arrow"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z"/></svg></div>
          <div class="landing-step">
            <span class="landing-step-num">2</span>
            <h4 class="landing-step-title">Customize</h4>
            <p class="landing-step-desc">Set budget, pace, and travel style</p>
          </div>
          <div class="landing-step-arrow"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z"/></svg></div>
          <div class="landing-step">
            <span class="landing-step-num">3</span>
            <h4 class="landing-step-title">Go</h4>
            <p class="landing-step-desc">Get a full itinerary in seconds</p>
          </div>
        </div>
      </section>

      <section class="landing-explore landing-reveal">
        <h3 class="landing-section-title">Popular destinations</h3>
        <div class="dest-circle-grid">
          ${dests.map(d => `
            <div class="dest-circle" data-city="${escapeHtml(d.name)}" role="button" tabindex="0" aria-label="Plan a trip to ${escapeHtml(d.name)}">
              <img class="dest-circle-img" src="${escapeHtml(d.image)}" alt="${escapeHtml(d.name)}" loading="lazy" decoding="async">
              <span class="dest-circle-label">
                ${d.flag ? `<img src="https://flagcdn.com/w40/${d.flag}.png" width="14" height="10" alt="" style="border-radius:2px; object-fit:cover;">` : ''}
                ${escapeHtml(d.name)}
              </span>
            </div>
          `).join('')}
        </div>
      </section>
    </div>
  `;
}

// Two shapes, as the static copy in index.html: its inline rules show the view
// block when a view will draw the page, and the classic block in square mode.
export function renderSkeleton() {
  const card = `
    <div class="skel-card">
      <div class="skel-card-hero skel-shimmer"></div>
      <div class="skel-card-body">
        <div class="skel-line skel-line--title skel-shimmer"></div>
        <div class="skel-line skel-line--meta skel-shimmer"></div>
        <div class="skel-line skel-line--budget skel-shimmer"></div>
      </div>
    </div>`;
  const row = '<div class="app-skel-row skel-shimmer"></div>';
  return `
    <div class="dashboard container app-skel--classic">
      <div class="dashboard-merged">
        <div class="dashboard-merged-body">
          <div class="dashboard-header">
            <div class="skel-line skel-line--heading skel-shimmer"></div>
            <div class="skel-btn skel-shimmer"></div>
          </div>
          <div class="trip-grid">
            ${card}${card}${card}
          </div>
        </div>
      </div>
    </div>
    <div class="app-skel--view">
      <div class="app-skel-head skel-shimmer"></div>
      <div class="app-skel-lead skel-shimmer"></div>
      ${row}${row}${row}
    </div>`;
}

let _dashboardTrips = [];
let _viewsMod = null; // dashboard-views.js, once a view has been asked for
let _clickHandlerBound = false;
let _genListenerBound = false;
let _elapsedTimer = null;
const _genStartTimes = new Map();

function startElapsedTicker(app, trips) {
  const generating = trips.filter(t => t.status === 'generating');
  for (const t of generating) {
    if (!_genStartTimes.has(t.id)) _genStartTimes.set(t.id, Date.now());
  }
  if (_elapsedTimer) { clearInterval(_elapsedTimer); _elapsedTimer = null; }
  if (generating.length === 0) return;

  const tick = () => {
    const root = document.getElementById('app');
    if (!root) return;
    let anyVisible = false;
    for (const t of generating) {
      for (const card of root.querySelectorAll(`[data-trip-id="${t.id}"]`)) {
        const span = card.querySelector('[data-gen-elapsed]');
        if (!span) continue;
        if (!card.classList.contains('trip-card--generating')) continue;
        anyVisible = true;
        const start = _genStartTimes.get(t.id) || Date.now();
        const secs = Math.floor((Date.now() - start) / 1000);
        const mm = Math.floor(secs / 60);
        const ss = String(secs % 60).padStart(2, '0');
        span.textContent = `(${mm}:${ss})`;
      }
    }
    if (!anyVisible) { clearInterval(_elapsedTimer); _elapsedTimer = null; }
  };
  tick();
  _elapsedTimer = setInterval(tick, 1000);
}

// Card data for one row from fetchAllTrips().
function toCardTrip(t) {
  const ws = t.wizard_state;
  const dest = ws?.multiCity ? ws?.destinations?.[0] : ws?.destination;
  const itineraryCount = Array.isArray(t.itinerary_days) ? t.itinerary_days.length : 0;
  const dateDayCount = t.start_date && t.end_date
    ? Math.round((new Date(t.end_date) - new Date(t.start_date)) / 86400000) + 1
    : 0;
  const dayCount = itineraryCount || dateDayCount;
  let activityTotal = 0;
  if (Array.isArray(t.itinerary_days)) {
    for (const day of t.itinerary_days) {
      if (Array.isArray(day.activities)) {
        for (const a of day.activities) activityTotal += (a.cost_amount || 0);
      }
    }
  }
  const budgetEstimate = (t.budget_daily || 0) * (t.travelers || 1) * (dayCount || 7);
  // For multi-city, show "A, B & C" from the wizard state rather than the
  // stored title (which the AI may have set to "A to B").
  const displayTitle = ws?.multiCity && ws?.destinations?.length > 0
    ? formatCityList(ws.destinations.map(d => d.name))
    : t.title;
  return {
    id: t.id,
    title: displayTitle,
    emoji: t.emoji || '',
    flag: dest?.flag || '',
    status: t.status,
    shared: Boolean(t.shared),
    dates: { start: t.start_date, end: t.end_date },
    dayCount,
    budget: {
      currencySymbol: dest?.currencySymbol || t.budget_currency_symbol || '$',
      currencyCode: dest?.currencyCode || t.budget_currency || 'USD',
      total: activityTotal > 0 ? activityTotal : budgetEstimate,
      spent: 0
    },
    coverImage: t.cover_image || dest?.image || '',
    coverCopies: listCoverCopies(t),
  };
}

// { rows, trips, loadError, stale, cachedAt }. A failed fetch is reported as an
// error, never as "no trips". `stale` means fetchAllTrips served the copy saved
// on this device at `cachedAt`. `rows` are the list rows as fetched (the views
// build their model from them); `trips` are the classic cards.
export async function loadTrips() {
  const failed = { rows: [], trips: [], loadError: true, stale: false, cachedAt: null };
  try {
    const { fetchAllTrips } = await import('../data/trip-repository.js');
    const { data, error, stale, cachedAt } = await fetchAllTrips();
    if (error) {
      logger.warn('data', 'Dashboard trips failed to load', { error });
      return failed;
    }
    const rows = data || [];
    return { rows, trips: rows.map(toCardTrip), loadError: false, stale: Boolean(stale), cachedAt: cachedAt ?? null };
  } catch (err) {
    logger.error('data', 'Dashboard trips failed to load', { error: err?.message });
    return failed;
  }
}

// ---- Stored session that isn't confirmed yet ----
// The token refresh can fail on a weak connection while the stored session
// stays, so isAuthenticated() is false. Show the skeleton briefly, re-render
// when the session arrives, and offer Retry / Sign in instead of waiting forever.
const SESSION_WAIT_MS = 8000;
let _sessionWait = null;

function stopWaitingForSession() {
  if (!_sessionWait) return;
  _sessionWait.unsubscribe();
  clearTimeout(_sessionWait.timer);
  _sessionWait = null;
}

function waitForSession() {
  stopWaitingForSession();
  const wait = { unsubscribe: () => {}, timer: 0 };
  _sessionWait = wait;
  wait.timer = setTimeout(() => {
    const app = document.getElementById('app');
    if (_sessionWait !== wait || !isDashboardRoute() || !app?.querySelector('.skel-card')) return;
    app.innerHTML = renderReconnect();
    releaseView();
  }, SESSION_WAIT_MS);
  getAuth().then((auth) => {
    if (_sessionWait !== wait) return;
    wait.unsubscribe = auth.onAuthChange((event) => {
      if (!['SIGNED_IN', 'TOKEN_REFRESHED', 'SIGNED_OUT'].includes(event)) return;
      // The app shell usually rebuilds the route on these events; only render
      // here if nothing else has started a dashboard render in the meantime.
      setTimeout(() => {
        if (_sessionWait !== wait) return;
        stopWaitingForSession();
        if (isDashboardRoute()) renderDashboard();
      }, 50);
    });
  }).catch(() => {});
}

// The #app listeners are bound once, before any early return in renderDashboard,
// so the reconnect card's buttons work even when the dashboard never fully rendered.
// Every handler reads what it needs from the DOM (or _dashboardTrips).
// True for elements inside dashboard markup (main view, reconnect card and the
// pre-rendered landing all use the .dashboard root).
const inDashboard = (el) => Boolean(el?.closest?.('.dashboard'));
// A destination shortcut: a view's button, or a circle of the classic page.
const DEST_SHORTCUT = '[data-action="plan-city"][data-city], .dest-circle[data-city]';
/**
 * What a handler draws again when its request returns. The #/atlas page binds these handlers too
 * and is rebuilt through the router. Any other route was opened while the request ran and is left
 * alone: a trip page, the wizard or Settings is never rebuilt from here.
 * @param {string} hash   location.hash
 * @returns {'dashboard'|'atlas'|null}
 */
export function rerenderTarget(hash) {
  const path = String(hash ?? '').replace(/^#/, '').split('?')[0];
  if (path === '' || path === '/') return 'dashboard';
  return path === '/atlas' ? 'atlas' : null;
}
const rerender = () => {
  const target = rerenderTarget(location.hash);
  if (target === 'dashboard') renderDashboard();
  else if (target === 'atlas') reloadCurrentRoute();
};
/**
 * Whether a [data-now-trip] control is a real link. The views draw "Open today" as a link, which
 * the browser follows by itself (also into a new tab); only the button of the classic card needs
 * navigate().
 * @param {{ matches: (selector: string) => boolean }|null} el
 * @returns {boolean}
 */
export function followsOwnLink(el) {
  return Boolean(el?.matches?.('a[href]'));
}
// A write into #app that is not a view: a view root it replaced is torn down (its cleanups, its chooser).
const releaseView = () => _viewsMod?.releaseDashboardView?.();

export function bindDashboardHandlers(app) {
  if (_clickHandlerBound) return;
  _clickHandlerBound = true;
  // Keyboard activation for the destination circles (divs with role="button").
  // Forward Enter/Space to the click handler below; preventDefault stops Space
  // from scrolling the page.
  // These listeners live on #app for the whole session, so they must ignore
  // events from other views (the trip page also carries data-trip-id).
  app.addEventListener('keydown', (e) => {
    if (!inDashboard(e.target)) return;
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const destCard = e.target.closest(DEST_SHORTCUT);
    if (!destCard || destCard.matches('button, a[href]')) return; // those activate natively
    e.preventDefault();
    destCard.click();
  });
  app.addEventListener('click', async (e) => {
    if (!inDashboard(e.target)) return;
    const destCard = e.target.closest(DEST_SHORTCUT);
    if (destCard) {
      const auth = await getAuth();
      if (!auth.isAuthenticated()) { const { showAuthGate } = await import('../auth/auth-ui.js'); showAuthGate(); return; }
      const dest = DESTINATIONS.find(d => d.name === destCard.dataset.city);
      if (dest) {
        // Preselect the city in the wizard state, then navigate normally so the
        // route applies its sign-in and profile checks and Back returns here.
        const { clearWizardState, loadWizardState, saveWizardState } = await import('../wizard/wizard-state.js');
        clearWizardState();
        saveWizardState({ ...loadWizardState(), destination: dest, currentStep: 2, furthestStep: 2 });
        navigate('/wizard/2');
        return;
      }
    }
    const importBtn = e.target.closest('[data-action="import-trip"]');
    if (importBtn) {
      const auth = await getAuth();
      if (!auth.isAuthenticated()) { const { showAuthGate } = await import('../auth/auth-ui.js'); showAuthGate(); return; }
      const { showImportModal } = await import('./trip-import-modal.js');
      showImportModal({ returnFocus: importBtn, onChange: () => rerender() });
      return;
    }
    if (e.target.closest('[data-action="retry-trips"]')) {
      rerender();
      return;
    }
    const retrySession = e.target.closest('[data-action="retry-session"]');
    if (retrySession) {
      retrySession.disabled = true;
      retrySession.textContent = 'Trying again';
      // getSession() refreshes an expired token; the route then shows the
      // dashboard, or the saved-trips view if there is still no connection.
      try {
        const { supabase } = await import('../lib/supabase.js');
        await supabase?.auth.getSession();
      } catch (err) {
        logger.warn('auth', 'Session retry failed', { error: err?.message });
      }
      if (isDashboardRoute()) reloadCurrentRoute();
      return;
    }
    if (e.target.closest('[data-action="sign-in"]')) {
      const { signInWithGoogle } = await getAuth();
      signInWithGoogle();
      return;
    }
    const newTrip = e.target.closest('[data-action="new-trip"]');
    if (newTrip) {
      const auth = await getAuth();
      if (!auth.isAuthenticated()) {
        if (newTrip.classList.contains('landing-cta-btn')) {
          const { signInWithGoogle } = await import('../auth/auth.js');
          signInWithGoogle();
        } else {
          const { showAuthGate } = await import('../auth/auth-ui.js');
          showAuthGate();
        }
        return;
      }
      navigate('/wizard');
      return;
    }
    const retryBtn = e.target.closest('[data-retry-trip]');
    if (retryBtn) {
      e.stopPropagation();
      const tripId = retryBtn.dataset.retryTrip;
      const trip = _dashboardTrips.find(t => t.id === tripId);
      if (trip) {
        if (retryBtn.getAttribute('aria-disabled') === 'true') return;
        // In a view the button keeps the keyboard focus (a disabled one drops it), so the paint can hand it on.
        if (retryBtn.closest('.dv-root')) retryBtn.setAttribute('aria-disabled', 'true');
        else retryBtn.disabled = true;
        retryBtn.textContent = 'Trying again';
        const { updateTripStatus } = await import('../data/trip-repository.js');
        await updateTripStatus(tripId, 'generating');
        const { startGeneration } = await import('../services/generation-manager.js');
        const { fetchTripById } = await import('../data/trip-repository.js');
        const { data: fullTrip } = await fetchTripById(tripId);
        if (fullTrip?.wizard_state) {
          startGeneration(tripId, fullTrip.wizard_state);
        }
        rerender();
      }
      return;
    }
    const deleteBtn = e.target.closest('[data-delete-trip]');
    if (deleteBtn) {
      e.stopPropagation();
      const tripId = deleteBtn.dataset.deleteTrip;
      const dialog = await import('../views/shared/confirm-dialog.js').catch(() => null);
      const sure = dialog
        ? await dialog.confirmDialog({ title: 'Delete this trip?', body: 'This cannot be undone.', confirmLabel: 'Delete trip', danger: true })
        : confirm('Delete this trip? This cannot be undone.');
      if (!sure) return;
      const { deleteTrip } = await import('../data/trip-repository.js');
      const { error } = await deleteTrip(tripId);
      const { showToast } = await import('./toast.js');
      if (error) {
        logger.error('data', 'Trip delete failed', { tripId, error });
        showToast("We couldn't delete this trip. Check your connection and try again.", 'error');
        return;
      }
      showToast('Trip deleted.', 'success');
      rerender();
      return;
    }
    const nowBtn = e.target.closest('[data-now-trip]');
    if (nowBtn && !followsOwnLink(nowBtn)) {
      e.stopPropagation();
      navigate(`/trip/${nowBtn.dataset.nowTrip}?today=1`);
      return;
    }
    // The card link handles its own navigation (and Enter); other clicks on a
    // ready card open it too.
    if (e.target.closest('.trip-card-link, .dv-root a[href], .dv-root button')) return;
    const card = e.target.closest('[data-trip-id]');
    if (card) {
      if (card.classList.contains('trip-card--generating') || card.classList.contains('trip-card--failed')) return;
      if (['generating', 'failed'].includes(card.dataset.tripState)) return;
      navigate(`/trip/${card.dataset.tripId}`);
    }
  });
  // A cover width larger than the original image can be refused: fall back to
  // the original thumbnail. Image errors don't bubble, so listen in capture.
  app.addEventListener('error', (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.dataset.fallback || !inDashboard(img)) return;
    // A view's photo frame swaps its own image and shows its placeholder when none is left.
    if (img.classList.contains('ui-frame-img')) return;
    const fallback = img.dataset.fallback;
    delete img.dataset.fallback;
    img.removeAttribute('srcset');
    if (img.src !== fallback) img.src = fallback;
  }, true);
}

// One subscription for the whole session, bound by the first render that has a
// plan in progress. A view's page hands the update to its controller; the
// classic page changes every copy of the card (square mode draws each plan
// twice: the hidden scroll copy and the visible deck card).
function watchGenerations(trips) {
  if (!trips.some(t => t.status === 'generating')) return;
  import('../services/generation-manager.js').then(({ onGenerationUpdate, resumeStaleGenerations }) => {
    resumeStaleGenerations(trips);
    if (_genListenerBound) return;
    _genListenerBound = true;
    onGenerationUpdate((tripId, genStatus) => {
      const app = document.getElementById('app');
      if (app?.querySelector('.dv-root')) { _viewsMod?.onGenerationUpdateForView(tripId, genStatus); return; }
      if (!genStatus) return;
      for (const el of app?.querySelectorAll(`[data-trip-id="${tripId}"]`) ?? []) {
        if (genStatus.status === 'done') {
          el.classList.remove('trip-card--generating');
          el.classList.add('trip-card--just-generated');
          if (!el.querySelector('.trip-card-link')) {
            const title = el.querySelector('.trip-card-title')?.textContent || 'trip';
            el.insertAdjacentHTML('afterbegin', tripLink({ id: tripId, title }));
          }
          el.querySelector('.trip-card-gen-shimmer')?.remove();
          const statusEl = el.querySelector('.trip-card-gen-status');
          if (statusEl) statusEl.innerHTML = '<span class="trip-card-gen-ready">Your trip is ready!</span>';
          const dot = el.querySelector('.status-dot');
          if (dot) dot.className = 'status-dot status-dot--upcoming';
        } else if (genStatus.status === 'failed') {
          el.classList.remove('trip-card--generating');
          el.querySelector('.trip-card-gen-shimmer')?.remove();
          const statusEl = el.querySelector('.trip-card-gen-status');
          if (statusEl) {
            statusEl.innerHTML = `
              <span style="color: var(--terracotta); font-size: 0.85rem;">${escapeHtml(genStatus.error || 'Generation failed. Try again?')}</span>
              <div class="trip-card-fail-actions">
                <button class="btn btn--secondary btn--sm btn--pill" data-retry-trip="${escapeHtml(tripId)}">Retry</button>
                <button class="btn btn--ghost btn--sm btn--pill" data-delete-trip="${escapeHtml(tripId)}">Delete</button>
              </div>`;
          }
          el.classList.add('trip-card--failed');
          const dot = el.querySelector('.status-dot');
          if (dot) dot.className = 'status-dot status-dot--failed';
        } else if (genStatus.status === 'generating' && genStatus.slow) {
          const label = el.querySelector('.trip-card-gen-label');
          if (label) label.textContent = 'Still working on it';
          const eta = el.querySelector('.trip-card-gen-eta');
          if (eta) eta.innerHTML = 'Taking longer than usual, hang tight <span class="trip-card-gen-elapsed" data-gen-elapsed></span>';
        }
      }
    });
  });
}

let _renderToken = 0;

export async function renderDashboard() {
  const app = document.getElementById('app');
  if (!app || !isDashboardRoute()) return;
  // A newer render, or leaving the dashboard, makes this one stale: it must not
  // write into #app after any await.
  const token = ++_renderToken;
  const isCurrent = () => token === _renderToken && isDashboardRoute();
  bindDashboardHandlers(app);
  let trips = [];
  let skipRender = false;

  const preRendered = app.querySelector('[data-prerendered]');
  if (preRendered && !hasLocalSession()) {
    preRendered.removeAttribute('data-prerendered');
    // The static landing of index.html carries the consent line and the link to the intro in English: put them in the reader's language.
    const consent = preRendered.querySelector('[data-signin-consent]');
    if (consent) consent.outerHTML = signInConsentHtml();
    const watch = preRendered.querySelector('[data-watch-intro]');
    if (watch) watch.outerHTML = watchIntroHtml();
    const skel = app.querySelector('.app-skel');
    if (skel) skel.remove();
    skipRender = true;
  }

  if (!skipRender) {
    let loggedIn = false;
    const hasSession = hasLocalSession();
    if (hasSession) {
      try { loggedIn = (await getAuth()).isAuthenticated(); } catch { /* treated as not confirmed */ }
      if (!isCurrent()) return;
    }
    if (!loggedIn && hasSession) {
      app.innerHTML = renderSkeleton();
      releaseView();
      waitForSession();
      return;
    }
    stopWaitingForSession();

    let content;
    if (loggedIn) {
      // Keep what is on screen during a re-render: classic or a view's dashboard.
      if (!app.querySelector('.dashboard-merged, .dv-root:not([data-page])')) { app.innerHTML = renderSkeleton(); releaseView(); }
      const viewId = isSquareMode() ? null : activeViewId();
      const [loaded, viewsMod] = await Promise.all([
        loadTrips(),
        viewId ? import('./dashboard-views.js').catch(() => null) : null, // starts with the list, not after it
      ]);
      if (!isCurrent()) return;
      if (viewId && viewsMod) {
        _viewsMod = viewsMod;
        const shown = await viewsMod.renderDashboardView(app, viewId, loaded, { isCurrent }).catch((err) => {
          logger.error('ui', 'Dashboard view failed', { view: viewId, error: err?.message });
          return false;
        });
        if (!isCurrent()) return;
        if (shown) { _dashboardTrips = loaded.trips; watchGenerations(loaded.trips); return; }
      }
      trips = loaded.trips;
      content = renderAuthDashboard(trips, loaded);
    } else {
      trips = getAllTrips();
      content = trips.length === 0 ? renderEmpty() : `
        <div class="dashboard-header">
          <h1 class="dashboard-greeting">Where to next?</h1>
          <button class="btn btn--primary btn--lg btn--pill dashboard-new-trip-btn" data-action="new-trip">
            + Plan a Trip
          </button>
        </div>
        ${renderTripsSection(trips)}
      `;
    }

    app.innerHTML = `<div class="dashboard container">${content}</div>`;
    releaseView();
  }

  _dashboardTrips = trips;

  watchGenerations(trips);
  startElapsedTicker(app, trips);

  // Mount the square-mode trip deck (if present) so it pages between trips.
  const tripDeck = app.querySelector('.trip-deck[data-deck]');
  if (tripDeck) mountCardDeck(tripDeck, { label: 'Your trips' });

  const deferWork = (fn) => (typeof requestIdleCallback === 'function') ? requestIdleCallback(fn) : setTimeout(fn, 1);

  deferWork(() => {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(e => {
        if (e.isIntersecting) e.target.classList.add('landing-reveal--visible');
      });
    }, { threshold: 0.15 });
    app.querySelectorAll('.landing-reveal').forEach(el => observer.observe(el));
  });

  const citySpan = app.querySelector('.landing-hl-city');
  if (citySpan) {
    let currentText = '';
    let hovered = false;
    let cycleTimer = null;

    const buildCell = (ch) => {
      if (ch === ' ') return '<span class="flap-cell flap-cell--space"></span>';
      const display = escapeHtml(ch);
      return `<span class="flap-cell">
        <span class="flap-face">${display}</span>
        <span class="flap-top"><span class="flap-top-text">${display}</span></span>
        <span class="flap-bottom"><span class="flap-bottom-text">${display}</span></span>
      </span>`;
    };

    const setImmediate = (text) => {
      currentText = text;
      citySpan.innerHTML = text.split('').map(buildCell).join('');
    };

    const flipTo = (text) => {
      if (text === currentText) return;
      const maxLen = Math.max(currentText.length, text.length);
      const padded = text.padEnd(maxLen);
      const oldPadded = currentText.padEnd(maxLen);
      currentText = text;

      citySpan.innerHTML = '';
      for (let i = 0; i < maxLen; i++) {
        const oldCh = oldPadded[i] || ' ';
        const newCh = padded[i];
        if (newCh === ' ' && i >= text.length) continue;

        const cell = document.createElement('span');
        cell.className = newCh === ' ' ? 'flap-cell flap-cell--space' : 'flap-cell';
        if (newCh === ' ') { citySpan.appendChild(cell); continue; }

        const oldDisplay = oldCh === ' ' ? '&nbsp;' : escapeHtml(oldCh);
        const newDisplay = escapeHtml(newCh);

        cell.innerHTML = `
          <span class="flap-face">${oldDisplay}</span>
          <span class="flap-top"><span class="flap-top-text">${oldDisplay}</span></span>
          <span class="flap-bottom"><span class="flap-bottom-text">${newDisplay}</span></span>
        `;
        citySpan.appendChild(cell);

        const delay = i * 50;
        setTimeout(() => {
          const top = cell.querySelector('.flap-top');
          const bottom = cell.querySelector('.flap-bottom');
          const face = cell.querySelector('.flap-face');
          top.classList.add('flap-flip-out');
          setTimeout(() => {
            face.innerHTML = newDisplay;
            top.querySelector('.flap-top-text').innerHTML = newDisplay;
            top.classList.remove('flap-flip-out');
            bottom.classList.add('flap-flip-in');
            setTimeout(() => bottom.classList.remove('flap-flip-in'), 200);
          }, 150);
        }, delay);
      }
    };

    setImmediate('next');

    deferWork(() => {
      const cycleNames = ['Tokyo', 'Paris', 'Bali', 'Barcelona', 'Seoul', 'New York', 'Bangkok', 'Kyoto', 'next'];
      let cycleIdx = 0;
      const startCycle = () => {
        if (prefersReducedMotion()) return; // leave the static headline, no auto-cycling
        clearInterval(cycleTimer);
        cycleTimer = setInterval(() => {
          if (!citySpan.isConnected) { clearInterval(cycleTimer); return; } // left the page
          if (hovered) return;
          flipTo(cycleNames[cycleIdx]);
          cycleIdx = (cycleIdx + 1) % cycleNames.length;
        }, 2800);
      };
      startCycle();

      app.querySelectorAll('.dest-circle[data-city]').forEach(card => {
        card.addEventListener('mouseenter', () => { hovered = true; flipTo(card.dataset.city); });
        card.addEventListener('mouseleave', () => { hovered = false; flipTo('next'); startCycle(); });
      });
    });
  }
}
