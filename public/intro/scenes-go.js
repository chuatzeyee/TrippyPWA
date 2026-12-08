// Trippy intro, the last field of Prepare and the chapter Go: the fields "bags", "day" and "free".
// bags: one luggage hop. The dates rise, the way is drawn from the hotel that sends to the hotel that receives with the
//       case riding its tip, and the far node pops. The trip pill is carried in (data-carry="trip"); the far node and
//       the name of the city the bags go to are carried on to the next field (data-carry="dot", "kyoto").
// day:  day 8 on a rail from sunrise to sunset. The dot lands as the Sunrise node; the now marker leaves it and keeps
//       time down the rail to 13:40, reading each stop's own time as it passes, and segment 8 lights.
// free: three zeros turn over, and a plane leaves the logo in the top bar, comes down to the home dot and flies out along
//       the dashed way as it is drawn. The plane over the bars is kit.flyer(); the figure's own plane takes over at the dot.
(() => {
  'use strict';
  const api = window.TrippyIntro, { T, E, kit } = api;
  const $ = (s, r) => r.querySelector(s), $$ = (s, r) => [...r.querySelectorAll(s)];
  const RISE = [{ opacity: 0, transform: `translateY(${T.rise}px)` }, { opacity: 1, transform: 'none' }];
  const SHOW = [{ opacity: 0 }, { opacity: 1 }];
  const POP = [{ opacity: 0, transform: 'scale(0.4)' }, { opacity: 1, transform: 'none' }];
  const GROW_X = [{ transform: 'scaleX(0)' }, { transform: 'none' }], GROW_Y = [{ transform: 'scaleY(0)' }, { transform: 'none' }];

  /* ---------- bags ---------- */
  const end = (side, label, date, place) => `<div class="bags-end bags-end--${side}"><span class="k-label">${label}</span>`
    + `<span class="k-mono bags-date">${date}</span><span class="bags-place">${place}</span></div>`;
  const KYOTO = '<span data-carry="kyoto" data-fit="font">Kyoto</span>';
  api.figure('bags', {
    html: () => `<div class="bags" data-in="bags-way" data-o="3">${kit.pill(kit.TRIP, { carry: 'trip' })}`
      + '<div class="bags-card"><i class="k-plate bags-box"></i>'
      + '<div class="bags-way"><i class="k-node is-hollow"></i><i class="bags-line"></i>'
      + `<span class="bags-case">${kit.icon('suitcase', 20)}</span><i class="k-node" data-carry="dot"></i></div>`
      + `<div class="bags-ends">${end('from', 'Send', 'Fri 16 Apr', 'Kanazawa hotel')}`
      + `${end('to', 'Arrives', 'Sat 17 Apr', `${KYOTO}<span>hotel</span>`)}</div>`
      + kit.facts([{ label: 'Carrier', html: kit.tile('suitcase', 'Yamato Transport') }, ['Cost', 'About ¥2,500 a case']],
        { cls: 'bags-facts' })
      + '</div></div>',
    kinds: {
      // The card, the two dates, then the way: the line grows from the left and the case keeps to its tip.
      way(el, at, ctx) {
        const line = $('.bags-line', el), run = line.offsetWidth;
        ctx.add($('.k-pill', el), RISE, { delay: at, duration: T.long });
        ctx.add($('.bags-card', el), RISE, { delay: at + T.step, duration: T.long });
        const dated = at + 4 * T.step;
        $$('.bags-date', el).forEach((d, i) => ctx.add(d, RISE, { delay: dated + i * T.step, duration: T.long }));
        const sent = { delay: dated + 2 * T.step, duration: T.draw, easing: E.travel }, landed = sent.delay + T.draw - T.short;
        ctx.add(line, GROW_X, sent);
        ctx.add($('.bags-case', el), [{ transform: `translateX(${-run}px)` }, { transform: 'none' }], sent);
        ctx.add($('[data-carry="dot"]', el), POP, { delay: landed, duration: T.long, easing: E.spring });
        return landed + T.long;
      },
    },
  });

  /* ---------- day ---------- */
  const STOPS = [
    { time: '08:30', title: 'Fushimi Inari Shrine', cost: 'Free' },
    { time: '12:00', title: 'Nishiki Market', cost: '¥2,000' },
    { time: '15:00', title: 'Kiyomizu-dera', cost: '¥500' },
  ];
  const sun = (time, title, node) => `<div class="k-stop day-sun"><span class="k-stop__time">${time}</span>${node}`
    + `<span class="k-stop__title">${kit.icon('sun', 16)}<span>${title}</span></span></div>`;
  const minutes = (text) => { const [h, m] = text.trim().split(':'); return h * 60 + +m; };
  const clock = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  api.figure('day', {
    html: () => '<div class="day" data-in="day-clock" data-o="3"><i class="k-plate day-box"></i>'
      + `<div class="day-head">${kit.circle(8, { on: true })}<span class="day-when"><span class="k-small k-mono">Mon 19 Apr</span>`
      + `<span class="k-place" data-carry="kyoto" data-fit="font">Kyoto</span></span>`
      + '<span class="day-live"><i></i>Happening now</span></div>'
      + `<div class="day-of"><span class="k-label">Day 8 of 10</span>${kit.segs(10, 7, 8)}</div>`
      + `<div class="k-rail day-rail">${kit.rail({ dashed: true })}<i class="day-behind"></i>`
      + sun('05:21', 'Sunrise', '<i class="k-node" data-carry="dot"></i>') + kit.stop(STOPS[0]) + kit.stop(STOPS[1])
      + '<div class="k-stop day-now"><b class="day-chip" data-count="13:40">13:40</b><i class="day-now__dot"></i>'
      + `<i class="day-now__line"></i></div>${kit.stop(STOPS[2])}${sun('18:32', 'Sunset', '<i class="k-node is-hollow"></i>')}</div>`
      + `${kit.facts([['Offline', 'Recent trips still open']], { cls: 'day-foot' })}</div>`,
    kinds: {
      // The rows come one step apart. The marker is born on the Sunrise node and slides to its place; the solid rail
      // grows behind it and the chip keeps the time, so it reads 08:30 and 12:00 as it passes those rows.
      clock(el, at, ctx) {
        const rail = $('.day-rail', el), now = $('.day-now', el), chip = $('.day-chip', now);
        const rows = $$('.k-stop', rail).filter((r) => r !== now), mid = (r) => r.offsetTop + r.offsetHeight / 2;
        const top = mid(rows[0]), drop = mid(now) - top, stamp = (r) => minutes($('.k-stop__time', r).textContent);
        // where the clock stands at each row behind the marker: [share of the way down, minutes]
        const marks = [...rows.filter((r) => mid(r) < mid(now)).map((r) => [(mid(r) - top) / drop, stamp(r)]),
          [1, minutes(chip.dataset.count)]];
        const first = marks[0][1], last = marks[marks.length - 1][1];
        const read = (value) => {
          const share = Math.min(1, Math.max(0, (value - first) / (last - first)));
          const i = Math.max(1, marks.findIndex((m) => m[0] >= share)), a = marks[i - 1], b = marks[i];
          return clock(Math.round(a[1] + ((share - a[0]) / (b[0] - a[0])) * (b[1] - a[1])));
        };
        ctx.add($('.day-box', el), SHOW, { delay: at, duration: T.long });
        ctx.add($('.day-head', el), RISE, { delay: at, duration: T.long });
        ctx.add($('.day-of', el), RISE, { delay: at + T.step, duration: T.long });
        ctx.add($('.k-rail__line', rail), SHOW, { delay: at + 2 * T.step, duration: T.long });
        rows.forEach((r, i) => ctx.add(r, RISE, { delay: at + (2 + i) * T.step, duration: T.long }));
        ctx.add($('.day-foot', el), RISE, { delay: at + (2 + rows.length) * T.step, duration: T.long });
        // not before the dot carried in has landed on the Sunrise node
        const born = Math.max(at + 4 * T.step, ctx.clear + T.step), leaves = born + T.short, lands = leaves + T.draw;
        const slide = { delay: leaves, duration: T.draw, easing: E.travel }, lit = { delay: lands - T.short, duration: T.short };
        ctx.add($('.day-now__dot', now), POP, { delay: born, duration: T.long, easing: E.spring });
        ctx.add(chip, SHOW, { delay: born, duration: T.short });
        ctx.add(now, [{ transform: `translateY(${-drop}px)` }, { transform: 'none' }], slide);
        ctx.add($('.day-behind', rail), GROW_Y, slide);
        ctx.count(chip, { from: first, at: leaves, dur: T.draw, curve: E.travel, format: read });
        ctx.add($('.day-now__line', now), GROW_X, { ...lit, duration: T.long, easing: E.travel });
        const seg = $('.k-seg[data-seg="now"]', el), idle = getComputedStyle($('.k-seg:last-child', el)).backgroundColor;
        ctx.add(seg, [{ backgroundColor: idle }, { backgroundColor: getComputedStyle(seg).backgroundColor }], lit);
        return lit.delay + T.long;
      },
    },
  });

  /* ---------- free ---------- */
  // The way out, in the arc box's own units: level off the home dot, then up and away. Headings: 0 is up, 90 is east.
  const BOX = { w: 516, h: 160 }, FROM = [12, 148], BEND = [330, 148], TO = [484, 22];
  const heading = (a, b) => (Math.atan2(b[0] - a[0], a[1] - b[1]) * 180) / Math.PI;
  const TURN = heading(BEND, TO);
  const spot = ([x, y]) => `left:${((x / BOX.w) * 100).toFixed(2)}%;top:${((y / BOX.h) * 100).toFixed(2)}%`;
  const centre = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  /**
   * The flyer's keyframes from the logo's plane (a) to the home dot (b), in viewport px: out along the bar, down the open
   * side of the stage and in to the dot. It leaves upright, as the logo stands, and arrives turned the way the arc goes.
   */
  function approach(a, b, turn, grow) {
    const dx = b[0] - a[0], wide = dx > innerWidth / 4, n = 16, mix = (p, q, t) => p + (q - p) * Math.min(1, Math.max(0, t));
    const c1 = [a[0] + 0.6 * (wide ? dx : innerWidth), a[1]];
    const c2 = wide ? [b[0] - 0.25 * dx, b[1]] : [0.95 * innerWidth, a[1] + 0.75 * (b[1] - a[1])];
    const at = (t, k) => (1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * c1[k] + 3 * (1 - t) * t * t * c2[k] + t ** 3 * b[k];
    const slope = (t, k) => 3 * (1 - t) ** 2 * (c1[k] - a[k]) + 6 * (1 - t) * t * (c2[k] - c1[k]) + 3 * t * t * (b[k] - c2[k]);
    let was = 90;
    const frames = Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n, raw = (Math.atan2(slope(t, 0), -slope(t, 1)) * 180) / Math.PI;
      was += ((((raw - was) % 360) + 540) % 360) - 180; // the nearest turn to the heading before
      const face = mix(mix(0, was, t / 0.25), turn, (t - 0.7) / 0.3);
      return { opacity: 1, transform: `translate(${at(t, 0).toFixed(1)}px, ${at(t, 1).toFixed(1)}px) rotate(${face.toFixed(1)}deg)`
        + ` scale(${mix(1, grow, t).toFixed(3)}) translate(-50%, -50%)` };
    });
    return [{ ...frames[0], opacity: 0, offset: 0 }, { ...frames[0], offset: 0.001 }, ...frames.slice(1)];
  }
  api.figure('free', {
    html: () => `<div class="free"><div class="free-cells" data-in="free-zero" data-o="2">`
      + ['Price', 'Adverts', 'Commission'].map((label) => `<div class="free-cell"><span class="k-label">${label}</span>`
        + `${kit.flap('0', { from: ' ', cls: 'free-flap' })}</div>`).join('')
      + `</div><div class="free-arc" data-in="free-flight" data-o="2"><svg viewBox="0 0 ${BOX.w} ${BOX.h}" aria-hidden="true"`
      + ` focusable="false">${kit.dashedArc(`M${FROM} Q${BEND} ${TO}`)}</svg><i class="free-home" style="${spot(FROM)}"></i>`
      + `<span class="free-plane" style="${spot(TO)};transform:rotate(${TURN.toFixed(1)}deg)">${kit.icon('plane', 28)}</span>`
      + '</div></div>',
    kinds: {
      // The three cells rise, then each turns over from blank to 0, three steps apart.
      zero(el, at, ctx) {
        let done = at;
        $$('.free-cell', el).forEach((cell, i) => {
          ctx.add(cell, RISE, { delay: at + i * T.step, duration: T.long });
          done = kit.flip(ctx, cell, at + T.long / 2 + 3 * i * T.step);
        });
        return done;
      },
      // A plane leaves the logo's plane, reaches the home dot in one stage, then follows the arc as the arc is revealed.
      flight(el, at, ctx) {
        const home = $('.free-home', el), plane = $('.free-plane', el), fly = kit.flyer(), logo = kit.logoPlane();
        const to = centre(home), stage = $('.scene__body', ctx.scene).getBoundingClientRect();
        const k = el.getBoundingClientRect().width / BOX.w, n = 20;
        // the split uncovers the top bar a little before the field has the whole stage: the plane leaves then
        const off = Math.max(at, ctx.clear - 3 * T.step);
        let away = off;
        ctx.add(home, POP, { delay: at, duration: T.long, easing: E.spring });
        if (fly && logo && to[1] < stage.bottom) {
          const frames = approach(centre(logo), to, heading(FROM, BEND), plane.offsetWidth / fly.offsetWidth);
          ctx.raw(fly, frames, { delay: off, duration: T.stage, easing: E.travel });
          away = off + T.stage;
        }
        const frames = kit.along($('.k-arc__dash', el), n).map((p, i) => ({ opacity: 1, transform:
          `translate(${((p.x - TO[0]) * k).toFixed(1)}px, ${((p.y - TO[1]) * k).toFixed(1)}px)`
          + ` rotate(${(i < n ? p.angle + 90 : TURN).toFixed(1)}deg)` }));
        ctx.raw(plane, [{ ...frames[0], opacity: 0, offset: 0 }, { ...frames[0], offset: 0.001 }, ...frames.slice(1)],
          { delay: away, duration: T.draw, easing: E.travel });
        return kit.draw(ctx, el, away);
      },
    },
  });
})();
