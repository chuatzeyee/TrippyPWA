// What a change or a click on the Settings page does (blueprint 6.1 to 6.7). One delegated listener
// per event type on the page root, so a redrawn part needs no rebinding. `page` is the mounted page
// of js/settings/settings-page.js: its state fields, refresh() and reloadProfile(). Owner: F12.
import { getUser } from '../lib/supabase.js';
import { logger } from '../lib/logger.js';
import { scrollBehavior } from '../lib/motion.js';
import { setLocaleFromFlag } from '../lib/locale.js';
import { isSquareMode, setSquareOverride } from '../lib/square-mode.js';
import { setPref } from '../data/prefs-store.js';
import { setHomeCurrency } from '../data/user-prefs.js';
import { saveProfileSummary } from '../data/profile-cache.js';
import { updateProfile } from '../data/profile-repository.js';
import { clearAllUserData, clearOfflineTripCache, fetchAllTrips } from '../data/trip-repository.js';
import { clearTicksFor } from '../data/tick-store.js';
import { deleteMyAccount, signOutThisDevice } from '../data/account-repository.js';
import {
  connectIcloud, disconnectIcloud, resetFeed, setFeedRefs, setIcloudFlag, startFeed, stopFeed, syncIcloud,
} from '../data/calendar-repository.js';
import { clearDeviceData } from '../data/device-data.js';
import { confirmDialog } from '../views/shared/confirm-dialog.js';
import { navigate } from '../router.js';
import { showToast } from '../components/toast.js';
import { markIntroSeen } from '../glasses/intro-model.js';
import { saveStatusText } from './controls.js';
import { sendTestNotification } from './notify.js';
import { NOT_YET, canConnect, connectErrorText } from './calendar.js';
import { cityLabel, mergeProfile, profilePatch } from './profile-fields.js';

const isOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;
const alive = (page) => page.root.isConnected;

// ---- Profile-backed controls: save on change, say "Saved" or the error, go back on failure ----

/** Writes the status line of one control in place (a part with a focused text field is not redrawn) and remembers it. */
function setSave(page, field, save) {
  page.saves = { ...page.saves, [field]: save };
  const line = page.root.querySelector(`[data-st-status="${field}"]`);
  if (!line) return;
  const own = save !== null && typeof save === 'object' ? String(save.error ?? '') : '';
  line.textContent = own || saveStatusText(save);
  const kind = own ? 'error' : saveStatusText(save) ? save : '';
  if (kind) line.setAttribute('data-kind', kind);
  else line.removeAttribute('data-kind');
}

function setValue(page, selector, value) {
  const control = page.root.querySelector(selector);
  if (control) control.value = value;
}

/** The fields that save typed text, and the column each writes. Their input is #st-<field>. (The city field is a combobox and shows cityLabel().) */
const TEXT_COLUMNS = Object.freeze({ name: 'display_name', carrier: 'home_carrier', plan: 'home_plan' });
const isTextField = (field) => Object.hasOwn(TEXT_COLUMNS, field);
/** What such a field holds once saved: trimmed and cleaned, so not always what was typed. */
const storedText = (page, field) => page.profile.data?.[TEXT_COLUMNS[field]] ?? '';

/** The values a patch would replace, to go back to when the save fails. */
const valuesBefore = (row, patch) => Object.fromEntries(Object.keys(patch).map((key) => [key, row?.[key] ?? null]));
/** Nothing to write: every value is the stored one already (no value and '' are the same thing here). */
const unchanged = (row, patch) => Object.entries(patch).every(([key, value]) => (row?.[key] ?? '') === (value ?? ''));

/** Runs one write to this device. It may fail (storage full or blocked): the profile is saved all the same. */
function deviceWrite(what, write) {
  try {
    write();
  } catch (e) {
    logger.warn('ui', 'A saved profile setting could not be copied to this device', { what, error: e?.message });
  }
}

function afterProfileSave(page, patch) {
  const row = page.profile.data;
  if ('home_currency' in patch && row.home_currency) {
    deviceWrite('home currency', () => setHomeCurrency(row.home_currency, row.home_currency_symbol || row.home_currency));
  }
  if (patch.home_flag) deviceWrite('locale', () => setLocaleFromFlag(patch.home_flag));
  const userId = getUser()?.id;
  if (userId) deviceWrite('profile summary', () => saveProfileSummary(userId, row));
}

/**
 * Saves one profile-backed control.
 * @param {object} page   the mounted page
 * @param {'name'|'city'|'nationality'|'nomad'|'currency'|'carrier'|'plan'} field
 * @param {*} input       what profilePatch() takes for the field
 */
export async function saveProfileField(page, field, input) {
  const before = page.profile.data;
  const result = profilePatch(field, input, before);
  if (!result.ok) {
    setSave(page, field, { error: result.error });
    page.root.querySelector(`[data-st-field="${field}"]`)?.setAttribute('aria-invalid', 'true');
    return;
  }
  const { patch } = result;
  // A text field saves as the focus leaves it. The redraw waits a tick, until the focus has landed,
  // so the control it lands on is not replaced under it.
  if (unchanged(before, patch)) {
    if (page.saves[field] && page.saves[field] !== 'saved') setSave(page, field, '');
    page.refreshSoon();
    return;
  }
  const undo = valuesBefore(before, patch);
  page.edits += 1;
  page.profile = { status: 'ready', data: mergeProfile(before, patch) };
  setSave(page, field, 'saving');
  page.refreshSoon();
  let error = null;
  try {
    ({ error } = await updateProfile(patch));
  } catch (e) {
    error = e?.message || 'failed';
  }
  if (!alive(page)) return;
  if (error) {
    logger.warn('ui', 'A profile setting could not be saved', { field, error });
    page.edits += 1;
    page.profile = { ...page.profile, data: mergeProfile(page.profile.data, undo) };
    setSave(page, field, 'error');
    // A text field with the focus in it is not redrawn, so its last saved value is put back by hand.
    if (isTextField(field)) setValue(page, `#st-${field}`, storedText(page, field));
    if (field === 'city') setValue(page, '#st-city', cityLabel(page.profile.data));
    page.refresh();
    return;
  }
  afterProfileSave(page, patch);
  setSave(page, field, 'saved');
  page.refresh();
}

function onProfileChange(page, control) {
  const field = control.getAttribute('data-st-field');
  control.removeAttribute('aria-invalid');
  const input = field === 'nomad' ? control.checked : control.value;
  saveProfileField(page, field, input).then(() => {
    // Typed text is stored trimmed: show what was stored, unless the user is typing again.
    if (isTextField(field) && alive(page) && page.saves[field] === 'saved' && document.activeElement !== control) control.value = storedText(page, field);
  });
}

// ---- Device preferences ----

function onPrefChange(page, control) {
  const key = control.getAttribute('data-st-pref');
  const value = control.type === 'checkbox' ? control.checked : control.value;
  const result = setPref(key, value);
  if (!result.ok) logger.warn('ui', 'A preference was refused', { key, errors: result.errors });
  page.refresh(); // also when the value did not change: the control shows the stored value again
}

// ---- Data ----

function sayData(page, message) {
  page.dataMessage = message;
  page.refresh();
}

async function clearOffline(page) {
  const yes = await confirmDialog({
    title: 'Clear offline copies?',
    body: 'This removes the trips, the trip list and the briefings kept on this device.\nYour trips stay in your account.',
    confirmLabel: 'Clear copies',
  });
  if (!yes || !alive(page)) return;
  clearOfflineTripCache();
  sayData(page, 'Offline copies cleared.');
}

async function deleteTrips(page) {
  if (!isOnline()) { page.refresh(); return; }
  const yes = await confirmDialog({
    title: 'Delete all my trips?',
    body: 'This deletes every trip you own, for good.\nTrips shared with you stay, and so do your profile and settings.',
    confirmLabel: 'Delete all my trips',
    danger: true,
    typed: 'DELETE',
  });
  if (!yes || !alive(page)) return;
  sayData(page, 'Deleting your trips');
  // The ids of the user's own trips, taken before the delete: their ticks go, the ticks of shared plans stay.
  const list = await fetchAllTrips().catch((e) => ({ data: [], error: e?.message || 'failed' }));
  if (list.error) {
    if (alive(page)) sayData(page, 'Your trips could not be read, so nothing was deleted. Try again.');
    return;
  }
  const ownIds = (list.data ?? []).filter((row) => row && row.shared !== true).map((row) => row.id).filter(Boolean);
  const { error } = await clearAllUserData({ keepProfile: true }).catch((e) => ({ error: e?.message || 'failed' }));
  if (error) {
    logger.error('ui', 'Delete all my trips failed', { error });
    if (alive(page)) sayData(page, 'Your trips could not be deleted. Try again.');
    return;
  }
  clearTicksFor(ownIds);
  showToast('All your trips were deleted.', 'success');
  navigate('/');
}

// ---- Notifications ----

async function enableNotifications(page) {
  let result = 'unsupported';
  try {
    const { requestCompletionNotifications } = await import('../services/generation-manager.js');
    result = await requestCompletionNotifications();
  } catch (e) {
    logger.warn('ui', 'Notifications could not be turned on', { error: e?.message });
    result = 'failed';
  }
  if (!alive(page)) return;
  const said = { granted: 'Notifications are on.', default: 'Nothing changed. You can turn them on at any time.', failed: 'That did not work. Check your connection and try again.' };
  page.notifyMessage = said[result] ?? '';
  page.refresh();
}

async function testNotification(page) {
  const sent = await sendTestNotification({ baseUrl: import.meta.env.BASE_URL });
  if (!alive(page)) return;
  page.notifyMessage = sent ? 'Test notification sent.' : 'The browser did not show the test notification.';
  page.refresh();
}

// ---- Calendar: the calendar link ----

/** Each half of the section has its own line: the link's is right under the link, the other under iCloud Calendar. */
const MESSAGE_OF = Object.freeze({ feed: 'feedMessage', icloud: 'message' });
/** Changes one part of the Calendar section's state (and the line in its live region, when given) and redraws. */
function setCalendar(page, part, patch, message) {
  const said = message === undefined ? {} : { [MESSAGE_OF[part]]: message };
  page.calendar = { ...page.calendar, [part]: { ...page.calendar[part], ...patch }, ...said };
  page.refresh();
}
const sayFeed = (page, message) => setCalendar(page, 'feed', {}, message);
const calendarEl = (page, id) => page.root.querySelector(`#${id}`);
/** Puts the focus on the first of these controls that is there and usable. */
function focusFirst(page, ids) {
  const target = ids.map((id) => calendarEl(page, id)).find((el) => el && !el.disabled);
  target?.focus({ preventScroll: true });
}
/** What a failed request leaves behind: the part says it is not available yet, or the line says what failed. */
const afterFailure = (page, part, error, sentence) => (error === 'unavailable'
  ? setCalendar(page, part, { busy: '', load: 'unavailable', ...(part === 'icloud' ? { form: false } : {}) }, NOT_YET)
  : setCalendar(page, part, { busy: '' }, sentence));

async function feedStart(page) {
  if (page.calendar.feed.busy) return;
  setCalendar(page, 'feed', { busy: 'start' }, '');
  const { data, error } = await startFeed();
  if (!alive(page)) return;
  if (error) { afterFailure(page, 'feed', error, 'Could not set up your calendar. Try again.'); return; }
  setCalendar(page, 'feed', { busy: '', load: 'ready', row: data }, 'Your calendar link is ready.');
  focusFirst(page, ['st-feed-add', 'st-feed-copy']);
}

/** The clipboard first, then select and copy, as the share dialog of a trip does. */
async function copyText(text, input) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch { /* fall through to the selection-based copy */ }
  try {
    input.focus();
    input.select();
    return document.execCommand?.('copy') === true;
  } catch {
    return false;
  }
}

const COPIED_MS = 2000;

async function feedCopy(page) {
  const input = calendarEl(page, 'st-feed-url');
  const copy = calendarEl(page, 'st-feed-copy');
  if (!input) return;
  const ok = await copyText(input.value, input);
  if (!alive(page)) return;
  if (!ok) {
    input.focus();
    input.select();
    sayFeed(page, 'Copying is blocked here. The link is selected: press and hold it to copy.');
    return;
  }
  if (copy) {
    copy.textContent = 'Copied';
    setTimeout(() => { if (copy.isConnected) copy.textContent = 'Copy link'; }, COPIED_MS);
  }
  sayFeed(page, 'Link copied.');
}

async function feedReset(page) {
  if (page.calendar.feed.busy || !isOnline()) { page.refresh(); return; }
  const yes = await confirmDialog({
    title: 'Reset your calendar link?',
    body: 'This makes a new link.\nThe old link stops working, and calendars that use it go empty.\nAdd the new link to your calendar afterwards.',
    confirmLabel: 'Reset link',
    danger: true,
  });
  if (!yes || !alive(page)) return;
  setCalendar(page, 'feed', { busy: 'reset' }, '');
  const { data, error } = await resetFeed();
  if (!alive(page)) return;
  if (error) { afterFailure(page, 'feed', error, 'Could not reset the link. The old link still works. Try again.'); return; }
  setCalendar(page, 'feed', { busy: '', row: data }, 'Your calendar link was reset. Add the new link to your calendar.');
  focusFirst(page, ['st-feed-add', 'st-feed-copy']);
}

async function feedStop(page) {
  if (page.calendar.feed.busy || !isOnline()) { page.refresh(); return; }
  const yes = await confirmDialog({
    title: 'Turn off your calendar link?',
    body: 'The link stops working, and calendars that use it go empty.\nYou can set it up again at any time, with a new link.',
    confirmLabel: 'Turn off',
    danger: true,
  });
  if (!yes || !alive(page)) return;
  setCalendar(page, 'feed', { busy: 'stop' }, '');
  const { error } = await stopFeed();
  if (!alive(page)) return;
  if (error) { afterFailure(page, 'feed', error, 'Could not turn off the link. It still works. Try again.'); return; }
  setCalendar(page, 'feed', { busy: '', row: null }, 'Your calendar link is off.');
  focusFirst(page, ['st-feed-start']);
}

/**
 * The switch saves on change and goes back when the save fails. It is not turned off meanwhile, so it
 * keeps the focus. How the save went is said on the switch's own line, as for the other saved switches.
 */
async function onFeedRefsChange(page, control) {
  const before = page.calendar.feed.row;
  if (!before) return;
  const on = control.checked === true;
  setCalendar(page, 'feed', { row: { ...before, show_refs: on }, refs: 'saving' }, '');
  const { error } = await setFeedRefs(on);
  if (!alive(page)) return;
  const row = page.calendar.feed.row;
  if (error) { setCalendar(page, 'feed', { row: row ? { ...row, show_refs: before.show_refs } : row, refs: 'error' }); return; }
  setCalendar(page, 'feed', { refs: 'saved' });
}

// ---- Calendar: iCloud Calendar ----

/** What the form holds now, read from the fields. The password lives in its field and in this one object, nowhere else. */
function readIcloudForm(page) {
  return {
    appleId: String(calendarEl(page, 'st-icloud-id')?.value ?? '').trim(),
    appPassword: String(calendarEl(page, 'st-icloud-password')?.value ?? ''),
    consent: calendarEl(page, 'st-icloud-consent')?.checked === true,
  };
}
function clearIcloudPassword(page) {
  const field = calendarEl(page, 'st-icloud-password');
  if (field) field.value = '';
}
const ICLOUD_PASSWORD_HELP = 'st-icloud-password-help';

/**
 * Takes the reason of the last failed try away, by hand: the form is not redrawn while someone types
 * in it (a redraw would empty the password field), so the page adopts the markup it has just made true.
 */
function clearIcloudError(page) {
  if (!page.calendar.icloud.error) return;
  const line = calendarEl(page, 'st-icloud-error');
  if (line) { line.textContent = ''; line.removeAttribute('data-kind'); }
  const field = calendarEl(page, 'st-icloud-password');
  field?.removeAttribute('aria-invalid');
  field?.setAttribute('aria-describedby', ICLOUD_PASSWORD_HELP);
  page.calendar = { ...page.calendar, icloud: { ...page.calendar.icloud, error: '' } };
  page.refresh({ adopt: ['calendar-icloud'] });
}

/**
 * Connect is on only while both fields hold something and the box is ticked, and the line that says
 * what it waits for shows only while it is off. Written to the page, not to the state.
 */
function onIcloudInput(page) {
  clearIcloudError(page);
  const connect = calendarEl(page, 'st-icloud-connect');
  if (!connect) return;
  connect.disabled = Boolean(page.calendar.icloud.busy) || !canConnect(readIcloudForm(page));
  const need = calendarEl(page, 'st-icloud-need');
  if (need) need.hidden = !connect.disabled;
}

function icloudOpen(page) {
  setCalendar(page, 'icloud', { form: true, error: '' }, '');
  focusFirst(page, page.calendar.icloud.appleId ? ['st-icloud-password'] : ['st-icloud-id']);
}

function icloudCancel(page) {
  clearIcloudPassword(page);
  setCalendar(page, 'icloud', { form: false, appleId: '', consent: false, error: '' }, '');
  focusFirst(page, ['st-icloud-open']);
}

/** A failed try: the reason goes under the password field, the focus into the field, and both are brought into sight. */
function showConnectError(page, error) {
  setCalendar(page, 'icloud', { busy: '', error: connectErrorText(error) }, '');
  calendarEl(page, 'st-icloud-password')?.focus(); // scrolls: the field and its reason are above the button that was pressed
  calendarEl(page, 'st-icloud-error')?.scrollIntoView?.({ block: 'nearest' });
}

async function icloudConnect(page) {
  if (page.calendar.icloud.busy) return;
  const input = readIcloudForm(page);
  if (!canConnect(input)) return;
  // The field is emptied before the request leaves: success, failure and a closed page all find it empty.
  clearIcloudPassword(page);
  setCalendar(page, 'icloud', { busy: 'connect', appleId: input.appleId, consent: true, error: '' }, '');
  const { error } = await connectIcloud(input);
  if (!alive(page)) return;
  if (error === 'unavailable') { afterFailure(page, 'icloud', error, ''); return; }
  if (error) { showConnectError(page, error); return; }
  const row = { apple_id: input.appleId, status: 'updating', last_sync_at: null, last_error: null, next_attempt_at: null, pending: 0, sync_started_at: new Date().toISOString() };
  setCalendar(page, 'icloud', { busy: '', form: false, appleId: '', consent: false, load: 'ready', row }, 'Connected. Trippy is writing your trips into your iCloud calendar.');
  focusFirst(page, ['st-calendar-title']);
  page.reloadIcloud();
}

const SYNC_STATES = Object.freeze(['updating', 'waiting', 'auth_failed']);

async function icloudSync(page) {
  if (page.calendar.icloud.busy || !page.calendar.icloud.row) return;
  setCalendar(page, 'icloud', { busy: 'sync' }, '');
  const { data, error } = await syncIcloud();
  if (!alive(page)) return;
  if (error === 'not_connected') { setCalendar(page, 'icloud', { busy: '', row: null }, 'iCloud Calendar is not connected any more.'); return; }
  if (error) { afterFailure(page, 'icloud', error, 'Could not update. Try again.'); return; }
  const row = page.calendar.icloud.row;
  const status = SYNC_STATES.includes(data?.state) ? data.state : row?.status;
  // A run the server has just taken began now: the time read earlier belongs to an older run.
  const began = status === 'updating' ? { sync_started_at: new Date().toISOString() } : {};
  setCalendar(page, 'icloud', { busy: '', row: row ? { ...row, status, ...began } : row }, status === 'updating' ? 'Updating your calendar.' : '');
  page.reloadIcloud(); // reads what the server holds now, and looks again while the update runs
}

const DISCONNECTED = Object.freeze({
  kept: 'Disconnected. The Trippy calendar stays in iCloud and is no longer updated.',
  removed: 'Disconnected. The Trippy calendar was removed from iCloud.',
  left: 'Disconnected. The Trippy calendar could not be removed from iCloud. You can delete it in the Calendar app.',
});

/**
 * Two questions, one after the other: the shared confirm dialog has one confirm button and no tick box.
 * The second is only about the calendar, and leaving it by Escape keeps the calendar, the answer that removes nothing.
 */
async function icloudDisconnect(page) {
  if (page.calendar.icloud.busy || !isOnline()) { page.refresh(); return; }
  const yes = await confirmDialog({
    title: 'Disconnect iCloud Calendar?',
    body: 'Trippy deletes your Apple ID and the password from its server and stops updating the calendar.',
    confirmLabel: 'Disconnect',
    danger: true,
  });
  if (!yes || !alive(page)) return;
  const removeCalendar = await confirmDialog({
    title: 'Remove the Trippy calendar from iCloud too?',
    body: 'Remove it, and your trips leave the calendar on every device.\nKeep it, and they stay as they are now and are no longer updated.',
    confirmLabel: 'Remove it',
    cancelLabel: 'Keep it',
    danger: true,
  });
  if (!alive(page)) return;
  setCalendar(page, 'icloud', { busy: 'disconnect' }, '');
  const { data, error } = await disconnectIcloud({ removeCalendar });
  if (!alive(page)) return;
  if (error && error !== 'not_connected') { afterFailure(page, 'icloud', error, 'Could not disconnect. You are still connected. Try again.'); return; }
  const said = !removeCalendar ? DISCONNECTED.kept : data?.calendarRemoved ? DISCONNECTED.removed : DISCONNECTED.left;
  setCalendar(page, 'icloud', { busy: '', row: null, form: false, appleId: '', consent: false }, said);
  focusFirst(page, ['st-icloud-open']);
}

// ---- Account ----

async function signOutNow(page) {
  if (!isOnline()) { page.refresh(); return; }
  try {
    const { signOut } = await import('../auth/auth.js');
    setIcloudFlag(null, false); // the lazy calendar update belongs to the account that is leaving
    await signOut(); // ends with a page load
  } catch (e) {
    logger.error('ui', 'Sign out failed from Settings', { error: e?.message });
    showToast('Could not sign out. Try again.', 'error');
  }
}

function sayAccount(page, message) {
  page.accountMessage = message;
  page.refresh();
}

const ACCOUNT_NOT_DELETED = Object.freeze({
  'last-admin': 'Your account was not deleted, because you are the only admin. Make another account an admin first, then delete this one.',
  failed: 'Your account was not deleted. It is still here and you are still signed in. Try again.',
});

/**
 * The user deletes their own account (migration 023): the server removes everything in one step, then
 * this device is signed out and cleared of every Trippy key. When the server says no, nothing on the
 * device is touched and the page says the account is still there.
 */
async function deleteAccount(page) {
  if (!isOnline()) { page.refresh(); return; }
  const yes = await confirmDialog({
    title: 'Delete your account?',
    body: 'This deletes your account and everything in it, for good: your profile, your settings and every trip you own.\nA trip you own is deleted for the people you shared it with too.\nThis cannot be undone.',
    confirmLabel: 'Delete my account',
    danger: true,
    typed: 'DELETE',
  });
  if (!yes || !alive(page)) return;
  sayAccount(page, 'Deleting your account');
  const { error } = await deleteMyAccount().catch((e) => ({ error: e?.message || 'failed' }));
  if (error) {
    if (alive(page)) sayAccount(page, ACCOUNT_NOT_DELETED[error] ?? ACCOUNT_NOT_DELETED.failed);
    return;
  }
  // The account is gone whatever happens next, so nothing below may stop the device from being cleared.
  const signedOut = await signOutThisDevice(); // main.js hears the sign-out and redraws the page as signed out
  if (!signedOut) logger.warn('auth', 'The session of a deleted account could not be removed from this device');
  clearDeviceData();
  navigate('/');
  showToast('Your account and everything in it were deleted.', 'success');
}

// ---- Moving around: the chips and Done ----

function jumpTo(page, key) {
  const section = page.root.querySelector(`[data-st-section="${key}"]`);
  if (!section) return;
  section.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  section.querySelector('h2[tabindex]')?.focus({ preventScroll: true });
}

/**
 * Whether Back would stay inside Trippy: the entry before this one is known to be the same document.
 * Only the Navigation API can say so. Without it (older Safari, Firefox and WebViews) the entry
 * before may be another site, so the answer is no and Done goes to the dashboard.
 */
function cameFromInside() {
  try {
    const nav = window.navigation;
    if (!nav?.currentEntry || typeof nav.entries !== 'function') return false;
    const previous = nav.entries()[nav.currentEntry.index - 1];
    if (!previous?.url) return false;
    const url = new URL(previous.url);
    return url.origin === location.origin && url.pathname === location.pathname;
  } catch {
    return false; // the entries could not be read: do not guess
  }
}

/** Done returns to where the user came from (the trip they were on), or to the dashboard when that is not known to be a page of Trippy. */
function done() {
  if (cameFromInside()) window.history.back();
  else navigate('/');
}

/**
 * The Glasses row: opens the guide again. Fetched at the press, as the guide is not part of the
 * Settings download, so offline it may not be there: then a line says so. A guide opened here counts
 * as seen, so the next trip page does not open it a second time.
 */
async function openGlassesGuide(page) {
  if (isSquareMode()) return; // the row is not drawn there; a flip between the draw and the press
  let dialog;
  try {
    dialog = await import('../glasses/intro-dialog.js');
  } catch (e) {
    logger.warn('ui', 'The glasses guide could not be loaded', { error: e?.message });
    showToast('The glasses guide needs a connection.', 'error');
    return;
  }
  if (!alive(page)) return;
  if (dialog.openGlassesIntro({ returnFocus: page.root.querySelector('#st-glasses-intro') })) markIntroSeen(getUser()?.id);
}

const ACTIONS = {
  'retry-profile': (page) => page.reloadProfile(),
  'clear-offline': clearOffline,
  'delete-trips': deleteTrips,
  'notify-enable': enableNotifications,
  'notify-test': testNotification,
  'sign-out': signOutNow,
  'delete-account': deleteAccount,
  'calendar-retry': (page) => page.reloadCalendar(),
  'feed-start': feedStart,
  'feed-copy': feedCopy,
  'feed-reset': feedReset,
  'feed-stop': feedStop,
  'icloud-open': icloudOpen,
  'icloud-cancel': icloudCancel,
  'icloud-connect': icloudConnect,
  'icloud-sync': icloudSync,
  'icloud-disconnect': icloudDisconnect,
  'glasses-intro': openGlassesGuide,
};
const failed = (e) => logger.error('ui', 'A Settings action failed', { error: e?.message });

/** Binds the page root once. */
export function bindActions(page) {
  const { root } = page;
  root.addEventListener('change', (event) => {
    const control = event.target;
    if (!(control instanceof HTMLElement)) return;
    if (control.hasAttribute('data-st-pref')) onPrefChange(page, control);
    else if (control.hasAttribute('data-st-square')) { setSquareOverride(control.value); page.refresh(); }
    else if (control.hasAttribute('data-st-field')) onProfileChange(page, control);
    else if (control.hasAttribute('data-st-calendar')) onFeedRefsChange(page, control).catch(failed);
    else if (control.hasAttribute('data-st-icloud')) onIcloudInput(page);
  });
  // The connect form: Connect follows what is typed, and Enter in a field presses it.
  root.addEventListener('input', (event) => {
    if (event.target instanceof HTMLElement && event.target.hasAttribute('data-st-icloud')) onIcloudInput(page);
  });
  root.addEventListener('keydown', (event) => {
    const field = event.target instanceof HTMLElement && event.target.hasAttribute('data-st-icloud') ? event.target : null;
    if (!field || event.key !== 'Enter' || field.type === 'checkbox') return;
    event.preventDefault();
    icloudConnect(page).catch(failed);
  });
  root.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const jump = target?.closest('[data-st-jump]');
    if (jump) { jumpTo(page, jump.getAttribute('data-st-jump')); return; }
    if (target?.closest('[data-st-done]')) { event.preventDefault(); done(); return; }
    const action = target?.closest('[data-st-action]');
    const run = action && !action.disabled ? ACTIONS[action.getAttribute('data-st-action')] : null;
    if (run) Promise.resolve(run(page)).catch(failed);
  });
  // The chips are one sideways row on a phone: a chip that takes the focus half out of sight is brought in whole.
  root.addEventListener('focusin', (event) => {
    const chip = event.target instanceof Element ? event.target.closest('[data-st-jump]') : null;
    chip?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  // Turning notifications on must happen inside the tap, so the code it needs is fetched ahead.
  if (root.querySelector('[data-st-action="notify-enable"]')) import('../services/generation-manager.js').catch(() => {});
}
