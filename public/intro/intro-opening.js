// Trippy intro, the opening: just under three seconds on the night field before the first scene.
//   1. The plane and six blank flap cells rise; the cells flip to TRIPPY, left to right.
//   2. The promise rises word by word; eleven empty segments tick in beneath it. The promise then stands whole for
//      about a second and a half (HOLD): it is the one sentence that says what Trippy does.
//   3. show(first): the first field rises, the wordmark flies to the logo in the top bar, every segment flies to its own
//      place in the strip, and the line leaves.
// The splash is a scene like any other: its entrance is made of kinds, so seek() and the shoot tool treat it the same.
// It is skipped with reduced motion, with ?scene= and with ?opening=0 (intro-chrome.js decides and calls open()).
(() => {
  'use strict';
  const api = window.TrippyIntro, { T, E, kit } = api;
  const { $, $$, on, after, enter, settle, show, order, splash, live } = api._;
  const mark = $('.splash__mark', splash), segs = $('.splash__segs', splash);
  const HOLD = 24; // steps the splash stands after its entrance has ended
  let timer = null, opening = false;

  // The wordmark: the plane and the blank cells rise as one piece, then the cells turn over.
  api.kind('splash-mark', (el, at, ctx) => {
    const up = [{ opacity: 0, transform: `translateY(${2 * T.rise}px)` }, { opacity: 1, transform: 'none' }];
    ctx.raw(el, up, { duration: T.long, delay: at });
    return kit.flip(ctx, el, at + T.long / 2);
  });

  /** Where segment i of the strip is drawn, in the viewport (the button's box is its hit area; the bar is 6 px in it). */
  const barOf = (i) => {
    const r = $(`.tick[data-i="${i}"]`, live).getBoundingClientRect();
    return { left: r.left, top: r.top + 1, width: r.width, height: 6 };
  };

  // Out of the splash: the wordmark shrinks to the logo, on both sides of the rising edge, and the segments go to the strip.
  on.fromSplash = ({ anims, sources }) => {
    const logo = $('.k-logo', live), a = mark.getBoundingClientRect(), b = logo.getBoundingClientRect();
    const size = (el) => parseFloat(getComputedStyle(el).fontSize), s = size(logo) / size(mark);
    const x = b.left - a.left, y = b.top + b.height / 2 - (a.top + a.height / 2);
    const fly = { duration: T.back, easing: E.travel, fill: 'both' };
    anims.push(mark.animate({ transform: ['none', `translate(${x}px, ${y}px) scale(${s})`] }, fly));
    anims.push(logo.animate({ transform: [`translate(${-x}px, ${-y}px) scale(${1 / s})`, 'none'] }, fly));
    const each = T.step / 8, last = segs.children.length - 1;
    [...segs.children].forEach((seg, i) => {
      const from = seg.getBoundingClientRect(), to = barOf(i);
      const dx = to.left - from.left, dy = to.top - from.top;
      const end = `translate(${dx}px, ${dy}px) scale(${to.width / from.width}, ${to.height / from.height})`;
      anims.push(seg.animate({ transform: ['none', end] }, { ...fly, duration: T.back - last * each, delay: i * each }));
    });
    sources.add(mark).add(segs);
  };

  /** Shows the splash at rest, with no chrome (the shoot tool's ?scene=splash). */
  function rest() {
    on.cancelOpening();
    settle(splash);
    splash.classList.add('is-current');
    live.classList.add('is-off');
  }
  /** Plays the opening, then goes to the first field. */
  function open() {
    rest();
    opening = true;
    const end = enter(splash, 0);
    timer = after(end + HOLD * T.step, () => { timer = null; opening = false; show(order[0], 1); });
  }
  on.cancelOpening = () => {
    if (timer) { timer.onfinish = null; timer.cancel(); timer = null; }
    opening = false;
  };
  on.opening = () => opening;
  api._.open = open;
  api._.rest = rest;
})();
