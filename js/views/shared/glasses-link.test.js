// glasses-link.js: the row under the hero that hands the account's calendar address to the glasses
// plugin. Who gets the row, which state it is in, and the words and markup of each state.
import { describe, it, expect } from 'vitest';
import { TRIP_FIXTURES } from '../fixtures/models.js';
import { all, attr, parseHtml, textOf } from '../fixtures/checks/html-tree.js';
import { glassesLinkSlot, glassesLinkState, glassesLinkHtml } from './glasses-link.js';

const TOKEN = '9f3a6c0e52d14b7a8e1f0c9b3d2a4e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0bc41e';
const URL_FULL = `https://abc.supabase.co/functions/v1/trip-calendar/${TOKEN}.ics`;
const tree = (state, url = URL_FULL) => parseHtml(glassesLinkHtml(state, url));
const squeeze = (text) => text.replace(/\s+/g, ' ').trim();

describe('glassesLinkSlot', () => {
  it('is one empty hidden host for the owner of a plan with days', () => {
    const { root, errors } = parseHtml(glassesLinkSlot(TRIP_FIXTURES.upcoming));
    expect(errors).toEqual([]);
    const [host, ...rest] = all(root, '[data-glasses-link]');
    expect(rest).toEqual([]);
    expect(attr(host, 'class')).toBe('tv-glink');
    expect(attr(host, 'hidden')).not.toBeNull();
    expect(host.children).toEqual([]);
    expect(glassesLinkSlot(TRIP_FIXTURES.upcoming)).not.toContain('data-action');
  });
  it('is nothing for a viewer, an editor, a plan without days and no model', () => {
    expect(glassesLinkSlot(TRIP_FIXTURES.viewer)).toBe('');
    expect(glassesLinkSlot(TRIP_FIXTURES.editor)).toBe('');
    expect(TRIP_FIXTURES.empty.days).toEqual([]);
    expect(glassesLinkSlot(TRIP_FIXTURES.empty)).toBe('');
    expect(glassesLinkSlot({ role: 'owner' })).toBe('');
    expect(glassesLinkSlot(null)).toBe('');
    expect(glassesLinkSlot()).toBe('');
  });
});

describe('glassesLinkState', () => {
  const EXTRAS = ['', 'copied', 'blocked', 'making', 'unmade'];
  it.each([
    ['loading', ['loading', 'loading', 'loading', 'loading', 'loading']],
    ['on', ['on', 'copied', 'blocked', 'on', 'on']],
    ['off', ['off', 'off', 'off', 'making', 'unmade']],
    ['offline', ['offline', 'offline', 'offline', 'offline', 'offline']],
    ['error', ['error', 'error', 'error', 'error', 'error']],
    ['unavailable', ['', '', '', '', '']],
    ['nonsense', ['', '', '', '', '']],
  ])('feed %s', (feed, states) => {
    expect(EXTRAS.map((extra) => glassesLinkState({ feed, extra }))).toEqual(states);
  });
  it('reads a missing extra as none', () => {
    expect(glassesLinkState({ feed: 'on' })).toBe('on');
    expect(glassesLinkState()).toBe('');
  });
});

describe('glassesLinkHtml', () => {
  // state, the words on screen in their order, the press, disabled, data-done
  const TABLE = [
    ['loading', 'Glasses link Copy', 'copy', true, false],
    ['on', 'Glasses link trip-calendar/ 9f3a c41e .ics Copy', 'copy', false, false],
    ['copied', 'Glasses link trip-calendar/ 9f3a c41e .ics Glasses link copied Copied', 'copy', false, true],
    ['blocked', 'Glasses link Copy blocked Copy', 'copy', false, false],
    ['off', 'Glasses link Off Make link', 'make', false, false],
    ['making', 'Glasses link Off Making', 'make', true, false],
    ['unmade', 'Glasses link Not made Make link', 'make', false, false],
    ['offline', 'Glasses link Offline Retry', 'retry', false, false],
    ['error', 'Glasses link Not loaded Retry', 'retry', false, false],
  ];
  it.each(TABLE)('%s: its words, one button and one status region', (state, words, act, disabled, done) => {
    const { root, errors } = tree(state);
    expect(errors).toEqual([]);
    expect(squeeze(textOf(root))).toBe(words);
    const buttons = all(root, 'button');
    expect(buttons).toHaveLength(1);
    const [button] = buttons;
    expect(attr(button, 'type')).toBe('button');
    expect(attr(button, 'class')).toBe('ui-btn tv-glink-btn');
    expect(attr(button, 'data-glasses-act')).toBe(act);
    expect(attr(button, 'data-focus-key')).toBe('glasses-link');
    expect(attr(button, 'disabled') !== null).toBe(disabled);
    expect(attr(button, 'data-done') !== null).toBe(done);
    // While it says Copied the button is named by that word: the focus is on it, so a screen reader says it.
    expect(attr(button, 'aria-label')).toBe(act === 'copy' && !done ? 'Copy glasses link' : null);
    expect(all(root, '[role="status"]')).toHaveLength(1);
    expect(glassesLinkHtml(state, URL_FULL)).not.toContain('data-action');
    expect(glassesLinkHtml(state, URL_FULL)).not.toMatch(/[—–·•…→]/);
  });
  it('leaves the status slot without even a space when it says nothing', () => {
    for (const state of ['on', 'loading']) expect(glassesLinkHtml(state, URL_FULL)).toContain('<span class="tv-glink-state" role="status"></span>');
  });
  it('says "Glasses link copied" to a screen reader only, and tones the warnings', () => {
    const slot = (state) => all(tree(state).root, '[role="status"]')[0];
    expect(all(slot('copied'), '.ui-vh').map(textOf)).toEqual(['Glasses link copied']);
    const tone = (state) => attr(all(slot(state), '.tv-glink-pill')[0], 'data-tone');
    expect(tone('off')).toBeNull();
    expect(tone('making')).toBeNull();
    for (const state of ['blocked', 'unmade', 'offline', 'error']) expect(tone(state), state).toBe('warn');
  });
  it('shows eight characters of the secret, and the whole address only in the field of the blocked row', () => {
    for (const state of ['on', 'copied']) {
      const html = glassesLinkHtml(state, URL_FULL);
      expect(html, state).not.toContain(TOKEN);
      expect(html, state).not.toContain(TOKEN.slice(4, 12));
      expect(html, state).toContain('9f3a<i class="tv-glink-gap"></i>c41e');
      expect(html, state).not.toContain('supabase'); // the project's host is noise to a reader: the row starts at trip-calendar/
      expect(attr(all(tree(state).root, '.tv-glink-short')[0], 'aria-hidden')).toBe('true');
      expect(all(tree(state).root, 'input')).toEqual([]);
    }
    for (const state of ['loading', 'off', 'making', 'unmade', 'offline', 'error']) expect(glassesLinkHtml(state, URL_FULL), state).not.toContain('9f3a');
    const blocked = tree('blocked').root;
    expect(all(blocked, '.tv-glink-short')).toEqual([]);
    const [field] = all(blocked, 'input.tv-glink-url');
    expect(attr(field, 'value')).toBe(URL_FULL);
    expect(attr(field, 'readonly')).not.toBeNull();
    expect(attr(field, 'aria-label')).toBe('Glasses link address');
    expect(attr(field, 'data-focus-key')).toBe('glasses-url');
    expect(glassesLinkHtml('blocked', URL_FULL).split(TOKEN)).toHaveLength(2);
  });
  it('draws the error row when the address is not a calendar address', () => {
    const error = glassesLinkHtml('error', '');
    for (const state of ['on', 'copied', 'blocked']) {
      for (const bad of ['', undefined, 'https://abc.supabase.co/functions/v1/trip-calendar/short.ics', `${URL_FULL}?x=1`, '"><img src=x onerror=alert(1)>']) {
        expect(glassesLinkHtml(state, bad), `${state} ${bad}`).toBe(error);
      }
    }
    expect(error).toContain('Not loaded');
  });
  it('escapes the address it writes', () => {
    const hostile = `https://a"b<c>&d.co/functions/v1/trip-calendar/${TOKEN}.ics`;
    for (const state of ['on', 'blocked']) {
      const html = glassesLinkHtml(state, hostile);
      expect(html).not.toContain('a"b<c>');
      // Only the field of the blocked row holds the host at all.
      expect(html.includes('a&quot;b&lt;c&gt;&amp;d.co')).toBe(state === 'blocked');
      expect(parseHtml(html).errors).toEqual([]);
    }
  });
  it('gives nothing for a state it does not know', () => {
    for (const state of ['', 'unavailable', 'constructor', null, undefined]) expect(glassesLinkHtml(state, URL_FULL)).toBe('');
  });
});
