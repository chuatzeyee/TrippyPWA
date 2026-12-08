-- 028: the traveller's mobile plan at home, for the SIM and data section of a
-- trip (do not apply until the owner says so).
--
-- profiles.home_carrier ("GOMO") and profiles.home_plan ("5G+ Value") are free
-- text the owner types in Settings or on the trip page. The trip-connectivity
-- function reads them for the signed-in owner to ask what roaming on that plan
-- costs in the trip's countries. Lengths match LIMITS.carrier and
-- LIMITS.homePlan in supabase/functions/_shared/connectivity.mjs.
--
-- Safe to run again. The function works before this is applied (it reads the
-- profile without the two columns and gives advice with no home plan).
-- No policy change: "Users can update own profile" (001_initial_schema.sql:21-23)
-- covers the new columns, and guard_profile_role (020_security_hardening.sql:38-61)
-- only looks at role.
-- Rollback: alter table public.profiles drop constraint if exists profiles_home_plan_len;
--           alter table public.profiles drop column if exists home_carrier;
--           alter table public.profiles drop column if exists home_plan;

alter table public.profiles add column if not exists home_carrier text default '';
alter table public.profiles add column if not exists home_plan text default '';

do $$ begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_home_plan_len' and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles add constraint profiles_home_plan_len
      check (char_length(coalesce(home_carrier, '')) <= 40 and char_length(coalesce(home_plan, '')) <= 60);
  end if;
end $$;
