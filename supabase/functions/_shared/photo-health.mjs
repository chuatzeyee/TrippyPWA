// The daily photo health verdict (spec 002, FR-018): read by the `health`
// action of resolve-trip-photos and failed on by the GitHub photo-health
// workflow, which emails the owner. Pure, so it is unit tested.

/** Below this share of looked-up venues with a photo (last 7 days), alert. Strict rules land near 86 to 90. */
export const COVERAGE_ALERT_PCT = 80;
const MIN_LOOKED_UP = 20;
const RETRY_WARN = 50;

/**
 * @param {Array<{ eligible: number, found: number, none: number, retry: number, pending: number }>} trips photo_coverage rows, last 7 days
 * @param {Array<{ source: string, state: string, calls: number, cap: number }>} sources photo_source_usage rows, this month
 */
export function photoHealthVerdict(trips, sources) {
  const sum = (k) => (trips || []).reduce((s, t) => s + (Number(t[k]) || 0), 0);
  const totals = { eligible: sum("eligible"), found: sum("found"), none: sum("none"), retry: sum("retry"), pending: sum("pending") };
  const looked = totals.found + totals.none;
  const pct = looked ? Math.round((1000 * totals.found) / looked) / 10 : null;
  const problems = [];
  const warnings = [];
  if (pct !== null && looked >= MIN_LOOKED_UP && pct < COVERAGE_ALERT_PCT) problems.push(`coverage ${pct}% in the last 7 days (alert below ${COVERAGE_ALERT_PCT}%)`);
  for (const s of sources || []) {
    if (s.state === "failing") problems.push(`${s.source}: key refused or failing`);
    else if (s.state === "exhausted" && s.source === "serper") problems.push("serper: out of credits (add a key to SERPER_API_KEY)");
    else if (s.state === "exhausted") warnings.push(`${s.source}: monthly free cap reached (${s.calls} of ${s.cap})`);
  }
  if (totals.retry > RETRY_WARN) warnings.push(`${totals.retry} venues waiting to retry`);
  return { ok: problems.length === 0, pct, totals, problems, warnings, sources: sources || [] };
}
