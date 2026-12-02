// Re-planning the days a booking changes (spec 003, US2, research D3): ask the
// replan-days function for a proposal (writes nothing), then, once the owner
// confirms, replace those days through the replace_days RPC. Errors come back
// as friendly codes: 'past', 'limit', 'forbidden' or 'failed'.
import { withLocalWrite as markedWrite } from './collab-repository.js';

const defaultInvoke = async (...args) => (await import('../lib/supabase.js')).supabase.functions.invoke(...args);
const defaultRpc = async (...args) => (await import('../lib/supabase.js')).supabase.rpc(...args);

/** Friendly code for an HTTP status of replan-days. */
export function replanErrorCode(status) {
  if (status === 409) return 'past';
  if (status === 429) return 'limit';
  if (status === 401 || status === 403) return 'forbidden';
  return 'failed';
}

const statusOf = (error) => {
  const n = Number(error?.context?.status ?? error?.status);
  return Number.isFinite(n) ? n : 0;
};

const validDays = (days) => Array.isArray(days) && days.length > 0
  && days.every((d) => Number.isInteger(d) && d > 0);

/**
 * @param {string} tripId
 * @param {number[]} days
 * @param {{ invoke?: Function }} [opts]
 * @returns {Promise<{ data: object[]|null, error: null|'past'|'limit'|'forbidden'|'failed' }>}
 */
export async function proposeReplan(tripId, days, { invoke = defaultInvoke } = {}) {
  if (!tripId || !validDays(days)) return { data: null, error: 'failed' };
  try {
    const reply = await invoke('replan-days', { body: { tripId, days: [...days] } });
    if (reply?.error) return { data: null, error: replanErrorCode(statusOf(reply.error)) };
    const body = reply?.data;
    if (!body?.ok || !Array.isArray(body.days)) return { data: null, error: 'failed' };
    return { data: body.days, error: null };
  } catch {
    return { data: null, error: 'failed' };
  }
}

function slotOf(startTime) {
  const m = /^\s*(\d{1,2}):\d{2}\s*(AM|PM)?/i.exec(String(startTime ?? ''));
  if (!m) return 'morning';
  const hour = (Number(m[1]) % (m[2] ? 12 : 24)) + (/pm/i.test(m[2] || '') ? 12 : 0);
  return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
}

/** The proposal as replace_days takes it: no clash markers, with order and time slot. */
export function toRpcDays(proposalDays) {
  return (Array.isArray(proposalDays) ? proposalDays : []).map((day) => ({
    ...day,
    activities: (Array.isArray(day?.activities) ? day.activities : []).map(({ clash, clashReason, ...activity }, i) => ({
      ...activity,
      sort_order: Number.isInteger(activity.sort_order) ? activity.sort_order : i,
      time_slot: activity.time_slot || slotOf(activity.start_time),
    })),
  }));
}

function rpcErrorCode(error) {
  if (error?.code === '42501') return 'forbidden';
  if (/in the past/i.test(String(error?.message || ''))) return 'past';
  return 'failed';
}

/**
 * Replace the proposed days. `localKeys` (old stop ids, `day:<id>`) keep the
 * trip page from reloading on the realtime echo of this write.
 * @param {string} tripId
 * @param {object[]} proposalDays
 * @param {{ rpc?: Function, withLocalWrite?: Function, localKeys?: string[] }} [opts]
 * @returns {Promise<{ error: null|'past'|'forbidden'|'failed' }>}
 */
export async function confirmReplan(tripId, proposalDays, { rpc = defaultRpc, withLocalWrite = markedWrite, localKeys = [] } = {}) {
  const days = toRpcDays(proposalDays);
  if (!tripId || !days.length) return { error: 'failed' };
  try {
    const { error } = await withLocalWrite(localKeys, () => rpc('replace_days', { p_trip_id: tripId, p_days: days }));
    return { error: error ? rpcErrorCode(error) : null };
  } catch {
    return { error: 'failed' };
  }
}
