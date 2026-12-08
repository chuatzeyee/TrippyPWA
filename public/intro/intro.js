// Trippy intro, the engine: the registry of figures and kinds, a scene's entrance, and the move from one field to the next.
// Every duration, curve and stagger is read from the motion tokens in :root of intro.css; this file holds none of its own.
// Classic deferred script. Load order: intro.js, intro-kit.js, intro-land.js, the four scenes-*.js, intro-opening.js,
// intro-chrome.js (which boots on DOMContentLoaded).
// PUBLIC SURFACE, window.TrippyIntro
//   figure(key, { html, kinds, ready })  fills <div data-fig="key"> at boot with html(); registers each kinds[name] as the
//                                       kind "key-name"; ready(scene) runs once after every figure is in the document.
//   kind(name, fn)                      registers a kind under a full name (the generic ones are below).
//   go(key) forward() back() replay() play(on)      the controls. back() also sets Play off.
//   state()                             { key, index, playing, moving }; key is 'splash' and index -1 before the first field.
//   seek(ms)                            freezes the move in progress at ms after it began (for the shoot tool): every animation
//                                       is paused there and every count written, until the next move. Call it in the same task.
//   reduced()                           true when motion is reduced (the media query, or localStorage 'trippy-motion').
//   T, E                                the tokens: T in ms (micro exit short long back line stage draw dwell step flapOut
//                                       flapIn flapStep) and T.rise in px; E the curves as CSS text (arrive leave travel
//                                       spring flapOut flapIn).
//   kit, LAND_APAC                      set by intro-kit.js and intro-land.js.
//
// DECLARING WHAT MOVES. An element with data-in="kind" takes part in its scene's entrance; data-o="n" starts it n steps
// (--step) after the scene's base. Both ends of a thing carried across a cut have data-carry="id" in adjacent scenes
// (text ends add data-fit="font" and identical text); the carry scales uniformly, so carry text or same-shaped marks only.
// A figure showing its final value in <b data-count="57">57</b> counts up by itself; a kind may time it with ctx.count.
//
// THE KIND CONTRACT: (el, at, ctx) => end
//   el   the element that has data-in.   at   when it may start, in ms from the start of the move.
//   end  when its last animation ends, in ms; the dwell begins after the latest end on the scene.
//   ctx.add(el, frames, opt)   el.animate() with { fill: 'backwards', easing: E.arrive } under opt; pass delay and duration.
//                              Skips anything being carried in (and animates the uncarried children instead).
//   ctx.raw(el, frames, opt)   the same without the carry check.          ctx.carried(el)  is el, or is it inside, a carry?
//   ctx.base                   when the scene's first thing may move.     ctx.clear        when the field covers the stage.
//   ctx.count(el, { from, to, at, dur, format, curve })   writes el's text as a number going from..to between at and
//                              at + dur. Defaults: from 0, to el.dataset.count, dur T.stage, curve E.arrive, and a format
//                              read from the resting text ("2,000" comma, "13:40" clock in minutes, "7.5" one decimal).
//                              format may be 'int', 'comma', 'clock' or (value, share) => text. Returns at + dur.
//   ctx.T, ctx.E, ctx.scene    the tokens and the scene.
// RULES. The rest state lives in the CSS: a figure must read complete with no animation at all. Every visual change is a Web
// Animation added through ctx with a delay; nothing else. No setTimeout, no class toggles, no CSS keyframes, no transitions
// on entrance properties. Text changes only through ctx.count; flaps only through kit.flip. Animate transform, opacity,
// clip-path, colour and stroke-dashoffset only. Two animations of one property on one element fight (the later one's
// backwards fill wins): give such an element one animation with keyframe offsets. This is what makes seek(ms) exact.
// GENERIC KINDS: rise, fade, pop (the spring), rule (scaleX from the left), words (word by word), draw (child paths .d), ticks.
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const html = document.documentElement, reel = $('#reel'), live = $('#chrome'), ghost = $('.chrome--ghost');
  const rm = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => rm.matches || html.dataset.motion === 'reduce';

  /* ---------- the motion tokens ---------- */
  const css = getComputedStyle(html);
  const tok = (n) => css.getPropertyValue(n).trim();
  const ms = (n) => parseFloat(tok(n));
  const T = {
    micro: ms('--dur-micro'), exit: ms('--dur-exit'), short: ms('--dur-short'), long: ms('--dur-long'), back: ms('--dur-back'),
    line: ms('--dur-line'), stage: ms('--dur-stage'), draw: ms('--dur-draw'), dwell: ms('--dur-dwell'), step: ms('--step'),
    rise: ms('--rise'), flapOut: ms('--flap-out'), flapIn: ms('--flap-in'), flapStep: ms('--flap-step'),
  };
  const easeOf = (n) => tok(n).replace(/^[\d.]+ms\s*/, '');
  const E = {
    arrive: tok('--arrive'), leave: tok('--leave'), travel: tok('--travel'), spring: tok('--spring'),
    flapOut: easeOf('--flap-out'), flapIn: easeOf('--flap-in'),
  };
  const NAMED = { linear: [0, 0, 1, 1], ease: [0.25, 0.1, 0.25, 1], 'ease-in': [0.42, 0, 1, 1], 'ease-out': [0, 0, 0.58, 1] };
  /** A curve as two functions: how far it has gone at a share of its time, and when it has gone a share of its way. */
  const curve = (text) => {
    const [x1, y1, x2, y2] = NAMED[text] ?? (/cubic-bezier/.test(text) ? text.match(/-?[\d.]+/g).map(Number) : NAMED.linear);
    const bez = (t, a, b) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
    const solve = (v, a, b) => {
      let lo = 0, hi = 1;
      for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (bez(m, a, b) < v) lo = m; else hi = m; }
      return (lo + hi) / 2;
    };
    return { at: (x) => bez(solve(x, x1, x2), y1, y2), when: (p) => bez(solve(p, y1, y2), x1, x2) };
  };
  const travel = curve(E.travel);
  const now = () => document.timeline.currentTime ?? performance.now();
  /** A wait on the document's own timeline, so that it keeps step with the animations (and slows or stops with them). */
  const waits = new Set();
  const after = (wait, fn) => {
    const a = new Animation(new KeyframeEffect(null, null, { duration: Math.max(1, wait) }));
    waits.add(a);
    a.onfinish = () => { waits.delete(a); fn(); };
    a.oncancel = () => waits.delete(a);
    a.play();
    return a;
  };

  /* ---------- the scenes ---------- */
  const splash = $('#s-splash');
  const scenes = $$('.scene').filter((s) => s !== splash);
  const byKey = new Map(scenes.map((s) => [s.dataset.key, s]));
  const order = scenes.map((s) => s.dataset.key);
  const body = (s) => $('.scene__body', s);
  let cur = null, tr = null;
  // What the chrome and the opening hang on the engine (intro-chrome.js, intro-opening.js).
  const on = { chrome() {}, dwell() {}, stopDwell() {}, play() {}, playing: () => false, settled() {}, cancelOpening() {},
    fromSplash() {}, opening: () => false };

  /* ---------- the registry ---------- */
  const FIGS = new Map();
  const orderOf = (el) => +(el.closest('[data-o]')?.dataset.o ?? 0);
  const RISE = [{ opacity: 0, transform: `translateY(${T.rise}px)` }, { opacity: 1, transform: 'none' }];
  const SHOW = [{ opacity: 0 }, { opacity: 1 }];
  const POP = [{ opacity: 0, transform: 'scale(0.4)' }, { opacity: 1, transform: 'none' }];
  const GROW = [{ transform: 'scaleX(0)' }, { transform: 'none' }];
  const dash = (d) => {
    const n = d.getTotalLength() * (getComputedStyle(d).vectorEffect === 'non-scaling-stroke' ? d.getScreenCTM().a : 1);
    return [{ strokeDasharray: n, strokeDashoffset: n }, { strokeDasharray: n, strokeDashoffset: 0 }];
  };
  /** What to animate in place of `el` when something inside it is being carried: its parts, without the carried ones. */
  const spread = (el, set) => {
    if (!set.size) return [el];
    if (set.has(el)) return [];
    for (const c of set) if (c.contains(el)) return [];
    if (![...set].some((c) => el.contains(c))) return [el];
    return [...el.children].flatMap((ch) => spread(ch, set));
  };
  const KINDS = {
    rise: (el, at, { add }) => { add(el, RISE, { duration: T.long, delay: at }); return at + T.long; },
    fade: (el, at, { add }) => { add(el, SHOW, { duration: T.long, delay: at }); return at + T.long; },
    pop: (el, at, { add }) => { add(el, POP, { duration: T.long, delay: at, easing: E.spring }); return at + T.long; },
    rule: (el, at, { add }) => { add(el, GROW, { duration: T.line, delay: at, easing: E.travel }); return at + T.line; },
    words: (el, at, { add, carried }) => {
      if (carried(el)) return at;
      // A title runs three steps ahead of its field's edge, all its words under way within two and a half more (read by 600 ms).
      const ws = $$('.w__i', el), frames = [{ transform: 'translateY(140%)' }, { transform: 'none' }];
      const title = el.classList.contains('title'), from = title ? Math.max(0, at - 3 * T.step) : at;
      const each = title ? Math.min(T.step, (2.5 * T.step) / Math.max(1, ws.length - 1)) : T.step;
      ws.forEach((w, i) => add(w, frames, { duration: T.line, delay: from + i * each }));
      return from + (ws.length - 1) * each + T.line;
    },
    draw: (el, at, { add, carried }) => {
      if (carried(el)) return at;
      const ds = $$('.d', el);
      ds.forEach((d, i) => add(d, dash(d), { duration: T.line, delay: at + i * (T.step / 2), easing: E.travel }));
      return at + ds.length * (T.step / 2) + T.line;
    },
    ticks: (el, at, { add }) => {
      const ts = [...el.children], each = Math.min(T.step / 2, (6 * T.step) / ts.length);
      const frames = [{ opacity: 0, transform: 'scaleY(0.4)' }, { opacity: 1, transform: 'none' }];
      ts.forEach((t, i) => add(t, frames, { duration: T.short, delay: at + i * each }));
      return at + ts.length * each + T.short;
    },
  };

  /* ---------- counts: a figure's text, written from the time since the move began ---------- */
  const pad2 = (n) => String(n).padStart(2, '0');
  const FORMATS = {
    int: (v) => String(Math.round(v)),
    comma: (v) => Math.round(v).toLocaleString('en-GB'),
    clock: (v) => { const m = Math.round(v); return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`; },
  };
  const num = (v) => {
    const s = String(v ?? 0).trim(), c = s.match(/^(\d+):(\d+)$/);
    return c ? +c[1] * 60 + +c[2] : parseFloat(s.replace(/,/g, '')) || 0;
  };
  const formatOf = (text) => {
    if (/^\d+:\d+$/.test(text)) return FORMATS.clock;
    if (text.includes(',')) return FORMATS.comma;
    const dp = (text.split('.')[1] || '').replace(/\D/g, '').length;
    return dp ? (v) => v.toFixed(dp) : FORMATS.int;
  };
  function paint(run, t) {
    let going = false;
    for (const c of run.counts) {
      const p = Math.min(1, Math.max(0, (t - c.at) / c.dur));
      const text = p >= 1 ? c.rest : c.format(c.from + (c.to - c.from) * c.curve.at(p), p);
      if (c.el.textContent !== text) c.el.textContent = text;
      if (p < 1) going = true;
    }
    return going;
  }

  const NONE = new Set();
  /**
   * Plays a scene's entrance; returns when it ends. `base` is when its first thing may move (the field's edge has passed
   * the title), `clear` when the field has covered the whole stage, `carried` the things already on their way in.
   */
  function enter(scene, base = 0, carried = NONE, clear = base) {
    settle(scene);
    if (reduced()) return 0;
    const anims = [], counts = [];
    const raw = (el, frames, opt) => { if (el) anims.push(el.animate(frames, { fill: 'backwards', easing: E.arrive, ...opt })); };
    const isCarried = (el) => { for (const c of carried) if (c === el || c.contains(el)) return true; return false; };
    const ctx = {
      raw, base, clear, T, E, scene, carried: isCarried,
      add: (el, frames, opt) => { if (el) for (const t of spread(el, carried)) raw(t, frames, opt); },
      count: (el, o = {}) => {
        if (!el || isCarried(el)) return o.at ?? base;
        const old = counts.findIndex((c) => c.el === el), rest = old < 0 ? el.textContent : counts[old].rest;
        if (old >= 0) counts.splice(old, 1);
        const format = typeof o.format === 'function' ? o.format : FORMATS[o.format] ?? formatOf(rest.trim());
        const c = { el, rest, format, from: num(o.from), to: num(o.to ?? el.dataset.count ?? rest), at: o.at ?? base,
          dur: o.dur ?? T.stage, curve: curve(o.curve ?? E.arrive) };
        counts.push(c);
        return c.at + c.dur;
      },
    };
    let end = base;
    for (const el of $$('[data-in]', scene)) {
      let kind = KINDS[el.dataset.in];
      if (!kind) { console.error(`TrippyIntro: no kind "${el.dataset.in}" (scene ${scene.dataset.key}); it fades`); kind = KINDS.fade; }
      end = Math.max(end, kind(el, base + orderOf(el) * T.step, ctx) ?? base);
    }
    for (const el of $$('[data-count]', scene)) {
      if (counts.some((c) => c.el === el)) continue;
      end = Math.max(end, ctx.count(el, { at: base + (orderOf(el) + 1) * T.step }));
    }
    const run = { anims, counts, t0: now(), end, raf: 0, frozen: false };
    const frame = () => { run.raf = !run.frozen && paint(run, now() - run.t0) ? requestAnimationFrame(frame) : 0; };
    if (counts.length) frame();
    scene._run = run;
    return end;
  }
  /** Stops a scene's entrance where it is and shows the scene at rest. */
  function settle(scene) {
    const run = scene._run;
    scene._run = null;
    if (!run) return;
    run.anims.forEach((a) => a.cancel());
    if (run.raf) cancelAnimationFrame(run.raf);
    for (const c of run.counts) c.el.textContent = c.rest;
  }

  /* ---------- from one scene to the next: one move ---------- */
  /** Opens (or, reversed, closes) a window on `el`: the window moves one way and its page the other, so the page stands still. */
  function windowOf(el, kind, opt) {
    const inner = el.firstElementChild;
    const slide = (axis) => [
      el.animate({ transform: [`translate${axis}(${axis === 'X' ? '-' : ''}100%)`, 'none'] }, opt),
      inner.animate({ transform: [`translate${axis}(${axis === 'X' ? '' : '-'}100%)`, 'none'] }, opt),
    ];
    if (kind === 'wipe') return slide('X');
    if (kind === 'rise') return slide('Y');
    return [el.animate({ clipPath: ['inset(50% 0 50% 0)', 'inset(0 0 0 0)'] }, opt)];
  }
  /** The share of its way a field has gone when its edge has passed the title. */
  function clearShare(kind, scene) {
    const title = $('.title', scene);
    if (!title) return 0.4;
    const r = title.getBoundingClientRect(), W = innerWidth, H = innerHeight;
    const p = kind === 'wipe' ? (r.left + Math.min(r.width, W * 0.3)) / W : kind === 'rise' ? (H - r.bottom) / H
      : Math.abs(H / 2 - r.top) / (H / 2);
    return Math.min(0.72, Math.max(0.2, p));
  }
  /** What both scenes hold: each such thing travels from its place in the one to its place in the other. */
  function pairsOf(from, to) {
    const top = parseFloat(getComputedStyle(reel).getPropertyValue('--bar-top')) || 0, pairs = [];
    const seen = new Map($$('[data-carry]', from).map((e) => [e.dataset.carry, e]));
    const onStage = (r) => r.width > 0 && r.bottom > top && r.top < innerHeight - top && r.right > 0 && r.left < innerWidth;
    const size = (e) => parseFloat(getComputedStyle(e).fontSize);
    for (const dst of $$('[data-carry]', to)) {
      const src = seen.get(dst.dataset.carry);
      if (!src) continue;
      const a = src.getBoundingClientRect(), b = dst.getBoundingClientRect();
      if (!onStage(a) || !onStage(b)) continue;
      const s = dst.dataset.fit === 'font' ? size(dst) / size(src) : b.height / a.height;
      pairs.push({ src, dst, s, x: b.left - a.left, y: b.top + b.height / 2 - (a.top + a.height / 2) });
    }
    return pairs;
  }
  function endTransition() { if (!tr) return; const t = tr; tr = null; t.anims.forEach((a) => a.cancel()); t.done(); }
  /** Shows a scene at rest, with no move. */
  function showSettled(key, instant = false) {
    on.cancelOpening(); endTransition(); on.stopDwell();
    if (cur) { settle(cur); cur.classList.remove('is-current'); }
    settle(splash); splash.classList.remove('is-current');
    const was = cur ? order.indexOf(cur.dataset.key) : -1;
    cur = byKey.get(key);
    cur.classList.add('is-current');
    settle(cur);
    live.classList.remove('is-off');
    on.chrome(key, was, instant);
    on.settled(key);
  }
  function copyChrome() {
    ghost.innerHTML = live.innerHTML;
    ghost.dataset.field = live.dataset.field;
    for (const e of $$('[id]', ghost)) e.removeAttribute('id');
  }
  function show(key, dir = 1) {
    const to = byKey.get(key);
    if (!to) return;
    if (to === cur) { replay(); return; }
    on.cancelOpening(); endTransition(); on.stopDwell();
    const from = cur ?? splash, was = cur ? order.indexOf(cur.dataset.key) : -1, first = !cur;
    if (reduced()) {
      showSettled(key);
      // one short fade, timed from now and not from the next frame, so it is over when it says
      for (const el of [to, live]) el.animate(SHOW, { duration: T.exit }).startTime = now();
      return;
    }
    settle(from);
    if (!first) copyChrome();
    cur = to;
    if (dir < 0 && !first) { goBack(from, to, was); return; }
    const kind = to.dataset.enter, move = { duration: T.stage, easing: E.travel }, anims = [];
    to.classList.add('is-entering');
    body(to).scrollTop = 0;
    live.classList.remove('is-off');
    on.chrome(key, was);
    // What both scenes hold travels on both sides of the edge: the old one in the old colours, the new one in the new.
    const pairs = pairsOf(from, to), restore = [], sources = new Set(pairs.map((p) => p.src));
    pairs.forEach(({ src, dst, s, x, y }, n) => {
      const opt = { ...move, delay: Math.min(n, 6) * (T.step / 4), fill: 'both' };
      for (const el of [src, dst]) { restore.push([el, el.style.transformOrigin]); el.style.transformOrigin = '0 50%'; }
      anims.push(src.animate({ transform: ['none', `translate(${x}px, ${y}px) scale(${s})`] }, opt));
      anims.push(dst.animate({ transform: [`translate(${-x}px, ${-y}px) scale(${1 / s})`, 'none'] }, opt));
    });
    // Out of the splash the wordmark flies to the logo and each segment to its own place in the strip (intro-opening.js).
    if (first) on.fromSplash({ anims, sources });
    anims.push(...windowOf(to, kind, move), ...windowOf(live, kind, move));
    // What leaves goes shorter than it came, from the opacity it rests at; what stood around a carried thing goes at once (quick).
    const out = [{ transform: 'none' }, { opacity: 0, transform: 'translateY(-8px)' }];
    const exit = { duration: T.exit, easing: E.leave, fill: 'forwards' }, quick = { ...exit, easing: 'ease-out' };
    for (const unit of $$('[data-in]', from).filter((el) => !el.parentElement.closest('[data-in]'))) {
      for (const el of spread(unit, sources)) anims.push(el.animate(out, el === unit ? exit : quick));
    }
    // A box that holds a carried thing cannot go as one piece: its own border and fill go in colour alone.
    const clear = { borderColor: 'transparent', backgroundColor: 'transparent' };
    for (const src of sources) {
      for (let box = src.parentElement; box && box.closest('[data-in]'); box = box.parentElement) anims.push(box.animate(clear, quick));
    }
    // The words follow the edge; where the title itself is being carried in, they wait until it is nearly home.
    const titled = pairs.some((p) => p.dst.classList.contains('title'));
    const lead = T.stage * (titled ? 0.6 : travel.when(clearShare(kind, to)));
    const end = enter(to, lead, new Set(pairs.map((p) => p.dst)), T.stage);
    const gate = to.animate({ opacity: [1, 1] }, { duration: T.stage + Math.min(pairs.length, 6) * (T.step / 4) });
    anims.push(gate);
    const mine = (tr = { anims, ends: gate.effect.getTiming().duration, done() {
      from.classList.remove('is-current'); to.classList.remove('is-entering'); to.classList.add('is-current');
      ghost.innerHTML = '';
      for (const [el, origin] of restore) el.style.transformOrigin = origin;
      on.settled(key);
    } });
    gate.onfinish = () => { if (tr === mine) endTransition(); };
    on.dwell(to, end);
  }
  /** Back is the leaving scene's own entrance run the other way, over the earlier scene at rest. */
  function goBack(from, to, was) {
    const kind = from.dataset.enter, move = { duration: T.back, easing: E.travel, direction: 'reverse', fill: 'both' };
    reel.classList.add('is-back');
    from.classList.remove('is-current'); from.classList.add('is-leaving');
    to.classList.add('is-current');
    on.chrome(to.dataset.key, was, true);
    const anims = [...windowOf(from, kind, move), ...windowOf(ghost, kind, move)];
    const mine = (tr = { anims, ends: T.back, done() {
      from.classList.remove('is-leaving'); reel.classList.remove('is-back'); ghost.innerHTML = '';
      on.settled(to.dataset.key);
    } });
    anims[0].onfinish = () => { if (tr === mine) endTransition(); };
    on.dwell(to, T.back);
  }
  const at = () => (cur ? order.indexOf(cur.dataset.key) : -1);
  const forward = () => show(order[(at() + 1) % order.length], 1);
  const back = () => { on.play(false); if (at() > 0) show(order[at() - 1], -1); };
  /** A field by its key. Focus goes to that scene's title when asked. */
  function goTo(key, focus = false) {
    const to = byKey.get(key);
    if (!to) return;
    show(key, order.indexOf(key) >= at() ? 1 : -1);
    if (focus) $('.title', to)?.focus({ preventScroll: true });
  }
  function replay() {
    if (!cur) return;
    endTransition(); on.stopDwell();
    on.dwell(cur, enter(cur, T.step));
  }
  /** Freezes the move in progress at `to` ms after it began: every animation is paused there and every count is written. */
  function seek(to) {
    if (tr && to >= tr.ends) endTransition(); // a paused animation never finishes by itself
    const scene = cur ?? splash, run = scene._run, mine = new Set([...(tr ? tr.anims : []), ...(run ? run.anims : [])]);
    for (const a of mine) { a.pause(); a.currentTime = to; }
    // the chrome's own colour changes began with the move too; the dwell and anything else only stop
    for (const a of document.getAnimations()) if (!mine.has(a)) { a.pause(); if (a.transitionProperty) a.currentTime = to; }
    for (const a of waits) a.pause();
    if (run) { run.frozen = true; if (run.raf) cancelAnimationFrame(run.raf); run.raf = 0; paint(run, to); }
  }
  const moving = () => {
    const run = (cur ?? splash)._run;
    return Boolean(tr) || on.opening() || Boolean(run && (run.frozen || now() - run.t0 < run.end));
  };

  /** Fills every figure, wraps the words of every title, and tells each figure it is in the document. Once, from the chrome. */
  function boot() {
    for (const fig of $$('[data-fig]')) {
      const key = fig.dataset.fig, spec = FIGS.get(key);
      try { fig.innerHTML = spec?.html?.() ?? ''; }
      catch (err) { console.error(`TrippyIntro: figure ${key}`, err); }
    }
    // A title rises a word at a time behind a mask: wrap each word once. This flattens markup, so titles are plain text.
    for (const el of $$('[data-in="words"]')) {
      const words = el.textContent.trim().split(/\s+/);
      el.textContent = '';
      words.forEach((w, i) => {
        const o = document.createElement('span'), n = document.createElement('span');
        o.className = 'w'; n.className = 'w__i'; n.textContent = w; o.append(n);
        el.append(o, i < words.length - 1 ? ' ' : '');
      });
    }
    for (const [key, spec] of FIGS) {
      try { if (byKey.has(key)) spec.ready?.(byKey.get(key)); } catch (err) { console.error(`TrippyIntro: figure ${key} ready`, err); }
    }
  }

  const api = window.TrippyIntro = {
    figure(key, spec) {
      FIGS.set(key, spec);
      for (const [name, fn] of Object.entries(spec.kinds ?? {})) KINDS[`${key}-${name}`] = fn;
    },
    kind(name, fn) { KINDS[name] = fn; },
    go: (key) => goTo(key, false), forward, back, replay, seek, reduced, T, E,
    play: (flag) => on.play(flag),
    state: () => ({ key: cur ? cur.dataset.key : 'splash', index: at(), playing: on.playing(), moving: moving() }),
    // Private: what intro-opening.js and intro-chrome.js build on. Scene files use the surface above and the kind's ctx.
    _: { $, $$, on, after, curve, enter, settle, show, showSettled, goTo, boot, scenes, order, byKey, splash, live, ghost, reel,
      current: () => cur, endTransition },
  };
})();
