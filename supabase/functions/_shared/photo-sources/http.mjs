// One JSON call for a photo source, as a tri-state: { data } or { unavailable }.
// Any HTTP error, timeout or unreadable answer is "unavailable" (try again
// later), never "nothing". Reasons are short and never carry keys or bodies.
export async function getJson(label, url, init, fetchImpl = fetch, timeoutMs = 10_000) {
  try {
    const res = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) { res.body?.cancel?.(); return { unavailable: `${label}: http ${res.status}` }; }
    return { data: await res.json() };
  } catch (err) {
    return { unavailable: `${label}: ${err?.name === "TimeoutError" ? "timeout" : "bad answer"}` };
  }
}

export const unavailable = (reason) => ({ status: "unavailable", reason });
export const NOTHING = Object.freeze({ status: "nothing" });
