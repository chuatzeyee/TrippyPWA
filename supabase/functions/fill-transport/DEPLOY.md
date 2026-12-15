# fill-transport: deploy note

Plans the ways to the stops of a trip that have none (an imported plan stores no transport
options; a generated plan has none on the first stop of a day). Nothing here is deployed yet.

Deploy, with the gateway's JWT check left ON (the browser calls it with the user's session):

```bash
npx supabase functions deploy fill-transport --project-ref <project-ref> --yes
```

No migration and no new secret. Settings read: `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY` (set by Supabase) and `GEMINI_API_KEY` (already set).

What it does:

- `POST { "tripId": "<uuid>", "after": <position, optional> }` from the owner or an editor. One call plans one batch of about
  20 stops (to the end of a day, 26 at most) with one call of the shared Gemini chain, and answers
  `{ ok, filled, left, skipped, next, more }`. The app calls again with `after` set to `next`
  while `more` is true, so every call asks for stops past the last one asked and a stop the model
  leaves without a way is not asked twice in a run. A trip of 77 stops is about four calls. A run
  that wrote nothing (and was not only stops with no known start) leaves the button as Try again.
- Where a stop starts: the stop before it that day, else the stay of the night before, else the
  last stop of the day before, else home at city level (the departure city of the plan, else
  `profiles.home_city`). No known start: the stop is skipped, nothing is invented.
- Only a stop whose `transport_options` is empty is named to the model, and the write is guarded
  by the same test in SQL, so nothing a traveller or the generator wrote is replaced.
  `getting_there`, `transport_mode`, `transport_duration` and `transport_cost` are written from
  the first option only when all four are empty.
- The answer of the model is untrusted: at most three ways a stop, text capped (mode 16, label
  120, duration 16, cost 16), control characters, angle brackets, long dashes, middle dots and
  bullets removed, a walk over 25 minutes dropped.
- Limit: the per-account daily bucket `alternatives` of migration 020, 60 a day (shared with
  suggested alternatives, park guides and SIM checks). Over it: 429 `{ ok: false, error: "limit" }`.
- Logs hold counts and timings only. Booking references, notes and tips never reach the prompt.

When it runs: once after an import saves (in the background), and from the Plan transport
button above the day cards of a trip whose stops lack ways. Then deploy the PWA. The glasses
need no server change: version 2 of the feed already carries the options.
