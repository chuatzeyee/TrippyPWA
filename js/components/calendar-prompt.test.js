// The calendar prompt (js/components/calendar-prompt.js): when it shows, what it remembers, what the
// card holds at each stage and what each event decides. The thin wiring round these (listeners,
// focus) is looked at in the running app (shoot-app).
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

vi.mock('../lib/supabase.js', () => ({ supabase: null, getUser: () => null, hasLocalSession: () => false }));

const {
  PROMPT_KEY, promptPath, promptShows, promptHtml, isPromptDismissed, dismissPrompt, stageToDraw, afterStart, afterRoute, afterFeedMade, retriesWhenOnline,
} = await import('./calendar-prompt.js');

function fakeStorage(start = {}) {
  const kept = new Map(Object.entries(start));
  return {
    getItem: (key) => (kept.has(key) ? kept.get(key) : null),
    setItem: (key, value) => { kept.set(key, String(value)); },
    removeItem: (key) => { kept.delete(key); },
    kept,
  };
}
const closedStorage = {
  getItem() { throw new Error('closed'); },
  setItem() { throw new Error('closed'); },
  removeItem() { throw new Error('closed'); },
};

const NONE = { data: null, error: null };
const SHOWN = Object.freeze({
  userId: 'user-a', online: true, square: false, native: false, path: '/', dismissed: false, icloudFlag: false, feed: NONE, icloud: NONE,
});

describe('promptPath', () => {
  it.each(['/', '/trip/abc', '/trip/5f0c-11'])('is a page of the prompt: %s', (path) => {
    expect(promptPath(path)).toBe(true);
  });
  it.each([
    '/settings', '/shared/tok', '/trip/abc/read', '/trip/abc/tune', '/trip/', '/wizard', '/wizard/2', '/atlas', '/profile',
    '/admin', '/about', '/privacy', '/terms', '/compare', '/nowhere', '', null, undefined,
  ])('is not a page of the prompt: %s', (path) => {
    expect(promptPath(path)).toBe(false);
  });
});

describe('promptShows', () => {
  it('shows to a signed-in account with no calendar, online, on the trips page', () => {
    expect(promptShows(SHOWN)).toBe(true);
  });
  it('shows on a trip page', () => {
    expect(promptShows({ ...SHOWN, path: '/trip/abc' })).toBe(true);
  });
  it.each([
    ['signed out', { userId: null }],
    ['an empty user id', { userId: '' }],
    ['offline', { online: false }],
    ['square layout', { square: true }],
    ['the native wrapper', { native: true }],
    ['Settings', { path: '/settings' }],
    ['a shared trip', { path: '/shared/tok' }],
    ['the wizard', { path: '/wizard/1' }],
    ['a site page', { path: '/about' }],
    ['dismissed', { dismissed: true }],
    ['an iCloud connection this device knows', { icloudFlag: true }],
    ['the link not read yet', { feed: null }],
    ['iCloud not read yet', { icloud: null }],
    ['the link read failed', { feed: { data: null, error: 'failed' } }],
    ['the link is not on the server yet', { feed: { data: null, error: 'unavailable' } }],
    ['the iCloud read failed', { icloud: { data: null, error: 'failed' } }],
    ['the link is on', { feed: { data: { token: 'a'.repeat(64), show_refs: false }, error: null } }],
    ['iCloud is connected', { icloud: { data: { apple_id: 'x' }, error: null } }],
  ])('stays away: %s', (_name, change) => {
    expect(promptShows({ ...SHOWN, ...change })).toBe(false);
  });
  it('stays away with no facts at all', () => {
    expect(promptShows()).toBe(false);
    expect(promptShows({})).toBe(false);
  });
});

describe('stageToDraw', () => {
  const { feed: _f, icloud: _i, ...FACTS } = SHOWN;
  const known = (change) => ({ stage: 'offer', feed: NONE, icloud: NONE, ...change });

  it('offers once both answers say there is no calendar', () => {
    expect(stageToDraw(FACTS, known())).toBe('offer');
  });
  it('draws nothing and asks while an answer is missing', () => {
    expect(stageToDraw(FACTS, known({ feed: null }))).toBe('read');
    expect(stageToDraw(FACTS, known({ icloud: null }))).toBe('read');
  });
  it.each([
    ['signed out', { userId: '' }], ['dismissed', { dismissed: true }], ['Settings', { path: '/settings' }], ['offline', { online: false }],
  ])('asks the server nothing when %s', (_name, change) => {
    expect(stageToDraw({ ...FACTS, ...change }, known({ feed: null, icloud: null }))).toBe('none');
  });
  it('draws nothing when a read failed or the calendar exists', () => {
    expect(stageToDraw(FACTS, known({ feed: { data: null, error: 'failed' } }))).toBe('none');
    expect(stageToDraw(FACTS, known({ feed: { data: {}, error: null } }))).toBe('none');
    expect(stageToDraw(FACTS, known({ icloud: { data: { apple_id: 'x' }, error: null } }))).toBe('none');
  });
  it('keeps the busy and add stages', () => {
    expect(stageToDraw(FACTS, known({ stage: 'busy' }))).toBe('busy');
    expect(stageToDraw(FACTS, known({ stage: 'add' }))).toBe('add');
  });
  it('drops the add stage once dismissed or off the page', () => {
    expect(stageToDraw({ ...FACTS, dismissed: true }, known({ stage: 'add' }))).toBe('none');
    expect(stageToDraw({ ...FACTS, path: '/about' }, known({ stage: 'add' }))).toBe('none');
  });
});

describe('afterStart', () => {
  const WEBCAL = 'webcal://example.com/a.ics';
  const OK = Object.freeze({ failed: false, webcal: WEBCAL, apple: false, dismissed: false, online: true, here: true });

  it('keeps the offer and says so when the link could not be made', () => {
    expect(afterStart({ ...OK, failed: true })).toEqual({ stage: 'offer', toast: true });
    expect(afterStart({ ...OK, failed: true, apple: true })).toEqual({ stage: 'offer', toast: true });
  });
  it('says nothing about a failure to someone who chose Not now meanwhile', () => {
    expect(afterStart({ ...OK, failed: true, dismissed: true })).toEqual({ stage: 'offer', toast: false });
  });
  it('turns into the anchor on an Apple device', () => {
    expect(afterStart({ ...OK, apple: true })).toEqual({ stage: 'add', webcal: WEBCAL });
  });
  it('goes to Settings elsewhere, and on an Apple device with an address it cannot write', () => {
    expect(afterStart(OK)).toEqual({ stage: 'done', goSettings: true });
    expect(afterStart({ ...OK, apple: true, webcal: 'https://example.com/a.ics' })).toEqual({ stage: 'done', goSettings: true });
  });
  it('sends nobody to Settings from a page that was left', () => {
    expect(afterStart({ ...OK, here: false })).toEqual({ stage: 'done', goSettings: false });
  });
  it.each([[false], [true]])('sends nobody anywhere after Not now (apple: %s)', (apple) => {
    expect(afterStart({ ...OK, apple, dismissed: true })).toEqual({ stage: 'done' });
  });
  it.each([[false], [true]])('sends nobody anywhere once offline (apple: %s)', (apple) => {
    expect(afterStart({ ...OK, apple, online: false })).toEqual({ stage: 'done' });
  });
});

describe('afterRoute and retriesWhenOnline', () => {
  it('asks again after Settings, whatever the stage', () => {
    expect(afterRoute('offer', '/settings', '/')).toBe('fresh');
    expect(afterRoute('add', '/settings', '/trip/abc')).toBe('fresh');
  });
  it('ends the offer to add when the page is left', () => {
    expect(afterRoute('add', '/', '/trip/abc')).toBe('settle');
  });
  it('keeps what is known otherwise', () => {
    expect(afterRoute('offer', '/', '/trip/abc')).toBe('keep');
    expect(afterRoute('busy', '/', '/settings')).toBe('keep');
    expect(afterRoute('add', '/', '/')).toBe('keep');
    expect(afterRoute('offer', '/settings', '/settings')).toBe('keep');
  });
  it('asks again when the link was made elsewhere on the page, and goes on when the card made it itself', () => {
    expect(afterFeedMade('offer')).toBe('fresh');
    expect(afterFeedMade('busy')).toBe('keep');
    expect(afterFeedMade('add')).toBe('keep');
  });
  it('retries only a read that failed', () => {
    expect(retriesWhenOnline({ feed: { data: null, error: 'failed' }, icloud: NONE })).toBe(true);
    expect(retriesWhenOnline({ feed: NONE, icloud: { data: null, error: 'failed' } })).toBe(true);
    expect(retriesWhenOnline({ feed: NONE, icloud: NONE })).toBe(false);
    expect(retriesWhenOnline({ feed: { data: null, error: 'unavailable' }, icloud: NONE })).toBe(false);
    expect(retriesWhenOnline({ feed: null, icloud: null })).toBe(false);
  });
});

describe('the dismissed flag', () => {
  it('is off until set, then on for that account only', () => {
    const storage = fakeStorage();
    expect(isPromptDismissed('user-a', storage)).toBe(false);
    dismissPrompt('user-a', storage);
    expect(isPromptDismissed('user-a', storage)).toBe(true);
    expect(isPromptDismissed('user-b', storage)).toBe(false);
    expect(JSON.parse(storage.kept.get(PROMPT_KEY))).toEqual({ user: 'user-a' });
  });
  it('uses a key that account deletion clears', () => {
    expect(PROMPT_KEY.startsWith('trippy_')).toBe(true);
  });
  it('is off without a user, and setting it without one writes nothing', () => {
    const storage = fakeStorage();
    dismissPrompt('', storage);
    expect(storage.kept.size).toBe(0);
    expect(isPromptDismissed('', storage)).toBe(false);
    expect(isPromptDismissed(null, storage)).toBe(false);
  });
  it('reads a value that is not ours as off', () => {
    expect(isPromptDismissed('user-a', fakeStorage({ [PROMPT_KEY]: 'not json' }))).toBe(false);
    expect(isPromptDismissed('user-a', fakeStorage({ [PROMPT_KEY]: '"user-a"' }))).toBe(false);
    expect(isPromptDismissed('user-a', fakeStorage({ [PROMPT_KEY]: '{"user":7}' }))).toBe(false);
  });
  it('never throws with storage closed or missing', () => {
    expect(isPromptDismissed('user-a', closedStorage)).toBe(false);
    expect(() => dismissPrompt('user-a', closedStorage)).not.toThrow();
    expect(isPromptDismissed('user-a', null)).toBe(false);
    expect(() => dismissPrompt('user-a', null)).not.toThrow();
  });
});

describe('promptHtml', () => {
  const WEBCAL = `webcal://example.supabase.co/functions/v1/trip-calendar/${'a'.repeat(64)}.ics`;
  const textOf = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

  it('offers the calendar on an Apple device with one title, one line and two real buttons', () => {
    const html = promptHtml({ stage: 'offer', apple: true });
    expect(textOf(html)).toBe('Trips in your calendar Takes seconds. No password. Updates by itself. Add to my calendar Not now');
    expect(html).toMatch(/<button type="button"[^>]*data-cal-prompt="start" aria-label="Add to my calendar">Add<span class="cal-prompt-rest"> to my calendar<\/span><\/button>/);
    expect(html).toMatch(/<button type="button"[^>]*data-cal-prompt="dismiss" aria-label="Not now"><span class="cal-prompt-rest">Not now<\/span><svg/);
    expect(html).not.toMatch(/disabled/);
    expect(html).not.toMatch(/btn--primary|btn--pill/); // the page below keeps its one filled button
    expect(html).not.toMatch(/<h1/);
  });
  it('promises no speed elsewhere, where the tap leads to Settings', () => {
    const html = promptHtml({ stage: 'offer', apple: false });
    expect(textOf(html)).toBe('Trips in your calendar No password. Updates by itself. Set up my calendar Not now');
    expect(html).toContain('aria-label="Set up my calendar">Set up<span class="cal-prompt-rest"> my calendar</span>');
    expect(promptHtml({ stage: 'offer' })).toBe(html);
  });
  it('turns the first button off while the link is made', () => {
    const html = promptHtml({ stage: 'busy' });
    expect(html).toMatch(/<button type="button"[^>]*data-cal-prompt="start" aria-disabled="true">Setting up<\/button>/);
    expect(html).not.toMatch(/\sdisabled/); // a disabled button would drop the focus
    expect(html).toMatch(/data-cal-prompt="dismiss"/);
  });
  it('becomes a real webcal anchor once the link exists', () => {
    const html = promptHtml({ stage: 'add', webcal: WEBCAL, apple: true });
    expect(html).toContain(`<a class="btn cal-prompt-go" data-cal-prompt="add" href="${WEBCAL}" aria-label="Add to Calendar">Add<span class="cal-prompt-rest"> to Calendar</span></a>`);
    expect(html).not.toMatch(/data-cal-prompt="start"/);
    expect(textOf(html)).toBe('Your calendar link is ready Next, choose Subscribe. Add to Calendar Not now');
  });
  it.each([
    ['no address', undefined],
    ['a web address', 'https://example.com/a.ics'],
    ['a script', 'javascript:alert(1)'],
    ['an address with a space', 'webcal://example.com/a b'],
    ['an address that would leave the attribute', 'webcal://example.com/"onclick="x'],
  ])('draws nothing for the add stage with %s', (_name, webcal) => {
    expect(promptHtml({ stage: 'add', webcal })).toBe('');
  });
  it('draws nothing for a stage it does not know', () => {
    expect(promptHtml({ stage: 'gone' })).toBe('');
    expect(promptHtml()).toBe('');
  });
  it('holds no glyph the copy rules ban', () => {
    const all = ['offer', 'busy'].map((stage) => promptHtml({ stage }) + promptHtml({ stage, apple: true })).join('') + promptHtml({ stage: 'add', webcal: WEBCAL });
    expect(textOf(all)).not.toMatch(/[—–·•→…‧∙●◦‣⁃]|\.\.\./);
    expect(all).not.toMatch(/&(mdash|ndash|middot|bull|hellip|rarr);/);
  });
});

// main.js starts the whole app when it is loaded, so its wiring is read as text (as js/main.calendar.test.js does).
describe('where the prompt is mounted', () => {
  const fileText = (path) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
  const page = fileText('../../index.html');
  const main = fileText('../main.js');

  it('has one host, between the app bar and the page, hidden until it is drawn and with no view on it', () => {
    expect(page.match(/id="calendar-prompt"/g)).toHaveLength(1);
    expect(page).toMatch(/<nav id="app-nav"><\/nav>\s*<aside id="calendar-prompt" class="cal-prompt" aria-label="[^"]+" hidden><\/aside>\s*<main id="app">/);
    expect(page).toContain('href="/css/components/calendar-prompt.css"');
  });
  it('is drawn at the start, when the user changes and when the square layout flips', () => {
    expect(main).toMatch(/import\('\.\/components\/calendar-prompt\.js'\)/);
    expect(main.match(/^\s+renderCalendarPrompt\(\);/gm)).toHaveLength(4);
  });
  it('waits for the onboarding check after a sign-in, so a new account does not see it on the way to its profile', () => {
    const body = main.slice(main.indexOf('async function onUserChanged'), main.indexOf('function handleAuthEvent'));
    expect(body.lastIndexOf('renderCalendarPrompt();')).toBeGreaterThan(body.indexOf("navigate('/profile')"));
    expect(body.indexOf('renderCalendarPrompt();')).toBeGreaterThan(body.indexOf('if (!userId)'));
  });
});
