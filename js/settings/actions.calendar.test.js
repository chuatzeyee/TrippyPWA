// What the Calendar section's controls do (js/settings/actions.js): the link, and iCloud Calendar with
// its password, which must never outlive the request. This test run has no DOM, so the page root is a
// small stand-in that hands out one element per id.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  confirmDialog: vi.fn(), startFeed: vi.fn(), resetFeed: vi.fn(), stopFeed: vi.fn(), setFeedRefs: vi.fn(), setIcloudFlag: vi.fn(),
  connectIcloud: vi.fn(), syncIcloud: vi.fn(), disconnectIcloud: vi.fn(), warn: vi.fn(), error: vi.fn(),
}));

vi.mock('../lib/supabase.js', () => ({ getUser: () => ({ id: 'user-1' }) }));
vi.mock('../lib/logger.js', () => ({ logger: { warn: mocks.warn, error: mocks.error, info: vi.fn() } }));
vi.mock('../lib/motion.js', () => ({ scrollBehavior: () => 'auto' }));
vi.mock('../lib/square-mode.js', () => ({ setSquareOverride: vi.fn() }));
vi.mock('../data/prefs-store.js', () => ({ setPref: vi.fn(() => ({ ok: true })) }));
vi.mock('../data/user-prefs.js', () => ({ setHomeCurrency: vi.fn() }));
vi.mock('../data/profile-cache.js', () => ({ saveProfileSummary: vi.fn() }));
vi.mock('../data/profile-repository.js', () => ({ updateProfile: vi.fn() }));
vi.mock('../data/trip-repository.js', () => ({ clearAllUserData: vi.fn(), clearOfflineTripCache: vi.fn(), fetchAllTrips: vi.fn() }));
vi.mock('../data/account-repository.js', () => ({ deleteMyAccount: vi.fn(), signOutThisDevice: vi.fn() }));
vi.mock('../data/device-data.js', () => ({ clearDeviceData: vi.fn() }));
vi.mock('../data/calendar-repository.js', () => ({
  startFeed: mocks.startFeed, resetFeed: mocks.resetFeed, stopFeed: mocks.stopFeed, setFeedRefs: mocks.setFeedRefs, setIcloudFlag: mocks.setIcloudFlag,
  connectIcloud: mocks.connectIcloud, syncIcloud: mocks.syncIcloud, disconnectIcloud: mocks.disconnectIcloud,
}));
vi.mock('../views/shared/confirm-dialog.js', () => ({ confirmDialog: mocks.confirmDialog }));
vi.mock('../router.js', () => ({ navigate: vi.fn() }));
vi.mock('../components/toast.js', () => ({ showToast: vi.fn() }));
vi.mock('./notify.js', () => ({ sendTestNotification: vi.fn() }));

import { bindActions } from './actions.js';
import { startCalendar } from './calendar.js';

const SECRET = 'abcd-efgh-ijkl-mnop';
const TOKEN = 'ab'.repeat(32);
const ROW = { apple_id: 'jamie@icloud.com', status: 'connected', last_sync_at: null, last_error: null, next_attempt_at: null, pending: 0 };

class FakeElement {
  constructor(id = '', attrs = {}) {
    Object.assign(this, { id, attrs, disabled: false, value: '', checked: false, type: 'text', textContent: '', isConnected: true });
    this.focus = vi.fn();
    this.select = vi.fn();
    this.scrollIntoView = vi.fn();
    this.hidden = false;
  }
  setAttribute(name, value) { this.attrs[name] = String(value); }
  removeAttribute(name) { delete this.attrs[name]; }
  closest(selector) { const name = /^\[([\w-]+)\]$/.exec(selector)?.[1]; return name && name in this.attrs ? this : null; }
  hasAttribute(name) { return name in this.attrs; }
  getAttribute(name) { return this.attrs[name] ?? null; }
}

/** A stand-in for the mounted page: one element per id, made when first asked for. */
function fakePage(calendar = {}) {
  const handlers = {};
  const els = {};
  const el = (id) => { els[id] ??= new FakeElement(id); return els[id]; };
  const root = { isConnected: true, addEventListener: (type, fn) => { handlers[type] = fn; }, querySelector: (selector) => (selector.startsWith('#') ? el(selector.slice(1)) : null) };
  const start = startCalendar();
  const page = {
    root, handlers, el, saves: {}, edits: 0,
    calendar: { ...start, feed: { ...start.feed, load: 'ready', ...calendar.feed }, icloud: { ...start.icloud, load: 'ready', ...calendar.icloud } },
    refresh: vi.fn(), refreshSoon: vi.fn(), reloadProfile: vi.fn(), reloadCalendar: vi.fn(), reloadIcloud: vi.fn(),
  };
  bindActions(page);
  return page;
}
const press = (page, action) => page.handlers.click({ target: new FakeElement(`st-${action}`, { 'data-st-action': action }), preventDefault: vi.fn() });
const settle = async () => { for (let i = 0; i < 6; i += 1) await new Promise((resolve) => setTimeout(resolve, 0)); };
/** Fills the connect form the way a person would. */
function fill(page, { appleId = 'jamie@icloud.com', appPassword = SECRET, consent = true } = {}) {
  page.el('st-icloud-id').value = appleId;
  page.el('st-icloud-password').value = appPassword;
  page.el('st-icloud-consent').checked = consent;
  page.handlers.input({ target: new FakeElement('st-icloud-password', { 'data-st-icloud': 'password' }) });
}
const everythingKept = (page) => JSON.stringify([page.calendar, mocks.warn.mock.calls, mocks.error.mock.calls]);

beforeEach(() => {
  for (const fn of Object.values(mocks)) fn.mockReset();
  vi.stubGlobal('Element', FakeElement);
  vi.stubGlobal('HTMLElement', FakeElement);
  vi.stubGlobal('navigator', { onLine: true, clipboard: { writeText: vi.fn(async () => {}) } });
  vi.stubGlobal('document', { execCommand: vi.fn(() => false) });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('the calendar link', () => {
  it('"Set up my calendar" makes the link, says so, and moves the focus to what comes next', async () => {
    mocks.startFeed.mockResolvedValue({ data: { token: TOKEN, show_refs: false }, error: null });
    const page = fakePage();
    press(page, 'feed-start');
    expect(page.calendar.feed.busy).toBe('start');
    await settle();
    expect(page.calendar.feed).toEqual({ load: 'ready', row: { token: TOKEN, show_refs: false }, busy: '', refs: '' });
    expect(page.calendar.feedMessage).toBe('Your calendar link is ready.');
    expect(page.calendar.message).toBe(''); // the line under iCloud Calendar is not the link's
    expect(page.el('st-feed-add').focus).toHaveBeenCalled();
  });
  it('a failure says so in words; a server without the feature says it is not available yet', async () => {
    mocks.startFeed.mockResolvedValue({ data: null, error: 'failed' });
    const page = fakePage();
    press(page, 'feed-start');
    await settle();
    expect(page.calendar.feed).toMatchObject({ busy: '', row: null, load: 'ready' });
    expect(page.calendar.feedMessage).toBe('Could not set up your calendar. Try again.');
    mocks.startFeed.mockResolvedValue({ data: null, error: 'unavailable' });
    press(page, 'feed-start');
    await settle();
    expect(page.calendar.feed.load).toBe('unavailable');
    expect(page.calendar.feedMessage).toBe('This is not available yet.');
  });
  it('"Copy link" uses the clipboard, then says Copied on the button', async () => {
    const page = fakePage({ feed: { row: { token: TOKEN, show_refs: false } } });
    page.el('st-feed-url').value = 'https://example.test/link.ics';
    press(page, 'feed-copy');
    await settle();
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('https://example.test/link.ics');
    expect(page.el('st-feed-copy').textContent).toBe('Copied');
    expect(page.calendar.feedMessage).toBe('Link copied.');
  });
  it('where copying is blocked the link is selected and the page says how to copy it', async () => {
    navigator.clipboard.writeText.mockRejectedValue(new Error('denied'));
    const page = fakePage({ feed: { row: { token: TOKEN, show_refs: false } } });
    press(page, 'feed-copy');
    await settle();
    expect(page.el('st-feed-url').select).toHaveBeenCalled();
    expect(page.calendar.feedMessage).toBe('Copying is blocked here. The link is selected: press and hold it to copy.');
  });
  it('"Reset link" and "Turn off" ask first, and do nothing on a no', async () => {
    mocks.confirmDialog.mockResolvedValue(false);
    const page = fakePage({ feed: { row: { token: TOKEN, show_refs: true } } });
    press(page, 'feed-reset');
    press(page, 'feed-stop');
    await settle();
    expect(mocks.confirmDialog).toHaveBeenCalledTimes(2);
    for (const [opts] of mocks.confirmDialog.mock.calls) expect(opts.danger).toBe(true);
    expect(mocks.confirmDialog.mock.calls[0][0].body).toContain('The old link stops working, and calendars that use it go empty.');
    expect(mocks.resetFeed).not.toHaveBeenCalled();
    expect(mocks.stopFeed).not.toHaveBeenCalled();
  });
  it('a reset shows the new link; turning off shows the start again', async () => {
    mocks.confirmDialog.mockResolvedValue(true);
    mocks.resetFeed.mockResolvedValue({ data: { token: 'cd'.repeat(32), show_refs: true }, error: null });
    mocks.stopFeed.mockResolvedValue({ error: null });
    const page = fakePage({ feed: { row: { token: TOKEN, show_refs: true } } });
    press(page, 'feed-reset');
    await settle();
    expect(page.calendar.feed.row.token).toBe('cd'.repeat(32));
    expect(page.calendar.feedMessage).toBe('Your calendar link was reset. Add the new link to your calendar.');
    press(page, 'feed-stop');
    await settle();
    expect(page.calendar.feed).toMatchObject({ row: null, busy: '' });
    expect(page.calendar.feedMessage).toBe('Your calendar link is off.');
    expect(page.el('st-feed-start').focus).toHaveBeenCalled();
  });
  it('a failed reset keeps the old link and says it still works', async () => {
    mocks.confirmDialog.mockResolvedValue(true);
    mocks.resetFeed.mockResolvedValue({ data: null, error: 'failed' });
    const page = fakePage({ feed: { row: { token: TOKEN, show_refs: false } } });
    press(page, 'feed-reset');
    await settle();
    expect(page.calendar.feed.row.token).toBe(TOKEN);
    expect(page.calendar.feedMessage).toBe('Could not reset the link. The old link still works. Try again.');
  });
  it('the references switch saves on change and goes back when the save fails', async () => {
    mocks.setFeedRefs.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: 'failed' });
    const page = fakePage({ feed: { row: { token: TOKEN, show_refs: false } } });
    const flip = (checked) => page.handlers.change({ target: Object.assign(new FakeElement('st-feed-refs', { 'data-st-calendar': 'refs' }), { checked }) });
    flip(true);
    expect(page.calendar.feed.row.show_refs).toBe(true);
    await settle();
    expect(mocks.setFeedRefs).toHaveBeenCalledWith(true);
    expect(page.calendar.feed.refs).toBe('saved');
    flip(false);
    expect(page.calendar.feed.refs).toBe('saving');
    await settle();
    expect(page.calendar.feed.row.show_refs).toBe(true);
    expect(page.calendar.feed.refs).toBe('error');
    expect(page.calendar.message).toBe('');
    expect(page.calendar.feedMessage).toBe('');
  });
});

describe('iCloud Calendar: the form', () => {
  it('opens with the focus in the first field and closes with it back on the button', () => {
    const page = fakePage();
    press(page, 'icloud-open');
    expect(page.calendar.icloud.form).toBe(true);
    expect(page.el('st-icloud-id').focus).toHaveBeenCalled();
    fill(page);
    press(page, 'icloud-cancel');
    expect(page.calendar.icloud).toMatchObject({ form: false, appleId: '', consent: false });
    expect(page.el('st-icloud-password').value).toBe('');
    expect(page.el('st-icloud-open').focus).toHaveBeenCalled();
  });
  it('Connect is on only with both fields and the tick', () => {
    const page = fakePage({ icloud: { form: true } });
    fill(page, { consent: false });
    expect(page.el('st-icloud-connect').disabled).toBe(true);
    fill(page, { appPassword: '' });
    expect(page.el('st-icloud-connect').disabled).toBe(true);
    fill(page);
    expect(page.el('st-icloud-connect').disabled).toBe(false);
    press(page, 'icloud-connect'); // nothing is sent for a form that is not complete
    fill(page, { appleId: '  ' });
  });
  it('sends the three values once, and the field is empty before the answer comes', async () => {
    let fieldDuringRequest = null;
    const page = fakePage({ icloud: { form: true } });
    mocks.connectIcloud.mockImplementation(async () => { fieldDuringRequest = page.el('st-icloud-password').value; return { error: null }; });
    fill(page);
    press(page, 'icloud-connect');
    expect(page.calendar.icloud).toMatchObject({ busy: 'connect', appleId: 'jamie@icloud.com', consent: true });
    await settle();
    expect(mocks.connectIcloud).toHaveBeenCalledTimes(1);
    expect(mocks.connectIcloud).toHaveBeenCalledWith({ appleId: 'jamie@icloud.com', appPassword: SECRET, consent: true });
    expect(fieldDuringRequest).toBe('');
    expect(page.calendar.icloud).toMatchObject({ busy: '', form: false, appleId: '', consent: false, row: { apple_id: 'jamie@icloud.com', status: 'updating' } });
    expect(page.calendar.message).toBe('Connected. Trippy is writing your trips into your iCloud calendar.');
    expect(page.reloadIcloud).toHaveBeenCalled();
    expect(everythingKept(page)).not.toContain(SECRET);
  });
  it.each([
    ['apple_refused', 'Apple did not accept that email and password. Check that it is an app-specific password.'],
    ['limit', 'Too many tries. Try again in an hour.'],
    ['failed', 'Could not connect. Try again.'],
  ])('a refusal (%s) says why at the password field, keeps the Apple ID, empties the password and puts the focus there', async (error, sentence) => {
    mocks.connectIcloud.mockResolvedValue({ error });
    const page = fakePage({ icloud: { form: true } });
    fill(page);
    press(page, 'icloud-connect');
    await settle();
    expect(page.calendar.icloud.error).toBe(sentence);
    expect(page.calendar.message).toBe(''); // the line at the foot of the card is for what worked
    expect(page.el('st-icloud-password').focus).toHaveBeenCalledWith(); // scrolls to the field: the reason is right under it
    expect(page.el('st-icloud-error').scrollIntoView).toHaveBeenCalled();
    expect(page.calendar.icloud).toMatchObject({ form: true, busy: '', appleId: 'jamie@icloud.com', row: null });
    expect(page.el('st-icloud-password').value).toBe('');
    expect(page.el('st-icloud-password').focus).toHaveBeenCalled();
    expect(everythingKept(page)).not.toContain(SECRET);
  });
  it('the reason goes away as soon as the person types again, without redrawing the form under them', async () => {
    mocks.connectIcloud.mockResolvedValue({ error: 'apple_refused' });
    const page = fakePage({ icloud: { form: true } });
    fill(page);
    press(page, 'icloud-connect');
    await settle();
    const error = page.el('st-icloud-error');
    const secret = page.el('st-icloud-password');
    error.textContent = page.calendar.icloud.error;
    secret.setAttribute('aria-invalid', 'true');
    secret.setAttribute('aria-describedby', 'st-icloud-password-help st-icloud-error');
    page.refresh.mockClear();
    fill(page);
    expect(page.calendar.icloud.error).toBe('');
    expect(error.textContent).toBe('');
    expect(secret.attrs['aria-invalid']).toBeUndefined();
    expect(secret.attrs['aria-describedby']).toBe('st-icloud-password-help');
    expect(page.refresh.mock.calls).toEqual([[{ adopt: ['calendar-icloud'] }]]);
    expect(secret.value).toBe(SECRET);
  });
  it('the line that says why Connect is off goes once it is on', () => {
    const page = fakePage({ icloud: { form: true } });
    fill(page, { consent: false });
    expect(page.el('st-icloud-need').hidden).toBe(false);
    fill(page);
    expect(page.el('st-icloud-need').hidden).toBe(true);
  });
  it('opening and cancelling the form start without an old reason', () => {
    const page = fakePage({ icloud: { form: true, error: 'Too many tries. Try again in an hour.' } });
    press(page, 'icloud-cancel');
    expect(page.calendar.icloud.error).toBe('');
    page.calendar = { ...page.calendar, icloud: { ...page.calendar.icloud, error: 'old' } };
    press(page, 'icloud-open');
    expect(page.calendar.icloud.error).toBe('');
  });
  it('a server without the feature closes the form and says it is not available yet', async () => {
    mocks.connectIcloud.mockResolvedValue({ error: 'unavailable' });
    const page = fakePage({ icloud: { form: true } });
    fill(page);
    press(page, 'icloud-connect');
    await settle();
    expect(page.calendar.icloud).toMatchObject({ load: 'unavailable', form: false, busy: '' });
    expect(page.calendar.message).toBe('This is not available yet.');
  });
  it('Enter in a field presses Connect; in an incomplete form it does nothing; a second press while one runs is ignored', async () => {
    mocks.connectIcloud.mockResolvedValue({ error: 'failed' });
    const page = fakePage({ icloud: { form: true } });
    const enter = () => { const event = { key: 'Enter', target: new FakeElement('st-icloud-password', { 'data-st-icloud': 'password' }), preventDefault: vi.fn() }; page.handlers.keydown(event); return event; };
    fill(page, { consent: false });
    expect(enter().preventDefault).toHaveBeenCalled();
    await settle();
    expect(mocks.connectIcloud).not.toHaveBeenCalled();
    fill(page);
    enter();
    press(page, 'icloud-connect');
    await settle();
    expect(mocks.connectIcloud).toHaveBeenCalledTimes(1);
  });
});

describe('iCloud Calendar: connected', () => {
  it('"Update now" asks the server, shows what it answers and reads the row again', async () => {
    mocks.syncIcloud.mockResolvedValue({ data: { state: 'updating' }, error: null });
    const page = fakePage({ icloud: { row: ROW } });
    press(page, 'icloud-sync');
    expect(page.calendar.icloud.busy).toBe('sync');
    await settle();
    expect(page.calendar.icloud).toMatchObject({ busy: '', row: { ...ROW, status: 'updating' } });
    expect(Date.now() - Date.parse(page.calendar.icloud.row.sync_started_at)).toBeLessThan(5000); // this run has just started
    expect(page.reloadIcloud).toHaveBeenCalled();
    mocks.syncIcloud.mockResolvedValue({ data: null, error: 'failed' });
    press(page, 'icloud-sync');
    await settle();
    expect(page.calendar.message).toBe('Could not update. Try again.');
    mocks.syncIcloud.mockResolvedValue({ data: null, error: 'not_connected' });
    press(page, 'icloud-sync');
    await settle();
    expect(page.calendar.icloud.row).toBeNull();
  });
  it('"Disconnect" asks, then asks about the calendar, and a no to the first stops there', async () => {
    mocks.confirmDialog.mockResolvedValueOnce(false);
    const page = fakePage({ icloud: { row: ROW } });
    press(page, 'icloud-disconnect');
    await settle();
    expect(mocks.confirmDialog).toHaveBeenCalledTimes(1);
    expect(mocks.disconnectIcloud).not.toHaveBeenCalled();
    expect(page.calendar.icloud.row).toEqual(ROW);
  });
  it.each([
    [false, { calendarRemoved: false }, 'Disconnected. The Trippy calendar stays in iCloud and is no longer updated.'],
    [true, { calendarRemoved: true }, 'Disconnected. The Trippy calendar was removed from iCloud.'],
    [true, { calendarRemoved: false }, 'Disconnected. The Trippy calendar could not be removed from iCloud. You can delete it in the Calendar app.'],
  ])('disconnecting with "remove the calendar" %s says what happened to it', async (remove, data, sentence) => {
    mocks.confirmDialog.mockResolvedValueOnce(true).mockResolvedValueOnce(remove);
    mocks.disconnectIcloud.mockResolvedValue({ data, error: null });
    const page = fakePage({ icloud: { row: ROW } });
    press(page, 'icloud-disconnect');
    await settle();
    expect(mocks.confirmDialog.mock.calls[1][0]).toMatchObject({ confirmLabel: 'Remove it', cancelLabel: 'Keep it' });
    expect(mocks.disconnectIcloud).toHaveBeenCalledWith({ removeCalendar: remove });
    expect(page.calendar.icloud).toMatchObject({ row: null, busy: '', form: false });
    expect(page.calendar.message).toBe(sentence);
    expect(page.el('st-icloud-open').focus).toHaveBeenCalled();
  });
  it('a failed disconnect says the connection is still there', async () => {
    mocks.confirmDialog.mockResolvedValue(true);
    mocks.disconnectIcloud.mockResolvedValue({ data: null, error: 'failed' });
    const page = fakePage({ icloud: { row: ROW } });
    press(page, 'icloud-disconnect');
    await settle();
    expect(page.calendar.icloud.row).toEqual(ROW);
    expect(page.calendar.message).toBe('Could not disconnect. You are still connected. Try again.');
  });
  it('"Try again" reads both parts again', () => {
    const page = fakePage();
    press(page, 'calendar-retry');
    expect(page.reloadCalendar).toHaveBeenCalled();
  });
});
