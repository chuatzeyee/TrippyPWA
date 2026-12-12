// CalDAV for iCloud, as data: which hosts may be sent the password, the requests the iCloud
// calendar writer makes (as { method, url, headers, body }, sent by someone else) and readers for
// the two multistatus answers of discovery.
// Pure: plain JS with no runtime APIs beyond URL, TextEncoder and btoa, loadable by Deno, Node and
// the browser. It reads no clock (retryAfterSeconds is given the time), no storage and no network,
// and never changes what it is given.
//
// The rule this module exists for: the Authorization header goes only to https on
// caldav.icloud.com or pNN-caldav.icloud.com, on the default port. Every builder throws
// 'caldav_host' for any other address, and every link read out of an answer from Apple is resolved
// against the request it answers and checked the same way before it is returned, so a hostile or
// broken answer cannot point the next request, and the password with it, somewhere else.
//
// The readers use plain string and regex handling, not an XML parser: they look for one element
// by its local name under any namespace prefix (d:, D:, none) and read the first href inside it.

export const CALDAV_ROOT = 'https://caldav.icloud.com/';
export const RETRY_AFTER = Object.freeze({ fallback: 1800, min: 60, max: 7200 });

const HOST = /^(p\d+-)?caldav\.icloud\.com$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_XML = 100_000; // an answer from iCloud to these two questions is under 2,000 characters
const XML_TYPE = 'application/xml; charset=utf-8';

/** The parsed absolute link, or null. */
function parsed(url) {
  if (typeof url !== 'string' || !url) return null;
  try { return new URL(url); } catch { return null; }
}

/**
 * Whether a link may be sent the password: https, an iCloud CalDAV host, the default port, and no
 * user or password inside the link.
 * @param {unknown} url  an absolute link
 * @returns {boolean}
 */
export function allowedHost(url) {
  const u = parsed(url);
  return Boolean(u) && u.protocol === 'https:' && u.port === '' && u.username === '' && u.password === '' && HOST.test(u.hostname);
}

/** The value of a Basic Authorization header for an Apple ID and an app-specific password (UTF-8). */
export function basicAuth(appleId, password) {
  const bytes = new TextEncoder().encode(`${appleId}:${password}`);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `Basic ${btoa(binary)}`;
}

/** Text for inside an XML element or attribute: the five characters escaped, control characters out. */
export function xmlEscape(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/** A link ending with one slash (a collection). */
export const withSlash = (url) => (String(url).endsWith('/') ? String(url) : `${url}/`);

/** The link as the URL parser writes it, after the checks every request passes; throws 'caldav_auth' or 'caldav_host'. */
function checked(auth, url) {
  if (typeof auth !== 'string' || !/^Basic \S+$/.test(auth)) throw new Error('caldav_auth');
  if (!allowedHost(url)) throw new Error('caldav_host');
  return new URL(url).href;
}

const propfind = (auth, url, prop, namespaces) => ({
  method: 'PROPFIND',
  url: checked(auth, url),
  headers: { Authorization: auth, Depth: '0', 'Content-Type': XML_TYPE },
  body: `<?xml version="1.0" encoding="UTF-8"?>\n<D:propfind xmlns:D="DAV:"${namespaces}><D:prop>${prop}</D:prop></D:propfind>`,
});

/** PROPFIND for the signed-in principal. */
export function principalRequest({ auth, url = CALDAV_ROOT }) {
  return propfind(auth, url, '<D:current-user-principal/>', '');
}

/** PROPFIND on the principal for where its calendars live. */
export function homeSetRequest({ auth, url }) {
  return propfind(auth, url, '<C:calendar-home-set/>', ' xmlns:C="urn:ietf:params:xml:ns:caldav"');
}

/** PROPFIND on one calendar, to learn whether it is still there (207) or was removed (404). */
export function calendarRequest({ auth, url }) {
  return propfind(auth, url, '<D:resourcetype/>', '');
}

/**
 * MKCALENDAR for a new calendar that holds events only.
 * @param {{ auth: string, homeUrl: string, id: string, name?: string, color?: string }} options
 *   id: a UUID, written in upper case as Apple's own calendars are
 */
export function mkcalendarRequest({ auth, homeUrl, id, name = 'Trippy', color = '#EA580CFF' }) {
  const home = checked(auth, homeUrl);
  if (typeof id !== 'string' || !UUID.test(id)) throw new Error('caldav_id');
  return {
    method: 'MKCALENDAR',
    url: `${withSlash(home)}${id.toUpperCase()}/`,
    headers: { Authorization: auth, 'Content-Type': XML_TYPE },
    body: [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<C:mkcalendar xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav" xmlns:A="http://apple.com/ns/ical/">',
      '<D:set><D:prop>',
      `<D:displayname>${xmlEscape(name)}</D:displayname>`,
      `<A:calendar-color>${xmlEscape(color)}</A:calendar-color>`,
      '<C:supported-calendar-component-set><C:comp name="VEVENT"/></C:supported-calendar-component-set>',
      '</D:prop></D:set>',
      '</C:mkcalendar>',
    ].join('\n'),
  };
}

/** The link of one event in a calendar: the uid is one path segment, whatever it holds. Throws 'caldav_uid'. */
export function eventUrl(calendarUrl, uid) {
  if (typeof uid !== 'string' || !uid || uid === '.' || uid === '..') throw new Error('caldav_uid');
  return `${withSlash(calendarUrl)}${encodeURIComponent(uid)}.ics`;
}

/** PUT of one event. No If-Match and no If-None-Match: what Trippy holds replaces what is there. */
export function putRequest({ auth, calendarUrl, uid, ics }) {
  return {
    method: 'PUT',
    url: checked(auth, eventUrl(calendarUrl, uid)),
    headers: { Authorization: auth, 'Content-Type': 'text/calendar; charset=utf-8' },
    body: String(ics),
  };
}

/** DELETE of an event (eventUrl) or of a whole calendar. */
export function deleteRequest({ auth, url }) {
  return { method: 'DELETE', url: checked(auth, url), headers: { Authorization: auth }, body: null };
}

// ----- Reading the answers -----

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function codePoint(n) {
  try { return String.fromCodePoint(n); } catch { return ''; }
}

const unescapeXml = (text) => text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(amp|lt|gt|quot|apos));/gi, (all, dec, hex, name) => {
  if (name) return ENTITIES[name.toLowerCase()];
  return codePoint(dec ? Number(dec) : parseInt(hex, 16));
});

/** Comments out, and CDATA as the escaped text it stands for. */
const plainXml = (xml) => xml
  .replace(/<!--[^]*?-->/g, '')
  .replace(/<!\[CDATA\[([^]*?)\]\]>/g, (all, text) => xmlEscape(text));

/**
 * What is between the first opening and closing tags of an element, by local name under any
 * prefix; '' when there is none. One pass: when no closing tag follows an opening, none follows a
 * later opening either, so the search stops.
 */
function innerOf(xml, local) {
  const open = new RegExp(`<(?:[A-Za-z_][\\w.-]*:)?${local}(?:\\s[^<>]*)?>`, 'g');
  const close = new RegExp(`</(?:[A-Za-z_][\\w.-]*:)?${local}\\s*>`, 'g');
  for (let m = open.exec(xml); m; m = open.exec(xml)) {
    if (m[0].endsWith('/>')) continue;
    close.lastIndex = open.lastIndex;
    const end = close.exec(xml);
    return end ? xml.slice(open.lastIndex, end.index) : '';
  }
  return '';
}

/**
 * A link from an answer, made absolute against the request it answers.
 * @param {unknown} href  as written in the answer: absolute, root-relative or relative
 * @param {string} requestUrl  the request the answer came from
 * @returns {string} '' unless both the request and the result pass allowedHost
 */
export function resolveHref(href, requestUrl) {
  if (typeof href !== 'string' || !href.trim() || !allowedHost(requestUrl)) return '';
  let url;
  try { url = new URL(href.trim(), requestUrl); } catch { return ''; }
  url.hash = '';
  return allowedHost(url.href) ? url.href : '';
}

/** The first href inside the element `local` of a multistatus answer, resolved and host-checked; '' when missing or refused. */
function hrefIn(xml, local, requestUrl) {
  if (typeof xml !== 'string' || !xml || xml.length > MAX_XML) return '';
  const href = innerOf(innerOf(plainXml(xml), local), 'href');
  return href.includes('<') ? '' : resolveHref(unescapeXml(href), requestUrl);
}

/**
 * The principal from the answer to principalRequest.
 * @param {string} xml  the multistatus body
 * @param {string} requestUrl  where the request was sent
 * @returns {string} an absolute link on an allowed host, or ''
 */
export function principalUrl(xml, requestUrl) {
  return hrefIn(xml, 'current-user-principal', requestUrl);
}

/** The calendar home from the answer to homeSetRequest, ending with a slash; '' when missing or refused. */
export function calendarHomeUrl(xml, requestUrl) {
  const url = hrefIn(xml, 'calendar-home-set', requestUrl);
  return url ? withSlash(url) : '';
}

/**
 * How long to stay away after a 429 or 503.
 * @param {unknown} header  the Retry-After value: seconds, or an HTTP date
 * @param {number} now  epoch ms
 * @returns {number} seconds, 60 to 7200; 1800 when the header is missing or unreadable
 */
export function retryAfterSeconds(header, now) {
  const { fallback, min, max } = RETRY_AFTER;
  const text = typeof header === 'string' ? header.trim() : '';
  const clamp = (seconds) => Math.min(max, Math.max(min, seconds));
  if (/^\d{1,9}$/.test(text)) return clamp(Number(text));
  const at = /^[A-Za-z]{3}, /.test(text) ? Date.parse(text) : NaN;
  return Number.isFinite(at) ? clamp(Math.ceil((at - now) / 1000)) : fallback;
}
