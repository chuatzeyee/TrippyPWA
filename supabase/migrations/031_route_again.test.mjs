// Migration 031 is applied by hand in the SQL editor, so its text is the only thing a test can
// hold: route_ask() is the function of 030 with one number changed, route_again() writes nothing,
// both hold the limits of the function code and both are for the service role alone.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { ROUTE_LIMITS } from '../functions/_shared/route-request.mjs';
import { ROUTE_WORDS } from '../../js/lib/hud-route.js';

const read = (name) => readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');
const flat = (source) => source.split('\n').map((line) => line.replace(/--.*$/, '')).join('\n').replace(/\s+/g, ' ').trim().toLowerCase();
const fnOf = (sql, name) => (sql.match(new RegExp(`create or replace function public\\.${name}\\(.*?\\$\\$;`)) || [])[0] || '';

const text = read('031_route_again.sql');
const sql = flat(text);
const ask = fnOf(sql, 'route_ask');
const again = fnOf(sql, 'route_again');

describe('migration 031: route_ask()', () => {
  it('is the function of migration 030 with the hourly limit alone changed', () => {
    const before = fnOf(flat(read('030_route_asks.sql')), 'route_ask');
    expect(before).not.toBe('');
    expect(ask).toBe(before.replace('c_user_hour constant integer := 20;', 'c_user_hour constant integer := 30;'));
  });

  it('holds the limits of the function code, and the glasses say the same figures', () => {
    expect([ROUTE_LIMITS.userHour, ROUTE_LIMITS.userDay, ROUTE_LIMITS.allDay]).toEqual([30, 60, 2500]);
    for (const fn of [ask, again]) {
      expect(fn).toContain(`c_user_hour constant integer := ${ROUTE_LIMITS.userHour};`);
      expect(fn).toContain(`c_user_day constant integer := ${ROUTE_LIMITS.userDay};`);
      expect(fn).toContain(`c_all_day constant integer := ${ROUTE_LIMITS.allDay};`);
    }
    expect([ROUTE_WORDS.limitHour, ROUTE_WORDS.limitDay]).toEqual([`${ROUTE_LIMITS.userHour} an hour`, `${ROUTE_LIMITS.userDay} a day`]);
  });
});

describe('migration 031: route_again()', () => {
  it('is one new function, taking an account id and answering text, stable and security definer with a pinned search_path', () => {
    expect(again).toContain('public.route_again(p_user_id uuid) returns text language plpgsql stable security definer set search_path = public, pg_temp as $$');
  });

  it('writes nothing and takes no lock', () => {
    expect(again).not.toMatch(/\b(insert|update|delete|truncate|lock)\b/);
  });

  it('answers the limit with the longest wait, in whole seconds of at least 1, or none', () => {
    expect(again).toContain("order by a.asked_at asc offset v_own - c_user_hour limit 1;");
    expect(again).toContain("order by a.asked_at asc offset v_own_day - c_user_day limit 1;");
    expect(again).toContain("order by a.asked_at asc offset v_all - c_all_day limit 1;");
    expect((again.match(/greatest\(1, ceil\(extract\(epoch from/g) || []).length).toBe(3);
    for (const kind of ['hour', 'day', 'all']) expect(again).toContain(`if v_secs > v_wait then v_wait := v_secs; v_kind := '${kind}'; end if;`);
    expect(again).toContain("if v_kind = 'none' then return 'none'; end if; return v_kind || ':' || v_wait::text;");
  });

  it('refuses a missing account id', () => {
    expect(again).toContain("if p_user_id is null then raise exception 'a user id is required' using errcode = '22004'; end if;");
  });
});

describe('migration 031: what it leaves alone', () => {
  it('gives both functions to the service role alone', () => {
    for (const name of ['route_ask', 'route_again']) {
      const revoke = sql.indexOf(`revoke all on function public.${name}(uuid) from public, anon, authenticated;`);
      expect(revoke, name).toBeGreaterThan(sql.indexOf(`create or replace function public.${name}(`));
      expect(sql.indexOf(`grant execute on function public.${name}(uuid) to service_role;`), name).toBeGreaterThan(revoke);
    }
    expect(sql).not.toMatch(/\bto [a-z_, ]*\b(anon|authenticated|public)\b/);
  });

  it('creates no table, drops nothing, touches no other table and starts no job', () => {
    expect(sql).not.toMatch(/\b(drop|create table|alter table|create index|cron|truncate|calendar_feeds|trips)\b/);
    expect((sql.match(/create or replace function/g) || []).length).toBe(2);
  });

  it('keeps the rollback as a comment', () => {
    expect(text).toContain('-- drop function if exists public.route_again(uuid);');
  });

  it('keeps to the house rules: no dash, middle dot or ellipsis character, under 400 lines', () => {
    for (const name of ['031_route_again.sql', '031_route_again.DEPLOY.md', '031_route_again.test.mjs']) {
      const body = read(name);
      expect(body, name).not.toMatch(new RegExp(`[${[0x2013, 0x2014, 0xb7, 0x2022, 0x2026].map((c) => String.fromCharCode(c)).join('')}]`));
      expect(body.split('\n').length, name).toBeLessThan(400);
    }
  });
});
