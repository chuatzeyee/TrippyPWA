// Trippy intro, the kit: the parts every figure is drawn with. Styles are in intro-kit.css, class prefix k-.
// Everything here returns an HTML string (for a figure's html()) unless it says otherwise. Colours come from the field
// contract only (--fg --fg-2 --line --line-2 --panel --hover --go --mark --up --live --live-ink --ok --seg --seg-0).
// A gap in the kit is raised with its owner (Engineer 1), not patched in a scene file.
// WIDTHS. The figure column (.lay__fig.fig) is 516 px wide at 1512, at least about 400 px at any width above 760, and
// the full stage width (from 288 px) at 760 and below. .fig is a size container named fig: write a figure's compact form
// as @container fig (max-width: 470px) { ... } and it holds on a phone, in an embedded frame and in between.
//
// window.TrippyIntro.kit
//   esc(text)                         escapes text for HTML.
//   icon(name, px = 20)               one icon, 24 grid, 1.75 round strokes, currentColor. Names: ICONS below. 'plane' is the
//                                     filled logo glyph, 'concierge' the flat service bell (1.6 stroke).
//   logo()                            the plane and TRIPPY in six flap cells (the inside of a .k-logo).
//   logoPlane()                       the plane element of the logo in the live top bar (an Element), for a flight from it.
//   flyer()                           the one plane that may fly over the bars (an Element in the flight layer above the
//                                     chrome; a scene's own page is clipped at the bars). 20 px, --mark, unseen at rest, at
//                                     the stage's top left corner with transform-origin 0 0: move it with ctx.raw and
//                                     keyframes of opacity 1 and translate(x, y) scale(s) in viewport px (take both ends
//                                     from getBoundingClientRect), then hand over to the figure's own plane.
//   flap(text, { from, cls })         split-flap cells showing text. With from (the earlier text, padded to the same length)
//                                     each changed cell also holds the three halves a flip needs. Root: .k-flap[data-flap].
//   flip(ctx, root, at, { step })     a kind helper: flips every changed cell under root once, --flap-step apart; returns end.
//   pill(parts, { carry, cls })       the 28 px mono pill; parts are strings or { text, carry, quiet }, split by a 1 px rule.
//   TRIP                              the sample trip's three pill parts: pill(kit.TRIP, { carry: 'trip' }).
//   circle(n, { on, carry })          a 32 px day circle; on fills it.
//   segs(total, done, now)            a segments bar: the first `done` are done, segment number `now` (from 1) is now.
//   stop({ time, title, cost, icon, state })   a stop row for a .k-rail: mono time, a dot on the line, title, cost at right.
//                                     state 'removed' or 'added' marks it; icon names an icon set before the title.
//   rail({ dashed })                  the vertical line of a .k-rail (an SVG, so a dashed line needs no gradient).
//   facts(rows, { cls })              ruled label and value rows; a row is [label, value] or { label, value, carry, mono, html }.
//   stat(value, label)                a large serif numeral that counts up, over its label (.k-stat).
//   tile(name, label)                 a plain 28 px icon tile with a name beside it (used in place of any third-party logo).
//   dashedArc(d, { mask, cls })       SVG markup for inside an <svg>: the dashed path d, revealed through a mask whose solid
//                                     copy of d is the thing drawn. mask is the solid copy's width in user units (12).
//   draw(ctx, root, at, dur)          a kind helper: draws the arc(s) under root from start to end; returns the end.
//   along(path, n = 24)               n + 1 points along an SVG path element: [{ x, y, angle, t }] in its user units.
// Classes to use directly: k-plate (bordered panel, radius 14), k-row (ruled 48 px row), k-rail (holder of stops and its
// line), k-stamp (the passport stamp), k-chip (pill chip; is-on inverts), k-btn (k-btn--go solid, k-btn--quiet, k-btn--l
// 48 px), k-tile, k-logo, k-label (12.5 px), k-value (15.5 px 600), k-mono, k-place (serif 22 px), k-small (12.5 px),
// k-node (14 px dot with a halo; is-hollow), k-dot (8 px mark dot), k-link, k-rule (1 px line; data-in="rule" draws it).
(() => {
  'use strict';
  const api = window.TrippyIntro, { T, E } = api;
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => ENT[c]);
  const attr = (name, value) => (value ? ` ${name}="${esc(value)}"` : '');

  /* ---------- icons: the paths needed, copied from js/views/shared/icons.js (24 grid, 1.75 round strokes) ---------- */
  const FILL = ' fill="currentColor" stroke="none"';
  const ICONS = {
    plane: `<path${FILL} d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5`
      + ` 1v-1.5L13 19v-5.5l8 2.5z"/>`,
    train: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M9 21l1.5-4M15 21l-1.5-4M9 14.5h.01M15 14.5h.01"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    'chevron-right': '<path d="m9.5 6 6 6-6 6"/>',
    concierge: `<g stroke-width="1.6"><path d="M10.2 4.9h3.6M12 5.4v2.9"/><path${FILL} d="M4.5 16.3a7.5 7.5 0 0 1 15 0z"/>`
      + `<rect${FILL} x="2.8" y="17.4" width="18.4" height="2.4" rx="1.2"/></g>`,
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9'
      + ' 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
    suitcase: '<rect x="4" y="7.5" width="16" height="12.5" rx="2.5"/><path d="M9 7.5V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0'
      + ' 1 15 5v2.5M9 11v6M15 11v6"/>',
    'arrow-right': '<path d="M4.5 12h15M13.5 6l6 6-6 6"/>',
    'arrow-left': '<path d="M19.5 12h-15M10.5 6l-6 6 6 6"/>',
    play: '<path d="M7 5.5v13a1 1 0 0 0 1.5.9l11-6.5a1 1 0 0 0 0-1.8l-11-6.5A1 1 0 0 0 7 5.5z"/>',
    pause: '<path d="M8.5 5v14M15.5 5v14"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    restart: '<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v5h5"/>',
  };
  const icon = (name, px = 20, cls = '') => (ICONS[name]
    ? `<svg class="k-icon${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" width="${px}" height="${px}" fill="none" stroke="currentColor"`
      + ` stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`
    : '');

  /* ---------- the split-flap: the app's own cell (js/views/shared/flap.js), with a fourth half so a flip is animation only.
     face: the new character, whole. top: the old upper half, which falls away. was: the old lower half, which waits.
     bot: the new lower half, which falls over it. At rest only the face (and bot, the same) shows. ---------- */
  const half = (cls, ch) => `<span class="k-flap__${cls}"><span>${esc(ch)}</span></span>`;
  function flap(text, { from, cls } = {}) {
    const to = [...String(text)], was = from === undefined ? to : [...String(from).padEnd(to.length)];
    const cells = to.map((ch, i) => {
      const old = was[i] ?? ' ', flips = old !== ch;
      return `<span class="k-flap__cell"${flips ? ' data-flips' : ''}><span class="k-flap__face">${esc(ch)}</span>`
        + `${flips ? half('top', old) + half('was', old) + half('bot', ch) : ''}</span>`;
    }).join('');
    return `<span class="k-flap${cls ? ` ${cls}` : ''}" data-flap="${esc(text)}">`
      + `<span class="k-flap__cells" aria-hidden="true">${cells}</span><span class="sr-only">${esc(String(text).trim())}</span></span>`;
  }
  function flip(ctx, root, at, { step = T.flapStep } = {}) {
    let end = at;
    $$('.k-flap__cell[data-flips]', root).forEach((cell, k) => {
      const t = at + k * step, part = (n) => cell.querySelector(`.k-flap__${n}`), held = [{ opacity: 1 }, { opacity: 1 }];
      const fall = [{ opacity: 1, transform: 'rotateX(0deg)' }, { opacity: 1, transform: 'rotateX(-90deg)' }];
      ctx.raw(part('top'), fall, { delay: t, duration: T.flapOut, easing: E.flapOut });
      ctx.raw(part('was'), held, { duration: t + T.flapOut + T.flapIn, easing: 'linear' });
      const land = [{ transform: 'rotateX(90deg)' }, { transform: 'none' }];
      ctx.raw(part('bot'), land, { delay: t + T.flapOut, duration: T.flapIn, easing: E.flapIn });
      end = t + T.flapOut + T.flapIn;
    });
    return end;
  }
  const logo = () => `${icon('plane', 20, 'k-logo__plane')}${flap('TRIPPY')}`;
  const logoPlane = () => document.querySelector('#chrome .k-logo__plane');
  const flyer = () => document.querySelector('#flight .k-flyer');

  /* ---------- the Atlas parts ---------- */
  const TRIP = ['Tokyo, Kanazawa, Kyoto', '12 to 21 Apr', '10 days'];
  const carryAttr = (id, font) => (id ? ` data-carry="${esc(id)}"${font ? ' data-fit="font"' : ''}` : '');
  function pill(parts, { carry, cls } = {}) {
    const inner = parts.map((p, i) => {
      const o = typeof p === 'string' ? { text: p } : p, quiet = o.quiet ?? (i > 0 && i === parts.length - 1);
      return `<span class="k-pill__part${quiet ? ' is-quiet' : ''}"${carryAttr(o.carry, true)}>${esc(o.text)}</span>`;
    }).join('<i class="k-pill__bar"></i>');
    return `<span class="k-pill${cls ? ` ${cls}` : ''}"${carryAttr(carry)}>${inner}</span>`;
  }
  const circle = (n, { on, carry } = {}) => `<span class="k-circle${on ? ' is-on' : ''}"${carryAttr(carry)}>${esc(n)}</span>`;
  const segs = (total, done = 0, now = 0) => `<span class="k-segs" aria-hidden="true">${Array.from({ length: total }, (_, i) => (
    `<i class="k-seg"${i + 1 === now ? ' data-seg="now"' : i < done ? ' data-seg="done"' : ''}></i>`)).join('')}</span>`;
  const STATES = { removed: 'Removed', added: 'Added' };
  function stop({ time, title, cost, icon: name, state } = {}) {
    return `<div class="k-stop${state ? ` is-${esc(state)}` : ''}"><span class="k-stop__time">${esc(time)}</span><i class="k-dot"></i>`
      + `<span class="k-stop__title">${name ? icon(name, 16) : ''}<span>${esc(title)}</span></span>`
      + `${STATES[state] ? `<span class="k-stop__state">${STATES[state]}</span>` : ''}`
      + `${cost ? `<span class="k-stop__cost">${esc(cost)}</span>` : ''}</div>`;
  }
  const rail = ({ dashed } = {}) => `<svg class="k-rail__line${dashed ? ' is-dashed' : ''}" aria-hidden="true" focusable="false">`
    + '<line x1="1" y1="0" x2="1" y2="100%"/></svg>';
  function facts(rows, { cls } = {}) {
    return `<dl class="k-facts${cls ? ` ${cls}` : ''}">${rows.map((r) => {
      const o = Array.isArray(r) ? { label: r[0], value: r[1] } : r;
      return `<div class="k-fact"><dt class="k-label">${esc(o.label)}</dt>`
        + `<dd class="k-value${o.mono ? ' k-mono' : ''}"${carryAttr(o.carry, true)}>${o.html ?? esc(o.value)}</dd></div>`;
    }).join('')}</dl>`;
  }
  const stat = (value, label) => `<p class="k-stat"><b data-count="${esc(value)}">${esc(value)}</b><span>${esc(label)}</span></p>`;
  const tile = (name, label) => `<span class="k-tiled"><span class="k-tile">${icon(name, 16)}</span>`
    + `${label ? `<span class="k-value">${esc(label)}</span>` : ''}</span>`;

  /* ---------- lines that draw ---------- */
  let arcs = 0;
  // A dashed line cannot be drawn by its dash offset, so it is revealed through a mask: the mask holds a solid copy of the
  // path with pathLength 1, and that copy is what is drawn (stroke-dashoffset 1 to 0).
  function dashedArc(d, { mask = 12, cls } = {}) {
    const id = `k-arc-${++arcs}`, path = esc(d);
    return `<g class="k-arc${cls ? ` ${cls}` : ''}">`
      + `<mask id="${id}" maskUnits="userSpaceOnUse" x="-20000" y="-20000" width="40000" height="40000">`
      + `<path class="k-arc__draw" d="${path}" pathLength="1" stroke-width="${mask}"/></mask>`
      + `<path class="k-arc__dash" d="${path}" mask="url(#${id})"/></g>`;
  }
  function draw(ctx, root, at, dur = T.draw) {
    const frames = [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }];
    for (const p of $$('.k-arc__draw', root)) ctx.raw(p, frames, { delay: at, duration: dur, easing: E.travel });
    return at + dur;
  }
  function along(path, n = 24) {
    const len = path.getTotalLength(), pt = (l) => path.getPointAtLength(Math.min(len, Math.max(0, l)));
    return Array.from({ length: n + 1 }, (_, i) => {
      const l = (len * i) / n, p = pt(l), a = pt(l - 0.5), b = pt(l + 0.5);
      return { x: p.x, y: p.y, angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI, t: i / n };
    });
  }

  api.kit = { esc, attr, icon, ICONS: Object.keys(ICONS), logo, logoPlane, flyer, flap, flip, pill, TRIP, circle, segs, stop, rail, facts,
    stat, tile, dashedArc, draw, along };
})();
