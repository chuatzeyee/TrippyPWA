// Diagnostics of the glasses plugin, the whole logic of the trip-diag function: the limits, what
// a well-formed body is, the key names that are refused, and the order of the checks from a
// request to its answer.
// Pure (Deno and Node, tested in diag-request.test.mjs): no clock, no storage, no network and no
// log of its own. The database lookups and the log are handed in by trip-diag/index.ts. Nothing
// given is changed. Nothing here comes from js/lib or g2: the plugin and the server share only
// the wire contract.
//
// THE PRIVACY RULE. The position of the wearer is never stored and never logged. The plugin's
// sanitiser is the first lock: an event says the SHAPE of a reading, never the reading. This
// file is the second lock: a body whose env or event data has a key named like a coordinate, a
// position or a token is refused whole (DIAG_FORBIDDEN_KEY), and a value is a short string, a
// whole number, a boolean or null, never an object or a list something could hide in, never a
// number with a fraction and never a text holding a decimal of three places or more (the plugin
// rounds every number and takes such decimals out, so an honest body has neither).
// The second lock is a net, not a proof: it knows key names and the look of a decimal, and
// cannot know a place name or a coordinate written another way. What keeps the promise is the
// plugin's sanitiser. A batch is also unauthenticated input (anyone holding a calendar link can
// post one): never paste a stored value into SQL or a shell.
// A bad body is refused, never repaired: nothing is cut, dropped or renamed on the way in.
//
// NEVER LOGGED: the token, the body, an event, a value of env. The log gets a short name and a
// status or code, and diagAnswer has no other way to write anything.

/**
 * Every limit of the function in one place. userDay, allDay, userBytes, allBytes and keepDays are
 * also constants inside glasses_diag_put() of migration 032 (its text test holds them equal).
 * Sized for a beta with a handful of testers: at the very most 10 MB stored in a day and 140 MB
 * in all, whatever is sent.
 */
export const DIAG_LIMITS = Object.freeze({
  bodyBytes: 48000,
  events: 100,
  keys: 24,
  keyChars: 64,
  textChars: 200,
  kindChars: 40,
  seqMax: 1000000,
  userDay: 300,
  allDay: 3000,
  userBytes: 2000000,
  allBytes: 10000000,
  keepDays: 14,
});

/**
 * A calendar link's secret: 32 random bytes as lower-case hex. Declared again here so that this
 * function imports nothing from trip-calendar or trip-route; the test holds the three equal.
 */
export const DIAG_TOKEN_PATTERN = /^[0-9a-f]{64}$/;

/** A key of env or of an event's data that is refused, whatever its value. */
export const DIAG_FORBIDDEN_KEY = /^(lat|lng|lon|latitude|longitude|coords?|position|token|t)$/i;

const VERSION_PATTERN = /^[0-9a-z][0-9a-z.+-]{0,19}$/;
const SESSION_PATTERN = /^[a-z0-9]{8,24}$/;
const KIND_PATTERN = /^[a-z0-9._-]{1,40}$/;
const BODY_KEYS = Object.freeze(["v", "t", "ver", "sid", "seq", "env", "events"]);
const EVENT_KEYS = Object.freeze(["at", "k", "d"]);
const BAD_REQUEST = Object.freeze({ ok: false, reason: "request" });

const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const onlyKeys = (record, allowed) => Object.keys(record).every((key) => allowed.includes(key));
const wholeNumber = (value, max) => Number.isInteger(value) && value >= 0 && value <= max;
// Text Postgres can hold as jsonb: no NUL and no half of a surrogate pair (what a string cut in
// the middle of an emoji ends with). Such a text is refused here, not at the insert.
const BROKEN_TEXT = /\u0000|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const soundText = (value, max) => typeof value === "string" && !BROKEN_TEXT.test(value) && Array.from(value).length <= max;

// What a coordinate looks like in a text: a decimal of three places or more.
const DECIMAL_TEXT = /\d[.,]\d{3,}/;
const plainValue = (value) =>
  value === null || typeof value === "boolean" || (typeof value === "number" && Number.isInteger(value)) ||
  (soundText(value, DIAG_LIMITS.textChars) && !DECIMAL_TEXT.test(value));

/**
 * A flat map of the contract: at most 24 keys, each 1 to 64 characters and none named like a
 * coordinate, a position or a token; each value a string of at most 200 characters with no
 * decimal of three places or more, a whole number, a boolean or null. An object or a list as a
 * value is no flat map.
 * @returns {Record<string, string | number | boolean | null> | null} a new object, or null
 */
function flatMapOf(value) {
  if (!isRecord(value)) return null;
  const entries = Object.entries(value);
  if (entries.length > DIAG_LIMITS.keys) return null;
  for (const [key, held] of entries) {
    if (key === "" || !soundText(key, DIAG_LIMITS.keyChars) || DIAG_FORBIDDEN_KEY.test(key)) return null;
    if (!plainValue(held)) return null;
  }
  return Object.fromEntries(entries);
}

/**
 * One event: { "at": ms since launch, "k": kind, "d": flat map } and no other key. An event with
 * nothing to say may leave "d" out; it reads as an empty map.
 * @returns {{ at: number, k: string, d: object } | null} a new object, or null
 */
function eventOf(value) {
  if (!isRecord(value) || !onlyKeys(value, EVENT_KEYS)) return null;
  if (!wholeNumber(value.at, Number.MAX_SAFE_INTEGER)) return null;
  if (typeof value.k !== "string" || !KIND_PATTERN.test(value.k)) return null;
  const d = value.d === undefined ? {} : flatMapOf(value.d);
  return d ? { at: value.at, k: value.k, d } : null;
}

/**
 * Reads the text of a request body:
 *   { "v": 1, "t": "<64 hex>", "ver": "1.1.8", "sid": "<8 to 24 of a-z0-9>", "seq": <0 and up>,
 *     "env": { flat map }, "events": [ 1 to 100 events ] }
 * at most 48000 bytes, and no other key at the top or in an event. A malformed token is no
 * error: it reads as token '' (a link that is not there), as trip-route does. Everything else
 * that is not the contract is refused whole.
 * @param {unknown} text  the body as sent, or anything else when it could not be read
 * @returns {{ ok: true, token: string, batch: { ver: string, sid: string, seq: number, env: object, events: object[] } } | { ok: false, reason: 'request' }}
 */
export function readDiag(text) {
  if (typeof text !== "string") return BAD_REQUEST;
  if (new TextEncoder().encode(text).length > DIAG_LIMITS.bodyBytes) return BAD_REQUEST;
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return BAD_REQUEST;
  }
  if (!isRecord(body) || body.v !== 1 || !onlyKeys(body, BODY_KEYS)) return BAD_REQUEST;
  if (typeof body.ver !== "string" || !VERSION_PATTERN.test(body.ver)) return BAD_REQUEST;
  if (typeof body.sid !== "string" || !SESSION_PATTERN.test(body.sid)) return BAD_REQUEST;
  if (!wholeNumber(body.seq, DIAG_LIMITS.seqMax)) return BAD_REQUEST;
  const env = flatMapOf(body.env);
  if (!env) return BAD_REQUEST;
  if (!Array.isArray(body.events) || body.events.length < 1 || body.events.length > DIAG_LIMITS.events) return BAD_REQUEST;
  const events = body.events.map(eventOf);
  if (events.includes(null)) return BAD_REQUEST;
  const token = typeof body.t === "string" && DIAG_TOKEN_PATTERN.test(body.t) ? body.t : "";
  return { ok: true, token, batch: { ver: body.ver, sid: body.sid, seq: body.seq, env, events } };
}

/** On every answer: any origin may ask (the plugin's page has no origin that could be listed). */
export const DIAG_CORS = Object.freeze({ "Access-Control-Allow-Origin": "*" });
const BASE_HEADERS = Object.freeze({ ...DIAG_CORS, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
export const DIAG_HEADERS = Object.freeze({ ...BASE_HEADERS, "Content-Type": "application/json; charset=utf-8" });
export const DIAG_OPTIONS_HEADERS = Object.freeze({
  ...BASE_HEADERS,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Max-Age": "86400",
});
export const DIAG_ALLOW = "POST, OPTIONS";

export const DIAG_STORED_BODY = '{"v":1,"ok":true}';
export const DIAG_NOT_LINKED_BODY = '{"v":1,"linked":false}';
export const DIAG_BAD_REQUEST_BODY = '{"v":1,"ok":false,"reason":"request"}';

/** Why a linked batch was not stored. "busy" is the limit; the other two are faults of the server. */
export const DIAG_REASONS = Object.freeze(["busy", "setup", "service"]);

/** The body of a batch that was not stored. An unknown reason reads as "service". */
export const diagRefusedBody = (reason) => JSON.stringify({ v: 1, ok: false, reason: DIAG_REASONS.includes(reason) ? reason : "service" });

/** What glasses_diag_put() said, as 'ok' or the reason the batch was not stored. */
export function putVerdict(data, errorCode) {
  if (errorCode !== null && errorCode !== undefined && errorCode !== "") {
    // The function of migration 032 is not there yet: nothing is stored without its limit.
    return errorCode === "PGRST202" || errorCode === "42883" ? "setup" : "service";
  }
  if (data === true) return "ok";
  return data === false ? "busy" : "service";
}

const reply = (status, body, headers = DIAG_HEADERS) => ({ status, headers: { ...headers }, body });
const refusedReply = (reason) => reply(200, diagRefusedBody(reason));
const codeOf = (value) => (typeof value === "string" || typeof value === "number" ? value : "");
const nameOf = (err) => (err instanceof Error ? err.name : "");

/**
 * From a request to its answer, each check failing closed, in the order of the contract: method,
 * body, token, configuration, link, then one call that counts and stores.
 *   204            OPTIONS
 *   405            any method but POST and OPTIONS
 *   400            a body that is not the contract
 *   200 linked:false   a malformed or unknown token
 *   200 ok:true        stored
 *   200 ok:false       reason "busy" (over a limit), "setup" (settings or migration 032 missing)
 *                      or "service" (a fault of the database)
 * @param {{ method: string, text: unknown }} request  text: the body read with a cap, null when
 *   it was too long or could not be read
 * @param {object} deps
 * @param {boolean} deps.configured  SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set
 * @param {(token: string) => Promise<{ userId: string | null, code?: unknown }>} deps.lookup
 *   the owner of the link; code set on a database error
 * @param {(userId: string, batch: object) => Promise<{ data: unknown, code?: unknown }>} deps.put
 *   glasses_diag_put()
 * @param {(what: string, code: string | number) => void} deps.log
 * @returns {Promise<{ status: number, headers: Record<string, string>, body: string | null }>}
 */
export async function diagAnswer(request, deps) {
  if (request.method === "OPTIONS") return reply(204, null, DIAG_OPTIONS_HEADERS);
  if (request.method !== "POST") return reply(405, DIAG_BAD_REQUEST_BODY, { ...DIAG_HEADERS, Allow: DIAG_ALLOW });

  const sent = readDiag(request.text);
  if (!sent.ok) return reply(400, DIAG_BAD_REQUEST_BODY);
  if (!sent.token) return reply(200, DIAG_NOT_LINKED_BODY);

  try {
    if (!deps.configured) {
      deps.log("not configured", "");
      return refusedReply("setup");
    }
    const link = await deps.lookup(sent.token);
    if (link.code !== null && link.code !== undefined) {
      deps.log("link read", codeOf(link.code));
      return refusedReply("service");
    }
    if (!link.userId) return reply(200, DIAG_NOT_LINKED_BODY);
    const put = await deps.put(link.userId, sent.batch);
    const verdict = putVerdict(put.data, put.code);
    if (verdict === "ok") return reply(200, DIAG_STORED_BODY);
    // The limit is no problem to log: it is the function doing its work.
    if (verdict !== "busy") deps.log("put", codeOf(put.code));
    return refusedReply(verdict);
  } catch (err) {
    deps.log("failed", nameOf(err));
    return refusedReply("service");
  }
}
