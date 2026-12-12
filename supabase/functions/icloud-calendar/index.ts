// Writes the caller's trips into a calendar named Trippy in their own iCloud, over CalDAV, with
// the Apple ID and the app-specific password they gave for it. Deployed with the gateway's JWT
// check on. POST JSON { action }:
//   connect { appleId, appPassword, consent: true }   signs in to iCloud, makes the calendar,
//       stores the password sealed (AES-256-GCM, bound to the user id) and starts a first run
//   sync {}                                            starts a run unless one is going, Apple
//       asked for a pause, or Apple refused the password
//   disconnect { removeCalendar }                      deletes what is stored, and the calendar
//       too when asked
// Replies are { ok: true, ... } or { ok: false, error: '<code>' }.
//
// The caller is the user of the verified JWT (getCallerUserId); no id is read from the body.
// Secrets: ICLOUD_KEY, base64 of 32 random bytes. Without it nothing can be connected or run.
// The password is sent only to https on caldav.icloud.com or pNN-caldav.icloud.com, never
// following a redirect (../_shared/caldav.mjs, ./apple.mjs). Logged: short names and status
// codes only, never the password, the Authorization header, the Apple ID, a body or an answer.
//
// This file is the shell: the caller, the body, the key and the wiring. The actions are in
// ./actions.mjs, a run in ./run.mjs, iCloud in ./apple.mjs, the tables in ./store.mjs, and the
// decisions in ../_shared/icloud-plan.mjs. All of those are driven by vitest.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeadersFor, getCallerUserId, json, readJsonBody } from "../_shared/http.ts";
import { importKey } from "../_shared/secret-box.mjs";
import { handle } from "./actions.mjs";
import { icloudStore } from "./store.mjs";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const APP_URL = Deno.env.get("APP_URL") || "https://chuatzeyee.github.io/TrippyPWA/";
const BODY_BYTES = 2_000;

const log = (name: string, detail?: string | number) => {
  console.log(`icloud-calendar: ${name}${detail === undefined || detail === "" ? "" : ` ${detail}`}`);
};

const admin = createClient(SUPABASE_URL, SERVICE_KEY);
const db = icloudStore(admin, log);

// The key, imported once for the life of the worker. Null when ICLOUD_KEY is missing or is not
// base64 of 32 bytes: connect and sync then answer 'unavailable'.
const keyOnce: Promise<CryptoKey | null> = importKey(Deno.env.get("ICLOUD_KEY")).catch(() => {
  log("key_unusable");
  return null;
});

// Runs a task after the reply where the runtime can keep the worker alive for it, else before
// the reply (local dev), so a run is never dropped. A task here never rejects: runSync catches.
async function background(task: () => Promise<unknown>): Promise<void> {
  // @ts-ignore EdgeRuntime is provided by the Supabase Deno runtime.
  const waitUntil = typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil;
  if (waitUntil) {
    // @ts-ignore
    EdgeRuntime.waitUntil(task().catch(() => log("background_failed")));
    return;
  }
  await task().catch(() => log("background_failed"));
}

serve(async (req: Request) => {
  const cors = corsHeadersFor(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, error: "method" }, 405, cors);
  try {
    const userId = await getCallerUserId(req);
    if (!userId) return json({ ok: false, error: "unauthorized" }, 401, cors);
    const { body, status } = await readJsonBody(req, BODY_BYTES);
    if (status) return json({ ok: false, error: status === 413 ? "too_large" : "invalid" }, status, cors);
    const answer = await handle({ db, fetch, key: await keyOnce, background, appUrl: APP_URL, log }, userId, body);
    return json(answer.body, answer.status, cors);
  } catch {
    // The reason is not logged: an error from this path may repeat part of the request.
    log("failed");
    return json({ ok: false, error: "failed" }, 500, cors);
  }
});
