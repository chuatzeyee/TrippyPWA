// The Rides map of a theme park: every ride on a map with its queue time, the visitor as a dot,
// and a walk to the ride with the shortest queue or to one the visitor picks, turn by turn.
// Opened from the Live panel of a theme park stop (park-live.js).
// The position of the device is read only after a tap that asks for a walk, and only while this
// dialog is open (the browser asks its own permission). It leaves the device once for each route
// asked for: to Trippy's park-route function, which passes it with the place of the ride to the
// walking route service (Geoapify) and stores neither. Queue times come from ThemeParks.wiki.
import { escapeHtml as esc } from '../data/day-builder.js';
import { logger } from '../lib/logger.js';
import { icon } from '../views/shared/icons.js';
import { TILE_PROVIDER, importLeaflet } from '../views/shared/trip-map.js';
import { buildRoute, readRouteAnswer, routeDistance, routeTime, ROUTE_LIMITS } from '../lib/hud-route.js';
import { progress, stepRows } from '../lib/hud-route-progress.js';
import { rankRides, rideBounds, rideList, shortestWait, waitText, withinPark } from '../../supabase/functions/_shared/park-nav.mjs';

const REFRESH_MS = 60000;
const REASON_WORDS = Object.freeze({ far: 'Too far', none: 'No route', busy: 'Busy', setup: 'Not set up', service: 'No answer', unfound: 'No route' });
const GEO_WORDS = Object.freeze({ 1: 'Blocked in the browser', 2: 'No reading', 3: 'No reading' });

/** The words and rows of the panel under the map, from the state of the dialog. Pure, for tests. */
export function panelModel(state) {
  const ranked = rankRides(state.rides, state.me);
  const target = state.targetId ? ranked.find((ride) => ride.id === state.targetId) ?? null : null;
  const best = shortestWait(state.rides, state.me);
  const facts = [];
  if (target) {
    facts.push(['Ride', target.name], ['Queue', waitText(target) || 'Not known']);
    if (state.nav === 'asking') facts.push(['Route', 'Asking']);
    else if (state.nav === 'locating') facts.push(['Position', 'Reading']);
    else if (state.nav === 'no-position') facts.push(['Position', state.geoWord || 'No reading']);
    else if (state.nav === 'far') facts.push(['Away', target.metres !== null ? routeDistance(target.metres) : 'Not at the park']);
    else if (state.nav === 'signed-out') facts.push(['Route', 'Sign in to ask']);
    else if (state.nav === 'refused') facts.push(['Route', state.reasonWord || 'No answer']);
    else if (state.nav === 'arrived') facts.push(['Route', 'Arrived']);
    else if (state.nav === 'route' && state.prog) {
      const next = state.prog.next;
      facts.push([state.prog.state === 'off' ? 'Off route' : next.word, state.prog.state === 'off' ? 'Tap Reroute' : `${routeDistance(state.prog.toTurnM)}${next.name ? `, ${next.name}` : ''}`]);
      facts.push(['To go', `${routeDistance(state.prog.toGoM)}, ${routeTime(state.prog.secondsLeft)}`]);
    }
  }
  return {
    target, best, facts,
    steps: target && state.nav === 'route' && state.route ? stepRows(state.route, state.prog) : [],
    rows: ranked.map((ride) => ({ id: ride.id, name: ride.name, wait: waitText(ride), long: ride.wait !== null && ride.wait >= 45, away: ride.metres !== null ? routeDistance(ride.metres) : '', picked: ride.id === state.targetId })),
    canReroute: Boolean(target) && ['route', 'refused', 'no-position', 'arrived'].includes(state.nav),
  };
}

/** The markup of the panel under the map. */
export function panelHtml(state) {
  const model = panelModel(state);
  const nav = model.target ? `
    <dl class="pm-facts">${model.facts.map(([key, value]) => `<div><dt>${esc(key)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>
    ${model.steps.length ? `<ol class="pm-steps">${model.steps.map((step) => `<li class="pm-step${step.here ? ' pm-step--here' : ''}"><span class="pm-step-word">${esc(step.word)}</span><span class="pm-step-name">${esc(step.name)}</span><span class="pm-step-m">${esc(step.distance)}</span></li>`).join('')}</ol>` : ''}
    <p class="pm-actions">
      ${model.canReroute ? '<button type="button" class="btn btn--sm btn--pill pm-btn" data-pm="reroute">Reroute</button>' : ''}
      <button type="button" class="btn btn--sm btn--pill pm-btn" data-pm="stop">All rides</button>
    </p>` : `
    <p class="pm-actions"><button type="button" class="btn btn--primary btn--pill pm-best" data-pm="best"${model.best ? '' : ' disabled'}>${icon('walk', 18)}<span>Shortest wait${model.best ? `: ${esc(model.best.name)}, ${esc(waitText(model.best))}` : ''}</span></button></p>
    <ul class="pm-rides">${model.rows.map((row) => `<li><button type="button" class="pm-ride" data-pm="ride" data-ride="${esc(row.id)}"><span class="pm-ride-name">${esc(row.name)}</span><span class="pm-ride-away">${esc(row.away)}</span><span class="pm-ride-wait${row.long ? ' pm-ride-wait--long' : ''}">${esc(row.wait)}</span></button></li>`).join('')}</ul>
    ${model.rows.length ? '' : '<dl class="pm-facts"><div><dt>Rides</dt><dd>None with a place</dd></div></dl>'}`;
  return `${nav}<p class="pm-credit">Queue times from <a href="https://www.themeparks.wiki" target="_blank" rel="noopener noreferrer">ThemeParks.wiki</a>. Walks by Geoapify on OpenStreetMap data.</p>`;
}

async function askRoute(from, to) {
  const { supabase, getUser } = await import('../lib/supabase.js');
  if (!supabase || !getUser()) return { kind: 'signed-out' };
  const { data, error } = await supabase.functions.invoke('park-route', { body: { from: { lat: from.lat, lng: from.lng }, to: { lat: to.lat, lng: to.lng } } });
  if (error) return { kind: error?.context?.status === 401 ? 'signed-out' : 'refused', reason: 'service' };
  return readRouteAnswer(data) ?? { kind: 'refused', reason: 'service' };
}

/**
 * Open the Rides map of a park.
 * @param {{ id: string, name: string, timezone: string }} park
 * @param {{ load: () => Promise<{ children: object, live: object }>, ask?: Function, geo?: Geolocation }} given
 *   load: the children and the live feed of the park (park-live.js keeps them a minute)
 */
export async function openParkMap(park, { load, ask = askRoute, geo = navigator.geolocation } = {}) {
  const dialog = document.createElement('dialog');
  dialog.className = 'pm-dialog';
  dialog.setAttribute('aria-label', `Rides map, ${park.name}`);
  dialog.innerHTML = `<div class="pm-bar"><h2 class="pm-title">${esc(park.name)}</h2><button type="button" class="pm-close" data-pm="close" aria-label="Close the rides map">${icon('close', 20)}</button></div>
    <div class="pm-stage" data-pm-stage></div><div class="pm-panel" data-pm-panel aria-live="polite"><dl class="pm-facts"><div><dt>Rides</dt><dd>Loading</dd></div></dl></div>`;
  document.body.append(dialog);
  dialog.showModal();

  const state = { rides: [], me: null, targetId: null, nav: 'idle', route: null, prog: null, geoWord: '', reasonWord: '', askedAt: 0 };
  const panel = dialog.querySelector('[data-pm-panel]');
  let map = null, L = null, pins = new Map(), meDot = null, meRing = null, line = null, watchId = null, timer = null, open = true;
  const draw = () => { if (open) panel.innerHTML = panelHtml(state); };
  const target = () => state.rides.find((ride) => ride.id === state.targetId) ?? null;

  function drawPins() {
    if (!map) return;
    for (const ride of state.rides) {
      const html = `<span class="pm-pin${ride.id === state.targetId ? ' pm-pin--picked' : ''}${ride.wait === null ? ' pm-pin--quiet' : ''}">${ride.wait !== null ? ride.wait : ''}</span>`;
      const mark = L.divIcon({ className: 'pm-pin-wrap', html, iconSize: [34, 26], iconAnchor: [17, 13] });
      if (pins.has(ride.id)) pins.get(ride.id).setIcon(mark);
      else pins.set(ride.id, L.marker([ride.lat, ride.lng], { icon: mark, title: ride.name, keyboard: false }).on('click', () => pick(ride.id)).addTo(map));
    }
  }
  function drawMe() {
    if (!map || !state.me) return;
    const at = [state.me.lat, state.me.lng];
    if (!meDot) {
      meRing = L.circle(at, { radius: state.me.accuracy || 0, className: 'pm-me-ring', interactive: false }).addTo(map);
      meDot = L.circleMarker(at, { radius: 7, className: 'pm-me', interactive: false }).addTo(map);
    } else { meDot.setLatLng(at); meRing.setLatLng(at).setRadius(state.me.accuracy || 0); }
  }
  function drawLine() {
    line?.remove();
    line = null;
    if (map && state.route && state.nav === 'route') {
      line = L.polyline(state.route.line.map((point) => [point.lat, point.lng]), { className: 'pm-line', interactive: false }).addTo(map);
      map.fitBounds(line.getBounds().pad(0.25), { maxZoom: 19 });
    }
  }

  async function route() {
    const ride = target();
    if (!ride) return;
    if (!state.me) { state.nav = watchId === null ? 'no-position' : 'locating'; draw(); return; }
    if (!withinPark(state.me, ride)) { state.nav = 'far'; state.route = null; draw(); drawLine(); return; }
    if (Date.now() - state.askedAt < ROUTE_LIMITS.askGapMs && state.nav === 'asking') return;
    state.nav = 'asking';
    state.askedAt = Date.now();
    draw();
    const from = state.me;
    const answer = await ask(from, ride).catch(() => ({ kind: 'refused', reason: 'service' }));
    if (!open || state.targetId !== ride.id) return;
    if (answer.kind === 'route') {
      state.route = buildRoute(answer.route, { hasGlyph: () => true });
      state.prog = progress(state.route, state.me, null);
      state.nav = state.prog.state === 'arrived' ? 'arrived' : 'route';
    } else {
      state.route = null;
      state.nav = answer.kind === 'signed-out' || answer.kind === 'unlinked' ? 'signed-out' : 'refused';
      state.reasonWord = REASON_WORDS[answer.reason] ?? 'No answer';
    }
    draw();
    drawLine();
  }

  function locate() {
    if (watchId !== null) return;
    if (!geo?.watchPosition) { state.geoWord = 'Not on this device'; state.nav = 'no-position'; draw(); return; }
    state.nav = 'locating';
    draw();
    watchId = geo.watchPosition((position) => {
      const { latitude: lat, longitude: lng, accuracy } = position.coords;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      const first = !state.me;
      state.me = { lat, lng, accuracy: Number.isFinite(accuracy) ? accuracy : null };
      drawMe();
      if (state.targetId && (first || state.nav === 'locating' || state.nav === 'no-position')) { route(); return; }
      if (state.nav === 'route' && state.route) {
        state.prog = progress(state.route, state.me, state.prog);
        if (state.prog.state === 'arrived') state.nav = 'arrived';
        // Off the route: asked again by itself, no sooner than the pause between asks.
        else if (state.prog.state === 'off' && Date.now() - state.askedAt >= ROUTE_LIMITS.askGapMs) { route(); return; }
      }
      draw();
    }, (error) => {
      state.geoWord = GEO_WORDS[error?.code] ?? 'No reading';
      if (!state.me && state.targetId) { state.nav = 'no-position'; draw(); }
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  }

  function pick(id) {
    state.targetId = id;
    state.route = null;
    state.prog = null;
    drawPins();
    drawLine();
    const ride = target();
    if (ride && map) map.panTo([ride.lat, ride.lng]);
    locate();
    route();
  }

  function close() {
    if (!open) return;
    open = false;
    if (watchId !== null) geo.clearWatch(watchId);
    clearInterval(timer);
    map?.remove();
    dialog.close();
    dialog.remove();
  }

  dialog.addEventListener('click', (event) => {
    const act = event.target.closest('[data-pm]')?.dataset.pm;
    if (act === 'close') close();
    else if (act === 'best') { const best = shortestWait(state.rides, state.me); if (best) pick(best.id); }
    else if (act === 'ride') pick(event.target.closest('[data-ride]').dataset.ride);
    else if (act === 'reroute') { state.askedAt = 0; if (state.me) route(); else locate(); }
    else if (act === 'stop') { state.targetId = null; state.route = null; state.prog = null; state.nav = 'idle'; drawPins(); drawLine(); draw(); const box = rideBounds(state.rides); if (box && map) map.fitBounds(box, { padding: [28, 28] }); }
  });
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); close(); });

  async function refresh(first) {
    try {
      const { children, live } = await load();
      if (!open) return;
      state.rides = rideList(children, live);
      if (first) {
        L = await importLeaflet();
        if (!open) return;
        map = L.map(dialog.querySelector('[data-pm-stage]'), { zoomControl: true, attributionControl: true, maxZoom: TILE_PROVIDER.maxZoom });
        L.tileLayer(TILE_PROVIDER.url, { maxZoom: TILE_PROVIDER.maxZoom, attribution: `<a href="${TILE_PROVIDER.attributionHref}" target="_blank" rel="noopener noreferrer">${TILE_PROVIDER.attribution}</a>`, referrerPolicy: 'strict-origin-when-cross-origin' }).addTo(map);
        const box = rideBounds(state.rides);
        if (box) map.fitBounds(box, { padding: [28, 28] }); else map.setView([0, 0], 2);
      }
      drawPins();
      draw();
    } catch (error) {
      logger.warn('data', 'Rides map failed', { park: park.id, error: error?.message });
      if (first && open) panel.innerHTML = '<dl class="pm-facts"><div><dt>Rides</dt><dd>Not loaded</dd></div></dl>';
    }
  }
  await refresh(true);
  // The queue times change once a minute: read again while the map is open, never after it closes.
  timer = setInterval(() => refresh(false), REFRESH_MS);
  return { close, state };
}
