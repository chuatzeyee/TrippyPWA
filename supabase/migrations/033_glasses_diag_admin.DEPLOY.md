# Admins read the glasses diagnostics (033): deploy notes

Nothing below has been applied or deployed. The migration file is
`supabase/migrations/033_glasses_diag_admin.sql` (the migrations folder is gitignored: commit its
three files with `git add -f`). The SQL was checked by eye and by its text test
(`033_glasses_diag_admin.test.mjs`). It has not been run against any Postgres.

## What this is for

The Admin page of Trippy has a fifth section, Glasses. It reads the batches the Diagnostics
switch of the glasses plugin sent (table `glasses_diag`, migration 032) and does the reading a
person did by hand in the SQL editor: launches, the requests by page visibility, a verdict with
its evidence, the probe and a timeline. Migration 032 closed the table to every API role, so the
page needs this one grant and this one policy.

## What migration 033 changes

1. **`grant select on public.glasses_diag to authenticated`.** The grant alone shows nothing:
   row level security has been on since 032.
2. **One policy**, `"Admins can read glasses diagnostics"`, for `select`, to `authenticated`,
   `using (public.is_admin())`. `is_admin()` is the function of migration 009 that `app_logs`
   has used since 011. An admin sees every row; any other signed in account sees none.

Nothing else. No insert, update or delete for anyone: `glasses_diag_put()` of 032 stays the only
writer, and rows are still deleted after 14 days. `anon` gets nothing. Applying the file reads
and changes no row and is safe to run more than once.

The rows are unauthenticated input (whoever holds a calendar link can post a batch). The page
reads every value by type, cuts it, and escapes it before it is drawn
(`js/admin/admin-glasses-model.js`, `js/admin/admin-glasses.test.js`).

## Apply order

1. Migration 032 must be applied (the table must be there).
2. **Apply the migration.** In the SQL editor, logged in as postgres, run the whole of
   `033_glasses_diag_admin.sql`. Then check:

   ```sql
   select has_table_privilege('authenticated', 'public.glasses_diag', 'select');   -- t
   select has_table_privilege('authenticated', 'public.glasses_diag', 'insert');   -- f
   select has_table_privilege('authenticated', 'public.glasses_diag', 'update');   -- f
   select has_table_privilege('authenticated', 'public.glasses_diag', 'delete');   -- f
   select has_table_privilege('anon', 'public.glasses_diag', 'select');            -- f
   select policyname, cmd, roles, qual from pg_policies where tablename = 'glasses_diag';
   --   one row: Admins can read glasses diagnostics | SELECT | {authenticated} | is_admin()
   ```

3. **Deploy the app** (the build with the Glasses section). No function changes: `trip-diag`
   needs no redeploy.
4. **Check it** signed in as an admin: Admin, Glasses shows the launches. Signed in as an
   account that is not an admin the Admin page is refused as before, and a direct read of
   `glasses_diag` with that session answers an empty list.

## If something is wrong

- The section says "Migration 033 is not applied yet": the read was refused (code 42501), so
  the grant is missing. Run the file.
- The section says "The diagnostics table is not there": migration 032 is not applied.
- The section says "No diagnostics in the last 14 days" although rows exist: the grant is there
  and the policy is not, or the account is not an admin. Run the file again and look at
  `pg_policies` as above.

## Rollback

Run the two lines at the end of `033_glasses_diag_admin.sql`. The section then says the
migration is not applied; nothing else reads the table through the API.
