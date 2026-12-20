-- 033: an admin may read the diagnostics of the glasses plugin (do not apply
-- until the owner says so).
--
-- Migration 032 made glasses_diag for the service role alone, so its rows
-- could be read in the SQL editor only. The Admin page of Trippy now has a
-- Glasses section that reads them (js/data/admin-repository.js,
-- fetchGlassesDiag), as it reads app_logs since migration 011: through one
-- policy that asks public.is_admin() (migration 009).
--
--   1. grant select on glasses_diag to authenticated. A grant alone shows
--      nothing: row level security is on (032) and decides which rows.
--   2. one policy, for select, for authenticated: using (public.is_admin()).
--      An admin sees every row, everyone else sees none.
--
-- Nothing else changes. Nobody gets insert, update or delete: the function
-- glasses_diag_put() of 032 stays the only writer, and the 14 days it keeps
-- rows stay as they are. anon gets nothing. The rows are still
-- unauthenticated input (whoever holds a calendar link can post a batch):
-- the page escapes every value it draws.
--
-- Applying this file reads and changes no row, creates no table and no
-- function, and starts no scheduled job.
--
-- Safe to run again: the policy is dropped if it is there and made anew, the
-- grant is repeated.
-- Apply AFTER 032. Before this is applied the Glasses section says
-- "Migration 033 is not applied yet" and everything else works as before.
-- Order and checks: 033_glasses_diag_admin.DEPLOY.md.
--
-- Rollback: the commented section at the end of this file.

grant select on public.glasses_diag to authenticated;

drop policy if exists "Admins can read glasses diagnostics" on public.glasses_diag;
create policy "Admins can read glasses diagnostics"
  on public.glasses_diag for select
  to authenticated
  using (public.is_admin());

-- ===================================================================
-- Rollback (run by hand; the Glasses section then says the migration is
-- not applied, and the rows are read in the SQL editor as before):
-- ===================================================================
-- drop policy if exists "Admins can read glasses diagnostics" on public.glasses_diag;
-- revoke select on public.glasses_diag from authenticated;
