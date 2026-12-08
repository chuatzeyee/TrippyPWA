// Trippy intro, chapter Plan: the fields "ask", "draft" and "views".
// ask:   the seven screens as seven ruled rows. One circle after another inverts and its answer rises. The route's
//        words are carried in (data-carry="route"); the dates go on to the next field's pill (data-carry="dates").
// draft: the plan is written about four days at a time. Three pulses: the day circles and their segments land in
//        groups, 1 to 4, 5 to 8, 9 to 10, and day 1 opens with the first. The three view names go on (data-carry="v-*").
// views: the same plan in three frames; the names arrive as carries. In the compact form (one frame) the three shots
//        cross-fade once, Atlas, Departures, Concierge and back to Atlas, and the names and lines keep step.
// A box whose words are carried away draws its border in a child (ask-box, ask-rule, draft-chip__box), so that the
// border leaves with the rest of the scene and only the words travel.
(() => {
  'use strict';
  const api = window.TrippyIntro, { T, E, kit } = api;
  const $ = (s, r) => r.querySelector(s), $$ = (s, r) => [...r.querySelectorAll(s)];
  const RISE = [{ opacity: 0, transform: `translateY(${T.rise}px)` }, { opacity: 1, transform: 'none' }];
  const SHOW = [{ opacity: 0 }, { opacity: 1 }];
  const POP = [{ opacity: 0, transform: 'scale(0.4)' }, { opacity: 1, transform: 'none' }];
  const tok = (el, name) => getComputedStyle(el).getPropertyValue(name).trim();
  const ms = (el, name) => parseFloat(tok(el, name)) || 0;

  /* ---------- ask ---------- */
  const value = (text) => `<span class="k-value ask-v">${text}</span>`;
  const ASK = [
    { label: 'Where to', html: `<span class="k-value ask-v" data-carry="route" data-fit="font">${kit.TRIP[0]}</span>` },
    { label: 'When', html: `<span class="k-value ask-v"><span class="ask-date" data-carry="dates" data-fit="font">${kit.TRIP[1]}</span>`
      + '<span class="ask-with">2 adults</span></span>' },
    { label: 'Comfort', html: value('Comfortable') },
    { label: 'Where to stay', html: value('Hotel') },
    { label: 'Getting there', html: value('Economy') },
    { label: 'Travel style', html: value('Easy pace, temples and markets') },
    { label: 'Summary', html: value('Checked, 1 note') },
  ];
  api.figure('ask', {
    html: () => `<div class="ask-plate" data-in="ask-fill" data-o="2"><i class="ask-box"></i>${ASK.map((row, i) => (
      `<div class="ask-row">${i ? '<i class="ask-rule"></i>' : ''}${kit.circle(i + 1, { on: true })}`
      + `<span class="k-label ask-label">${row.label}</span>${row.html}</div>`)).join('')}</div>`,
    kinds: {
      // The plate comes with its seven questions; then, every three steps, one circle inverts and its answer rises.
      fill(el, at, ctx) {
        const rows = $$('.ask-row', el), each = 3 * T.step, first = at + 2 * T.step;
        const open = { backgroundColor: 'transparent', color: tok(el, '--fg'), borderColor: tok(el, '--line-2') };
        ctx.add(el, RISE, { delay: at, duration: T.long });
        rows.forEach((row, i) => {
          const circle = $('.k-circle', row), cs = getComputedStyle(circle), t = first + i * each;
          const answered = { backgroundColor: cs.backgroundColor, color: cs.color, borderColor: cs.borderTopColor };
          ctx.add(circle, [open, answered], { delay: t, duration: T.short });
          ctx.add($('.ask-v', row), RISE, { delay: t, duration: T.long });
        });
        return first + (rows.length - 1) * each + T.long;
      },
    },
  });

  /* ---------- draft ---------- */
  const DAYS = 10, GROUP = 4; // written about four days at a time
  const CHIPS = [['v-atlas', 'Atlas'], ['v-departures', 'Departures'], ['v-concierge', 'Concierge']];
  const STOPS = [
    { time: '15:05', title: 'Land at Haneda Airport' },
    { time: '17:30', title: 'Senso-ji Temple at dusk', cost: 'Free' },
    { time: '19:00', title: 'Tempura dinner, Asakusa', cost: '\u00A52,500' },
  ];
  // The chosen chip's pill lies over its name and shows the name itself in the inverted ink (data-name): when the name is
  // carried away, it leaves from under the fading pill in the field's own ink and can be seen all the way.
  const chip = ([id, name], i) => `<span class="k-chip draft-chip${i ? '' : ' is-on'}">`
    + `<span class="draft-chip__name" data-carry="${id}" data-fit="font">${name}</span>`
    + `<i class="draft-chip__box" data-name="${name}"></i></span>`;
  api.figure('draft', {
    html: () => '<div class="draft">'
      + `<div class="draft-trip" data-in="draft-trip" data-o="1">`
      + `${kit.pill([kit.TRIP[0], { text: kit.TRIP[1], carry: 'dates' }, kit.TRIP[2]])}</div>`
      + `<div class="draft-view" data-in="rise" data-o="2"><span class="k-label">View</span>${CHIPS.map(chip).join('')}</div>`
      + '<div class="draft-plan" data-in="draft-write" data-o="4">'
      + `<div class="draft-days">${Array.from({ length: DAYS }, (_, i) => kit.circle(i + 1, { on: i === 0 })).join('')}</div>`
      + kit.segs(DAYS, DAYS, 1)
      + '<div class="k-plate draft-day"><div class="draft-head"><span class="k-label">Day 1</span>'
      + '<span class="k-mono draft-date">Mon 12 Apr</span><span class="k-place">Tokyo</span></div>'
      + `<div class="k-rail">${kit.rail()}${STOPS.map(kit.stop).join('')}</div></div></div></div>`,
    kinds: {
      // The pill's parts rise, and its outline comes up in colour alone, so that the dates can fly into it meanwhile.
      trip(el, at, ctx) {
        const pill = $('.k-pill', el), cs = getComputedStyle(pill), clear = 'transparent';
        const outline = { borderColor: cs.borderTopColor, backgroundColor: cs.backgroundColor };
        ctx.raw(pill, [{ borderColor: clear, backgroundColor: clear }, outline], { delay: at, duration: T.long });
        ctx.add(pill, RISE, { delay: at, duration: T.long });
        return at + T.long;
      },
      // Three pulses, eight steps apart. The days not yet written wait as ghosts; each pulse lands its circles and fills
      // their segments. Day 1 opens with the first pulse: its stops come two steps apart and the rail draws down.
      write(el, at, ctx) {
        const circles = $$('.draft-days .k-circle', el), segs = $$('.k-seg', el), pulse = 8 * T.step, each = T.step / 2;
        const ghost = +tok(el, '--draft-ghost') || 0.3, empty = tok(el, '--seg-0');
        let end = at;
        circles.forEach((circle, i) => {
          const group = Math.floor(i / GROUP), lands = at + group * pulse + (i % GROUP) * each, seg = segs[i];
          if (group === 0) {
            ctx.add(circle, POP, { delay: lands, duration: T.long, easing: E.spring });
          } else {
            const from = at + i * (each / 2), all = lands + T.long - from, hit = (lands - from) / all;
            ctx.add(circle, [
              { opacity: 0, transform: 'none', offset: 0, easing: E.arrive },
              { opacity: ghost, transform: 'none', offset: T.short / all, easing: 'linear' },
              { opacity: ghost, transform: 'none', offset: hit },
              { opacity: ghost, transform: 'scale(0.8)', offset: hit, easing: E.spring },
              { opacity: 1, transform: 'none', offset: 1 },
            ], { delay: from, duration: all, easing: 'linear' });
          }
          if (seg) {
            const full = getComputedStyle(seg).backgroundColor;
            ctx.add(seg, [{ backgroundColor: empty }, { backgroundColor: full }], { delay: lands, duration: T.short });
          }
          end = Math.max(end, lands + T.long);
        });
        ctx.add($('.k-segs', el), SHOW, { delay: at, duration: T.short });
        ctx.add($('.draft-day', el), RISE, { delay: at, duration: T.long });
        const stops = $$('.k-stop', el), drawn = [{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }];
        stops.forEach((stop, i) => ctx.add(stop, RISE, { delay: at + (i + 1) * 2 * T.step, duration: T.long }));
        ctx.add($('.k-rail__line', el), drawn, { delay: at + 2 * T.step, duration: T.line, easing: E.travel });
        return Math.max(end, at + stops.length * 2 * T.step + T.long, at + 2 * T.step + T.line);
      },
    },
  });

  /* ---------- views ---------- */
  const VIEWS = [
    ['atlas', 'Atlas', 'A map and a logbook'],
    ['departures', 'Departures', 'The numbers first'],
    ['concierge', 'Concierge', 'A morning briefing'],
  ];
  const frame = ([id]) => `<div class="views-frame"><img src="../img/views/${id}-dark.webp" width="720" height="900" alt=""></div>`;
  const NOTE = '<span class="k-small views-note">Sample account</span>';
  const cap = ([id, name, line]) => `<p class="views-cap"><b class="views-name" data-carry="v-${id}" data-fit="font">${name}</b>`
    + `<span class="k-small views-line">${line}</span></p>`;
  /** One animation for a thing that is `on` only while its own view shows: keyframes from [time, value] pairs. */
  const track = (ctx, el, prop, points, from, to) => {
    const all = to - from;
    const frames = points.map(([t, v]) => ({ [prop]: v, offset: Math.min(1, Math.max(0, (t - from) / all)) }));
    ctx.raw(el, frames, { delay: from, duration: all, easing: 'linear' });
  };
  api.figure('views', {
    html: () => `<div class="views" data-in="views-cycle" data-o="2"><div class="views-frames">${VIEWS.map(frame).join('')}</div>`
      + `<div class="views-caps">${VIEWS.map(cap).join('')}${NOTE}</div></div>`,
    kinds: {
      // Wide: the three frames rise a step apart and ahead of the title, so that the split opens onto them (it uncovers
      // their part of the stage first); each name follows unless it is carried in, then the lines.
      // Compact (--views-cycle: 1 in the css): one frame, and the three shots cross-fade once and come back to Atlas.
      cycle(el, at, ctx) {
        const frames = $$('.views-frame', el), names = $$('.views-name', el), lines = $$('.views-line', el);
        const note = $('.views-note', el);
        if (tok(el, '--views-cycle') !== '1') {
          frames.forEach((f, i) => {
            const t = at + i * 2 * T.step;
            ctx.add(f, RISE, { delay: Math.max(0, at - 7 * T.step) + i * T.step, duration: T.long });
            ctx.add(names[i], RISE, { delay: t + T.step, duration: T.long });
            ctx.add(lines[i], SHOW, { delay: t + 4 * T.step, duration: T.long });
          });
          const last = at + (frames.length - 1) * 2 * T.step + 4 * T.step;
          ctx.add(note, SHOW, { delay: last + T.step, duration: T.long });
          return last + T.step + T.long;
        }
        const hold = ms(el, '--views-hold'), fade = T.short, turn = hold + fade, shown = at + T.long;
        const n = frames.length, done = shown + n * turn, fg = tok(el, '--fg'), quiet = tok(el, '--fg-2');
        // when view i comes on, and when it goes (the first is on from the start and comes back at the end)
        const comes = (i) => shown + i * turn - fade, goes = (i) => shown + (i + 1) * turn - fade;
        ctx.add($('.views-frames', el), RISE, { delay: Math.max(0, at - 7 * T.step), duration: T.long });
        names.forEach((name) => ctx.add(name, RISE, { delay: at + T.step, duration: T.long }));
        ctx.add(note, SHOW, { delay: at + 4 * T.step, duration: T.long });
        frames.forEach((f, i) => {
          // a later frame lies over the earlier ones: it fades in over them, and goes once the next has covered it
          if (i === 0) return;
          const last = i === n - 1, out = last ? goes(i) + fade : comes(i + 1) + fade;
          track(ctx, f, 'opacity', [[comes(i), 0], [comes(i) + fade, 1], [last ? goes(i) : out, 1], [out, last ? 0 : 1]], comes(i), out);
        });
        names.forEach((name, i) => {
          const pts = i === 0
            ? [[goes(0), fg], [goes(0) + fade, quiet], [done - fade, quiet], [done, fg]]
            : [[comes(i), quiet], [comes(i) + fade, fg], [goes(i), fg], [goes(i) + fade, quiet]];
          track(ctx, name, 'color', pts, pts[0][0], pts[3][0]);
        });
        lines.forEach((line, i) => {
          const pts = i === 0
            ? [[at + 4 * T.step, 0], [at + 4 * T.step + fade, 1], [goes(0), 1], [goes(0) + fade, 0], [done - fade, 0], [done, 1]]
            : [[comes(i), 0], [comes(i) + fade, 1], [goes(i), 1], [goes(i) + fade, 0]];
          track(ctx, line, 'opacity', pts, pts[0][0], pts[pts.length - 1][0]);
        });
        // The entrance is over when the first shot stands; the cross-fade runs on into the dwell, which is held just long
        // enough for Atlas to rest again before the reel moves on.
        const dwell = +ctx.scene.dataset.dwell || T.dwell;
        return Math.max(shown + 2 * T.step, done + T.line - dwell);
      },
    },
  });
})();
