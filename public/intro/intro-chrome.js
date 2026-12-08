// Trippy intro, the chrome: the strip built from the scenes in the document, what the bars say on each field, Play and
// the dwell, the controls, the keys, the swipe, the embedded frame, and how the page starts.
// Keys: Right, Page Down, Space forward; Left, Page Up back; Home, End; P play or pause; R replay; Esc skip.
// Query: ?scene=key opens that field settled (key 'splash' rests on the splash); ?play=0 starts paused;
// ?opening=0 skips the opening; ?embed=1 behaves as inside a frame.
// The address: while the reel plays it carries no scene, so a link copied from it starts at the opening; with Play off
// it follows the field (?scene=key).
// A field too tall for its stage closes up: fit() sets data-tight on the scene to 1, 2 or 3 until it no longer scrolls
// (what each step gives up is in the css, under "data-tight").
(() => {
  'use strict';
  const api = window.TrippyIntro, { T, kit } = api;
  const { $, $$, on, showSettled, goTo, boot, scenes, order, byKey, live, reel, current } = api._;
  const html = document.documentElement, q = new URLSearchParams(location.search), embedded = html.classList.contains('embed');
  const liveRegion = $('#live'), theme = $('meta[name="theme-color"]'), flight = $('#flight');
  const part = (sel) => $(sel, live), label = (el) => $('[data-label]', el), tickAt = (i) => part(`.tick[data-i="${i}"]`);
  const FONTS = ['400 1em "DM Serif Display"', '400 1em "GT Eesti Pro Display"', '600 1em "GT Eesti Pro Display"',
    '700 1em "GT Eesti Pro Display"', '400 1em "JetBrains Mono"', '600 1em "JetBrains Mono"', '400 1em "Share Tech Mono"'];
  const FONT_CAP = 1500; // ms: the reel starts without a font that has not come by then
  const SWIPE = 48; // px: a horizontal drag of a finger this long turns the field
  const TIGHT = 3; // the steps a field may close up by
  let dwell = null, playing = q.get('play') !== '0', held = false, away = false, press = null, refit = 0;

  /* ---------- built once: the logos, the icons, the strip ---------- */
  function build() {
    for (const el of $$('[data-logo]')) {
      const blank = el.dataset.logo === 'splash';
      el.innerHTML = blank ? `${kit.icon('plane', 20, 'k-logo__plane')}${kit.flap('TRIPPY', { from: '      ' })}` : kit.logo();
    }
    for (const i of $$('i[data-icon]', reel)) i.outerHTML = kit.icon(i.dataset.icon, 16, `ic ic--${i.dataset.icon} ${i.className}`);
    const groups = [];
    scenes.forEach((s, i) => {
      if (groups.at(-1)?.name !== s.dataset.chapter) groups.push({ name: s.dataset.chapter, first: s.dataset.key, ticks: [] });
      groups.at(-1).ticks.push(`<button type="button" class="tick" data-i="${i}" tabindex="-1"`
        + ` aria-label="Scene ${i + 1}, ${kit.esc(s.dataset.short)}"><i class="tick__run"></i></button>`);
    });
    part('.strip').innerHTML = groups.map((g) => `<span class="strip__ch" style="--n:${g.ticks.length}">${g.ticks.join('')}`
      + `<button type="button" class="strip__name" data-goto="${kit.esc(g.first)}">${kit.esc(g.name)}</button></span>`).join('');
    part('[data-pos="of"]').textContent = scenes.length;
    if (embedded) for (const a of $$('[data-top]')) a.target = '_top';
    if (api.reduced()) html.classList.add('is-reduced');
  }

  /* ---------- what the bars say on a field ---------- */
  /**
   * Closes a scene up, a step at a time, until it no longer scrolls; where no step is enough, it takes the first of those
   * that leave the least to scroll. The scene must be on the stage and at rest.
   */
  function fit(scene) {
    const body = $('.scene__body', scene), set = (n) => { if (n) scene.dataset.tight = n; else scene.removeAttribute('data-tight'); };
    let best = 0, least = Infinity;
    for (let n = 0; n <= TIGHT && least > 1; n++) {
      set(n);
      const over = body.scrollHeight - body.clientHeight;
      if (over < least - 1) { best = n; least = over; }
    }
    set(best);
  }
  /** The address follows the field only while Play is off; a reel that plays keeps the address it can be passed on with. */
  function setAddress(key) {
    if (embedded || !key) return;
    try {
      const u = new URL(location.href);
      if (playing) { u.searchParams.delete('scene'); u.searchParams.delete('play'); } else u.searchParams.set('scene', key);
      if (u.href !== location.href) history.replaceState(null, '', u);
    } catch { /* an address that cannot be rewritten stays as it is */ }
  }
  /** Writes a field into the chrome: the segments up to it, the count, the chapter, where Back and forward go. */
  function setChrome(key, was = -1, instant = false) {
    const scene = byKey.get(key), i = order.indexOf(key), last = i === order.length - 1, focus = document.activeElement;
    fit(scene);
    const hadTick = live.contains(focus) && focus.classList.contains('tick');
    live.dataset.field = flight.dataset.field = scene.dataset.field;
    if (instant) {
      live.classList.add('is-instant');
      requestAnimationFrame(() => requestAnimationFrame(() => live.classList.remove('is-instant')));
    }
    part('[data-pos="n"]').textContent = i + 1;
    part('[data-pos="chapter"]').textContent = '';
    for (const ch of $$('.strip__ch', live)) ch.classList.toggle('is-here', ch.contains(tickAt(i)));
    for (const t of $$('.tick', live)) {
      const n = +t.dataset.i;
      t.style.setProperty('--d', instant || api.reduced() ? '0ms' : `${Math.abs(n - Math.max(was, 0)) * (T.step / 4)}ms`);
      t.classList.toggle('is-done', n < i);
      t.classList.toggle('is-now', n === i);
      t.classList.remove('is-running');
      t.tabIndex = n === i ? 0 : -1;
      if (n === i) t.setAttribute('aria-current', 'step'); else t.removeAttribute('aria-current');
    }
    if (hadTick) tickAt(i).focus({ preventScroll: true });
    const back = part('[data-act="back"]'), go = part('[data-act="go"]');
    if (i === 0 && focus === back) go.focus();
    back.hidden = i === 0;
    if (i > 0) label(back).textContent = byKey.get(order[i - 1]).dataset.short;
    label(go).textContent = last ? 'Restart' : byKey.get(order[i + 1]).dataset.short;
    go.classList.toggle('is-restart', last);
    part('[data-act="play"]').hidden = !scene.hasAttribute('data-auto') || api.reduced();
    const title = $('.title', scene)?.textContent.replace(/\s+/g, ' ').trim() ?? '';
    liveRegion.textContent = `Scene ${i + 1} of ${order.length}, ${title}`;
    setAddress(key);
  }
  /** After a move the browser's own bar takes the field's colour. */
  function setTheme(key) {
    const colour = getComputedStyle(byKey.get(key)).getPropertyValue('--field').trim();
    if (theme && colour) theme.setAttribute('content', colour);
  }
  // A segment under the pointer or the focus names its field beside the count.
  const slot = part('[data-pos="chapter"]');
  const peek = (e) => { const t = e.target.closest?.('button.tick'); if (t) slot.textContent = scenes[+t.dataset.i].dataset.short; };
  const unpeek = () => { slot.textContent = ''; };

  /* ---------- the reel playing: a field holds, its segment fills, and the reel goes forward ---------- */
  const paused = () => held || away || document.hidden;
  function setPlaying(flag) {
    playing = Boolean(flag) && !api.reduced();
    const b = part('[data-act="play"]');
    b.classList.toggle('is-on', playing); // the label says what the button does; no pressed state beside it
    label(b).textContent = playing ? 'Pause' : 'Play';
    if (dwell) { if (playing && !paused()) dwell.play(); else dwell.pause(); }
    else if (playing && current()) startDwell(current(), 0);
    setAddress(current()?.dataset.key);
  }
  /**
   * The time a field has is its entrance (`lead`) and then its own data-dwell. Its segment fills once over the two
   * together, from the cut to the next cut.
   */
  function startDwell(scene, lead) {
    stopDwell();
    if (!playing || !scene.hasAttribute('data-auto') || api.reduced()) return;
    const tick = tickAt(order.indexOf(scene.dataset.key)), hold = +scene.dataset.dwell || T.dwell;
    const fill = [{ transform: 'scaleX(0)' }, { transform: 'none' }];
    const mine = dwell = $('.tick__run', tick).animate(fill, { duration: lead + hold, easing: 'linear' });
    mine.tick = tick;
    tick.classList.add('is-running');
    mine.onfinish = () => { if (dwell !== mine) return; dwell = null; api.forward(); };
    if (paused()) mine.pause();
  }
  function stopDwell() {
    if (!dwell) return;
    const d = dwell;
    dwell = null;
    d.onfinish = null;
    d.tick.classList.remove('is-running');
    d.cancel();
  }
  const resume = () => { if (dwell) { if (playing && !paused()) dwell.play(); else dwell.pause(); } };

  /* ---------- controls ---------- */
  function wire() {
    const strip = part('.strip');
    strip.addEventListener('pointerover', peek); strip.addEventListener('focusin', peek);
    strip.addEventListener('pointerleave', unpeek); strip.addEventListener('focusout', unpeek);
    live.addEventListener('click', (e) => {
      const name = e.target.closest('[data-goto]'), tick = e.target.closest('button.tick');
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (name) goTo(name.dataset.goto, true);
      else if (tick) goTo(order[+tick.dataset.i], false);
      else if (act === 'go') api.forward();
      else if (act === 'back') api.back();
      else if (act === 'play') setPlaying(!playing);
    });
    // While a field moves in, the live bar is behind the moving edge and the bar still in view is a copy that takes no
    // click. A click that lands on no control, at the place where Skip stands, is Skip.
    document.addEventListener('click', (e) => {
      const skip = part('[data-act="skip"]'), r = skip.getBoundingClientRect(), x = e.clientX, y = e.clientY;
      if (e.target.closest('a, button') || getComputedStyle(skip).visibility !== 'visible') return;
      if (x > r.left && x < r.right && y > r.top && y < r.bottom) location.href = skip.href;
    });
    // Holding a field holds the reel, as holding a story does; a finger dragged sideways turns the field.
    reel.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, a')) return;
      held = true; press = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY } : null;
      resume();
    });
    addEventListener('pointerup', (e) => {
      if (!held) return;
      const dx = press ? e.clientX - press.x : 0, dy = press ? e.clientY - press.y : 0;
      held = false; press = null;
      if (Math.abs(dx) >= SWIPE && Math.abs(dx) > 1.5 * Math.abs(dy) && current()) { if (dx < 0) api.forward(); else api.back(); }
      else resume();
    });
    addEventListener('pointercancel', () => { held = false; press = null; resume(); });
    document.addEventListener('keydown', (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key, onControl = e.target.closest?.('button, a');
      if (k === 'Escape') { if (!embedded) { e.preventDefault(); location.href = part('[data-act="skip"]').href; } return; }
      if (k === 'ArrowRight' || k === 'PageDown' || (k === ' ' && !onControl)) { e.preventDefault(); api.forward(); return; }
      if (!current()) return;
      if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); api.back(); }
      else if (k === 'Home') { e.preventDefault(); goTo(order[0]); }
      else if (k === 'End') { e.preventDefault(); goTo(order[order.length - 1]); }
      else if (k === 'p' || k === 'P') { if (current().hasAttribute('data-auto')) setPlaying(!playing); }
      else if (k === 'r' || k === 'R') api.replay();
    });
    document.addEventListener('visibilitychange', resume);
    // A stage that changes size (a phone turned, a browser bar that comes or goes) fits its field again, once it is still.
    addEventListener('resize', () => {
      clearTimeout(refit);
      refit = setTimeout(function again() {
        if (!current()) return;
        if (api.state().moving) refit = setTimeout(again, 200); else fit(current());
      }, 120);
    });
  }

  /* ---------- how the page starts ---------- */
  /** Runs fn once the page can be seen: the tab is in front and, inside a frame, the frame is at least half on screen. */
  function whenSeen(fn) {
    let done = false;
    const go = () => { if (done || document.hidden || away) return; done = true; fn(); };
    document.addEventListener('visibilitychange', go);
    if (embedded && 'IntersectionObserver' in window) {
      away = true;
      const seen = ([entry]) => { away = entry.intersectionRatio < 0.5; resume(); go(); };
      new IntersectionObserver(seen, { threshold: [0, 0.5, 1] }).observe(html);
    }
    go();
  }
  function start() {
    const key = q.get('scene');
    if (key === 'splash') api._.rest();
    else if (byKey.has(key)) { showSettled(key, true); startDwell(current(), 0); }
    else if (api.reduced() || q.get('opening') === '0') { showSettled(order[0], true); startDwell(current(), 0); }
    else api._.open();
  }
  on.chrome = setChrome; on.dwell = startDwell; on.stopDwell = stopDwell; on.play = setPlaying; on.playing = () => playing;
  on.settled = setTheme;
  document.addEventListener('DOMContentLoaded', () => {
    build(); boot(); wire();
    setPlaying(playing);
    // The fonts the reel is set in are asked for by name (nothing on the page uses them until a scene is shown),
    // and the reel waits for them, but never longer than the cap.
    const fonts = document.fonts ? Promise.allSettled(FONTS.map((f) => document.fonts.load(f))) : Promise.resolve();
    const cap = new Promise((done) => { setTimeout(done, FONT_CAP); });
    Promise.race([fonts, cap]).then(() => whenSeen(start));
  });
})();
