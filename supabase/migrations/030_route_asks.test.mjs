// Migration 030 is applied by hand in the SQL editor, so its text is the only thing a test can
// hold: it must be safe to run twice, keep the count away from the API roles, pin the
// search_path of its function, hold the limits of the function code, and store no position.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { ROUTE_LIMITS } from '../functions/_shared/route-request.mjs';

const read = (name) => readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');
// The statements only: comments hold the rollback and must not count.
const flat = (source) => source.split('\n').map((line) => line.replace(/--.*$/, '')).join('\n').replace(/\s+/g, ' ').trim().toLowerCase();

const text = read('030_route_asks.sql');
const sql = flat(text);
const count = (pattern) => (sql.match(pattern) || []).length;
const table = ((sql.match(/create table if not exists public\.route_asks \((.*?)\); create index/) || [])[1] || '').trim();
const fn = (sql.match(/create or replace function public\.route_ask\(.*?\$\$;/) || [])[0] || '';

describe('migration 030_route_asks: the table', () => {
  it('makes one table, only if missing, with row level security on', () => {
    expect(count(/create table/g)).toBe(1);
    expect(table).not.toBe('');
    expect(sql).toContain('alter table public.route_asks enable row level security;');
  });

  it('holds an account and a time and no column a position could go into', () => {
    expect(table).toBe('user_id uuid not null references auth.users(id) on delete cascade, asked_at timestamptz not null default now()');
    expect(sql).not.toMatch(/\b(lat|lng|lon|latitude|longitude|point|geometry|geography|coord\w*|position|token|trip_id|stop\w*|json\w*)\b/);
  });

  it('removes the rows of a deleted account by the foreign key', () => {
    expect(table).toContain('references auth.users(id) on delete cascade');
  });

  it('makes its two indexes only if missing', () => {
    expect(sql).toContain('create index if not exists idx_route_asks_user_time on public.route_asks(user_id, asked_at);');
    expect(sql).toContain('create index if not exists idx_route_asks_time on public.route_asks(asked_at);');
    expect(count(/create (unique )?index/g)).toBe(2);
  });

  it('has no policy, takes every right from the API roles first and gives the service role alone any', () => {
    expect(sql).not.toContain('policy');
    const revoke = sql.indexOf('revoke all on public.route_asks from anon, authenticated;');
    expect(revoke).toBeGreaterThan(sql.indexOf('enable row level security'));
    const grants = [...sql.matchAll(/grant [^;]*? to [a-z_, ]+;/g)];
    expect(grants.map((g) => g[0])).toEqual(['grant all on public.route_asks to service_role;', 'grant execute on function public.route_ask(uuid) to service_role;']);
    expect(grants[0].index).toBeGreaterThan(revoke);
    expect(sql).not.toMatch(/\bto [a-z_, ]*\b(anon|authenticated|public)\b/);
  });
});

describe('migration 030_route_asks: route_ask()', () => {
  it('is one function, replaced when there, taking an account id and answering text', () => {
    expect(count(/create or replace function/g)).toBe(1);
    expect(count(/create function/g)).toBe(0);
    expect(fn).toContain('public.route_ask(p_user_id uuid) returns text language plpgsql');
  });

  it('is security definer with a pinned search_path', () => {
    expect(fn).toContain('security definer set search_path = public, pg_temp as $$');
  });

  it('can be executed by the service role alone', () => {
    const revoke = sql.indexOf('revoke all on function public.route_ask(uuid) from public, anon, authenticated;');
    expect(revoke).toBeGreaterThan(sql.indexOf('create or replace function'));
    expect(sql.indexOf('grant execute on function public.route_ask(uuid) to service_role;')).toBeGreaterThan(revoke);
  });

  it('holds the limits of the function code', () => {
    expect(fn).toContain(`c_user_hour constant integer := ${ROUTE_LIMITS.userHour};`);
    expect(fn).toContain(`c_all_day constant integer := ${ROUTE_LIMITS.allDay};`);
    expect(ROUTE_LIMITS.userHour).toBe(20);
    expect(fn).toContain(`c_user_day constant integer := ${ROUTE_LIMITS.userDay};`);
    expect(ROUTE_LIMITS.userDay).toBe(60);
    expect(fn).toContain("if v_own_day >= c_user_day then return 'user'; end if;");
    expect(fn).toContain('count(*) filter (where a.user_id = p_user_id), count(*) into v_own, v_own_day, v_all');
    expect(ROUTE_LIMITS.allDay).toBe(2500);
    expect(fn).toContain("if v_own >= c_user_hour then return 'user'; end if;");
    expect(fn).toContain("if v_all >= c_all_day then return 'all'; end if;");
  });

  it('takes the lock first, reads the clock after it, then deletes, counts, refuses or records, in that order', () => {
    const order = [
      "perform pg_advisory_xact_lock(hashtext('public.route_asks'));",
      'v_now := clock_timestamp();',
      "delete from public.route_asks a where a.asked_at < v_now - interval '1 day';",
      "count(*) filter (where a.user_id = p_user_id and a.asked_at > v_now - interval '1 hour'), count(*) filter (where a.user_id = p_user_id), count(*) into v_own, v_own_day, v_all from public.route_asks a where a.asked_at > v_now - interval '1 day';",
      "return 'user';",
      "return 'all';",
      'insert into public.route_asks (user_id, asked_at) values (p_user_id, v_now);',
      "return 'ok';",
    ];
    let at = -1;
    for (const part of order) {
      const next = fn.indexOf(part, at + 1);
      expect(next, part).toBeGreaterThan(at);
      at = next;
    }
    expect(fn).not.toContain('now()');
  });

  it('does not record a refused ask: the one insert comes after both refusals', () => {
    expect((fn.match(/insert into/g) || []).length).toBe(1);
    expect(fn.indexOf('insert into')).toBeGreaterThan(fn.indexOf("return 'all';"));
  });

  it('refuses a missing account id', () => {
    expect(fn).toContain("if p_user_id is null then raise exception 'a user id is required' using errcode = '22004'; end if;");
  });
});

describe('migration 030_route_asks: what it leaves alone', () => {
  it('does not re-create delete_my_account, and says why', () => {
    expect(sql).not.toContain('delete_my_account');
    expect(text).toContain('delete_my_account() is NOT re-created here');
  });

  it('touches no other table, drops nothing and starts no job', () => {
    expect(sql).not.toMatch(/\bdrop\b/);
    expect(sql).not.toMatch(/\balter table public\.(?!route_asks\b)/);
    expect(sql).not.toMatch(/\b(cron|truncate|update public|calendar_feeds|trips)\b/);
  });

  it('keeps the rollback as a comment', () => {
    expect(text).toContain('-- drop function if exists public.route_ask(uuid);');
    expect(text).toContain('-- drop table if exists public.route_asks;');
  });

  it('keeps to the house rules: no dash, middle dot or ellipsis character, under 400 lines', () => {
    for (const name of ['030_route_asks.sql', '030_route_asks.DEPLOY.md', '030_route_asks.test.mjs']) {
      const body = read(name);
      expect(body, name).not.toMatch(new RegExp(`[${[0x2013, 0x2014, 0xb7, 0x2022, 0x2026].map((c) => String.fromCharCode(c)).join('')}]`));
      expect(body.split('\n').length, name).toBeLessThan(400);
    }
  });
});
