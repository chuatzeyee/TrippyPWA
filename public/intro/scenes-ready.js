// Trippy intro, the fields "change", "trains" and "entry" (the end of Plan and the start of Prepare).
// change: a request to the concierge and its answer as a diff on day 4: one stop struck out, one added, and Apply turns
//         solid. "Concierge" is carried in from the views (data-carry="v-concierge"); the day circle, its date and its
//         city go on to the train card ("day4", "d4-date", "d4-city").
// trains: the train card for that day's ride. The rail from today to the day of travel draws, "Sales open" lands on it
//         last, the Opens value rises and 57 counts. The trip pill goes on to the next field (data-carry="trip").
//         The operator is a plain icon tile and its name: no third-party logo is shown in this reel.
// entry:  the papers for a Singapore passport. The stamp goes from pending (dashed) to granted and settles, the third
//         readiness segment fills as the count goes 2 to 3, the tick draws and both stats count.
(() => {
  'use strict';
  const api = window.TrippyIntro, { T, E, kit } = api;
  const $ = (s, r) => r.querySelector(s), $$ = (s, r) => [...r.querySelectorAll(s)];
  const RISE = [{ opacity: 0, transform: `translateY(${T.rise}px)` }, { opacity: 1, transform: 'none' }];
  const SHOW = [{ opacity: 0 }, { opacity: 1 }];
  const POP = [{ opacity: 0, transform: 'scale(0.4)' }, { opacity: 1, transform: 'none' }];
  /** A colour of the field contract as it stands on `el`, for a keyframe. */
  const ink = (el, name) => getComputedStyle(el).getPropertyValue(name).trim();
  /** When a stat in the text column starts to rise: it counts from then, so it is never seen resting on 0. */
  const risen = (stat, ctx) => ctx.base + +(stat.closest('[data-o]')?.dataset.o ?? 0) * T.step;
  const DAY4 = 'Thu 15 Apr';
  const day4 = () => kit.circle(4, { on: true, carry: 'day4' });
  // A plate that holds one end of a carry is drawn as a back and a front. The back comes and goes as one piece with the
  // front's order, while the carried thing stays out of it (a unit with a carried part is moved part by part, and its
  // own border and fill would be left standing).
  const back = (key, o = 7) => `<div class="k-plate ${key}-back" data-in="rise" data-o="${o}"></div>`;

  /* ---------- change ---------- */
  const STOPS = [
    { time: '08:30', title: 'Kagayaki, Tokyo to Kanazawa', icon: 'train' },
    { time: '13:00', title: 'Omicho Market', cost: '¥2,000' },
    { time: '16:00', title: 'Nagamachi samurai district', state: 'removed' },
    { time: '16:00', title: 'Tea in Higashi Chaya', cost: '¥1,500', state: 'added' },
  ];
  api.figure('change', {
    html: () => '<div class="change">'
      + `<div class="change-head" data-in="rise" data-o="3"><span class="change-bell">${kit.icon('concierge', 20)}</span>`
      + '<span class="change-name" data-carry="v-concierge" data-fit="font">Concierge</span></div>'
      + '<p class="change-ask" data-in="rise" data-o="5">Make day 4 slower</p>'
      + `<div class="change-card">${back('change')}<div class="k-plate change-plate" data-in="change-diff" data-o="7">`
      + `<div class="change-day">${day4()}<span class="k-mono change-date" data-carry="d4-date" data-fit="font">${DAY4}</span>`
      + '<span class="k-place" data-carry="d4-city" data-fit="font">Kanazawa</span></div>'
      + `<div class="k-rail change-stops">${kit.rail()}${STOPS.map((s) => kit.stop(s)).join('')}</div>`
      + '<div class="change-acts"><span class="k-btn k-btn--go change-apply">Apply 2 changes</span>'
      + '<span class="k-btn k-btn--quiet">Dismiss</span></div></div></div></div>',
    // The rule that strikes the removed stop lies over its words (the kit's stop has no such part).
    ready(scene) {
      const words = $('.k-stop.is-removed .k-stop__title > span', scene), rule = document.createElement('i');
      rule.className = 'change-strike';
      words?.append(rule);
    },
    kinds: {
      // The day as it was, then the answer: a rule strikes one stop and it dims, the new stop lands, Apply turns solid.
      diff(el, at, ctx) {
        const gone = $('.k-stop.is-removed', el), come = $('.k-stop.is-added', el);
        const fg = ink(el, '--fg'), fg2 = ink(el, '--fg-2'), was = $$('.k-stop', el).filter((row) => row !== come);
        // how far the line between the stops runs on beneath the removed one (measured before anything is moved)
        const line = $('.k-rail__line', el), dot = $('.k-dot', gone).getBoundingClientRect();
        const held = `${Math.max(0, line.getBoundingClientRect().bottom - dot.top - dot.height / 2).toFixed(1)}px`;
        ctx.add(el, RISE, { delay: at, duration: T.long });
        was.forEach((row, i) => ctx.add(row, RISE, { delay: at + (i + 1) * T.step, duration: T.long }));
        const struck = at + (was.length + 1) * T.step + T.long;
        ctx.add($('.change-strike', gone), [{ transform: 'scaleX(0)' }, { transform: 'none' }],
          { delay: struck, duration: T.long, easing: E.travel });
        const dim = { delay: struck + T.short, duration: T.short, easing: 'linear' };
        for (const part of $$('.k-stop__time, .k-stop__title', gone)) ctx.add(part, [{ color: fg }, { color: fg2 }], dim);
        ctx.add($('.k-dot', gone), [{ backgroundColor: ink(el, '--mark') }, { backgroundColor: fg2 }], dim);
        ctx.add($('.k-stop__state', gone), SHOW, dim);
        const landed = struck + T.long;
        ctx.add(come, RISE, { delay: landed, duration: T.long });
        // the line grows to the last stop that is there: the removed one at first, then the one added
        const from = at + T.step, all = landed + T.long - from, cut = (below) => `inset(0 -4px ${below} -4px)`;
        ctx.add(line, [
          { clipPath: cut('100%'), offset: 0, easing: E.travel },
          { clipPath: cut(held), offset: (struck - from) / all, easing: 'linear' },
          { clipPath: cut(held), offset: (landed - from) / all, easing: E.arrive },
          { clipPath: cut('0px'), offset: 1 },
        ], { delay: from, duration: all, easing: 'linear' });
        ctx.add($('.k-dot', come), POP, { delay: landed + T.step, duration: T.long, easing: E.spring });
        ctx.add($('.k-stop__state', come), SHOW, { delay: landed + 2 * T.step, duration: T.long });
        const turn = landed + 2 * T.step + T.long - T.micro;
        ctx.add($('.change-apply', el), [
          { backgroundColor: 'transparent', color: fg, borderColor: ink(el, '--line-2') },
          { backgroundColor: ink(el, '--go'), color: ink(el, '--go-ink'), borderColor: 'transparent' },
        ], { delay: turn, duration: T.micro, easing: 'linear' });
        return turn + T.micro;
      },
    },
  });

  /* ---------- trains ---------- */
  const RULES = [
    ['Seats', 'Reservation required'],
    { label: 'Opens', html: '<span class="trains-opens">Mon 15 Mar, 10:00 Japan time</span>' },
    ['Book by', 'Online until 6 minutes before departure'],
    ['Pricing', 'Fixed'],
    ['Book at', 'JR-EAST Train Reservation'],
  ];
  // The three days on the rail: where it stands, its words, and its words in the compact form.
  const DAYS = [['now', 'Today', 'Today'], ['open', 'Sales open, Mon 15 Mar', '15 Mar'], ['go', `Travel, ${DAY4}`, '15 Apr']];
  const node = ([kind, words, few]) => `<span class="trains-node trains-node--${kind}">`
    + `<i class="k-node${kind === 'open' ? '' : ' is-hollow'}"></i><span class="k-small">`
    + `<span class="trains-words">${words}</span><span class="trains-few">${few}</span></span></span>`;
  api.figure('trains', {
    html: () => '<div class="trains">'
      + `<div class="trains-trip" data-in="rise" data-o="5">${kit.pill(kit.TRIP, { carry: 'trip' })}</div>`
      + `<div class="trains-box">${back('trains')}<div class="k-plate trains-card" data-in="trains-rail" data-o="7">`
      + `<div class="trains-head">${kit.tile('train', 'JR East')}<span class="trains-ride">Kagayaki</span>`
      + '<span class="trains-state">Opens in 9 days</span></div>'
      + `<div class="trains-route"><i class="trains-route__back"></i>${day4()}`
      + `<span class="k-mono trains-date" data-carry="d4-date" data-fit="font">${DAY4}</span>`
      + '<span class="k-small trains-time">About 2h 30m</span><span class="trains-way"><span class="k-place">Tokyo</span>'
      + `${kit.icon('chevron-right', 16)}<span class="k-place" data-carry="d4-city" data-fit="font">Kanazawa</span></span></div>`
      + kit.facts(RULES, { cls: 'trains-facts' })
      + '<div class="trains-rail"><svg class="trains-line" aria-hidden="true" focusable="false">'
      + `<line x1="0" y1="1" x2="100%" y2="1"/></svg>${DAYS.map(node).join('')}</div>`
      + '<p class="k-small trains-foot">Booking rules checked December 2026</p></div></div></div>',
    kinds: {
      // The rail is drawn from today to the day of travel; the day sales open lands on it last, and the card answers.
      rail(el, at, ctx) {
        const [now, open, go] = ['now', 'open', 'go'].map((kind) => $(`.trains-node--${kind}`, el));
        ctx.add(el, RISE, { delay: at, duration: T.long });
        const from = at + 4 * T.step, drawn = from + T.stage;
        ctx.add($('.trains-line', el), [{ clipPath: 'inset(-2px 100% -2px 0)' }, { clipPath: 'inset(-2px 0 -2px 0)' }],
          { delay: from, duration: T.stage, easing: E.travel });
        const land = (which, when) => {
          ctx.add($('.k-node', which), POP, { delay: when, duration: T.long, easing: E.spring });
          ctx.add($('.k-small', which), SHOW, { delay: when, duration: T.long });
        };
        land(now, from);
        land(go, drawn - 3 * T.step);
        const opened = drawn;
        land(open, opened);
        ctx.add($('.trains-opens', el), RISE, { delay: opened + T.step, duration: T.long });
        ctx.add($('.trains-state', el), SHOW, { delay: opened + 3 * T.step, duration: T.long });
        const end = opened + 3 * T.step + T.long, stat = $('[data-count]', ctx.scene);
        if (stat) { const t = risen(stat, ctx); ctx.count(stat, { at: t, dur: end - t }); }
        return end;
      },
    },
  });

  /* ---------- entry ---------- */
  const ARRIVAL = 'Visit Japan Web<span class="entry-how"><span class="k-small">Free</span>'
    + '<span class="k-mono entry-host">www.vjw.digital.go.jp</span></span>';
  const PAPERS = [['Passport', 'Singapore'], ['Visa', 'Visa-free, up to 90 days'], { label: 'Arrival card', html: ARRIVAL }];
  const TICK = '<svg class="entry-tick" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">'
    + '<path d="m5 12.5 4.5 4.5L19 7.5" pathLength="1"/></svg>';
  api.figure('entry', {
    html: () => '<div class="entry">'
      + `<div class="entry-trip" data-in="rise" data-o="5">${kit.pill(kit.TRIP, { carry: 'trip' })}</div>`
      + '<div class="k-plate entry-plate" data-in="entry-stamp" data-o="7"><div class="entry-main">'
      + '<div class="k-stamp entry-mark"><i class="entry-mark__dash"></i><i class="entry-mark__in"></i>'
      + '<span class="k-stamp__code">JPN</span><span class="k-stamp__name">Japan</span>'
      + `<span class="k-stamp__note">Visa-free</span></div>${kit.facts(PAPERS, { cls: 'entry-papers' })}</div>`
      + `<div class="entry-ready">${kit.segs(4, 3)}`
      + '<span class="k-value entry-count"><b data-count="3">3</b> of 4 ready</span></div>'
      + '<div class="entry-row"><span class="k-label">Entry</span><span class="k-value">No visa needed</span>'
      + `${TICK}</div></div></div>`,
    kinds: {
      // Pending, then granted: the stamp settles, readiness goes from 2 to 3, and the tick is drawn.
      stamp(el, at, ctx) {
        const mark = $('.entry-mark', el), ok = ink(el, '--ok');
        ctx.add(el, RISE, { delay: at, duration: T.long });
        const pressed = at + T.long;
        ctx.add(mark, [{ transform: 'rotate(6deg)', borderColor: 'transparent' }, { transform: 'rotate(-2deg)', borderColor: ok }],
          { delay: pressed, duration: T.long, easing: E.spring });
        ctx.add($('.entry-mark__dash', mark), [{ opacity: 1 }, { opacity: 0 }], { delay: pressed, duration: T.short });
        ctx.add($('.entry-mark__in', mark), [{ opacity: 0 }, { opacity: 0.6 }], { delay: pressed, duration: T.short });
        for (const word of $$('[class^="k-stamp__"]', mark)) {
          ctx.add(word, [{ opacity: 0.4 }, { opacity: 1 }], { delay: pressed, duration: T.short });
        }
        const ready = pressed + T.short;
        ctx.add($$('.k-seg', el)[2], [{ backgroundColor: ink(el, '--seg-0') }, { backgroundColor: ink(el, '--seg') }],
          { delay: ready, duration: T.short });
        ctx.count($('.entry-count [data-count]', el), { from: 2, at: ready, dur: T.short, format: 'int' });
        const ticked = ready + T.short;
        ctx.add($('.entry-tick path', el), [{ strokeDashoffset: 1, opacity: 0 }, { strokeDashoffset: 0.9, opacity: 1, offset: 0.1 },
          { strokeDashoffset: 0, opacity: 1 }], { delay: ticked, duration: T.long, easing: E.travel });
        const end = ticked + T.long;
        for (const stat of $$('.lay__text [data-count]', ctx.scene)) {
          const t = risen(stat, ctx);
          ctx.count(stat, { at: t, dur: end - t });
        }
        return end;
      },
    },
  });
})();
