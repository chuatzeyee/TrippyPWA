// The calls behind the SIM and data section (js/components/trip-connectivity.js): the check itself,
// which the trip-connectivity function runs and stores in trips.extras.connectivity, and the home
// mobile plan on the profile, which that function reads to judge roaming. Nothing here runs when a
// page is drawn: every call follows a tap by the trip's owner.
import { fetchProfile, updateProfile } from './profile-repository.js';
import { cleanBlock, LIMITS } from '../../supabase/functions/_shared/connectivity.mjs';

const CHECK_TIMEOUT_MS = 120_000;
/** What a refused or failed check is reported as; the page shows `limit` as the daily limit and the rest as one failure. */
export const CHECK_ERRORS = Object.freeze(['limit', 'unavailable', 'unauthorized', 'failed']);
const BY_STATUS = Object.freeze({ 429: 'limit', 503: 'unavailable', 401: 'unauthorized' });
const defaultInvoke = async (...args) => (await import('../lib/supabase.js')).supabase.functions.invoke(...args);

// The error of one answer, or null. A non-2xx answer carries its Response on error.context; its status
// decides, then the function's own word for it.
async function errorOf({ data, error } = {}) {
  if (!error && data?.ok) return null;
  const status = Number(error?.context?.status);
  if (BY_STATUS[status]) return BY_STATUS[status];
  const body = error ? await Promise.resolve(error.context?.json?.()).catch(() => null) : data;
  const word = String(body?.error ?? '').toLowerCase();
  return CHECK_ERRORS.includes(word) ? word : 'failed';
}

/**
 * Ask the server to check a trip's countries. It does two countries a call and says how many remain;
 * this loops while some do, at most `maxCalls` times. Only the first call carries `force`: a forced
 * check starts a new block, and the calls after it fill that block.
 * @param {string} tripId
 * @param {{ force?: boolean, invoke?: Function, maxCalls?: number }} [opts] invoke: supabase.functions.invoke, for tests
 * @returns {Promise<{ connectivity: object|null, error: 'limit'|'unavailable'|'unauthorized'|'failed'|null }>}
 *   connectivity: the stored block, cleaned, as far as it got (null when nothing was stored, or the
 *   trip has no country abroad); error: why the last call stopped, null when it did not
 */
export async function fetchConnectivity(tripId, { force = false, invoke, maxCalls = 3 } = {}) {
  if (typeof tripId !== 'string' || !tripId) return { connectivity: null, error: 'failed' };
  const call = invoke || defaultInvoke;
  let connectivity = null;
  for (let i = 0; i < maxCalls; i++) {
    let answer;
    try {
      answer = await call('trip-connectivity', { body: { tripId, ...(force && i === 0 ? { force: true } : {}) }, timeout: CHECK_TIMEOUT_MS });
    } catch {
      return { connectivity, error: 'failed' };
    }
    const error = await errorOf(answer);
    if (error) return { connectivity, error };
    connectivity = cleanBlock(answer.data.connectivity) ?? connectivity;
    if (!answer.data.remaining) break;
  }
  return { connectivity, error: null };
}

/**
 * One line of plan text as the profile stores it: control characters and angle brackets out, runs of
 * spaces joined, trimmed. The same cleaning as the Settings fields (js/settings/profile-fields.js).
 * @param {unknown} value @returns {string} '' for anything that is not text
 */
export function cleanPlanText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * The signed-in user's mobile plan at home, read on a tap (never when a page is drawn).
 * @returns {Promise<{ carrier: string, plan: string } | null>} null when it cannot be read: nobody is
 *   signed in, the read failed, or the profile has no such columns yet (before migration 028)
 */
export async function fetchHomePlan() {
  try {
    const { data, error } = await fetchProfile();
    if (error || !data || !('home_carrier' in data)) return null;
    return { carrier: cleanPlanText(data.home_carrier), plan: cleanPlanText(data.home_plan) };
  } catch {
    return null;
  }
}

/**
 * Save the mobile plan at home on the profile. Both may be empty; a plan with no carrier is dropped.
 * @param {{ carrier?: string, plan?: string }} plan
 * @returns {Promise<{ error: string|null }>} 'too_long' when a text is over its limit (nothing is written)
 */
export async function saveHomePlan({ carrier, plan } = {}) {
  const home_carrier = cleanPlanText(carrier);
  const home_plan = home_carrier ? cleanPlanText(plan) : '';
  if ([...home_carrier].length > LIMITS.carrier || [...home_plan].length > LIMITS.homePlan) return { error: 'too_long' };
  try {
    const { error } = await updateProfile({ home_carrier, home_plan });
    return { error: error || null };
  } catch (err) {
    return { error: err?.message || 'failed' };
  }
}
