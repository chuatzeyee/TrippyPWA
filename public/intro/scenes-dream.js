// Trippy intro, chapter Dream: the fields "tabs" and "where".
// tabs:  twelve hairline tabs go to ghosts, the count turns over from 12 to 1 (its second cell turns to a blank and
//        goes, so the count rests on one cell), and one tab is left: "Where to?".
//        That tab's words are carried into the next field as its title (data-carry="t-where").
// where: the world plate. Four letters are typed, a result rises, the pins land, a dashed arc is drawn from home to
//        Tokyo, and 2,000 counts. The route's words go on to the next field (data-carry="route").
(() => {
  'use strict';
  const api = window.TrippyIntro, { T, E, kit } = api;
  const $ = (s, r) => r.querySelector(s), $$ = (s, r) => [...r.querySelectorAll(s)];
  const RISE = [{ opacity: 0, transform: `translateY(${T.rise}px)` }, { opacity: 1, transform: 'none' }];
  const SHOW = [{ opacity: 0 }, { opacity: 1 }];
  const POP = [{ opacity: 0, transform: 'scale(0.4)' }, { opacity: 1, transform: 'none' }];

  /* ---------- tabs ---------- */
  const TABS = ['Flights', 'Hotels', 'Trains', 'Visa', 'Maps', 'Weather', 'Food', 'Tickets', 'Luggage', 'Roaming', 'Notes', 'Spreadsheet'];
  api.figure('tabs', {
    html: () => `<div class="tabs" data-in="tabs-fold" data-o="3">`
      + `<div class="tabs-grid">${TABS.map((t) => `<span class="tabs-tab"><i class="tabs-dot"></i>${t}</span>`).join('')}</div>`
      + '<div class="k-rule tabs-rule"></div>'
      + `<div class="tabs-count"><span class="k-label">Tabs open</span>${kit.flap('1 ', { from: '12', cls: 'tabs-flap' })}</div>`
      + `<div class="tabs-one"><span class="tabs-tab tabs-tab--one"><i class="tabs-one__box"></i>${kit.icon('plane', 14)}`
      + '<span class="tabs-where" data-carry="t-where" data-fit="font">Where to?</span></span></div></div>',
    kinds: {
      // The twelve come in, hold, then go to ghosts in reading order; the count turns over as the last one goes.
      fold(el, at, ctx) {
        const tabs = $$('.tabs-grid .tabs-tab', el), each = T.step / 2;
        const gap = parseFloat(getComputedStyle(el).getPropertyValue('--tabs-gap'));
        const ghost = +getComputedStyle(tabs[0]).opacity, fold = at + (tabs.length - 1) * each + T.short + 3 * T.step;
        tabs.forEach((tab, i) => {
          const from = at + i * each, goes = fold + i * gap, all = goes + T.short - from;
          ctx.add(tab, [
            { opacity: 0, transform: `translateY(${T.rise}px)`, offset: 0, easing: E.arrive },
            { opacity: 1, transform: 'none', offset: T.long / all, easing: 'linear' },
            { opacity: 1, transform: 'none', offset: (goes - from) / all, easing: E.arrive },
            { opacity: ghost, transform: 'none', offset: 1 },
          ], { delay: from, duration: all, easing: 'linear' });
        });
        const last = fold + (tabs.length - 1) * gap;
        const ruled = [{ transform: 'scaleX(0)' }, { transform: 'none' }];
        ctx.add($('.tabs-rule', el), ruled, { delay: at + 4 * T.step, duration: T.line, easing: E.travel });
        ctx.add($('.tabs-count', el), SHOW, { delay: at + 6 * T.step, duration: T.long });
        const flipped = kit.flip(ctx, $('.tabs-flap', el), last), spare = $('.tabs-flap .k-flap__cell:last-child', el);
        ctx.add(spare, [{ opacity: 1, offset: 0 }, { opacity: 1, offset: flipped / (flipped + T.short) }, { opacity: 0, offset: 1 }],
          { duration: flipped + T.short, easing: 'linear' });
        ctx.add($('.tabs-one', el), RISE, { delay: last, duration: T.long });
        return Math.max(flipped + T.short, last + T.long);
      },
    },
  });

  /* ---------- where ---------- */
  // The plate is the app's world map: x is longitude times 10, y is Miller (js/lib/geo.js). Pins and the tag are HTML,
  // placed by percentage from the same units.
  const VIEW = { x: 880, y: -600, w: 800, h: 640 };
  const HOME = [1038, -14], TOKYO = [1397, -373], KANAZAWA = [1367, -383], KYOTO = [1358, -365];
  const ARC = 'M1038 -14 Q1150 -300 1397 -373';
  const GRATICULE = 'M900 -600V40M1200 -600V40M1500 -600V40M880 0H1680M880 -309.2H1680'; // every 30 degrees
  const place = ([x, y]) => `left:${(((x - VIEW.x) / VIEW.w) * 100).toFixed(2)}%;top:${(((y - VIEW.y) / VIEW.h) * 100).toFixed(2)}%`;
  const pin = (kind, at) => `<i class="where-pin where-pin--${kind}" style="${place(at)}"></i>`;
  api.figure('where', {
    html: () => `<div class="where-plate" data-in="where-search" data-o="1">`
      + `<svg class="where-map" viewBox="${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}" aria-hidden="true" focusable="false">`
      + `<rect class="where-ground" x="${VIEW.x}" y="${VIEW.y}" width="${VIEW.w}" height="${VIEW.h}"/>`
      + `<path class="where-grat" d="${GRATICULE}"/><path class="where-land" d="${api.LAND_APAC}"/>${kit.dashedArc(ARC)}</svg>`
      + `${pin('home', HOME)}${pin('stop', KANAZAWA)}${pin('stop', KYOTO)}${pin('to', TOKYO)}`
      + `<span class="where-tag" style="${place(TOKYO)}">Tokyo in 37 days</span>`
      + `<div class="where-search"><div class="where-field">${kit.icon('search', 18)}`
      + '<span class="where-typed"><span>K</span><span>a</span><span>n</span><span>a</span></span><i class="where-caret"></i></div>'
      + '<div class="where-result"><b>Kanazawa</b><span>Japan</span></div></div>'
      + '<div class="where-route"><span class="k-label">Route</span>'
      + `<span class="k-value" data-carry="route" data-fit="font">${kit.TRIP[0]}</span></div></div>`,
    kinds: {
      // Typed, found, pinned, joined: each beat starts as the one before it lands.
      search(el, at, ctx) {
        const letters = $$('.where-typed span', el), pins = $$('.where-pin', el), typed = at + 2 * T.step;
        ctx.add($('.where-map', el), SHOW, { delay: at, duration: T.long });
        ctx.add($('.where-field', el), RISE, { delay: at + T.step, duration: T.long });
        const hidden = [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }];
        letters.forEach((l, i) => ctx.add(l, hidden, { delay: typed + i * T.step, duration: T.step, easing: 'steps(1, end)' }));
        const found = typed + letters.length * T.step;
        for (const box of $$('.where-result, .where-route', el)) ctx.add(box, RISE, { delay: found, duration: T.long });
        const pinned = found + T.step;
        pins.forEach((p, i) => ctx.add(p, POP, { delay: pinned + i * T.step, duration: T.long, easing: E.spring }));
        const joined = kit.draw(ctx, el, pinned + pins.length * T.step);
        ctx.add($('.where-tag', el), SHOW, { delay: joined, duration: T.short });
        // the figure counts from the moment it has risen, and is home while the arc is still on its way
        const stat = $('[data-count]', ctx.scene), risen = ctx.base + (+stat.closest('[data-o]').dataset.o + 2) * T.step;
        ctx.count(stat, { at: risen, dur: Math.min(joined - risen, T.stage) });
        return joined + T.short;
      },
    },
  });
})();
