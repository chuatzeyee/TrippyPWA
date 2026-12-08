// The one dialog of SIM and data: the traveller's mobile carrier and plan at home, asked at the moment
// the first check needs it and again from the section's "Change" or "Add plan". It is the booking
// sheet's dialog in small (modal.css and booking-sheet.css, both loaded by index.html, and
// bindModalA11y), mounted on <body>, with no style of its own. It only asks: saving the plan and
// running the check are the caller's (js/components/trip-connectivity-actions.js).
import { esc, attr } from '../views/shared/html.js';
import { bindModalA11y } from '../lib/modal-a11y.js';
import { LIMITS } from '../../supabase/functions/_shared/connectivity.mjs';
import { cleanPlanText } from '../data/connectivity-repository.js';

let serial = 0;
const CLOSE_MS = 250;

function fieldHtml(key, name, label, value, inputAttrs) {
  const id = `${key}-${name}`;
  return `<div class="bk-field">
        <label class="bk-field-in" for="${id}"><span class="bk-label">${esc(label)}</span><input class="bk-input" type="text" id="${id}" name="${name}"${attr('value', value ?? '')} autocomplete="off" autocorrect="off" spellcheck="false"${inputAttrs}></label>
      </div>`;
}

/**
 * Whether "Save and check" is off: before a first check there is nothing to save until a carrier is
 * typed, and "Skip" is the way on without one. When a stored plan is changed, an empty carrier clears it.
 * @param {unknown} carrier the carrier field as typed @param {boolean} [first]
 */
export function saveIsOff(carrier, first = true) {
  return Boolean(first) && !cleanPlanText(carrier);
}

/**
 * The markup: a backdrop and the dialog, two siblings for <body>. The fields carry no placeholder: a
 * carrier and a plan in grey read as a form that is already filled in.
 * @param {{ carrier?: string, plan?: string, first?: boolean, id?: string }} [opts]
 *   first: this is the question before a first check, so the way out reads "Skip" (check without a plan);
 *   otherwise it reads "Cancel". id makes the element ids unique.
 */
export function homePlanDialogHtml({ carrier = '', plan = '', first = true, id = 'plan' } = {}) {
  const key = String(id).replace(/[^\w-]+/g, '-');
  return `<div class="modal-backdrop" data-plan-backdrop></div>
    <form class="modal bk-sheet" role="dialog" aria-modal="true" aria-labelledby="${key}-title" data-plan-dialog novalidate>
      <div class="modal-header"><h2 class="modal-title" id="${key}-title" tabindex="-1">Home mobile plan</h2></div>
      <div class="modal-body bk-body">
        ${fieldHtml(key, 'carrier', 'Carrier', carrier, ` maxlength="${LIMITS.carrier}" autocapitalize="words" enterkeyhint="next"`)}
        ${fieldHtml(key, 'plan', 'Plan (optional)', plan, ` maxlength="${LIMITS.homePlan}" autocapitalize="off" enterkeyhint="done"`)}
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn--ghost modal-btn" data-plan-skip>${first ? 'Skip' : 'Cancel'}</button>
        <button type="submit" class="btn btn--primary modal-btn" data-plan-save${attr('disabled', saveIsOff(carrier, first))}>Save and check</button>
      </div>
    </form>`;
}

/**
 * What one way out of the dialog answers.
 * @param {'save'|'skip'|'cancel'} how save: the form was sent; skip: the left button; cancel: Escape, the backdrop, a change of route
 * @param {{ carrier?: string, plan?: string }} fields the two inputs as typed
 * @param {{ first?: boolean }} [opts]
 * @returns {{ carrier: string, plan: string } | 'skip' | null} the plan to save and check with (it may be
 *   empty when a stored plan is being cleared); 'skip': check without a plan; null: do nothing
 */
export function homePlanAnswer(how, fields, { first = true } = {}) {
  if (how === 'skip') return first ? 'skip' : null;
  if (how !== 'save') return null;
  const carrier = cleanPlanText(fields?.carrier).slice(0, LIMITS.carrier);
  // Nothing to save before a first check: the same as Skip. The button is off then (saveIsOff); this holds for a form sent another way.
  if (!carrier && first) return 'skip';
  return { carrier, plan: carrier ? cleanPlanText(fields?.plan).slice(0, LIMITS.homePlan) : '' };
}

/**
 * Asks for the mobile plan at home. Focus moves to the title and stays inside; Escape, the backdrop
 * and a change of route cancel; focus returns to where it was.
 * @param {{ carrier?: string, plan?: string, first?: boolean }} [opts] what to prefill; `first` as in homePlanDialogHtml
 * @returns {Promise<{ carrier: string, plan: string } | 'skip' | null>} see homePlanAnswer
 */
export function openHomePlanDialog({ carrier = '', plan = '', first = true } = {}) {
  return new Promise((resolve) => {
    serial += 1;
    const holder = document.createElement('div');
    holder.innerHTML = homePlanDialogHtml({ carrier, plan, first, id: `plan-${serial}` });
    const backdrop = holder.querySelector('[data-plan-backdrop]');
    const form = holder.querySelector('[data-plan-dialog]');
    document.body.append(backdrop, form);
    const controller = new AbortController();
    const { signal } = controller;
    let done = false;
    let release = () => {};
    const finish = (how) => {
      if (done) return;
      done = true;
      const fields = { carrier: form.elements.namedItem('carrier')?.value, plan: form.elements.namedItem('plan')?.value };
      controller.abort();
      release();
      backdrop.classList.add('modal-backdrop--closing');
      form.classList.add('modal--closing');
      const remove = () => { clearTimeout(timer); backdrop.remove(); form.remove(); };
      const timer = setTimeout(remove, CLOSE_MS);
      form.addEventListener('animationend', remove, { once: true });
      resolve(homePlanAnswer(how, fields, { first }));
    };
    release = bindModalA11y(form, { onClose: () => finish('cancel'), initialFocus: form.querySelector('.modal-title') });
    window.addEventListener('hashchange', () => finish('cancel'), { signal });
    backdrop.addEventListener('click', () => finish('cancel'), { signal });
    form.querySelector('[data-plan-skip]').addEventListener('click', () => finish('skip'), { signal });
    const save = form.querySelector('[data-plan-save]');
    form.elements.namedItem('carrier')?.addEventListener('input', (e) => { save.disabled = saveIsOff(e.target.value, first); }, { signal });
    form.addEventListener('submit', (e) => { e.preventDefault(); finish('save'); }, { signal });
  });
}
