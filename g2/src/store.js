// What the plugin keeps on the phone, in the Even app's storage with a second copy in the WebView's
// own: the link, the settings, the chosen trip, the short list of trips and the last two
// trips fetched (one key each, so one large trip cannot push the other out).
//   trippy.g2.link      { v: 2, link, refused }       the code of the link (card.js keeps a bare copy for the Dashboard card)
//   trippy.g2.settings  see settings.js
//   trippy.g2.choice    { v: 1, tripId }              null is automatic
//   trippy.g2.list      { v: 1, syncedAt, refs, auto, trips, tempUnit }   tempUnit 'F' or 'C'; a list stored before it existed reads as 'C'
//   trippy.g2.trip.a/b  { v: 1, id, syncedAt, refs, trip }
// The size the Even app accepts is not documented, so every write is read back; when a whole trip
// does not stick, a copy holding only the days from today on is tried.
// The first version kept one envelope under trippy.hud.v1: it is carried over once, so a link made
// with that version keeps working.
import { TOKEN_PATTERN } from './link.js';
import { isFeed } from './sync.js';
import { SETTINGS_KEY, parseSettings } from './settings.js';
import { AUTOMATIC, EMPTY_SLOTS } from './choice.js';

export const OLD_KEY = 'trippy.hud.v1';
export const KEYS = Object.freeze({
  link: 'trippy.g2.link', settings: SETTINGS_KEY, choice: 'trippy.g2.choice', list: 'trippy.g2.list', a: 'trippy.g2.trip.a', b: 'trippy.g2.trip.b',
});
const LIST_MAX = 20;

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const stamp = (value) => (Number.isFinite(value) ? value : null);

function parsed(text, read) {
  if (typeof text !== 'string' || !text) return null;
  try {
    const value = JSON.parse(text);
    return isObject(value) ? read(value) : null;
  } catch {
    return null;
  }
}

/** The envelope of the first version in a stored text; null when it is missing or not ours. */
export const parseEnvelope = (text) => parsed(text, (value) => (value.v !== 1 || !TOKEN_PATTERN.test(value.link) ? null
  : { v: 1, link: value.link, syncedAt: stamp(value.syncedAt), feed: isFeed(value.feed) ? value.feed : null }));

export const parseLinkRecord = (text) => parsed(text, (value) => (value.v !== 2 || !TOKEN_PATTERN.test(value.link) ? null
  : { v: 2, link: value.link, refused: value.refused === true }));

export const parseChoice = (text) => parsed(text, (value) => (value.v === 1 && typeof value.tripId === 'string' && value.tripId
  ? { v: 1, tripId: value.tripId } : null)) ?? AUTOMATIC;

export const parseList = (text) => parsed(text, (value) => (value.v !== 1 || !Array.isArray(value.trips) ? null : {
  v: 1, syncedAt: stamp(value.syncedAt), refs: value.refs === true, auto: typeof value.auto === 'string' && value.auto ? value.auto : null,
  trips: value.trips.filter((entry) => isObject(entry) && typeof entry.id === 'string' && entry.id).slice(0, LIST_MAX),
  tempUnit: value.tempUnit === 'F' ? 'F' : 'C',
}));

export const parseTripRecord = (text) => parsed(text, (value) => (value.v !== 1 || typeof value.id !== 'string' || !value.id || !isObject(value.trip) ? null
  : { v: 1, id: value.id, syncedAt: stamp(value.syncedAt), refs: value.refs === true, trip: value.trip }));

/**
 * A smaller copy of a trip: the days dated `fromDate` or later (undated days stay).
 * ponytail: a last resort for a store that refuses the whole trip; the days before today cannot
 * be opened from such a copy. Split a trip across keys if a real store ever needs it.
 */
export function trimTrip(trip, fromDate) {
  if (!isObject(trip) || !Array.isArray(trip.itinerary_days)) return trip;
  return { ...trip, itinerary_days: trip.itinerary_days.filter((day) => typeof day?.date !== 'string' || day.date.slice(0, 10) >= fromDate) };
}

async function quietly(work, fallback) {
  try {
    return await work();
  } catch {
    return fallback;
  }
}

const readBridge = (bridge, key) => quietly(() => bridge.getItem(key), '');
const readBackup = (backup, key) => quietly(() => backup?.getItem(key) ?? '', '');

async function sticks(bridge, key, text) {
  const written = await quietly(() => bridge.setItem(key, text), false);
  return written === true && (await readBridge(bridge, key)) === text;
}

/**
 * Write one value under one key in both stores.
 * @returns {Promise<'full'|'backup'|'none'>} 'full' when the Even app's storage read it back
 */
export async function saveItem(bridge, backup, key, value) {
  const text = JSON.stringify(value);
  const copied = await quietly(() => { backup?.setItem(key, text); return Boolean(backup); }, false);
  if (await sticks(bridge, key, text)) return 'full';
  return copied ? 'backup' : 'none';
}

/**
 * Write a fetched trip to its slot ('a' or 'b').
 * @param {string} today  'YYYY-MM-DD' on the phone, for the smaller copy
 * @returns {Promise<'full'|'trimmed'|'backup'|'none'>} where the trip now is
 */
export async function saveTrip(bridge, backup, slot, record, today) {
  const whole = await saveItem(bridge, backup, KEYS[slot], record);
  if (whole === 'full') return whole;
  const smaller = JSON.stringify({ ...record, trip: trimTrip(record.trip, today) });
  if (smaller !== JSON.stringify(record) && await sticks(bridge, KEYS[slot], smaller)) return 'trimmed';
  return whole;
}

async function forget(bridge, backup, keys) {
  for (const key of keys) {
    await quietly(() => bridge.setItem(key, ''), false);
    await quietly(() => backup?.removeItem(key), undefined);
  }
}

/** Forget one stored trip ('a' or 'b'). */
export const clearSlot = (bridge, backup, slot) => forget(bridge, backup, [KEYS[slot]]);

/** Forget the list, the stored trips and the choice (a link the server no longer knows). */
export const clearTrips = (bridge, backup) => forget(bridge, backup, [KEYS.choice, KEYS.list, KEYS.a, KEYS.b]);

/** Forget everything but the settings (unlink). */
export const clearState = (bridge, backup) => forget(bridge, backup, [KEYS.link, KEYS.choice, KEYS.list, KEYS.a, KEYS.b, OLD_KEY]);

// The later copy wins: a write the Even app refused leaves an older value there, and when it took
// only the smaller copy of a trip the WebView's own copy of the same read is the whole one.
const later = (first, second) => (first && second ? ((second.syncedAt ?? 0) >= (first.syncedAt ?? 0) ? second : first) : first ?? second);

// The envelope of the first version as the new state, written under the new keys. The old key is
// emptied only after the new keys read back from the Even app's storage.
async function migrate(bridge, backup, today) {
  const old = later(parseEnvelope(await readBridge(bridge, OLD_KEY)), parseEnvelope(await readBackup(backup, OLD_KEY)));
  if (!old) return null;
  const feed = old.feed;
  const linked = feed?.linked === true;
  const trip = linked && isObject(feed.trip) ? feed.trip : null;
  const id = trip && trip.id !== null && trip.id !== undefined && trip.id !== '' ? String(trip.id) : null;
  const refs = linked && feed.refs === true;
  const link = { v: 2, link: old.link, refused: feed?.linked === false };
  const list = linked ? { v: 1, syncedAt: old.syncedAt, refs, auto: id, trips: [], tempUnit: 'C' } : null;
  const record = id ? { v: 1, id, syncedAt: old.syncedAt, refs, trip } : null;
  const wrote = [
    await saveItem(bridge, backup, KEYS.link, link),
    list ? await saveItem(bridge, backup, KEYS.list, list) : 'full',
    record ? await saveTrip(bridge, backup, 'a', record, today) : 'full',
  ];
  if (wrote.every((where) => where === 'full' || where === 'trimmed')) await forget(bridge, backup, [OLD_KEY]);
  return { link, list, slots: { ...EMPTY_SLOTS, a: record } };
}

/**
 * Everything stored, read from both copies.
 * @param {{ getItem: Function, setItem: Function }} bridge
 * @param {object|null} backup  the WebView's own storage
 * @param {string} today  'YYYY-MM-DD' on the phone
 * @returns {Promise<{ link: string, refused: boolean, settings: object, choice: object, list: object|null,
 *   slots: { a: object|null, b: object|null }, migrated: boolean }>}
 */
export async function loadState(bridge, backup, today) {
  const settings = parseSettings((await readBridge(bridge, KEYS.settings)) || (await readBackup(backup, KEYS.settings)));
  const first = parseLinkRecord(await readBridge(bridge, KEYS.link));
  const second = parseLinkRecord(await readBackup(backup, KEYS.link));
  const link = first ?? second;
  if (!link) {
    const moved = await migrate(bridge, backup, today);
    return { link: moved?.link.link ?? '', refused: moved?.link.refused ?? false, settings, choice: AUTOMATIC, list: moved?.list ?? null, slots: moved?.slots ?? EMPTY_SLOTS, migrated: Boolean(moved) };
  }
  // A second copy made for another link says nothing about this one.
  const other = second?.link === link.link ? backup : null;
  const both = async (key, parse) => later(parse(await readBridge(bridge, key)), parse(await readBackup(other, key)));
  const a = await both(KEYS.a, parseTripRecord);
  const b = await both(KEYS.b, parseTripRecord);
  const twice = a && b && a.id === b.id;   // the two copies disagreed: one trip, its later read
  return {
    link: link.link, refused: link.refused, settings,
    choice: parseChoice((await readBridge(bridge, KEYS.choice)) || (await readBackup(other, KEYS.choice))),
    list: await both(KEYS.list, parseList),
    slots: twice ? { a: later(a, b), b: null } : { a, b },
    migrated: false,
  };
}
