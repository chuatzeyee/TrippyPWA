// The calls behind the Calendar section of Settings (js/settings/calendar.js says what the page shows):
//   the calendar link   one row of calendar_feeds per account, made and reset by two database
//                       functions; the row's secret makes the address a calendar app reads
//   iCloud Calendar     one row of icloud_connections the owner may read; connecting, updating and
//                       disconnecting go through the icloud-calendar function
// Every call answers { data, error } (or { error }) with a short word for the error and never throws.
// Before migration 029 the tables and functions do not exist: that is 'unavailable', not a failure.
// The link's secret and the app-specific password are never logged and never stored on the device.
// The password passes through connectIcloud() to the server and is held nowhere here.
import { supabase, getUser } from '../lib/supabase.js';
import { logger } from '../lib/logger.js';

const FEED_TABLE = 'calendar_feeds';
const FEED_COLUMNS = 'token, show_refs';
const ICLOUD_TABLE = 'icloud_connections';
// sync_started_at tells the page when a run began, so one that never reported back does not look busy for ever.
const ICLOUD_COLUMNS = 'apple_id, status, last_sync_at, last_error, next_attempt_at, pending, sync_started_at';
const ICLOUD_FUNCTION = 'icloud-calendar';
const TOKEN_RE = /^[0-9a-f]{64}$/;
// PostgREST "not in the schema cache" and Postgres undefined_table / undefined_function.
const MISSING = new Set(['PGRST205', '42P01', 'PGRST202', '42883']);
/** The words of the function that the page tells apart; any other word it answers is 'failed'. */
const FUNCTION_ERRORS = Object.freeze(['apple_refused', 'limit', 'unavailable', 'consent', 'not_connected']);
// Only for an answer that carries no word at all: 404 and 503 then mean the function is not deployed
// or not running. The function's own 503 answers ('apple_busy', 'failed') carry a word and are failed tries.
const BY_STATUS = Object.freeze({ 429: 'limit', 503: 'unavailable', 404: 'unavailable' });
const FLAG_KEY = 'trippy_icloud';
/** The lazy update asks at most this often. */
export const ICLOUD_LAZY_MIN_MS = 600_000;

const NOT_SIGNED_IN = 'not-signed-in';
const wordOf = (error) => (MISSING.has(error?.code) ? 'unavailable' : 'failed');
const clientOf = (deps) => deps?.client ?? supabase;

/** Runs one database call. Only the error code is logged: a message could carry a value of the row. */
async function ask(what, deps, run) {
  if (!getUser()) return { data: null, error: NOT_SIGNED_IN };
  const client = clientOf(deps);
  if (!client) return { data: null, error: 'failed' };
  try {
    const { data, error } = await run(client, getUser().id);
    if (!error) return { data: data ?? null, error: null };
    const word = wordOf(error);
    if (word !== 'unavailable') logger.warn('calendar', what, { code: error.code ?? null });
    return { data: null, error: word };
  } catch {
    logger.warn('calendar', what, { code: 'threw' });
    return { data: null, error: 'failed' };
  }
}

// ---- The calendar link ----

/** The row as the page keeps it, or null when it holds no usable link. */
function cleanFeed(row) {
  const one = Array.isArray(row) ? row[0] : row;
  if (!one || typeof one.token !== 'string' || !TOKEN_RE.test(one.token)) return null;
  return { token: one.token, show_refs: one.show_refs === true };
}

/**
 * The signed-in user's calendar link.
 * @param {{ client?: object }} [deps] the Supabase client, for tests
 * @returns {Promise<{ data: { token: string, show_refs: boolean }|null, error: string|null }>} data null: no link
 */
export async function readFeed(deps) {
  const { data, error } = await ask('The calendar link could not be read', deps, (client, userId) => (
    client.from(FEED_TABLE).select(FEED_COLUMNS).eq('user_id', userId).maybeSingle()
  ));
  return { data: error ? null : cleanFeed(data), error };
}

async function feedRpc(name, what, deps) {
  const { data, error } = await ask(what, deps, (client) => client.rpc(name));
  if (error) return { data: null, error };
  const row = cleanFeed(data);
  return row ? { data: row, error: null } : { data: null, error: 'failed' };
}

/** Heard on window when the account's link was made: every part of the page that offers the link reads it again. It carries no link. */
export const FEED_MADE_EVENT = 'trippy:calendar-feed';

/** Makes the link when there is none, and returns it. */
export async function startFeed(deps) {
  const answer = await feedRpc('calendar_feed_start', 'The calendar link could not be made', deps);
  if (answer.data) globalThis.window?.dispatchEvent?.(new Event(FEED_MADE_EVENT));
  return answer;
}
/** Gives the link a new address: the old one stops working. */
export const resetFeed = (deps) => feedRpc('calendar_feed_reset', 'The calendar link could not be reset', deps);

/** Removes the link. @returns {Promise<{ error: string|null }>} */
export async function stopFeed(deps) {
  const { error } = await ask('The calendar link could not be removed', deps, (client, userId) => client.from(FEED_TABLE).delete().eq('user_id', userId));
  return { error };
}

/** Whether booking references are written into the calendar. @returns {Promise<{ error: string|null }>} */
export async function setFeedRefs(on, deps) {
  const { error } = await ask('The calendar link could not be changed', deps, (client, userId) => (
    client.from(FEED_TABLE).update({ show_refs: on === true }).eq('user_id', userId)
  ));
  return { error };
}

/**
 * The three addresses of one link.
 * @param {string} token  the row's secret, 64 hex characters
 * @param {string} [base] the Supabase project address
 * @returns {{ https: string, webcal: string, google: string }|null} null when either value is not usable
 */
export function feedUrls(token, base = import.meta.env?.VITE_SUPABASE_URL) {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return null;
  if (typeof base !== 'string' || !/^https?:\/\/[^\s/]+/i.test(base)) return null;
  const https = `${base.replace(/\/+$/, '')}/functions/v1/trip-calendar/${token}.ics`;
  const webcal = https.replace(/^https?:\/\//i, 'webcal://');
  return { https, webcal, google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}` };
}

// ---- The flag: this account has an iCloud connection (read by the lazy update) ----

function storageOf(deps) {
  if (deps?.storage) return deps.storage;
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

function readFlag(storage) {
  try {
    const flag = JSON.parse(storage?.getItem(FLAG_KEY) ?? 'null');
    return flag && typeof flag === 'object' && typeof flag.user === 'string' ? flag : null;
  } catch {
    return null; // storage is closed, or the value is not ours
  }
}

/** True when this device knows that this account has an iCloud connection. */
export function hasIcloudFlag(userId, storage = storageOf()) {
  return Boolean(userId) && readFlag(storage)?.user === userId;
}

/** Sets or clears the flag. Never throws: with storage closed there is no lazy update, and nothing else is lost. */
export function setIcloudFlag(userId, on, storage = storageOf()) {
  try {
    if (!on || !userId) { storage?.removeItem(FLAG_KEY); return; }
    const kept = readFlag(storage);
    storage?.setItem(FLAG_KEY, JSON.stringify({ user: userId, at: kept?.user === userId ? Number(kept.at) || 0 : 0 }));
  } catch { /* storage is closed */ }
}

// ---- iCloud Calendar ----

/**
 * The signed-in user's iCloud connection, or null. Keeps the flag in step with what it finds.
 * @param {{ client?: object, storage?: Storage }} [deps]
 * @returns {Promise<{ data: object|null, error: string|null }>}
 */
export async function readIcloud(deps) {
  const { data, error } = await ask('The iCloud connection could not be read', deps, (client, userId) => (
    client.from(ICLOUD_TABLE).select(ICLOUD_COLUMNS).eq('user_id', userId).maybeSingle()
  ));
  if (error) return { data: null, error };
  const row = data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  setIcloudFlag(getUser()?.id, Boolean(row), storageOf(deps));
  return { data: row, error: null };
}

/** The error of one answer of the function, or null. A non-2xx answer carries its Response on error.context. */
async function functionError({ data, error } = {}) {
  if (!error && data?.ok) return null;
  const reply = error ? await Promise.resolve(error.context?.json?.()).catch(() => null) : data;
  const word = typeof reply?.error === 'string' ? reply.error.trim().toLowerCase() : '';
  if (word) return FUNCTION_ERRORS.includes(word) ? word : 'failed';
  return BY_STATUS[Number(error?.context?.status)] ?? 'failed';
}

/** One call of the function. Nothing of the request or of the answer is logged: only the short word. */
async function callIcloud(body, deps) {
  if (!getUser()) return { data: null, error: NOT_SIGNED_IN };
  const client = clientOf(deps);
  if (!client) return { data: null, error: 'failed' };
  let answer;
  try {
    answer = await client.functions.invoke(ICLOUD_FUNCTION, { body });
  } catch {
    answer = { data: null, error: {} };
  }
  const error = await functionError(answer ?? {});
  if (error && error !== 'not_connected') logger.warn('calendar', 'An iCloud Calendar request was refused', { action: body.action, error });
  return error ? { data: null, error } : { data: answer.data, error: null };
}

/**
 * Connects iCloud Calendar. The password goes to the server in this one request and is kept nowhere here.
 * @param {{ appleId: string, appPassword: string, consent: boolean }} input consent: the box is ticked
 * @returns {Promise<{ error: string|null }>} 'apple_refused', 'limit', 'unavailable', 'consent', 'not-signed-in' or 'failed'
 */
export async function connectIcloud({ appleId, appPassword, consent } = {}, deps) {
  if (!getUser()) return { error: NOT_SIGNED_IN };
  if (consent !== true) return { error: 'consent' };
  const { error } = await callIcloud({ action: 'connect', appleId, appPassword, consent: true }, deps);
  if (!error) setIcloudFlag(getUser()?.id, true, storageOf(deps));
  return { error };
}

/**
 * Asks the server to bring the iCloud calendar up to date.
 * @returns {Promise<{ data: { state: string }|null, error: string|null }>} state: 'updating', 'waiting' or 'auth_failed'
 */
export async function syncIcloud(deps) {
  const { data, error } = await callIcloud({ action: 'sync' }, deps);
  if (error === 'not_connected') setIcloudFlag(getUser()?.id, false, storageOf(deps));
  return error ? { data: null, error } : { data: { state: String(data?.state ?? '') }, error: null };
}

/**
 * Disconnects: the server deletes the Apple ID and the password.
 * @param {{ removeCalendar?: boolean }} [input] true also removes the Trippy calendar from iCloud
 * @returns {Promise<{ data: { calendarRemoved: boolean }|null, error: string|null }>}
 */
export async function disconnectIcloud({ removeCalendar = false } = {}, deps) {
  const { data, error } = await callIcloud({ action: 'disconnect', removeCalendar: removeCalendar === true }, deps);
  if (error && error !== 'not_connected') return { data: null, error };
  setIcloudFlag(getUser()?.id, false, storageOf(deps));
  return error ? { data: null, error } : { data: { calendarRemoved: data?.calendarRemoved === true }, error: null };
}

/**
 * The lazy update: when the app comes back or the connection returns, ask the server to bring the
 * iCloud calendar up to date. Only for an account this device knows to be connected, and at most
 * once every ten minutes (the time is kept with the flag, so it holds across tabs and restarts).
 * Never rejects and says nothing to the user.
 * @param {{ now?: number, storage?: Storage, sync?: Function, online?: boolean, minIntervalMs?: number }} [opts]
 * @returns {Promise<'skipped'|'sent'|'failed'>}
 */
export async function lazySyncIcloud({ now = Date.now(), storage = storageOf(), sync = syncIcloud, online, minIntervalMs = ICLOUD_LAZY_MIN_MS } = {}) {
  try {
    const userId = getUser()?.id;
    const isOnline = online ?? (typeof navigator === 'undefined' || navigator.onLine !== false);
    if (!userId || !isOnline || !hasIcloudFlag(userId, storage)) return 'skipped';
    const last = Number(readFlag(storage)?.at) || 0;
    if (last > 0 && now - last < minIntervalMs) return 'skipped';
    storage.setItem(FLAG_KEY, JSON.stringify({ user: userId, at: now }));
    const { error } = await sync({ storage });
    return error ? 'failed' : 'sent';
  } catch {
    return 'failed'; // silent by design: the next visit tries again
  }
}
