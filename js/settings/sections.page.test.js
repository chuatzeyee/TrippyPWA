// The Settings page as markup, second half (blueprint 6.4 to 6.7, 5.2): Trips, Notifications, Data,
// Account, About, the status line under the title and the page frame. Owner: F12.
import { describe, it, expect, beforeEach } from 'vitest';
import {
  SECTIONS, settingsPageHtml, syncStatusText, savedAtText, entryBuildId,
  tripsSectionHtml, notificationsSectionHtml, calendarSectionHtml, dataSectionHtml, accountSectionHtml, aboutSectionHtml,
} from './sections.js';
import { DEFAULT_PREFS } from '../lib/prefs.js';
import { setDisplayPrefs, setLocaleFromFlag } from '../lib/locale.js';
import { NOTIFY_STATES, notificationRow } from './notify.js';
import {
  BANNED, CAL_NOW, ERROR, FEED_URLS, ICLOUD_ROW, KEYS, LOADING, OFFLINE, VARIANTS, byId, byIdHtml, calendar, calendarOn, state, textOf, walk,
} from './sections.test-kit.js';

beforeEach(() => {
  setDisplayPrefs({ timeFormat: '12h', temperatureUnit: 'C' });
  setLocaleFromFlag('sg');
});

describe('trips', () => {
  it('has the three switches with their prefs, labels and helper lines', () => {
    const html = tripsSectionHtml(state({ prefs: { ...DEFAULT_PREFS, autoOpenNextDay: false } }));
    const els = walk(html);
    const boxes = els.filter((el) => el.tag === 'input' && el.attrs.type === 'checkbox');
    expect(boxes.map((el) => el.attrs['data-st-pref'])).toEqual(['openTodayFirst', 'autoOpenNextDay', 'showVenuePhotos']);
    expect(boxes.map((el) => el.attrs.checked === true)).toEqual([true, false, true]);
    const text = textOf(html);
    expect(text).toContain("Open today's plan first when a trip is live");
    expect(text).toContain('Whole trip links always open at the top.');
    expect(text).toContain('Open the next day as I scroll');
    expect(text).toContain('Show venue photos');
    expect(text).toContain('On the trip page: stops, day thumbnails and areas. Cover photos stay, and the PDF export always includes photos.');
  });
  it('a helper line describes its switch', () => {
    const els = walk(tripsSectionHtml(state()));
    const box = byId(els, 'st-open-today');
    expect(byId(els, box.attrs['aria-describedby']).text.trim()).toBe('Whole trip links always open at the top.');
  });
  it('works the same offline', () => {
    expect(tripsSectionHtml(OFFLINE())).toBe(tripsSectionHtml(state({ online: false })));
    expect(walk(tripsSectionHtml(OFFLINE())).filter((el) => el.attrs.disabled)).toEqual([]);
  });
});

describe('notifications', () => {
  it.each(NOTIFY_STATES)('state %s shows its sentence and its button, or none', (name) => {
    const html = notificationsSectionHtml(state({ notify: { state: name, message: '' } }));
    const row = notificationRow(name);
    expect(textOf(html)).toContain('Tell me when a trip is ready');
    expect(textOf(html)).toContain(row.text);
    const buttons = walk(html).filter((el) => el.tag === 'button');
    expect(buttons.map((el) => el.attrs['data-st-action'])).toEqual(row.action ? [row.action.key] : []);
    if (row.action) expect(buttons[0].text.trim()).toBe(row.action.label);
  });
  it('has a status line for the result of a test', () => {
    const els = walk(notificationsSectionHtml(state({ notify: { state: 'granted', message: 'Test notification sent.' } })));
    const status = byId(els, 'st-notify-status');
    expect(status.attrs.role).toBe('status');
    expect(status.children.map((el) => el.text.trim())).toEqual(['Test notification sent.']);
    // The live region is in the page before it has anything to say.
    const quiet = byId(walk(notificationsSectionHtml(state())), 'st-notify-status');
    expect(quiet.attrs.role).toBe('status');
    expect(quiet.children).toEqual([]);
  });
});

describe('calendar', () => {
  const draw = (cal, over = {}) => calendarSectionHtml(state({ calendar: cal, ...over }));
  const actionsOf = (html) => walk(html).filter((el) => el.attrs['data-st-action']).map((el) => el.attrs['data-st-action']);
  const primaries = (html) => walk(html).filter((el) => String(el.attrs.class ?? '').split(' ').includes('ui-btn--primary'));
  const partHtml = (html, name) => html.slice(html.indexOf(`data-st-part="${name}"`), html.indexOf('data-st-part="', html.indexOf(`data-st-part="${name}"`) + 20));
  const connected = (row = {}, more = {}) => calendar({ icloud: { row: { ...ICLOUD_ROW, ...row }, ...more } });
  const FORM = calendar({ icloud: { form: true } });

  it('has the same five parts in every state: the link and its live region, iCloud Calendar and its live region, the glasses guide', () => {
    const states = [calendar(), calendarOn(), calendarOn({ apple: true }), FORM, connected(), connected({ status: 'waiting' }), LOADING().calendar, ERROR().calendar,
      calendar({ feed: { load: 'unavailable' }, icloud: { load: 'unavailable' } })];
    for (const cal of states) {
      const parts = walk(draw(cal)).filter((el) => el.attrs['data-st-part']).map((el) => el.attrs['data-st-part']);
      expect(parts).toEqual(['calendar-link', 'feed-status', 'calendar-icloud', 'calendar-status', 'calendar-glasses']);
    }
    expect(walk(calendarSectionHtml({ ...state(), calendar: undefined })).filter((el) => el.attrs['data-st-part'])).toHaveLength(5);
  });
  it('ends with one quiet row that opens the glasses guide again', () => {
    const row = partHtml(draw(calendar()), 'calendar-glasses');
    expect(textOf(row)).toContain('Glasses');
    expect(textOf(row)).toContain('See your trip on Even G2 glasses.');
    expect(walk(row).filter((el) => el.tag === 'button').map((el) => [el.attrs['data-st-action'], el.attrs.id, el.text.trim()])).toEqual([['glasses-intro', 'st-glasses-intro', 'Open the glasses guide']]);
    expect(primaries(row)).toEqual([]);
  });
  it('leaves the glasses row out in square layout, where the guide never opens', () => {
    const square = draw(calendar(), { square: { override: 'on', active: true } });
    expect(walk(square).filter((el) => el.attrs['data-st-part']).map((el) => el.attrs['data-st-part'])).toEqual(['calendar-link', 'feed-status', 'calendar-icloud', 'calendar-status']);
    expect(actionsOf(square)).not.toContain('glasses-intro');
  });
  it('off: the two labels, what each does, one primary button and a quiet second one', () => {
    const html = draw(calendar());
    const text = textOf(html);
    expect(text).toContain('Show my trips in my calendar');
    expect(text).toContain('Your calendar app keeps itself up to date from a private link. Anyone who has the link can read your trips.');
    expect(text).toContain('Write my trips into iCloud Calendar');
    expect(text).toContain('Trippy adds a calendar named Trippy to your iCloud and keeps it up to date. It carries alerts for trains, flights and bookings. Use this or the link above, not both. With both on, each trip shows twice.');
    expect(actionsOf(html)).toEqual(['feed-start', 'icloud-open', 'glasses-intro']);
    expect(primaries(html).map((el) => el.text.trim())).toEqual(['Set up my calendar']);
    expect(walk(html).find((el) => el.attrs['data-st-action'] === 'icloud-open').text.trim()).toBe('Connect iCloud Calendar');
  });
  it('on, on an Apple device: a real webcal anchor is the one primary action', () => {
    const html = draw(calendarOn({ apple: true }));
    const add = byId(walk(html), 'st-feed-add');
    expect(add.tag).toBe('a');
    expect(add.attrs.href).toBe(FEED_URLS.webcal);
    expect(add.attrs.target).toBeUndefined(); // the tap itself opens the calendar app
    expect(add.text.trim()).toBe('Add to Calendar');
    expect(primaries(partHtml(html, 'calendar-link')).map((el) => el.attrs.id)).toEqual(['st-feed-add']);
    expect(textOf(html)).toContain('Tap Add to Calendar, then Subscribe. On the next screen, choose iCloud as the account so your Mac shows it too, and leave Remove Alarms off so alerts arrive. The Calendar app decides how often it updates.');
    expect(html).not.toContain('calendar.google.com');
  });
  it('on, elsewhere: Copy link is the primary action, with a link to Google Calendar', () => {
    const html = draw(calendarOn());
    const els = walk(html);
    expect(byId(els, 'st-feed-add')).toBeUndefined();
    expect(primaries(partHtml(html, 'calendar-link')).map((el) => [el.attrs['data-st-action'], el.text.trim()])).toEqual([['feed-copy', 'Copy link']]);
    const google = byId(els, 'st-feed-google');
    expect(google.tag).toBe('a');
    expect(google.attrs.href).toBe(FEED_URLS.google.replace(/&/g, '&amp;'));
    expect(google.attrs.rel).toBe('noopener noreferrer');
    expect(google.text.trim()).toBe('Open Google Calendar');
    expect(textOf(html)).toContain('Google Calendar adds it from a computer and updates about once a day.');
  });
  it('on, always: the link in a read-only field, the references switch off, Reset link and Turn off', () => {
    for (const apple of [true, false]) {
      const html = draw(calendarOn({ apple }));
      const els = walk(html);
      const field = byId(els, 'st-feed-url');
      expect(field.attrs.readonly).toBe(true);
      expect(field.attrs.value).toBe(FEED_URLS.https);
      expect(byId(els, field.attrs['aria-labelledby']).text.trim()).toBe('My calendar link'); // words, not a second target beside the field
      const refs = byId(els, 'st-feed-refs');
      expect(refs.attrs.role).toBe('switch');
      expect(refs.attrs.checked).toBeUndefined();
      expect(byId(els, refs.attrs['aria-describedby']).text.trim()).toBe('Booking references are left out unless this is on.');
      expect(actionsOf(partHtml(html, 'calendar-link'))).toEqual(['feed-copy', 'feed-reset', 'feed-stop']);
      expect(byId(els, 'st-feed-stop').attrs.class).toContain('st-btn--danger');
      expect(textOf(html)).toContain('Anyone who has this link can read your trips.');
    }
    const on = byId(walk(draw(calendarOn({ feed: { row: { token: 'x', show_refs: true } } }))), 'st-feed-refs');
    expect(on.attrs.checked).toBe(true);
  });
  it('the references switch says how its save went, beside it', () => {
    const quiet = byId(walk(draw(calendarOn())), 'st-feed-refs-status');
    expect(quiet).toMatchObject({ attrs: { role: 'status' }, text: '' });
    const failed = byId(walk(draw(calendarOn({ feed: { row: { token: 'x', show_refs: false }, refs: 'error' } }))), 'st-feed-refs-status');
    expect(failed).toMatchObject({ attrs: { 'data-kind': 'error' }, text: 'Could not save. Try again.' });
    expect(byId(walk(draw(calendarOn({ feed: { row: { token: 'x', show_refs: true }, refs: 'saved' } }))), 'st-feed-refs-status').text).toBe('Saved');
  });
  it('escapes the addresses, and draws no link for an address that is not one', () => {
    const urls = { https: 'https://x.co/a"><b>', webcal: 'webcal://x.co/a"><b>', google: 'https://calendar.google.com/calendar/r?cid=a"><b>' };
    const html = draw(calendarOn({ apple: true, urls }));
    expect(html).not.toContain('"><b>');
    expect(html).toContain('webcal://x.co/a&quot;&gt;&lt;b&gt;');
    const bad = draw(calendarOn({ apple: true, urls: { https: 'javascript:1', webcal: 'javascript:1', google: 'javascript:1' } }));
    expect(bad).not.toContain('javascript:');
    expect(actionsOf(partHtml(bad, 'calendar-link'))).toEqual(['calendar-retry']);
  });
  it('while a request runs, or offline, what writes is off', () => {
    expect(byId(walk(draw(calendar({ feed: { busy: 'start' } }))), 'st-feed-start')).toMatchObject({ attrs: { disabled: true }, text: 'Setting up' });
    for (const html of [draw(calendarOn({ feed: { row: { token: 'x', show_refs: false }, busy: 'reset' } })), draw(calendarOn(), { online: false })]) {
      const els = walk(html);
      for (const id of ['st-feed-refs', 'st-feed-reset', 'st-feed-stop']) expect(byId(els, id).attrs.disabled, id).toBe(true);
      expect(byId(els, 'st-feed-copy').attrs.disabled).toBeUndefined(); // copying needs no server
    }
  });
  it('loading, offline, not there yet and a failed read each say so, with Try again only after a failure', () => {
    expect(textOf(draw(LOADING().calendar))).toContain('Loading');
    expect(actionsOf(draw(LOADING().calendar))).toEqual(['glasses-intro']); // the guide needs nothing that is read
    const offline = calendarSectionHtml(OFFLINE());
    expect(textOf(offline).match(/This needs a connection\./g)).toHaveLength(2);
    expect(actionsOf(offline)).toEqual(['glasses-intro']);
    const missing = draw(calendar({ feed: { load: 'unavailable' }, icloud: { load: 'unavailable' } }));
    expect(textOf(missing).match(/This is not available yet\./g)).toHaveLength(2);
    expect(actionsOf(missing)).toEqual(['glasses-intro']);
    const failed = calendarSectionHtml(ERROR());
    expect(textOf(failed)).toContain('Your calendar link could not be loaded.');
    expect(textOf(failed)).toContain('Your iCloud Calendar details could not be loaded.');
    expect(walk(failed).filter((el) => el.attrs['data-st-action'] === 'calendar-retry').map((el) => el.attrs.id)).toEqual(['st-feed-retry', 'st-icloud-retry']);
  });
  it('the form: two labelled fields, the how-to, what Trippy keeps, the tick and two buttons', () => {
    const html = draw(FORM);
    const els = walk(html);
    const id = byId(els, 'st-icloud-id');
    expect(id.attrs).toMatchObject({ type: 'email', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
    const secret = byId(els, 'st-icloud-password');
    expect(secret.attrs).toMatchObject({ type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
    expect(secret.attrs.value).toBeUndefined();
    expect(byId(els, id.attrs['aria-labelledby']).text.trim()).toBe('Apple ID email');
    expect(byId(els, secret.attrs['aria-labelledby']).text.trim()).toBe('App-specific password');
    expect(els.filter((el) => el.tag === 'li' && el.parents.at(-1).tag === 'ol')).toHaveLength(3);
    const text = textOf(html);
    expect(text).toContain('Open account.apple.com .');
    expect(text).toContain('Choose Sign-In and Security, then App-Specific Passwords.');
    expect(text).toContain('Create one named Trippy and paste it here.');
    expect(els.filter((el) => el.tag === 'a').map((el) => [el.attrs.href, el.attrs.rel])).toEqual([['https://account.apple.com', 'noopener noreferrer']]);
    // Exact: the password is encrypted, the Apple ID is not.
    expect(text).toContain('Trippy stores your Apple ID and this password on its server. The password is encrypted. Trippy uses them only to write its own calendar.');
    expect(text).not.toMatch(/Apple ID and this password on its server, encrypted/);
    expect(text).toContain('An app-specific password is not limited to calendars. It can also reach your iCloud mail and contacts.');
    expect(text).toContain('Never enter your main Apple Account password here.');
    expect(text).toContain('Disconnect deletes the password from Trippy. You can also remove it at account.apple.com.');
    const tick = byId(els, 'st-icloud-consent');
    expect(tick.attrs).toMatchObject({ type: 'checkbox', required: true });
    expect(tick.attrs.checked).toBeUndefined();
    expect(text).toContain('I agree that Trippy stores this password to write my trips into my iCloud calendar');
    const buttons = walk(partHtml(html, 'calendar-icloud')).filter((el) => el.tag === 'button').map((el) => [el.attrs['data-st-action'], el.text.trim(), el.attrs.disabled === true]);
    expect(buttons).toEqual([['icloud-connect', 'Connect', true], ['icloud-cancel', 'Cancel', false]]);
    expect(primaries(partHtml(html, 'calendar-icloud')).map((el) => el.attrs.id)).toEqual(['st-icloud-connect']);
  });
  it('the form says how to get the password before it asks for it, and warns at the field', () => {
    const html = draw(FORM);
    const order = ['st-icloud-steps-title', 'id="st-icloud-id"', 'id="st-icloud-password"', 'id="st-icloud-keeps"', 'id="st-icloud-consent"', 'id="st-icloud-need"', 'id="st-icloud-connect"'].map((mark) => html.indexOf(mark));
    expect(order.every((at) => at > 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    const els = walk(html);
    const secret = byId(els, 'st-icloud-password');
    expect(secret.attrs['aria-describedby']).toBe('st-icloud-password-help');
    expect(secret.attrs['aria-invalid']).toBeUndefined();
    expect(byId(els, 'st-icloud-password-help').text.trim()).toBe('Not your main Apple Account password. Use the one you made in step 3.');
  });
  it('Connect says why it is off', () => {
    const els = walk(draw(FORM));
    expect(byId(els, 'st-icloud-need').text.trim()).toBe('Fill in both fields and tick the box to connect.');
    expect(byId(els, 'st-icloud-connect').attrs['aria-describedby']).toBe('st-icloud-need');
    const busy = walk(draw(calendar({ icloud: { form: true, busy: 'connect' } })));
    expect(byId(busy, 'st-icloud-need')).toBeUndefined();
    expect(byId(busy, 'st-icloud-connect').attrs['aria-describedby']).toBeUndefined();
  });
  it('a refused try says why under the password field, which is marked and described by it', () => {
    const quiet = byId(walk(draw(FORM)), 'st-icloud-error');
    expect(quiet).toMatchObject({ attrs: { role: 'alert' }, text: '' });
    const html = draw(calendar({ icloud: { form: true, appleId: 'jamie@icloud.com', consent: true, error: 'Too many <tries>.' } }));
    const els = walk(html);
    expect(html).toContain('Too many &lt;tries&gt;.');
    expect(byId(els, 'st-icloud-error').attrs).toMatchObject({ role: 'alert', 'data-kind': 'error' });
    const secret = byId(els, 'st-icloud-password');
    expect(secret.attrs['aria-invalid']).toBe('true');
    expect(secret.attrs['aria-describedby']).toBe('st-icloud-password-help st-icloud-error');
    expect(html.indexOf('id="st-icloud-error"')).toBeGreaterThan(html.indexOf('id="st-icloud-password"'));
    expect(html.indexOf('id="st-icloud-error"')).toBeLessThan(html.indexOf('id="st-icloud-keeps"'));
    expect(byId(els, 'st-calendar-status').children).toEqual([]);
  });
  it('the form keeps the Apple ID and the tick of a failed try, escaped, and never a password', () => {
    const html = draw(calendar({ icloud: { form: true, appleId: 'a"b@icloud.com', consent: true } }));
    const els = walk(html);
    expect(byId(els, 'st-icloud-id').attrs.value).toBe('a&quot;b@icloud.com');
    expect(byId(els, 'st-icloud-consent').attrs.checked).toBe(true);
    expect(byId(els, 'st-icloud-password').attrs.value).toBeUndefined();
    expect(byId(els, 'st-icloud-connect').attrs.disabled).toBe(true); // the password is empty again
  });
  it('connecting: the fields and both buttons are off and the button says so', () => {
    const els = walk(draw(calendar({ icloud: { form: true, busy: 'connect', appleId: 'jamie@icloud.com', consent: true } })));
    for (const id of ['st-icloud-id', 'st-icloud-password', 'st-icloud-consent', 'st-icloud-connect', 'st-icloud-cancel']) expect(byId(els, id).attrs.disabled, id).toBe(true);
    expect(byId(els, 'st-icloud-connect').text.trim()).toBe('Connecting');
  });
  it('connected: the masked Apple ID, when it was updated, what is left, Update now and Disconnect', () => {
    const html = draw(connected({ pending: 3 }));
    const text = textOf(html);
    expect(text).toContain('Connected as j***@icloud.com');
    expect(text).toContain('Updated today 2:05 PM');
    expect(text).toContain('3 events still to write');
    expect(html).not.toContain('jamie');
    expect(actionsOf(partHtml(html, 'calendar-icloud'))).toEqual(['icloud-sync', 'icloud-disconnect']);
    expect(byId(walk(html), 'st-icloud-disconnect').attrs.class).toContain('st-btn--danger');
  });
  it('waiting says when it carries on; a refused password offers Connect again', () => {
    const waiting = draw(connected({ status: 'waiting', next_attempt_at: new Date(CAL_NOW + 30 * 60000).toISOString() }));
    expect(textOf(waiting)).toContain('Apple asked Trippy to wait. Updating carries on at about 3:30 PM.');
    expect(actionsOf(partHtml(waiting, 'calendar-icloud'))).toEqual(['icloud-disconnect']);
    const owed = textOf(draw(connected({ status: 'waiting', pending: 3, next_attempt_at: new Date(CAL_NOW + 30 * 60000).toISOString() })));
    expect(owed).toContain('3 events still to write');
    const refused = draw(connected({ status: 'auth_failed' }));
    expect(textOf(refused)).toContain('Apple no longer accepts the password. Connect again with a new one.');
    expect(primaries(partHtml(refused, 'calendar-icloud')).map((el) => el.text.trim())).toEqual(['Connect again']);
    const updating = draw(connected({ status: 'updating' }));
    expect(byId(walk(updating), 'st-icloud-sync').attrs.disabled).toBe(true);
  });
  it('says the result of an action in the live region, escaped', () => {
    const status = byId(walk(draw(calendar({ message: 'Your calendar link is ready.' }))), 'st-calendar-status');
    expect(status.attrs.role).toBe('status');
    expect(status.children.map((el) => el.text.trim())).toEqual(['Your calendar link is ready.']);
    expect(byId(walk(draw(calendar())), 'st-calendar-status').children).toEqual([]);
    expect(draw(calendar({ message: '<b>' }))).toContain('&lt;b&gt;');
  });
  it('says the result of an action on the link right under the link, not under iCloud Calendar', () => {
    const html = draw(calendarOn({ feedMessage: 'Link <copied>.' }));
    const status = byId(walk(html), 'st-feed-status');
    expect(status.attrs.role).toBe('status');
    expect(html).toContain('Link &lt;copied&gt;.');
    expect(html.indexOf('id="st-feed-status"')).toBeLessThan(html.indexOf('data-st-part="calendar-icloud"'));
    expect(byId(walk(html), 'st-calendar-status').children).toEqual([]);
    expect(byId(walk(draw(calendarOn())), 'st-feed-status').children).toEqual([]);
  });
  it('keeps the copy rules and the page voice in every state', () => {
    const states = [calendar(), calendarOn(), calendarOn({ apple: true }), FORM, connected({ pending: 2 }), connected({ status: 'waiting', next_attempt_at: new Date(CAL_NOW + 60000).toISOString() }),
      connected({ status: 'auth_failed' }), connected({ status: 'error', last_error: 'calendar_missing' }), connected({ status: 'updating' })];
    for (const cal of states) {
      const html = draw(cal);
      expect(html).not.toMatch(BANNED);
      expect(html).not.toMatch(/\.\.\./);
      expect(html).not.toContain('undefined');
      expect(html).not.toContain('[object');
      expect(textOf(html)).not.toMatch(/caldav|\bics\b|token|\bfeed\b|\bsync|endpoint|calendar_missing/i);
      const ids = walk(html).map((el) => el.attrs.id).filter(Boolean);
      expect(new Set(ids).size).toBe(ids.length);
      for (const button of walk(html).filter((el) => el.tag === 'button')) expect(button.attrs.type).toBe('button');
    }
  });
});

describe('data', () => {
  it('lists the trips saved on this device with when each was saved, titles escaped', () => {
    const html = dataSectionHtml(state());
    const items = walk(html).filter((el) => el.tag === 'li');
    expect(items).toHaveLength(2);
    expect(html).toContain('Porto &amp; the Douro &lt;valley&gt;');
    expect(textOf(html)).toContain('Saved 19 Nov 2026, 10:10 AM');
    expect(textOf(html)).toContain('Saved 18 Nov 2026, 9:05 PM');
  });
  it('an empty list says how a trip gets saved, and "Clear offline copies" is off', () => {
    const html = dataSectionHtml(state({ offlineTrips: [] }));
    const els = walk(html);
    expect(els.filter((el) => el.tag === 'li')).toEqual([]);
    expect(els.filter((el) => el.tag === 'ul')).toEqual([]);
    expect(textOf(html)).toContain('No trips are saved on this device yet. Open a trip while online to keep a copy.');
    expect(els.find((el) => el.attrs['data-st-action'] === 'clear-offline').attrs.disabled).toBe(true);
  });
  it('with saved trips "Clear offline copies" is on, also offline', () => {
    for (const make of [state, OFFLINE]) {
      const clear = walk(dataSectionHtml(make())).find((el) => el.attrs['data-st-action'] === 'clear-offline');
      expect(clear.text.trim()).toBe('Clear offline copies');
      expect(clear.attrs.disabled).toBeUndefined();
    }
  });
  it('"Delete all my trips" is last, destructive, and disabled offline with the reason', () => {
    const online = walk(dataSectionHtml(state()));
    const buttons = online.filter((el) => el.tag === 'button');
    expect(buttons.at(-1).attrs['data-st-action']).toBe('delete-trips');
    expect(buttons.at(-1).text.trim()).toBe('Delete all my trips');
    expect(buttons.at(-1).attrs.disabled).toBeUndefined();
    expect(buttons.at(-1).attrs.class).toContain('st-btn--danger');
    const html = dataSectionHtml(OFFLINE());
    const offline = walk(html).find((el) => el.attrs['data-st-action'] === 'delete-trips');
    expect(offline.attrs.disabled).toBe(true);
    expect(textOf(byIdHtml(html, offline.attrs['aria-describedby']))).toContain('This needs a connection');
  });
  it('says what the delete keeps', () => {
    expect(textOf(dataSectionHtml(state()))).toContain('Trips shared with you stay, and so do your profile and settings.');
  });
  it('shows the result of an action in a status line', () => {
    const els = walk(dataSectionHtml(ERROR()));
    const status = byId(els, 'st-data-status');
    expect(status.attrs.role).toBe('status');
    expect(status.children.map((el) => el.text.trim())).toEqual(['Your trips could not be deleted. Try again.']);
    expect(byId(walk(dataSectionHtml(state())), 'st-data-status').children).toEqual([]);
  });
});

describe('savedAtText', () => {
  it('is the local date and clock time of the copy', () => {
    expect(savedAtText(new Date(2026, 10, 19, 10, 10).toISOString())).toBe('Saved 19 Nov 2026, 10:10 AM');
    setDisplayPrefs({ timeFormat: '24h' });
    expect(savedAtText(new Date(2026, 10, 19, 21, 5).toISOString())).toBe('Saved 19 Nov 2026, 21:05');
  });
  it('is empty when the time is missing or not a time', () => {
    expect(savedAtText(null)).toBe('');
    expect(savedAtText('yesterday')).toBe('');
  });
});

describe('account', () => {
  it('shows the sign-in email, escaped, and Sign out', () => {
    const html = accountSectionHtml(state({ account: { email: 'a<b>@example.com', admin: false } }));
    expect(html).toContain('a&lt;b&gt;@example.com');
    const els = walk(html);
    const out = els.find((el) => el.attrs['data-st-action'] === 'sign-out');
    expect(out.text.trim()).toBe('Sign out');
    expect(out.attrs.disabled).toBeUndefined();
    expect(els.filter((el) => el.tag === 'a')).toEqual([]);
  });
  it('shows the Admin link to an admin only', () => {
    const admin = walk(accountSectionHtml(state({ account: { email: 'avery@example.com', admin: true } }))).filter((el) => el.tag === 'a');
    expect(admin.map((el) => [el.attrs.href, el.text.trim()])).toEqual([['#/admin', 'Admin']]);
  });
  it('without a known email says the device is signed in', () => {
    expect(textOf(accountSectionHtml(state({ account: { email: null, admin: false } })))).toContain('You are signed in on this device.');
  });
  it('"Delete my account" is the last control, destructive, and says what goes and that it cannot be undone', () => {
    const html = accountSectionHtml(state());
    const buttons = walk(html).filter((el) => el.tag === 'button');
    const last = buttons.at(-1);
    expect(last.attrs['data-st-action']).toBe('delete-account');
    expect(last.text.trim()).toBe('Delete my account');
    expect(last.attrs.class).toContain('st-btn--danger');
    expect(last.attrs.disabled).toBeUndefined();
    const help = textOf(byIdHtml(html, last.attrs['aria-describedby']));
    expect(help).toBe('Deletes your account for good: your profile and settings, every trip you own with its photos and share links, your invitations and your usage records. A trip you own is deleted for the people you shared it with too. This cannot be undone.');
    expect(textOf(html)).not.toMatch(/write to|email us|contact/i);
  });
  it('offline, "Delete my account" is off and says why', () => {
    const html = accountSectionHtml(OFFLINE());
    const button = walk(html).find((el) => el.attrs['data-st-action'] === 'delete-account');
    expect(button.attrs.disabled).toBe(true);
    expect(textOf(byIdHtml(html, button.attrs['aria-describedby']))).toContain('This needs a connection.');
  });
  it('shows the result of a delete that did not happen in a status line', () => {
    const message = 'Your account was not deleted. It is still here and you are still signed in. Try again.';
    const status = byId(walk(accountSectionHtml(state({ accountMessage: message }))), 'st-account-status');
    expect(status.attrs.role).toBe('status');
    expect(status.children.map((el) => el.text.trim())).toEqual([message]);
    expect(byId(walk(accountSectionHtml(state())), 'st-account-status').children).toEqual([]);
  });
  it('offline, Sign out is off and says why', () => {
    const html = accountSectionHtml(OFFLINE());
    const out = walk(html).find((el) => el.attrs['data-st-action'] === 'sign-out');
    expect(out.attrs.disabled).toBe(true);
    expect(textOf(html)).toContain('Signing out needs a connection.');
  });
});

describe('about', () => {
  it('shows the build, the photo sources and the two map credits', () => {
    const html = aboutSectionHtml(state({ buildId: 'a1b2c3d4e5f6' }));
    const text = textOf(html);
    expect(text).toContain('Version a1b2c3d4e5f6');
    expect(text).toContain('Photos via Wikimedia Commons');
    expect(text).toContain('Map data © OpenStreetMap contributors');
    expect(text).toContain('World outline: Natural Earth, public domain');
    for (const link of walk(html).filter((el) => el.tag === 'a')) {
      expect(link.attrs.href).toMatch(/^https:\/\//);
      expect(link.attrs.rel).toBe('noopener noreferrer');
    }
  });
  it('escapes the build id and says when it is not known', () => {
    expect(aboutSectionHtml(state({ buildId: '<x>' }))).toContain('&lt;x&gt;');
    expect(textOf(aboutSectionHtml(state({ buildId: '' })))).toContain('Version not known');
  });
});

describe('entryBuildId', () => {
  it('is the hash in the entry file name', () => {
    expect(entryBuildId('/assets/index-BxK3f_9a.js')).toBe('BxK3f_9a');
    expect(entryBuildId('https://example.com/TrippyPWA/assets/index-D4c-Zq1x.js?v=1')).toBe('D4c-Zq1x');
  });
  it('is empty when there is none', () => {
    expect(entryBuildId('/js/main.js')).toBe('');
    expect(entryBuildId(null)).toBe('');
  });
});

describe('syncStatusText', () => {
  it('before the migration: the device only', () => {
    expect(syncStatusText({ remote: 'unavailable', pending: [], online: true })).toBe('Saved on this device');
    expect(syncStatusText({ remote: 'unavailable', pending: ['theme'], online: false })).toBe('Saved on this device');
  });
  it('with the column and nothing pending: the device and the account', () => {
    expect(syncStatusText({ remote: 'available', pending: [], online: true })).toBe('Saved on this device and to your account');
  });
  it('anything else while offline waits for the connection', () => {
    expect(syncStatusText({ remote: 'available', pending: ['theme'], online: false })).toBe('Saved on this device. Syncing when you are back online');
    expect(syncStatusText({ remote: 'unknown', pending: [], online: false })).toBe('Saved on this device. Syncing when you are back online');
  });
  it('anything else while online is on its way', () => {
    expect(syncStatusText({ remote: 'available', pending: ['theme'], online: true })).toBe('Saved on this device. Syncing to your account');
    expect(syncStatusText({ remote: 'unknown', pending: [], online: true })).toBe('Saved on this device. Syncing to your account');
  });
  it('reads missing facts as the cautious line', () => {
    expect(syncStatusText()).toBe('Saved on this device. Syncing to your account');
  });
});

describe('settingsPageHtml', () => {
  it('is the page root with one h1, the Done link, the status line and the nine sections', () => {
    const html = settingsPageHtml(state());
    const els = walk(html);
    const [root] = els;
    expect(root.attrs.class.split(' ')).toContain('st-page');
    expect(root.attrs['data-view']).toBe('settings');
    expect(els.filter((el) => el.tag === 'h1').map((el) => el.text.trim())).toEqual(['Settings']);
    const done = els.find((el) => el.attrs['data-st-done'] !== undefined);
    expect(done.tag).toBe('a');
    expect(done.attrs.href).toBe('#/');
    expect(done.text.trim()).toBe('Done');
    const sync = els.find((el) => el.attrs['data-st-part'] === 'sync');
    expect(sync.attrs.role).toBe('status');
    expect(textOf(html)).toContain('Saved on this device');
    expect(els.filter((el) => el.tag === 'section').map((el) => el.attrs['data-st-section'])).toEqual(KEYS);
    const ids = els.map((el) => el.attrs.id).filter(Boolean);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('has an "On this page" row with one chip per section, in order', () => {
    const els = walk(settingsPageHtml(state()));
    const nav = els.find((el) => el.tag === 'nav');
    expect(byId(els, nav.attrs['aria-labelledby']).text.trim()).toBe('On this page');
    const chips = els.filter((el) => el.attrs['data-st-jump']);
    expect(chips.map((el) => el.attrs['data-st-jump'])).toEqual(KEYS);
    expect(chips.map((el) => el.text.trim())).toEqual(SECTIONS.map((section) => section.title));
    for (const chip of chips) {
      expect(chip.tag).toBe('button');
      expect(chip.attrs['aria-controls'] ?? `st-${chip.attrs['data-st-jump']}`).toBe(`st-${chip.attrs['data-st-jump']}`);
    }
  });
  it('fades the chip row at the edge where it is cut, and starts with the first section marked', () => {
    const els = walk(settingsPageHtml(state()));
    const list = els.find((el) => String(el.attrs.class ?? '').split(' ').includes('st-toc-list'));
    expect(list.attrs['data-st-cut']).toBe('none'); // js/settings/toc.js writes which edge is cut; the sheet fades it
    expect(list.attrs.class.split(' ')).not.toContain('ui-scroll-fade'); // one source for the mask, not two
    const chips = els.filter((el) => el.attrs['data-st-jump']);
    expect(chips.filter((el) => el.attrs['aria-current']).map((el) => [el.attrs['data-st-jump'], el.attrs['aria-current']])).toEqual([[KEYS[0], 'true']]);
  });
  it.each(Object.keys(VARIANTS))('keeps the copy rules, %s state', (variant) => {
    const html = settingsPageHtml(VARIANTS[variant]());
    expect(html).not.toMatch(BANNED);
    expect(html).not.toContain('undefined');
  });
});
