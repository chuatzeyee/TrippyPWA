// The Calendar section's state and wording (js/settings/calendar.js). Written before the code.
import { describe, it, expect, beforeEach } from 'vitest';
import {
  FEED_STATES, ICLOUD_STATES, isAppleDevice, feedState, icloudState, maskAppleId, updatedText, resumeText,
  connectErrorText, canConnect, feedHelp, icloudLines, icloudActions, startCalendar, keepCalendar,
} from './calendar.js';
import { setDisplayPrefs, setLocaleFromFlag } from '../lib/locale.js';

const NOW = new Date(2026, 11, 12, 15, 0).getTime();
const at = (h, m, day = 12) => new Date(2026, 11, day, h, m).toISOString();
const ROW = Object.freeze({ apple_id: 'jamie@icloud.com', status: 'connected', last_sync_at: at(14, 5), last_error: null, next_attempt_at: null, pending: 0 });
const feed = (over = {}) => ({ online: true, load: 'ready', row: null, ...over });
const icloud = (over = {}) => ({ online: true, load: 'ready', row: null, form: false, busy: '', ...over });

beforeEach(() => {
  setDisplayPrefs({ timeFormat: '24h', temperatureUnit: 'C' });
  setLocaleFromFlag('sg');
});

describe('isAppleDevice', () => {
  it('is true for an iPhone, an iPad (also one that names itself a Mac) and a Mac', () => {
    expect(isAppleDevice({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5 })).toBe(true);
    expect(isAppleDevice({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)', platform: 'iPad', maxTouchPoints: 5 })).toBe(true);
    expect(isAppleDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true);
    expect(isAppleDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 0 })).toBe(true);
  });
  it('is false for Android, Windows, Linux and for no facts at all', () => {
    expect(isAppleDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 15; Titan 2)', platform: 'Linux armv81', maxTouchPoints: 5 })).toBe(false);
    expect(isAppleDevice({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', platform: 'Win32' })).toBe(false);
    expect(isAppleDevice({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64)', platform: 'Linux x86_64' })).toBe(false);
    expect(isAppleDevice()).toBe(false);
  });
});

describe('feedState', () => {
  it('names the six states', () => {
    expect(FEED_STATES).toEqual(['loading', 'unavailable', 'offline', 'off', 'on', 'error']);
  });
  it('follows the read: loading, failed, not there yet, no row, a row', () => {
    expect(feedState(feed({ load: 'loading' }))).toBe('loading');
    expect(feedState(feed({ load: 'error' }))).toBe('error');
    expect(feedState(feed({ load: 'unavailable' }))).toBe('unavailable');
    expect(feedState(feed())).toBe('off');
    expect(feedState(feed({ row: { token: 'a'.repeat(64), show_refs: false } }))).toBe('on');
  });
  it('offline with nothing read says so, and a link already read stays on show', () => {
    expect(feedState(feed({ online: false, load: 'loading' }))).toBe('offline');
    expect(feedState(feed({ online: false, load: 'error' }))).toBe('offline');
    expect(feedState(feed({ online: false, load: 'ready' }))).toBe('offline');
    expect(feedState(feed({ online: false, row: { token: 'a'.repeat(64), show_refs: false } }))).toBe('on');
    expect(feedState(feed({ online: false, load: 'unavailable' }))).toBe('unavailable');
  });
  it('reads missing facts as loading', () => {
    expect(feedState()).toBe('loading');
    expect(feedState({ online: true })).toBe('loading');
  });
});

describe('icloudState', () => {
  it('names the eleven states', () => {
    expect(ICLOUD_STATES).toEqual(['loading', 'unavailable', 'offline', 'off', 'form', 'connecting', 'connected', 'updating', 'waiting', 'auth_failed', 'error']);
  });
  it('follows the read when there is no connection row', () => {
    expect(icloudState(icloud({ load: 'loading' }), NOW)).toBe('loading');
    expect(icloudState(icloud({ load: 'unavailable' }), NOW)).toBe('unavailable');
    expect(icloudState(icloud({ load: 'error' }), NOW)).toBe('error');
    expect(icloudState(icloud({ online: false, load: 'loading' }), NOW)).toBe('offline');
    expect(icloudState(icloud(), NOW)).toBe('off');
  });
  it('the form and the request it sends come before the row', () => {
    expect(icloudState(icloud({ form: true }), NOW)).toBe('form');
    expect(icloudState(icloud({ form: true, busy: 'connect' }), NOW)).toBe('connecting');
    expect(icloudState(icloud({ form: true, row: { ...ROW, status: 'auth_failed' } }), NOW)).toBe('form');
  });
  it('follows the status of the row', () => {
    expect(icloudState(icloud({ row: ROW }), NOW)).toBe('connected');
    expect(icloudState(icloud({ row: { ...ROW, status: 'updating' } }), NOW)).toBe('updating');
    expect(icloudState(icloud({ row: ROW, busy: 'sync' }), NOW)).toBe('updating');
    expect(icloudState(icloud({ row: { ...ROW, status: 'auth_failed' } }), NOW)).toBe('auth_failed');
    expect(icloudState(icloud({ row: { ...ROW, status: 'error', last_error: 'calendar_missing' } }), NOW)).toBe('error');
    expect(icloudState(icloud({ row: { ...ROW, status: 'something new' } }), NOW)).toBe('connected');
  });
  it('waits only while the time Apple gave is still ahead', () => {
    expect(icloudState(icloud({ row: { ...ROW, status: 'waiting', next_attempt_at: at(15, 30) } }), NOW)).toBe('waiting');
    expect(icloudState(icloud({ row: { ...ROW, status: 'waiting', next_attempt_at: at(14, 30) } }), NOW)).toBe('connected');
    expect(icloudState(icloud({ row: { ...ROW, status: 'waiting', next_attempt_at: null } }), NOW)).toBe('connected');
    // A password Apple refuses is said first: waiting would never mend it.
    expect(icloudState(icloud({ row: { ...ROW, status: 'auth_failed', next_attempt_at: at(15, 30) } }), NOW)).toBe('auth_failed');
  });
  it('a row already read stays on show offline', () => {
    expect(icloudState(icloud({ online: false, row: ROW }), NOW)).toBe('connected');
  });
});

describe('maskAppleId', () => {
  it('keeps the first letter and the domain', () => {
    expect(maskAppleId('jamie@icloud.com')).toBe('j***@icloud.com');
    expect(maskAppleId('  J@Me.com ')).toBe('J***@Me.com');
  });
  it('is empty for anything that is not an email address', () => {
    expect(maskAppleId('jamie')).toBe('');
    expect(maskAppleId('@icloud.com')).toBe('');
    expect(maskAppleId(null)).toBe('');
  });
});

describe('updatedText and resumeText', () => {
  it('says today, yesterday or the date, with the clock in the chosen format', () => {
    expect(updatedText(at(14, 5), NOW)).toBe('Updated today 14:05');
    expect(updatedText(at(23, 40, 11), NOW)).toBe('Updated yesterday 23:40');
    expect(updatedText(at(9, 0, 3), NOW)).toBe('Updated 3 Dec, 09:00');
    setDisplayPrefs({ timeFormat: '12h' });
    expect(updatedText(at(14, 5), NOW)).toBe('Updated today 2:05 PM');
  });
  it('names the month in words where the home locale writes dates in numbers', () => {
    setLocaleFromFlag('pt');
    const text = updatedText(at(9, 0, 3), NOW);
    expect(text).not.toMatch(/\d+\/\d+/);
    expect(text).toMatch(/^Updated 3 \p{L}+ \p{L}+, 09:00$/u);
  });
  it('is empty without a time', () => {
    expect(updatedText(null, NOW)).toBe('');
    expect(updatedText('soon', NOW)).toBe('');
  });
  it('resumeText is the clock time alone', () => {
    expect(resumeText(at(15, 30))).toBe('15:30');
    expect(resumeText('')).toBe('');
  });
});

describe('connectErrorText', () => {
  it('says each refusal in words', () => {
    expect(connectErrorText('apple_refused')).toBe('Apple did not accept that email and password. Check that it is an app-specific password.');
    expect(connectErrorText('limit')).toBe('Too many tries. Try again in an hour.');
    expect(connectErrorText('unavailable')).toBe('This is not available yet.');
    expect(connectErrorText('failed')).toBe('Could not connect. Try again.');
    expect(connectErrorText('consent')).toBe('Could not connect. Try again.');
    expect(connectErrorText(undefined)).toBe('Could not connect. Try again.');
  });
});

describe('canConnect', () => {
  it('needs both fields and the tick', () => {
    expect(canConnect({ appleId: 'jamie@icloud.com', appPassword: 'abcd-efgh-ijkl-mnop', consent: true })).toBe(true);
    expect(canConnect({ appleId: ' ', appPassword: 'abcd-efgh-ijkl-mnop', consent: true })).toBe(false);
    expect(canConnect({ appleId: 'jamie@icloud.com', appPassword: '', consent: true })).toBe(false);
    expect(canConnect({ appleId: 'jamie@icloud.com', appPassword: 'abcd-efgh-ijkl-mnop', consent: false })).toBe(false);
    expect(canConnect()).toBe(false);
  });
});

describe('feedHelp', () => {
  it('off: says how it stays up to date and who can read it', () => {
    const text = feedHelp('off', { apple: false }).join(' ');
    expect(text).toContain('keeps itself up to date from a private link');
    expect(text).toContain('Anyone who has the link can read your trips.');
  });
  it('on, on an Apple device: iCloud as the account, Remove Alarms, and who decides how often', () => {
    const text = feedHelp('on', { apple: true }).join(' ');
    expect(feedHelp('on', { apple: true })).toEqual([
      'Tap Add to Calendar, then Subscribe.',
      'On the next screen, choose iCloud as the account so your Mac shows it too, and leave Remove Alarms off so alerts arrive.',
      'The Calendar app decides how often it updates.',
    ]);
    expect(text).not.toContain('Google');
  });
  it('on, elsewhere: Google Calendar from a computer, about once a day', () => {
    const text = feedHelp('on', { apple: false }).join(' ');
    expect(text).toContain('Google Calendar adds it from a computer and updates about once a day.');
    expect(text).not.toContain('Remove Alarms');
  });
  it('the states with nothing to set up say why', () => {
    expect(feedHelp('unavailable', {})).toEqual(['This is not available yet.']);
    expect(feedHelp('offline', {})).toEqual(['This needs a connection.']);
    expect(feedHelp('error', {})).toEqual(['Your calendar link could not be loaded.']);
    expect(feedHelp('loading', {})).toEqual([]);
  });
  it('never uses the words of the trade', () => {
    for (const state of FEED_STATES) for (const apple of [true, false]) expect(feedHelp(state, { apple }).join(' ')).not.toMatch(/caldav|\bics\b|token|feed|sync|endpoint/i);
  });
});

describe('icloudLines', () => {
  const lines = (over, more = {}) => icloudLines(icloud({ row: { ...ROW, ...over }, ...more }), NOW);
  it('off: what Trippy does, in plain sentences', () => {
    expect(icloudLines(icloud(), NOW)).toEqual([
      'Trippy adds a calendar named Trippy to your iCloud and keeps it up to date.',
      'It carries alerts for trains, flights and bookings.',
      'Use this or the link above, not both. With both on, each trip shows twice.',
    ]);
  });
  it('connected: who, when, and what is still to write', () => {
    expect(lines({})).toEqual(['Connected as j***@icloud.com', 'Updated today 14:05']);
    expect(lines({ pending: 3 })).toEqual(['Connected as j***@icloud.com', 'Updated today 14:05', '3 events still to write']);
    expect(lines({ pending: 1 })).toEqual(['Connected as j***@icloud.com', 'Updated today 14:05', '1 event still to write']);
    expect(lines({ last_sync_at: null })).toEqual(['Connected as j***@icloud.com']);
    expect(lines({ apple_id: '' })).toEqual(['Connected', 'Updated today 14:05']);
  });
  it('updating, waiting, a refused password and a failed update each say so', () => {
    expect(lines({ status: 'updating' })).toEqual(['Connected as j***@icloud.com', 'Updating your calendar now.']);
    expect(lines({ status: 'waiting', next_attempt_at: at(15, 30) })).toEqual(['Connected as j***@icloud.com', 'Apple asked Trippy to wait. Updating carries on at about 15:30.']);
    expect(lines({ status: 'waiting', next_attempt_at: at(15, 30), pending: 3 })).toEqual(['Connected as j***@icloud.com', '3 events still to write', 'Apple asked Trippy to wait. Updating carries on at about 15:30.']);
    expect(lines({ status: 'auth_failed' })).toEqual(['Apple no longer accepts the password. Connect again with a new one.']);
    expect(lines({ status: 'error', last_error: 'calendar_missing' })).toEqual(['Connected as j***@icloud.com', 'The last update did not finish. Try again.']);
  });
  it('the states with nothing to connect say why', () => {
    expect(icloudLines(icloud({ load: 'unavailable' }), NOW)).toEqual(['This is not available yet.']);
    expect(icloudLines(icloud({ online: false, load: 'loading' }), NOW)).toEqual(['This needs a connection.']);
    expect(icloudLines(icloud({ load: 'error' }), NOW)).toEqual(['Your iCloud Calendar details could not be loaded.']);
    expect(icloudLines(icloud({ load: 'loading' }), NOW)).toEqual([]);
  });
  it('never shows the whole Apple ID, a raw error code or a word of the trade', () => {
    for (const status of ['connected', 'updating', 'waiting', 'auth_failed', 'error']) {
      const text = lines({ status, last_error: 'calendar_missing', next_attempt_at: at(15, 30) }).join(' ');
      expect(text).not.toContain('jamie');
      expect(text).not.toContain('calendar_missing');
      expect(text).not.toMatch(/caldav|\bics\b|token|feed|sync|endpoint/i);
    }
  });
});

describe('icloudActions', () => {
  const keys = (state, more) => icloudActions(state, more).map((action) => action.key);
  it('each state has its buttons, and at most one primary', () => {
    expect(keys('off')).toEqual(['icloud-open']);
    expect(keys('connected')).toEqual(['icloud-sync', 'icloud-disconnect']);
    expect(keys('updating')).toEqual(['icloud-sync', 'icloud-disconnect']);
    expect(keys('waiting')).toEqual(['icloud-disconnect']);
    expect(keys('auth_failed')).toEqual(['icloud-open', 'icloud-disconnect']);
    expect(keys('error')).toEqual(['icloud-sync', 'icloud-disconnect']);
    expect(keys('error', { row: false })).toEqual(['calendar-retry']);
    for (const state of ['loading', 'unavailable', 'offline', 'form', 'connecting']) expect(keys(state)).toEqual([]);
    for (const state of ICLOUD_STATES) expect(icloudActions(state).filter((action) => action.primary).length).toBeLessThanOrEqual(1);
  });
  it('labels them verb first', () => {
    expect(icloudActions('off')[0].label).toBe('Connect iCloud Calendar');
    expect(icloudActions('auth_failed')[0]).toMatchObject({ label: 'Connect again', primary: true });
    expect(icloudActions('connected').map((action) => action.label)).toEqual(['Update now', 'Disconnect']);
  });
  it('Update now is off while an update runs, and everything that writes is off offline or while busy', () => {
    expect(icloudActions('updating')[0].disabled).toBe(true);
    expect(icloudActions('connected')[0].disabled).toBe(false);
    expect(icloudActions('connected', { online: false }).every((action) => action.disabled)).toBe(true);
    expect(icloudActions('connected', { busy: 'disconnect' }).every((action) => action.disabled)).toBe(true);
  });
});

describe('an update that never reported back', () => {
  const stuck = (minutes) => icloud({ row: { ...ROW, status: 'updating', sync_started_at: new Date(NOW - minutes * 60000).toISOString() } });
  it('is still updating inside three minutes, and without a start time', () => {
    expect(icloudState(stuck(2), NOW)).toBe('updating');
    expect(icloudState(icloud({ row: { ...ROW, status: 'updating', sync_started_at: null } }), NOW)).toBe('updating');
    expect(icloudState(icloud({ row: { ...ROW, status: 'updating' } }), NOW)).toBe('updating');
  });
  it('after three minutes it is an update that did not finish, and Update now is back', () => {
    expect(icloudState(stuck(4), NOW)).toBe('error');
    expect(icloudLines(stuck(4), NOW)).toEqual(['Connected as j***@icloud.com', 'The last update did not finish. Try again.']);
    expect(icloudActions(icloudState(stuck(4), NOW))[0]).toMatchObject({ key: 'icloud-sync', disabled: false });
  });
  it('a request of this page that is on its way stays updating', () => {
    expect(icloudState({ ...stuck(4), busy: 'sync' }, NOW)).toBe('updating');
  });
});

describe('startCalendar and keepCalendar', () => {
  const START = {
    feed: { load: 'loading', row: null, busy: '', refs: '' },
    icloud: { load: 'loading', row: null, form: false, busy: '', appleId: '', consent: false, error: '' },
    message: '', feedMessage: '',
  };
  const LINK = { token: 'ab'.repeat(32), show_refs: false };
  it('is the state before anything is read: both parts loading, nothing open, nothing typed', () => {
    expect(startCalendar()).toEqual(START);
    expect(startCalendar()).not.toBe(startCalendar());
  });
  it('keeps what was read for this account, so a later visit without a connection still shows the link', () => {
    const read = { ...START, feed: { ...START.feed, load: 'ready', row: LINK }, icloud: { ...START.icloud, load: 'ready', row: ROW } };
    const kept = keepCalendar(null, 'user-1', read);
    expect(kept).toEqual({ user: 'user-1', feed: LINK, icloud: ROW });
    const again = startCalendar(kept, 'user-1');
    expect(again.feed).toEqual({ ...START.feed, row: LINK });
    expect(again.icloud.row).toEqual(ROW);
    expect(feedState({ online: false, ...again.feed })).toBe('on');
  });
  it('gives nothing to another account, and nothing without one', () => {
    const kept = { user: 'user-1', feed: LINK, icloud: ROW };
    expect(startCalendar(kept, 'user-2')).toEqual(START);
    expect(startCalendar(kept, '')).toEqual(START);
    expect(keepCalendar(kept, '', START)).toBeNull();
    expect(keepCalendar(kept, 'user-2', START)).toEqual({ user: 'user-2', feed: null, icloud: null });
  });
  it('a part that was not read keeps what it had; a part read as empty forgets it', () => {
    const kept = { user: 'user-1', feed: LINK, icloud: ROW };
    expect(keepCalendar(kept, 'user-1', START)).toEqual(kept);
    const off = { ...START, feed: { ...START.feed, load: 'ready', row: null }, icloud: { ...START.icloud, load: 'error', row: null } };
    expect(keepCalendar(kept, 'user-1', off)).toEqual({ user: 'user-1', feed: null, icloud: ROW });
    expect(kept.feed).toBe(LINK); // a new object, the old one untouched
  });
});
