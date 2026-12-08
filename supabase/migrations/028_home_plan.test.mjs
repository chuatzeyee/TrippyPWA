// Migration 028 is applied by hand in the SQL editor, so its text is the only
// thing a test can hold: it must be safe to run twice, add nothing but the two
// profile columns and their length check, and keep the lengths the app uses.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { LIMITS } from '../functions/_shared/connectivity.mjs';

const text = readFileSync(new URL('./028_home_plan.sql', import.meta.url), 'utf8');
// The statements only: comments hold the rollback and must not count.
const sql = text.split('\n').map((line) => line.replace(/--.*$/, '')).join('\n').replace(/\s+/g, ' ').trim().toLowerCase();
const doBlocks = sql.match(/do \$\$.*?\$\$;/g) || [];
const outside = doBlocks.reduce((rest, blockText) => rest.replace(blockText, ' '), sql);

describe('migration 028_home_plan', () => {
  it('adds the two profile columns as text that defaults to empty, only if missing', () => {
    expect(sql).toContain("alter table public.profiles add column if not exists home_carrier text default '';");
    expect(sql).toContain("alter table public.profiles add column if not exists home_plan text default '';");
    expect(sql.match(/add column/g)).toHaveLength(2);
    expect(sql.match(/add column if not exists/g)).toHaveLength(2);
  });

  it('adds the length check once, inside a block that looks in pg_constraint first', () => {
    expect(sql.match(/add constraint/g)).toHaveLength(1);
    expect(outside).not.toContain('add constraint');
    expect(doBlocks).toHaveLength(1);
    expect(doBlocks[0]).toMatch(/if not exists \(\s*select 1 from pg_constraint where conname = 'profiles_home_plan_len'/);
    expect(doBlocks[0]).toContain("conrelid = 'public.profiles'::regclass");
    expect(doBlocks[0].indexOf('pg_constraint')).toBeLessThan(doBlocks[0].indexOf('add constraint profiles_home_plan_len'));
  });

  it('holds the carrier and the plan to the lengths the app allows, and lets a null through', () => {
    expect(doBlocks[0]).toContain(`char_length(coalesce(home_carrier, '')) <= ${LIMITS.carrier}`);
    expect(doBlocks[0]).toContain(`char_length(coalesce(home_plan, '')) <= ${LIMITS.homePlan}`);
    expect(LIMITS.carrier).toBe(40);
    expect(LIMITS.homePlan).toBe(60);
  });

  it('touches profiles only: no policy, grant, trigger, function, drop, delete or update of rows', () => {
    expect(sql).not.toMatch(/\b(policy|grant|revoke|trigger|function|drop|delete|truncate|update|insert|not null)\b/);
    expect(sql.match(/alter table [a-z_.]+/g).every((t) => t === 'alter table public.profiles')).toBe(true);
  });

  it('says it is not applied by the build, and how to undo it', () => {
    expect(text).toMatch(/^-- 028/);
    expect(text).toMatch(/do not apply/i);
    expect(text).toMatch(/Rollback:/);
    expect(text).not.toMatch(/[\u2012-\u2015\u00b7\u2022]/);
  });
});
