// The database of the iCloud calendar writer, as a handful of named reads and writes over a
// supabase-js client (the service role: migration 029 lets nobody else write these tables).
// Not pure: every method is a query. It reads no clock (now is an argument) and no environment.
// Plain .mjs: `client` is a supabase-js client, or anything with the same chains (store.test.mjs).
//
// Every method takes the user id it is given by the caller, which is the verified caller's id,
// and filters by it. A failed query throws a short code ('db_trips') and logs that code with the
// database's own error code. The database's message and details are never logged or thrown: they
// can repeat a row.
//
// A run holds the row through its lock: the value of sync_started_at it was started with. A new
// sign-in writes another value and a disconnect deletes the row, so holdsLock and updateConnection
// (which changes the row only while the lock is still the caller's) are how a run learns that it
// was overtaken. They ask for a count and never for the changed row: the API applies the filter
// again to what it returns, and a row whose lock was just changed would not pass it.
import { LOCK_MS } from '../_shared/icloud-plan.mjs';

const ATTEMPT_ANSWERS = ['ok', 'user', 'all']; // what icloud_attempt() of migration 029 answers

// The columns calendarTrips and tripEvents read, with every day and stop: the same select as the calendar link.
export const TRIP_SELECT = 'id, user_id, title, status, start_date, end_date, timezone, wizard_state, extras, updated_at, itinerary_days(*, activities(*))';
const PAGE = 1000;     // rows a read returns at most (the API's own limit)
const MAX_PAGES = 20;  // of stored events read in one run
const iso = (ms) => new Date(ms).toISOString();

/**
 * @param {object} client  supabase-js client with the service-role key
 * @param {(name: string, detail?: string) => void} [log]
 */
export function icloudStore(client, log = () => {}) {
  /** Runs one query; gives the whole answer, or throws `db_<name>`. */
  async function query(name, build) {
    let answer;
    try {
      answer = await build();
    } catch {
      answer = { error: { code: 'threw' } };
    }
    if (answer?.error) {
      log(`db_${name}`, String(answer.error.code ?? ''));
      throw new Error(`db_${name}`);
    }
    return answer ?? {};
  }
  const data = async (name, build) => (await query(name, build)).data ?? null;

  return {
    connection: (userId) => data('connection', () => client.from('icloud_connections').select('*').eq('user_id', userId).maybeSingle()),
    credentials: (userId) => data('credentials', () => client.from('icloud_credentials').select('ciphertext, nonce, key_version').eq('user_id', userId).maybeSingle()),
    trips: async (userId) => (await data('trips', () => client.from('trips').select(TRIP_SELECT).eq('user_id', userId))) ?? [],

    /** Every stored { uid, hash } of the user. */
    async events(userId) {
      let all = [];
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const rows = (await data('events', () => client.from('icloud_events').select('uid, hash').eq('user_id', userId).order('uid').range(page * PAGE, (page + 1) * PAGE - 1))) ?? [];
        all = [...all, ...rows];
        if (rows.length < PAGE) break;
      }
      return all;
    },

    putEvent: (userId, uid, hash) => data('put_event', () => client.from('icloud_events').upsert({ user_id: userId, uid, hash }, { onConflict: 'user_id,uid' })),
    dropEvent: (userId, uid) => data('drop_event', () => client.from('icloud_events').delete().eq('user_id', userId).eq('uid', uid)),
    clearEvents: (userId) => data('clear_events', () => client.from('icloud_events').delete().eq('user_id', userId)),

    /**
     * Changes the connection, only while `lock` is still the row's sync_started_at.
     * @returns {Promise<boolean>} false when no row was changed: the run was overtaken or the user disconnected
     */
    async updateConnection(userId, lock, patch) {
      const { count } = await query('update_connection', () => client.from('icloud_connections')
        .update(patch, { count: 'exact' }).eq('user_id', userId).eq('sync_started_at', lock));
      return count === 1;
    },
    /** Whether `lock` is still the row's sync_started_at. */
    async holdsLock(userId, lock) {
      const { count } = await query('holds_lock', () => client.from('icloud_connections')
        .select('user_id', { count: 'exact', head: true }).eq('user_id', userId).eq('sync_started_at', lock));
      return count === 1;
    },
    saveConnection: (row) => data('save_connection', () => client.from('icloud_connections').upsert(row, { onConflict: 'user_id' })),
    saveCredentials: (userId, box) => data('save_credentials', () => client.from('icloud_credentials')
      .upsert({ user_id: userId, ciphertext: box.ciphertext, nonce: box.nonce, key_version: 1 }, { onConflict: 'user_id' })),
    /** Deletes the connection; the password box and the event rows go with it (on delete cascade). */
    deleteConnection: (userId) => data('delete_connection', () => client.from('icloud_connections').delete().eq('user_id', userId)),

    /**
     * Marks a run as started, only when none younger than three minutes is. One statement, so of
     * two calls at once one gets the row.
     * @returns {Promise<string|null>} the lock this call got (the new sync_started_at), or null
     */
    async takeLock(userId, now) {
      const lock = iso(now);
      const { count } = await query('take_lock', () => client.from('icloud_connections')
        .update({ sync_started_at: lock, status: 'updating' }, { count: 'exact' }).eq('user_id', userId)
        .or(`sync_started_at.is.null,sync_started_at.lt.${iso(now - LOCK_MS)}`));
      return count === 1 ? lock : null;
    },

    /**
     * One sign-in try, counted and recorded by the database in one step (icloud_attempt() of
     * migration 029), so tries sent at the same moment cannot all pass the count.
     * @returns {Promise<'ok'|'user'|'all'>} ok: recorded, go on; user: this user had 5 in the last
     *   hour; all: everyone together had 30. Throws for any other answer.
     */
    async tryAttempt(userId) {
      const answer = await data('attempt', () => client.rpc('icloud_attempt', { p_user_id: userId }));
      if (!ATTEMPT_ANSWERS.includes(answer)) {
        log('db_attempt', 'no_answer');
        throw new Error('db_attempt');
      }
      return answer;
    },
  };
}
