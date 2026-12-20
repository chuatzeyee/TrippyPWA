// Diagnostics sent back by the Trippy plugin on Even Realities glasses (the beta, plugin 1.1.8):
//   POST /functions/v1/trip-diag        (OPTIONS gets 204; any other method gets 405)
//   body { "v": 1, "t": "<calendar link token>", "ver", "sid", "seq", "env": { ... },
//          "events": [ { "at", "k", "d": { ... } } ] }
// sent as text/plain, so the page makes no preflight. A batch is stored as one row of
// glasses_diag (migration 032) and read by the owner in the SQL editor, to find out why a
// wearer sees "No position". The plugin sends nothing until the wearer turns Diagnostics on.
//
// THE PRIVACY RULE. The position of the wearer is never stored and never logged, here as in
// trip-route. An event says the SHAPE of what the Even app handed over (which keys, which types,
// in range or not, how old, how long the call took, the name of an error), never a coordinate, a
// stop or station name, trip content or the token. The plugin's sanitiser is the first lock;
// ../_shared/diag-request.mjs is the second: a body with a key named like a coordinate, a
// position or a token, with an object or a list as a value, with a number that has a fraction or
// a text holding a long decimal, is refused whole with 400. It is a net, not a proof: what keeps
// the promise is the plugin's sanitiser.
//
// Deployed with --no-verify-jwt: the plugin holds no Supabase key and no session, as for
// trip-route. The token of the wearer's calendar link, in the POST body, is the only credential
// (calendar_feeds.token, migration 029). So the function is no open store:
//   - A body that is not the contract gets 400, and one longer than 48000 bytes is not read to
//     its end. A malformed or unknown token gets 200 with {"v":1,"linked":false}.
//   - Each batch is counted and stored in one step by glasses_diag_put(): 300 batches or 2 MB in
//     24 hours for an account, 3000 or 10 MB for everyone, rows deleted after 14 days. Over a limit the
//     answer is {"v":1,"ok":false,"reason":"busy"}. Without that function or without the
//     database settings the answer is "setup"; a fault of the database is "service". Nothing is
//     stored without its limit.
// The token travels in the body, never in the address: the gateway logs the path only. It is
// the filter of one read of calendar_feeds and goes nowhere else: the row stored holds the
// account id, not the token. The "last fetched" stamp of the calendar link is not touched.
// NEVER LOGGED: the token, the body, an event, a value of env, an error message. Only a short
// name and a status or code. No request leaves this function but the two to the database.
// All of the logic is in ../_shared/diag-request.mjs (the body, the limits, the order of the
// checks). This file only reads the request, the settings and the database.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { DIAG_LIMITS, diagAnswer } from "../_shared/diag-request.mjs";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

const CONFIGURED = SUPABASE_URL !== "" && SERVICE_KEY !== "";
// Made only when configured: createClient throws on an empty address, and the answer must be "setup".
const admin = CONFIGURED ? createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

interface Batch {
  ver: string;
  sid: string;
  seq: number;
  env: Record<string, unknown>;
  events: unknown[];
}

// A short name and a code, never a message: see the header.
function logProblem(what: string, code: unknown): void {
  console.error("trip-diag:", what, typeof code === "string" || typeof code === "number" ? code : "");
}

// The body as text, or null when it is longer than the cap or cannot be read. Reading stops at the cap.
async function readCapped(req: Request, maxBytes: number): Promise<string | null> {
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  const whole = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    whole.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(whole);
}

// The owner of the link: the token is the filter, and it goes nowhere else.
async function lookup(token: string): Promise<{ userId: string | null; code?: unknown }> {
  if (!admin) return { userId: null, code: "not configured" };
  const { data, error } = await admin.from("calendar_feeds").select("user_id").eq("token", token).maybeSingle();
  if (error) return { userId: null, code: error.code || "error" };
  return { userId: typeof data?.user_id === "string" ? data.user_id : null };
}

// One batch, counted and stored in one step by the database.
async function put(userId: string, batch: Batch): Promise<{ data: unknown; code?: unknown }> {
  if (!admin) return { data: null, code: "not configured" };
  const { data, error } = await admin.rpc("glasses_diag_put", {
    p_user: userId,
    p_ver: batch.ver,
    p_sid: batch.sid,
    p_seq: batch.seq,
    p_env: batch.env,
    p_events: batch.events,
  });
  return error ? { data: null, code: error.code || "error" } : { data };
}

serve(async (req: Request) => {
  const text = req.method === "POST" ? await readCapped(req, DIAG_LIMITS.bodyBytes) : null;
  const answer = await diagAnswer({ method: req.method, text }, {
    configured: CONFIGURED,
    lookup,
    put,
    log: logProblem,
  });
  return new Response(answer.body, { status: answer.status, headers: answer.headers });
});
