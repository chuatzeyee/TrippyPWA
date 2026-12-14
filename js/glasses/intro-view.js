// The markup of the glasses guide: a backdrop and the dialog, two siblings for <body>. Words and
// pictures come from intro-model.js; the looks and every movement are in css/components/glasses-intro.css.
// No page is touched here, so the markup is tested as a string.
import { esc, attr } from '../views/shared/html.js';
import { controlsFor, announceText } from './intro-model.js';

const CLOSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>';
const PLANE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>';
const GLASSES = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="9" width="7.5" height="6" rx="2.2"/><rect x="14" y="9" width="7.5" height="6" rx="2.2"/><path d="M10 11.5c.6-.9 3.4-.9 4 0M2.5 11 1.5 7.5M21.5 11l1-3.5"/></svg>';
const LINK = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/></svg>';

/** The address of a picture. {theme} in a file name is the dark or the light version. */
export function imageUrl(file, { base = '/', theme = 'dark' } = {}) {
  return `${base}img/g2/${String(file).replace('{theme}', theme === 'light' ? '-light' : '-dark')}`;
}

/** Only the pictures of the first slide carry src: the rest are fetched when their slide is near (loadImages in intro-dialog.js).
 * The span around it keeps the shape of the picture before the file is there. */
function img(image, cls, ctx) {
  const url = imageUrl(image.file, ctx);
  return `<span class="gi-pic" style="aspect-ratio:${image.width}/${image.height}"><img class="${cls}"${attr(ctx.eager ? 'src' : 'data-gi-src', url)}${attr('alt', image.alt)} width="${image.width}" height="${image.height}" decoding="async" draggable="false"></span>`;
}

/** A glasses screen: lit green on a black lens, drawn in behind a scan line. */
function lens(image, ctx, { cls = '', scan = 'down', extra = '' } = {}) {
  return `<div class="gi-lens ${cls}">${img(image, `gi-hud gi-hud--${scan}`, ctx)}<span class="gi-scan gi-scan--${scan}" aria-hidden="true"></span>${extra}</div>`;
}

/** The way to a step, as pills. For the eye: the alt text of the picture and the line carry it for a screen reader. */
function crumbs(slide) {
  const pills = (slide.path ?? []).map((name, n) => `<span class="gi-crumb" style="--i:${n + 1}">${esc(name)}</span>`).join('');
  return pills ? `<div class="gi-crumbs" aria-hidden="true">${pills}</div>` : '';
}

const STAGES = {
  hook: (slide, ctx) => `<div class="gi-scene gi-scene--hook"><div class="gi-float">${lens(slide.images[0], ctx, { extra: '<span class="gi-glint" aria-hidden="true"></span>' })}</div></div>`,
  see: (slide, ctx) => `<div class="gi-scene gi-scene--see">
        ${lens(slide.images[0], ctx, { cls: 'gi-lens--back', scan: 'right' })}
        ${lens(slide.images[1], ctx, { cls: 'gi-lens--front', scan: 'right' })}
      </div>`,
  install: (slide, ctx) => `<div class="gi-scene gi-scene--install">
        ${lens(slide.images[0], ctx, { cls: 'gi-lens--top', scan: 'right' })}
        <div class="gi-app" aria-hidden="true">
          <span class="gi-app-icon">${PLANE}</span>
          <span class="gi-app-text"><span class="gi-app-name">Trippy</span><span class="gi-app-line">The day of your trip</span></span>
          <span class="gi-app-badge">${esc(slide.badge)}</span>
        </div>
      </div>`,
  copy: (slide, ctx) => `<div class="gi-scene gi-scene--copy">
        ${crumbs(slide)}
        <div class="gi-shot">${img(slide.images[0], 'gi-shot-img', ctx)}<span class="gi-tap gi-tap--copy" aria-hidden="true"></span><span class="gi-chip" aria-hidden="true">Copied</span></div>
      </div>`,
  link: (slide, ctx) => `<div class="gi-scene gi-scene--link">
        ${crumbs(slide)}
        <div class="gi-phone">${img(slide.images[0], 'gi-phone-img', ctx)}<span class="gi-pill" aria-hidden="true">${LINK}<span>My calendar link</span></span><span class="gi-tap gi-tap--link" aria-hidden="true"></span></div>
        ${lens(slide.images[1], ctx, { cls: 'gi-lens--lit', scan: 'down' })}
      </div>`,
  card: (slide, ctx) => `<div class="gi-scene gi-scene--card">
        ${crumbs(slide)}
        <div class="gi-turn">${lens(slide.images[0], ctx, { cls: 'gi-lens--card', scan: 'down' })}</div>
      </div>`,
};

function slideHtml(slide, index, ctx) {
  const first = index === 0;
  const stage = STAGES[slide.id]?.(slide, { ...ctx, eager: first }) ?? '';
  const action = slide.action
    ? `<a class="btn btn--secondary gi-btn gi-action gi-in" style="--i:3" href="${esc(slide.action.href)}" target="_blank" rel="noopener noreferrer">${esc(slide.action.label)}</a>`
    : '';
  return `<div class="gi-slide" data-gi-slide="${index}" data-slide-id="${esc(slide.id)}" data-state="${first ? 'current' : 'idle'}" role="group" aria-roledescription="slide" aria-labelledby="${ctx.key}-title-${index}"${attr('inert', !first)}>
      <div class="gi-stage">${stage}</div>
      <div class="gi-text">
        <p class="gi-kicker gi-in" style="--i:0">${esc(slide.kicker)}</p>
        <h2 class="gi-title gi-in" style="--i:1" id="${ctx.key}-title-${index}" tabindex="-1">${esc(slide.title)}</h2>
        <p class="gi-line gi-in" style="--i:2">${esc(slide.line)}</p>
        ${action}
      </div>
    </div>`;
}

/**
 * The whole guide, open at its first slide.
 * @param {ReturnType<typeof import('./intro-model.js').slidesFor>} slides
 * @param {{ base?: string, theme?: 'dark'|'light', id?: string }} [opts] base: where the app is served from
 *   (import.meta.env.BASE_URL); id makes the element ids unique
 * @returns {string}
 */
export function introHtml(slides, { base = '/', theme = 'dark', id = 'gi' } = {}) {
  const key = String(id).replace(/[^\w-]+/g, '-');
  const ctx = { base, theme, key };
  const controls = controlsFor(0, slides.length);
  const dots = slides.map((slide, index) => `<button type="button" class="gi-dot" data-gi-dot="${index}"${attr('aria-current', index === 0 ? 'step' : null)} aria-label="${esc(announceText(index, slides))}"></button>`).join('');
  return `<div class="gi-backdrop" data-gi-backdrop></div>
    <div class="gi-wrap">
      <section class="gi" role="dialog" aria-modal="true" aria-labelledby="${key}-name" data-gi-dialog data-dir="next">
        <header class="gi-head">
          <p class="gi-name" id="${key}-name"><span class="gi-name-icon">${GLASSES}</span>Trippy for Even G2 glasses</p>
          <button type="button" class="gi-close" data-gi-close aria-label="Close">${CLOSE}</button>
        </header>
        <div class="gi-track" data-gi-track>${slides.map((slide, index) => slideHtml(slide, index, ctx)).join('')}</div>
        <footer class="gi-foot">
          <button type="button" class="btn btn--ghost gi-btn gi-secondary" data-gi-secondary data-gi-act="${controls.secondary.act}">${esc(controls.secondary.label)}</button>
          <div class="gi-dots" role="group" aria-label="Slides">${dots}</div>
          <button type="button" class="btn btn--primary gi-btn gi-primary" data-gi-next data-gi-act="${controls.primary.act}">${esc(controls.primary.label)}</button>
        </footer>
        <p class="gi-live" aria-live="polite" data-gi-live></p>
      </section>
    </div>`;
}
