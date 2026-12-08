// home-plan-dialog.js: the one dialog of SIM and data. Written before the code. The markup and the
// answer each way out gives are tested here; focus, Escape and the backdrop are proven in a browser.
import { describe, it, expect } from 'vitest';
import { homePlanDialogHtml, homePlanAnswer, saveIsOff } from './home-plan-dialog.js';
import { parseHtml, all, attr, textOf, classesOf } from '../views/fixtures/checks/html-tree.js';
import { BANNED } from '../../supabase/functions/_shared/connectivity.test-kit.mjs';

const HOSTILE = `"><img src=x onerror=alert(1)>&'`;
const tree = (html) => {
  const { root, errors } = parseHtml(html);
  expect(errors).toEqual([]);
  return root;
};

describe('homePlanDialogHtml', () => {
  const html = homePlanDialogHtml({ id: 'plan-1' });
  const root = tree(html);
  const [form] = all(root, 'form');
  it('is a labelled modal form on the classes the booking sheet uses, with a backdrop beside it', () => {
    expect(classesOf(form)).toEqual(expect.arrayContaining(['modal']));
    expect(attr(form, 'role')).toBe('dialog');
    expect(attr(form, 'aria-modal')).toBe('true');
    const [title] = all(form, '.modal-title');
    expect(attr(form, 'aria-labelledby')).toBe(attr(title, 'id'));
    expect(textOf(title)).toBe('Home mobile plan');
    // The title takes the first focus, so a phone does not open its keyboard over the form.
    expect(attr(title, 'tabindex')).toBe('-1');
    expect(all(form, '.modal-header')).toHaveLength(1);
    expect(all(form, '.modal-footer')).toHaveLength(1);
    expect(all(root, '.modal-backdrop')).toHaveLength(1);
    expect(all(form, '.modal-backdrop')).toHaveLength(0);
  });
  it('has the two fields, each labelled, with the limits of the profile columns', () => {
    const fields = all(form, '.bk-field');
    expect(fields).toHaveLength(2);
    expect(fields.map((field) => textOf(all(field, '.bk-label')[0]))).toEqual(['Carrier', 'Plan (optional)']);
    const inputs = all(form, 'input');
    // No placeholder: a carrier and plan in grey read as a form already filled in.
    expect(inputs.map((input) => [attr(input, 'name'), attr(input, 'placeholder'), attr(input, 'maxlength'), attr(input, 'value')])).toEqual([
      ['carrier', null, '40', ''], ['plan', null, '60', ''],
    ]);
    for (const input of inputs) {
      expect(classesOf(input)).toContain('bk-input');
      expect(attr(input, 'type')).toBe('text');
      expect(attr(input, 'autocomplete')).toBe('off');
      const label = all(form, 'label').find((l) => attr(l, 'for') === attr(input, 'id'));
      expect(label).toBeTruthy();
    }
  });
  it('offers Skip and Save and check, and only the second submits', () => {
    const buttons = all(all(form, '.modal-footer')[0], 'button');
    expect(buttons.map((b) => [textOf(b), attr(b, 'type')])).toEqual([['Skip', 'button'], ['Save and check', 'submit']]);
    expect(attr(buttons[0], 'data-plan-skip')).toBe('');
  });
  it('Save and check is off until a carrier is typed, so Skip is the only way on without a plan', () => {
    const save = (opts) => all(tree(homePlanDialogHtml(opts)), '[data-plan-save]')[0];
    expect(attr(save({}), 'disabled')).toBe('');
    expect(attr(save({ carrier: '   ' }), 'disabled')).toBe('');
    expect(attr(save({ carrier: 'GOMO' }), 'disabled')).toBeNull();
    // Changing a stored plan: an empty carrier clears it, so the button stays on.
    expect(attr(save({ first: false }), 'disabled')).toBeNull();
    expect(saveIsOff('', true)).toBe(true);
    expect(saveIsOff(' <> ', true)).toBe(true);
    expect(saveIsOff('M1', true)).toBe(false);
    expect(saveIsOff('', false)).toBe(false);
    expect(saveIsOff(undefined)).toBe(true);
  });
  it('is prefilled with the plan it is given, and reads Cancel when it is not the first check', () => {
    const again = all(tree(homePlanDialogHtml({ carrier: 'GOMO', plan: '5G+ Value', first: false })), 'form')[0];
    expect(all(again, 'input').map((input) => attr(input, 'value'))).toEqual(['GOMO', '5G+ Value']);
    expect(all(all(again, '.modal-footer')[0], 'button').map(textOf)).toEqual(['Cancel', 'Save and check']);
  });
  it('escapes what it is given and makes its ids from safe characters', () => {
    const hostile = tree(homePlanDialogHtml({ carrier: HOSTILE, plan: HOSTILE, id: HOSTILE }));
    expect(all(hostile, 'img')).toHaveLength(0);
    expect(attr(all(hostile, 'input')[0], 'value')).toBe(HOSTILE);
    expect(attr(all(hostile, '.modal-title')[0], 'id')).toMatch(/^[\w-]+$/);
  });
  it('holds no banned glyph and no sentence', () => {
    expect(html).not.toMatch(BANNED);
    for (const el of ['h2', 'span', 'button'].flatMap((tag) => all(root, tag))) expect(textOf(el)).not.toMatch(/[.!?]$/);
  });
});

describe('homePlanAnswer', () => {
  it('Save gives the cleaned plan, which may be empty', () => {
    expect(homePlanAnswer('save', { carrier: '  GOMO ', plan: ' 5G+   Value ' })).toEqual({ carrier: 'GOMO', plan: '5G+ Value' });
    expect(homePlanAnswer('save', { carrier: 'Singtel', plan: '' })).toEqual({ carrier: 'Singtel', plan: '' });
    expect(homePlanAnswer('save', { carrier: '<i>', plan: 'x' })).toEqual({ carrier: 'i', plan: 'x' });
    expect(homePlanAnswer('save', {}, { first: false })).toEqual({ carrier: '', plan: '' });
  });
  it('a plan with no carrier on the first check is the same as Skip', () => {
    expect(homePlanAnswer('save', { carrier: '  ', plan: 'Left over' })).toBe('skip');
    expect(homePlanAnswer('save', { carrier: '', plan: 'Left over' }, { first: false })).toEqual({ carrier: '', plan: '' });
  });
  it('Skip checks without a plan the first time, and is Cancel after that', () => {
    expect(homePlanAnswer('skip', { carrier: 'GOMO', plan: '' })).toBe('skip');
    expect(homePlanAnswer('skip', { carrier: 'GOMO', plan: '' }, { first: false })).toBeNull();
  });
  it('Escape, the backdrop and a change of route cancel with no check', () => {
    expect(homePlanAnswer('cancel', { carrier: 'GOMO', plan: '' })).toBeNull();
    expect(homePlanAnswer('cancel', { carrier: 'GOMO', plan: '' }, { first: false })).toBeNull();
    expect(homePlanAnswer(undefined, {})).toBeNull();
  });
});
