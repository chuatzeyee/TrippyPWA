// Serper (Google search, images and maps) with more than one key. The
// SERPER_API_KEY secret holds one key or several separated by commas; a key
// that is out of credits, revoked or rate limited is skipped for the rest of
// this function instance and the next one is tried. Plain .mjs (Deno and
// Node), tested in serper.test.mjs.

const SERPER = "https://google.serper.dev";
// Answers that mean "this key cannot search now": out of credits (400 "Not enough credits"), bad key, rate limit.
const KEY_TROUBLE = new Set([400, 401, 403, 429]);
const spent = new Set();

/** The keys in a SERPER_API_KEY value, in order, without blanks or repeats. */
export function serperKeys(value) {
  return [...new Set(String(value || "").split(",").map((k) => k.trim()).filter(Boolean))];
}

/**
 * POST to a Serper endpoint ("search", "images", "maps") with the first key that works.
 * @returns {Promise<{ data: any, problem: string }>} data null on failure, problem says why
 */
export async function serperPost(path, body, keys, { fetchImpl = fetch, timeoutMs = 10_000 } = {}) {
  const usable = serperKeys(keys).filter((k) => !spent.has(k));
  if (!usable.length) return { data: null, problem: serperKeys(keys).length ? "every Serper key is out of credits" : "SERPER_API_KEY not set" };
  let problem = "";
  for (const [i, key] of usable.entries()) {
    try {
      const res = await fetchImpl(`${SERPER}/${path}`, {
        method: "POST",
        headers: { "X-API-KEY": key, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) return { data: await res.json(), problem: "" };
      problem = `serper ${path} key ${i + 1}: ${res.status} ${(await res.text()).slice(0, 100)}`;
      if (!KEY_TROUBLE.has(res.status)) return { data: null, problem };
      spent.add(key);
    } catch (err) {
      return { data: null, problem: `serper ${path}: ${err?.message}` };
    }
  }
  return { data: null, problem };
}

/** Test hook: forget which keys were skipped. */
export function resetSerperKeys() { spent.clear(); }
