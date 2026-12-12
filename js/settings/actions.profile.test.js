// Saving the mobile carrier and plan at home from Settings (js/settings/actions.js): the two text
// fields of the You card write one column each, say "Saved" or why not, and go back when the save
// fails. This test run has no DOM, so the page root is a small stand-in. Owner: F12.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mocks = vi.hoisted(() => ({ updateProfile: vi.fn(), saveProfileSummary: vi.fn(), warn: vi.fn() }));

vi.mock('../lib/supabase.js', () => ({ getUser: () => ({ id: 'user-1' }) }));
vi.mock('../lib/logger.js', () => ({ logger: { warn: mocks.warn, error: vi.fn(), info: vi.fn() } }));
vi.mock('../lib/motion.js', () => ({ scrollBehavior: () => 'auto' }));
vi.mock('../lib/locale.js', () => ({ setLocaleFromFlag: vi.fn() }));
vi.mock('../lib/square-mode.js', () => ({ setSquareOverride: vi.fn() }));
vi.mock('../data/prefs-store.js', () => ({ setPref: vi.fn(() => ({ ok: true })) }));
vi.mock('../data/user-prefs.js', () => ({ setHomeCurrency: vi.fn() }));
vi.mock('../data/profile-cache.js', () => ({ saveProfileSummary: mocks.saveProfileSummary }));
vi.mock('../data/profile-repository.js', () => ({ updateProfile: mocks.updateProfile }));
vi.mock('../data/trip-repository.js', () => ({ clearAllUserData: vi.fn(), clearOfflineTripCache: vi.fn(), fetchAllTrips: vi.fn() }));
vi.mock('../data/account-repository.js', () => ({ deleteMyAccount: vi.fn(), signOutThisDevice: vi.fn() }));
vi.mock('../data/calendar-repository.js', () => ({ setIcloudFlag: vi.fn() }));
vi.mock('../data/device-data.js', () => ({ clearDeviceData: vi.fn() }));
vi.mock('../views/shared/confirm-dialog.js', () => ({ confirmDialog: vi.fn() }));
vi.mock('../router.js', () => ({ navigate: vi.fn() }));
vi.mock('../components/toast.js', () => ({ showToast: vi.fn() }));
vi.mock('./notify.js', () => ({ sendTestNotification: vi.fn() }));

import { bindActions, saveProfileField } from './actions.js';

/** A stand-in for a control of the page: its attributes and its value. */
class FakeControl {
  constructor(attrs = {}, value = '') { this.attrs = { ...attrs }; this.value = value; }
  hasAttribute(name) { return name in this.attrs; }
  getAttribute(name) { return this.attrs[name] ?? null; }
  setAttribute(name, value) { this.attrs[name] = value; }
  removeAttribute(name) { delete this.attrs[name]; }
  closest() { return null; }
}

/**
 * A stand-in for the mounted page: a root that records its listeners and hands out one status line per
 * control. A test puts the controls it needs into `controls`, by the selector the page looks them up with.
 */
function fakePage(profile) {
  const handlers = {};
  const lines = {};
  const controls = {};
  const line = (field) => {
    lines[field] ??= { textContent: '', kind: null, setAttribute(_name, value) { this.kind = value; }, removeAttribute() { this.kind = null; } };
    return lines[field];
  };
  const root = {
    isConnected: true,
    addEventListener: (type, fn) => { handlers[type] = fn; },
    querySelector: (selector) => {
      const status = /^\[data-st-status="(\w+)"\]$/.exec(selector);
      return status ? line(status[1]) : controls[selector] ?? null;
    },
  };
  return { root, handlers, lines, controls, saves: {}, edits: 0, profile: { status: 'ready', data: profile }, refresh: vi.fn(), refreshSoon: vi.fn() };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  for (const fn of Object.values(mocks)) fn.mockReset();
  vi.stubGlobal('Element', FakeControl);
  vi.stubGlobal('HTMLElement', FakeControl);
  vi.stubGlobal('document', { activeElement: null });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('the mobile carrier and plan at home', () => {
  const STORED = Object.freeze({ home_flag: 'sg', home_carrier: 'GOMO', home_plan: '5G+ Value' });
  const FIELDS = [['carrier', 'home_carrier', 'Singtel'], ['plan', 'home_plan', 'Lite 100GB']];

  it.each(FIELDS)('%s: saves the cleaned text to its own column and says "Saved"', async (field, column, typed) => {
    mocks.updateProfile.mockResolvedValue({ error: null });
    const page = fakePage(STORED);
    await saveProfileField(page, field, `  ${typed.replace(' ', '   ')} `);
    expect(mocks.updateProfile.mock.calls).toEqual([[{ [column]: typed }]]);
    expect(page.profile.data).toEqual({ ...STORED, [column]: typed });
    expect(page.saves[field]).toBe('saved');
    expect(page.lines[field].textContent).toBe('Saved');
    expect(page.lines[field].kind).toBe('saved');
    expect(page.refresh).toHaveBeenCalled();
  });
  it.each(FIELDS)('%s: an empty field clears the stored text', async (field, column) => {
    mocks.updateProfile.mockResolvedValue({ error: null });
    const page = fakePage(STORED);
    await saveProfileField(page, field, '   ');
    expect(mocks.updateProfile).toHaveBeenCalledWith({ [column]: '' });
    expect(page.profile.data[column]).toBe('');
    expect(page.saves[field]).toBe('saved');
  });
  it.each(FIELDS)('%s: writes nothing when the text is the stored one, or empty on a row that has no such column yet', async (field, column) => {
    const page = fakePage(STORED);
    await saveProfileField(page, field, ` ${STORED[column]} `);
    const old = fakePage({ home_flag: 'sg' });
    await saveProfileField(old, field, '');
    expect(mocks.updateProfile).not.toHaveBeenCalled();
    expect(old.profile.data).toEqual({ home_flag: 'sg' });
    expect(page.saves[field]).toBeUndefined();
  });
  it.each([['carrier', 41, 'Use 40 characters or fewer.'], ['plan', 61, 'Use 60 characters or fewer.']])('%s: text over the limit is refused, the field is marked and nothing is written', async (field, length, error) => {
    const page = fakePage(STORED);
    const control = new FakeControl({ 'data-st-field': field });
    page.controls[`[data-st-field="${field}"]`] = control;
    await saveProfileField(page, field, 'n'.repeat(length));
    expect(mocks.updateProfile).not.toHaveBeenCalled();
    expect(page.profile.data).toEqual(STORED);
    expect(page.saves[field]).toEqual({ error });
    expect(page.lines[field].textContent).toBe(error);
    expect(page.lines[field].kind).toBe('error');
    expect(control.attrs['aria-invalid']).toBe('true');
  });
  it.each(FIELDS.flatMap(([field, column, typed]) => [
    [field, 'is refused by the server', column, typed, () => Promise.resolve({ error: 'column does not exist' })],
    [field, 'throws', column, typed, () => Promise.reject(new Error('network'))],
  ]))('%s: a save that %s goes back: the row, the status line and the field itself', async (field, _how, column, typed, answer) => {
    mocks.updateProfile.mockImplementation(answer);
    const page = fakePage(STORED);
    const control = new FakeControl({ id: `st-${field}` }, typed);
    page.controls[`#st-${field}`] = control;
    const saving = saveProfileField(page, field, typed);
    expect(page.profile.data[column]).toBe(typed); // shown at once, before the server answers
    expect(page.saves[field]).toBe('saving');
    await saving;
    expect(page.profile.data).toEqual(STORED);
    expect(page.saves[field]).toBe('error');
    expect(page.lines[field].textContent).toBe('Could not save. Try again.');
    expect(control.value).toBe(STORED[column]);
    expect(mocks.saveProfileSummary).not.toHaveBeenCalled();
    expect(mocks.warn).toHaveBeenCalledWith('ui', 'A profile setting could not be saved', expect.objectContaining({ field }));
    expect(page.refresh).toHaveBeenCalled();
  });
  it('a carrier that fails does not undo a plan saved meanwhile', async () => {
    let failCarrier;
    mocks.updateProfile.mockImplementation((patch) => ('home_carrier' in patch ? new Promise((resolve) => { failCarrier = resolve; }) : Promise.resolve({ error: null })));
    const page = fakePage(STORED);
    const first = saveProfileField(page, 'carrier', 'Singtel');
    await saveProfileField(page, 'plan', 'Lite');
    failCarrier({ error: 'failed' });
    await first;
    expect(page.profile.data).toEqual({ ...STORED, home_plan: 'Lite' });
    expect(page.saves).toMatchObject({ carrier: 'error', plan: 'saved' });
  });
  it.each(FIELDS)('%s: after a save the field shows the text as stored, unless the user is typing in it again', async (field, column, typed) => {
    mocks.updateProfile.mockResolvedValue({ error: null });
    const change = async (focused) => {
      const page = fakePage(STORED);
      bindActions(page);
      const control = new FakeControl({ 'data-st-field': field, 'aria-invalid': 'true' }, `  ${typed}  `);
      vi.stubGlobal('document', { activeElement: focused ? control : null });
      page.handlers.change({ target: control });
      expect(control.attrs['aria-invalid']).toBeUndefined();
      await settle();
      expect(page.profile.data[column]).toBe(typed);
      return control.value;
    };
    expect(await change(false)).toBe(typed);
    expect(await change(true)).toBe(`  ${typed}  `);
  });
});
