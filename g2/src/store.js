// The trip the glasses keep for offline use: one envelope { v, link, syncedAt, feed } under one key
// in the Even app's storage, with a second copy in the WebView's own storage.
// The size the Even app accepts is not documented, so every write is read back; when the whole
// trip does not stick, a copy holding only the days from today on is tried.
import { TOKEN_PATTERN } from './link.js';
import { isFeed } from './sync.js';

export const STORE_KEY = 'trippy.hud.v1';

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** The envelope in a stored text; null when it is missing, unreadable or not ours. */
export function parseEnvelope(text) {
  if (typeof text !== 'string' || !text) return null;
  try {
    const value = JSON.parse(text);
    if (!isObject(value) || value.v !== 1 || !TOKEN_PATTERN.test(value.link)) return null;
    return {
      v: 1,
      link: value.link,
      syncedAt: Number.isFinite(value.syncedAt) ? value.syncedAt : null,
      feed: isFeed(value.feed) ? value.feed : null,
    };
  } catch {
    return null;
  }
}

/**
 * A smaller copy of a feed: the days dated `fromDate` or later (undated days stay).
 * ponytail: the day number still counts from the first day left, so the trimmed copy is only a
 * last resort for a store that refuses the whole trip; split it across keys if that ever happens.
 */
export function trimFeed(feed, fromDate) {
  if (!isObject(feed?.trip) || !Array.isArray(feed.trip.itinerary_days)) return feed;
  const days = feed.trip.itinerary_days.filter((day) => typeof day?.date !== 'string' || day.date.slice(0, 10) >= fromDate);
  return { ...feed, trip: { ...feed.trip, itinerary_days: days } };
}

async function quietly(work, fallback) {
  try {
    return await work();
  } catch {
    return fallback;
  }
}

async function sticks(bridge, text) {
  const written = await quietly(() => bridge.setItem(STORE_KEY, text), false);
  return written === true && (await quietly(() => bridge.getItem(STORE_KEY), '')) === text;
}

/**
 * @param {{ getItem: Function }} bridge
 * @param {{ getItem: Function }|null} backup  the WebView's own storage
 * @returns {Promise<object|null>} the stored envelope
 */
export async function loadEnvelope(bridge, backup) {
  const first = parseEnvelope(await quietly(() => bridge.getItem(STORE_KEY), ''));
  const second = parseEnvelope(await quietly(() => backup?.getItem(STORE_KEY), ''));
  // The later sync wins: a write the Even app refused leaves an older trip there.
  if (first && second && second.link === first.link && (second.syncedAt ?? 0) > (first.syncedAt ?? 0)) return second;
  return first ?? second;
}

/**
 * @param {object} bridge
 * @param {object|null} backup
 * @param {object} envelope
 * @param {string} today  'YYYY-MM-DD' on the phone, for the trimmed copy
 * @returns {Promise<'full'|'trimmed'|'backup'|'none'>} where the trip now is
 */
export async function saveEnvelope(bridge, backup, envelope, today) {
  const text = JSON.stringify(envelope);
  const copied = await quietly(() => { backup?.setItem(STORE_KEY, text); return Boolean(backup); }, false);
  if (await sticks(bridge, text)) return 'full';
  const trimmed = JSON.stringify({ ...envelope, feed: trimFeed(envelope.feed, today) });
  if (trimmed !== text && await sticks(bridge, trimmed)) return 'trimmed';
  return copied ? 'backup' : 'none';
}

/** Forget the link and the trip in both stores. */
export async function clearEnvelope(bridge, backup) {
  await quietly(() => bridge.setItem(STORE_KEY, ''), false);
  await quietly(() => backup?.removeItem(STORE_KEY), undefined);
}
