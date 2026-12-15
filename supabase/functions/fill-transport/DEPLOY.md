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
  `{ ok, filled, left, skipped, none, next, more }`. The app calls again with `after` set to `next`
  while `more` is true, so every call asks for stops past the last one asked and a stop the model
  leaves without a way is not asked twice in a run. A trip of 77 stops is about four calls. A run
  that wrote nothing leaves the button as Try again, unless every stop left had no known start
  (`skipped`) or was answered by the model with no usable way (`none`: a desk, a room, an airport
  the traveller is already in); then the run is done and the button does not come back for them.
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

## Held to what the glasses can use (plugin 0.10.0)

An audit of a trip of 77 stops planned by the first version found whole classes of fault in what
the model wrote. The planner now holds to these rules (`_shared/transport-fill.mjs`, tested in
`transport-fill-plan.test.mjs`):

- A flight is never asked for or written: the way to the airport is the stop before it. The app
  counts a flight as needing no way, so the Plan transport button does not come back for one.
- `mode` is the vehicle, one of a fixed list in the schema (walk, bus, tram, train, subway, metro,
  mrt, lrt, monorail, ferry, cable car, taxi, grab, uber, didi, gojek, bolt, car), never the name
  of a line. The cleaner reads any other mode from the label, so a line name can no longer be
  stored as a mode (it read as a private ride on the glasses).
- The boarding point is where the traveller gets on first, within a short walk of where they
  are, not the main leg of the journey; the rest of a journey of several legs follows in the
  label. A station is written one way throughout.
- No walk to a gate, a desk, a lobby or a room, no walk on a stop that is itself a journey, and no
  walk to a stop that stores no place: the model is told, and the cleaner drops them.
- A stop is told to be the journey only when its title names a vehicle and where to. An errand
  filed under transport ("Store a case at the desk") is a place, and so is a place that was
  reached by a ride: the stop after it starts there.

Deploy as before, JWT check ON (no `--no-verify-jwt`):

```bash
npx supabase functions deploy fill-transport --project-ref <project-ref> --yes
```

No migration and no new secret. Stops already planned are not touched by a deploy: only a stop
with no options is ever written. A repair for stops planned badly by the first version is a
separate, reviewed step (a dry run and guarded SQL were prepared outside the repo for the trip
that was audited). The model's answers under the new prompt have not been seen yet: check the
first run on a real trip by eye.
