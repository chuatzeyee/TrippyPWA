// Migration 032 is applied by hand in the SQL editor, so its text is the only thing a test can
// hold: it must be safe to run twice, keep the diagnostics away from the API roles, pin the
// search_path of its function, hold the limits of the function code, and change nothing that
// was there before.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { DIAG_LIMITS } from '../functions/_shared/diag-request.mjs';

const read = (name) => readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');
// The statements only: comments hold the rollback and must not count.
const flat = (source) => source.split('\n').map((line) => line.replace(/--.*$/, '')).join('\n').replace(/\s+/g, ' ').trim().toLowerCase();

const text = read('032_glasses_diag.sql');
const sql = flat(text);
const count = (pattern) => (sql.match(pattern) || []).length;
const table = ((sql.match(/create table if not exists public\.glasses_diag \((.*?)\); create index/) || [])[1] || '').trim();
const fn = (sql.match(/create or replace function public\.glasses_diag_put\(.*?\$\$;/) || [])[0] || '';
const SIGNATURE = 'public.glasses_diag_put(uuid, text, text, integer, jsonb, jsonb)';

describe('migration 032_glasses_diag: the table', () => {
  it('makes one table, only if missing, with row level security on', () => {
    expect(count(/create table/g)).toBe(1);
    expect(table).not.toBe('');
    expect(sql).toContain('alter table public.glasses_diag enable row level security;');
  });

  it('holds the columns of the plan and no column a position or a token could be named for', () => {
    expect(table).toBe([
      'id bigint generated always as identity primary key',
      'created_at timestamptz not null default now()',
      'user_id uuid not null references auth.users(id) on delete cascade',
      'ver text not null',
      'sid text not null',
      'seq integer not null',
      "env jsonb not null check (jsonb_typeof(env) = 'object')",
      "events jsonb not null check (jsonb_typeof(events) = 'array')",
    ].join(', '));
    expect(sql).not.toMatch(/\b(lat|lng|lon|latitude|longitude|point|geometry|geography|coord\w*|position|token|trip_id|stop\w*)\b/);
  });

  it('removes the rows of a deleted account by the foreign key', () => {
    expect(table).toContain('references auth.users(id) on delete cascade');
  });

  it('makes its two indexes only if missing', () => {
    expect(sql).toContain('create index if not exists idx_glasses_diag_time on public.glasses_diag(created_at);');
    expect(sql).toContain('create index if not exists idx_glasses_diag_user_time on public.glasses_diag(user_id, created_at);');
    expect(count(/create (unique )?index/g)).toBe(2);
  });

  it('has no policy, takes every right from the API roles first and gives the service role alone any', () => {
    expect(sql).not.toContain('policy');
    const revoke = sql.indexOf('revoke all on public.glasses_diag from anon, authenticated;');
    expect(revoke).toBeGreaterThan(sql.indexOf('enable row level security'));
    const grants = [...sql.matchAll(/grant [^;]*? to [a-z_, ]+;/g)];
    expect(grants.map((g) => g[0])).toEqual(['grant all on public.glasses_diag to service_role;', `grant execute on function ${SIGNATURE} to service_role;`]);
    expect(grants[0].index).toBeGreaterThan(revoke);
    expect(sql).not.toMatch(/\bto [a-z_, ]*\b(anon|authenticated|public)\b/);
  });
});

describe('migration 032_glasses_diag: glasses_diag_put()', () => {
  it('is one function, replaced when there, taking the six parts of a batch and answering a boolean', () => {
    expect(count(/create or replace function/g)).toBe(1);
    expect(count(/create function/g)).toBe(0);
    expect(fn).toContain('public.glasses_diag_put(p_user uuid, p_ver text, p_sid text, p_seq integer, p_env jsonb, p_events jsonb) returns boolean language plpgsql');
  });

  it('is security definer with a pinned search_path', () => {
    expect(fn).toContain('security definer set search_path = public, pg_temp as $$');
  });

  it('holds the limits of the function code', () => {
    expect([DIAG_LIMITS.userDay, DIAG_LIMITS.allDay, DIAG_LIMITS.userBytes, DIAG_LIMITS.allBytes, DIAG_LIMITS.keepDays]).toEqual([300, 3000, 2000000, 10000000, 14]);
    expect(fn).toContain(`c_user_bytes constant bigint := ${DIAG_LIMITS.userBytes};`);
    expect(fn).toContain(`c_all_bytes constant bigint := ${DIAG_LIMITS.allBytes};`);
    // The most the table can hold, whatever is sent: a beta must not fill the database.
    expect(DIAG_LIMITS.allBytes * DIAG_LIMITS.keepDays).toBeLessThanOrEqual(150000000);
    expect(fn).toContain(`c_user_day constant integer := ${DIAG_LIMITS.userDay};`);
    expect(fn).toContain(`c_all_day constant integer := ${DIAG_LIMITS.allDay};`);
    expect(fn).toContain(`c_keep constant interval := interval '${DIAG_LIMITS.keepDays} days';`);
  });

  it('refuses a batch with a part missing', () => {
    expect(fn).toContain("if p_user is null or p_ver is null or p_sid is null or p_seq is null or p_env is null or p_events is null then raise exception 'every part of a batch is required' using errcode = '22004'; end if;");
  });

  it('takes one lock, reads the clock after it, deletes the old rows, counts, then stores: in that order', () => {
    const order = [
      "perform pg_advisory_xact_lock(hashtext('public.glasses_diag'));",
      'v_now := clock_timestamp();',
      // The old rows a few hundred at a time: a long delete never holds the lock every caller waits for.
      'delete from public.glasses_diag d where d.id in ( select o.id from public.glasses_diag o where o.created_at < v_now - c_keep order by o.created_at limit c_sweep );',
      "select count(*) filter (where d.user_id = p_user), count(*), coalesce(sum(pg_column_size(d.env) + pg_column_size(d.events)) filter (where d.user_id = p_user), 0), coalesce(sum(pg_column_size(d.env) + pg_column_size(d.events)), 0) into v_own, v_all, v_own_bytes, v_all_bytes from public.glasses_diag d where d.created_at > v_now - interval '24 hours';",
      'if v_own >= c_user_day or v_own_bytes >= c_user_bytes then return false; end if;',
      'if v_all >= c_all_day or v_all_bytes >= c_all_bytes then return false; end if;',
      'insert into public.glasses_diag (created_at, user_id, ver, sid, seq, env, events) values (v_now, p_user, p_ver, p_sid, p_seq, p_env, p_events);',
      'return true;',
    ];
    let at = -1;
    for (const part of order) {
      const next = fn.indexOf(part);
      expect(next, part).toBeGreaterThan(at);
      at = next;
    }
  });

  it('deletes nothing but its own old rows and stores in its own table alone', () => {
    expect(count(/\bdelete from\b/g)).toBe(1);
    expect(count(/\binsert into\b/g)).toBe(1);
    expect(fn).not.toMatch(/\b(update|truncate|execute)\b/);
  });

  it('is for the service role alone', () => {
    const revoke = sql.indexOf(`revoke all on function ${SIGNATURE} from public, anon, authenticated;`);
    expect(revoke).toBeGreaterThan(sql.indexOf('create or replace function public.glasses_diag_put('));
    expect(sql.indexOf(`grant execute on function ${SIGNATURE} to service_role;`)).toBeGreaterThan(revoke);
  });
});

describe('migration 032_glasses_diag: what it leaves alone', () => {
  it('is additive: drops nothing, alters nothing but its own row level security, names no other table and starts no job', () => {
    expect(sql).not.toMatch(/\b(drop|truncate|cron|calendar_feeds|route_asks|trips|profiles)\b/);
    expect(sql.match(/alter [^;]*;/g)).toEqual(['alter table public.glasses_diag enable row level security;']);
    expect([...sql.matchAll(/public\.(\w+)/g)].map((m) => m[1]).filter((name) => !['glasses_diag', 'glasses_diag_put'].includes(name))).toEqual([]);
  });

  it('keeps the rollback as a comment', () => {
    expect(text).toContain('-- drop function if exists public.glasses_diag_put(uuid, text, text, integer, jsonb, jsonb);');
    expect(text).toContain('-- drop table if exists public.glasses_diag;');
  });

  it('keeps to the house rules: no dash, middle dot or ellipsis character, under 400 lines', () => {
    for (const name of ['032_glasses_diag.sql', '032_glasses_diag.DEPLOY.md', '032_glasses_diag.test.mjs']) {
      const body = read(name);
      expect(body, name).not.toMatch(new RegExp(`[${[0x2013, 0x2014, 0xb7, 0x2022, 0x2026].map((c) => String.fromCharCode(c)).join('')}]`));
      expect(body.split('\n').length, name).toBeLessThan(400);
    }
  });
});
