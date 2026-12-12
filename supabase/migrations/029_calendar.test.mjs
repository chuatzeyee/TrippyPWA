// Migration 029 is applied by hand in the SQL editor, so its text is the only
// thing a test can hold: it must be safe to run twice, keep the secrets away
// from the API roles, pin the search_path of its functions, and re-create
// delete_my_account() as 023 wrote it plus the new tables and nothing else.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { TOKEN_PATTERN } from '../functions/trip-calendar/feed.mjs';
import { allowedHost } from '../functions/_shared/caldav.mjs';
import { ATTEMPT_LIMIT, ATTEMPT_LIMIT_ALL } from '../functions/_shared/icloud-plan.mjs';

const read = (name) => readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');
// The statements only: comments hold the rollback and must not count.
const flat = (source) => source.split('\n').map((line) => line.replace(/--.*$/, '')).join('\n').replace(/\s+/g, ' ').trim().toLowerCase();

const text = read('029_calendar.sql');
const sql = flat(text);
const count = (pattern) => (sql.match(pattern) || []).length;
const tableOf = (name) => ((sql.match(new RegExp(`create table if not exists public\\.${name} \\((.*?)\\); (?:alter table|create index)`)) || [])[1] || '').trim();
const functionOf = (source, name) => (source.match(new RegExp(`create or replace function public\\.${name}\\(.*?\\$\\$;`)) || [])[0] || '';

const TABLES = ['calendar_feeds', 'icloud_connections', 'icloud_credentials', 'icloud_events', 'icloud_attempts'];
const SECRET_TABLES = ['icloud_credentials', 'icloud_events', 'icloud_attempts'];
const OWN_ROW = 'to authenticated using (user_id = (select auth.uid()))';

describe('migration 029_calendar: the five tables', () => {
  it('makes each table only if missing, with row level security on, and no other table', () => {
    expect(count(/create table/g)).toBe(TABLES.length);
    for (const name of TABLES) {
      expect(tableOf(name), name).not.toBe('');
      expect(sql).toContain(`alter table public.${name} enable row level security;`);
    }
  });

  it('takes every right from the API roles before giving any back', () => {
    for (const name of TABLES) {
      const revoke = sql.indexOf(`revoke all on public.${name} from anon, authenticated;`);
      expect(revoke, name).toBeGreaterThan(sql.indexOf(`create table if not exists public.${name}`));
      const grants = [...sql.matchAll(new RegExp(`grant [^;]*? on public\\.${name} to [a-z_, ]+;`, 'g'))];
      expect(grants.length, name).toBeGreaterThan(0);
      for (const grant of grants) expect(grant.index, grant[0]).toBeGreaterThan(revoke);
    }
  });

  it('gives anon nothing at all', () => {
    expect(sql).not.toMatch(/\bto [a-z_, ]*\banon\b/);
    expect(sql).not.toMatch(/\bto [a-z_, ]*\bpublic\b/);
  });

  it('keeps the password, the written events and the tries away from signed-in users', () => {
    for (const name of SECRET_TABLES) {
      expect(sql.match(new RegExp(`grant [^;]*? on public\\.${name} to [a-z_, ]+;`, 'g'))).toEqual([`grant all on public.${name} to service_role;`]);
      expect(sql, name).not.toMatch(new RegExp(`policy "[^"]*" on public\\.${name}\\b`));
    }
  });

  it('has exactly the four policies of the contract, each dropped first and each for the owner only', () => {
    const made = [...sql.matchAll(/create policy "([^"]+)" on public\.([a-z_]+) for ([a-z]+) (.*?);/g)].map((m) => ({ name: m[1], table: m[2], verb: m[3], rule: m[4] }));
    expect(made.map((p) => `${p.table} ${p.verb}`)).toEqual(['calendar_feeds select', 'calendar_feeds update', 'calendar_feeds delete', 'icloud_connections select']);
    for (const p of made) {
      expect(p.rule.startsWith(OWN_ROW), p.name).toBe(true);
      const drop = sql.indexOf(`drop policy if exists "${p.name}" on public.${p.table};`);
      expect(drop, p.name).toBeGreaterThan(-1);
      expect(drop, p.name).toBeLessThan(sql.indexOf(`create policy "${p.name}"`));
    }
    expect(made[1].rule).toBe(`${OWN_ROW} with check (user_id = (select auth.uid()))`);
    expect(count(/create policy/g)).toBe(4);
    expect(sql).not.toMatch(/for (insert|all)\b/);
  });
});

describe('migration 029_calendar: calendar_feeds', () => {
  const table = tableOf('calendar_feeds');

  it('has the columns of the contract', () => {
    expect(table).toContain('user_id uuid primary key references auth.users(id) on delete cascade');
    expect(table).toContain('show_refs boolean not null default false');
    expect(table).toContain('created_at timestamptz not null default now()');
    expect(table).toMatch(/last_fetched_at timestamptz$/);
  });

  it('holds the token to the same pattern as the function that reads it', () => {
    expect(table).toContain(`token text not null unique check (token ~ '${TOKEN_PATTERN.source}')`);
  });

  it('lets the owner read and delete the row and change show_refs, and nothing else', () => {
    const grants = sql.match(/grant [^;]*? on public\.calendar_feeds to authenticated;/g);
    expect(grants).toEqual(['grant select, delete on public.calendar_feeds to authenticated;', 'grant update (show_refs) on public.calendar_feeds to authenticated;']);
  });
});

describe('migration 029_calendar: the two link functions', () => {
  const start = functionOf(sql, 'calendar_feed_start');
  const reset = functionOf(sql, 'calendar_feed_reset');

  it.each([['calendar_feed_start', start], ['calendar_feed_reset', reset]])('%s takes no argument, answers one row and runs as its owner with a pinned search_path', (name, body) => {
    expect(body).toContain(`public.${name}( out token text, out show_refs boolean, out created_at timestamptz ) language plpgsql security definer set search_path = extensions, public, pg_temp as $$`);
    expect(body).not.toMatch(/\bp_[a-z_]+\b/);
  });

  it.each([['calendar_feed_start', start], ['calendar_feed_reset', reset]])('%s refuses a caller who is not signed in, before it writes', (name, body) => {
    const refuse = body.indexOf("if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;");
    expect(body).toContain('v_uid uuid := auth.uid();');
    expect(refuse).toBeGreaterThan(-1);
    expect(refuse).toBeLessThan(body.indexOf('insert into'));
  });

  it.each([['calendar_feed_start', start], ['calendar_feed_reset', reset]])('%s makes the token from 32 random bytes and only ever writes the row of the caller', (name, body) => {
    expect(body).toContain("insert into public.calendar_feeds as f (user_id, token) values (v_uid, encode(gen_random_bytes(32), 'hex')) on conflict (user_id) do");
    expect(body.match(/user_id\b[^;]*?v_uid/g).length).toBeGreaterThan(0);
    expect(body).not.toMatch(/\b(delete|truncate)\b/);
  });

  it('start keeps an existing row as it is, reset gives it a new token', () => {
    expect(start).toContain('on conflict (user_id) do nothing;');
    expect(start).toContain('select f.token, f.show_refs, f.created_at into token, show_refs, created_at from public.calendar_feeds f where f.user_id = v_uid;');
    expect(reset).toContain('on conflict (user_id) do update set token = excluded.token, last_fetched_at = null returning f.token, f.show_refs, f.created_at into token, show_refs, created_at;');
  });

  it('never reads a column without its table alias, since the answer has the same names', () => {
    for (const body of [start, reset]) {
      const reads = body.slice(body.indexOf('begin')).replace(/\binto token, show_refs, created_at\b/g, '').replace(/\(user_id, token\)/g, '').replace(/set token = /g, '');
      expect(reads).not.toMatch(/(?<![.\w])(token|show_refs|created_at)\b/);
    }
  });

  it('can be called by signed-in users only', () => {
    for (const name of ['calendar_feed_start', 'calendar_feed_reset']) {
      const revoke = sql.indexOf(`revoke all on function public.${name}() from public, anon, service_role;`);
      expect(revoke, name).toBeGreaterThan(sql.indexOf(`create or replace function public.${name}(`));
      expect(sql.indexOf(`grant execute on function public.${name}() to authenticated;`), name).toBeGreaterThan(revoke);
    }
  });

  it('can find gen_random_bytes: pgcrypto is asked for, and its schema comes first on the pinned search_path', () => {
    expect(sql).toContain('create extension if not exists pgcrypto with schema extensions;');
    expect(count(/gen_random_bytes/g)).toBe(2);
  });
});

describe('migration 029_calendar: the iCloud tables', () => {
  const connections = tableOf('icloud_connections');

  it('icloud_connections has the columns of the contract', () => {
    for (const column of [
      'user_id uuid primary key references auth.users(id) on delete cascade',
      'apple_id text not null constraint icloud_connections_apple_id_len check (char_length(apple_id) between 3 and 254)',
      "status text not null default 'connected' constraint icloud_connections_status_check check (status in ('connected', 'updating', 'auth_failed', 'waiting', 'error'))",
      'generation integer not null default 1',
      'consent_at timestamptz not null,',
      'last_sync_at timestamptz,',
      'last_error text constraint icloud_connections_last_error_len check (last_error is null or char_length(last_error) <= 40)',
      'next_attempt_at timestamptz,',
      'sync_started_at timestamptz,',
      'fingerprint text,',
      'pending integer not null default 0',
      'created_at timestamptz not null default now()',
    ]) expect(connections, column).toContain(column);
  });

  it('refuses a home or calendar address that the function would not send the password to', () => {
    const rules = [...text.matchAll(/check \((home_url|calendar_url) is null or \1 ~ '([^']+)'\)/g)];
    expect(rules.map((m) => m[1])).toEqual(['home_url', 'calendar_url']);
    expect(rules[0][2]).toBe(rules[1][2]);
    const allowed = new RegExp(rules[0][2]);
    for (const url of [
      'https://caldav.icloud.com/', 'https://p42-caldav.icloud.com/123/calendars/', 'https://p42-caldav.icloud.com:443/123/calendars/ABC/',
      'https://p07-caldav.icloud.com',
    ]) {
      expect(allowed.test(url), url).toBe(true);
      expect(allowedHost(url), url).toBe(true);
    }
    for (const url of [
      'https://icloud.com', 'https://www.icloud.com/', 'https://anything.icloud.com/x', 'https://xcaldav.icloud.com/', 'https://p-caldav.icloud.com/',
      'https://p42x-caldav.icloud.com/', 'https://evil.p42-caldav.icloud.com/',
      'http://caldav.icloud.com/', 'https://caldav.icloud.com.example.org/', 'https://example.org/caldav.icloud.com/', 'https://noticloud.com/',
      'https://user@caldav.icloud.com/', 'https://caldav.icloud.com@example.org/', 'https://caldav.icloud.com:8443/', 'https://caldav.icloud.comx/',
      'https://caldav.icloud-com/', ' https://caldav.icloud.com/', 'https://example.org/?https://caldav.icloud.com/', 'https://CALDAV.ICLOUD.COM/', '',
    ]) expect(allowed.test(url), url).toBe(false);
  });

  it('lets the owner read their connection and nothing more', () => {
    expect(sql.match(/grant [^;]*? on public\.icloud_connections to authenticated;/g)).toEqual(['grant select on public.icloud_connections to authenticated;']);
  });

  it('hangs the password and the written events on the connection, so they go with it', () => {
    const credentials = tableOf('icloud_credentials');
    expect(credentials).toBe('user_id uuid primary key references public.icloud_connections(user_id) on delete cascade, ciphertext text not null, nonce text not null, key_version integer not null default 1');
    expect(tableOf('icloud_events')).toBe('user_id uuid references public.icloud_connections(user_id) on delete cascade, uid text, hash text not null, primary key (user_id, uid)');
  });

  it('counts tries in a table with no foreign key and an index on user and time', () => {
    expect(tableOf('icloud_attempts')).toBe('user_id uuid not null, attempted_at timestamptz not null default now()');
    expect(sql).toContain('create index if not exists idx_icloud_attempts_user_time on public.icloud_attempts(user_id, attempted_at);');
    expect(count(/create (unique )?index/g)).toBe(1);
  });
});

describe('migration 029_calendar: icloud_attempt', () => {
  const body = functionOf(sql, 'icloud_attempt');

  it('takes the user id, answers a word and runs as its owner with a pinned search_path', () => {
    expect(body).toContain('public.icloud_attempt(p_user_id uuid) returns text language plpgsql security definer set search_path = public, pg_temp as $$');
    expect(body).toContain("if p_user_id is null then raise exception 'a user id is required' using errcode = '22004'; end if;");
  });

  it('holds one lock for the whole step, taken before anything is counted', () => {
    const lock = body.indexOf("perform pg_advisory_xact_lock(hashtext('public.icloud_attempts'));");
    expect(lock).toBeGreaterThan(-1);
    for (const later of ['v_now := clock_timestamp();', 'delete from public.icloud_attempts', 'select count(*)', 'insert into public.icloud_attempts']) {
      expect(body.indexOf(later), later).toBeGreaterThan(lock);
    }
    expect(body).not.toMatch(/\bnow\(\)/); // the time of the transaction's start would be stale after a wait for the lock
  });

  it('holds the same two limits as the function, over the last hour', () => {
    expect(body).toContain(`c_user_limit constant integer := ${ATTEMPT_LIMIT};`);
    expect(body).toContain(`c_all_limit constant integer := ${ATTEMPT_LIMIT_ALL};`);
    expect(body).toContain("select count(*) filter (where a.user_id = p_user_id), count(*) into v_own, v_all from public.icloud_attempts a where a.attempted_at > v_now - interval '1 hour';");
  });

  it('records the try only after both limits let it through, and deletes tries older than a day', () => {
    const insert = body.indexOf('insert into public.icloud_attempts (user_id, attempted_at) values (p_user_id, v_now);');
    const user = body.indexOf("if v_own >= c_user_limit then return 'user'; end if;");
    const all = body.indexOf("if v_all >= c_all_limit then return 'all'; end if;");
    expect(user).toBeGreaterThan(-1);
    expect(all).toBeGreaterThan(user);
    expect(insert).toBeGreaterThan(all);
    expect(body.indexOf("return 'ok';")).toBeGreaterThan(insert);
    expect(body).toContain("delete from public.icloud_attempts a where a.attempted_at < v_now - interval '1 day';");
    expect(body.match(/\breturn '[a-z]+';/g)).toEqual(["return 'user';", "return 'all';", "return 'ok';"]);
  });

  it('can be called by the service role only', () => {
    const revoke = sql.indexOf('revoke all on function public.icloud_attempt(uuid) from public, anon, authenticated;');
    expect(revoke).toBeGreaterThan(sql.indexOf('create or replace function public.icloud_attempt('));
    expect(sql.match(/grant [^;]*? on function public\.icloud_attempt\(uuid\) to [a-z_, ]+;/g)).toEqual(['grant execute on function public.icloud_attempt(uuid) to service_role;']);
    expect(sql.indexOf('grant execute on function public.icloud_attempt(uuid) to service_role;')).toBeGreaterThan(revoke);
  });

  it('is dropped by the rollback before its table', () => {
    const drop = text.indexOf('-- drop function if exists public.icloud_attempt(uuid);');
    expect(drop).toBeGreaterThan(-1);
    expect(drop).toBeLessThan(text.indexOf('-- drop table if exists public.icloud_attempts;'));
  });
});

describe('migration 029_calendar: delete_my_account', () => {
  const ADDED = ['icloud_events', 'icloud_credentials', 'icloud_connections', 'icloud_attempts', 'calendar_feeds'];
  const before = functionOf(flat(read('023_account_deletion_share_expiry_log_retention.sql')), 'delete_my_account');
  const after = functionOf(sql, 'delete_my_account');
  const added = ADDED.map((name) => `delete from public.${name} where user_id = v_uid; `).join('');

  it('is the function of 023 with five deletes added and nothing else changed', () => {
    expect(before).toContain('delete from auth.users where id = v_uid;');
    expect(after).toContain(added);
    expect(after.replace(added, '')).toBe(before);
  });

  it('deletes the new rows before the trips, the profile and the sign-in', () => {
    const at = (needle) => after.indexOf(needle);
    expect(at(added)).toBeGreaterThan(at('delete from public.trip_shares'));
    expect(at(added)).toBeLessThan(at('delete from public.trips where user_id = v_uid;'));
    expect(at('delete from public.trips where user_id = v_uid;')).toBeLessThan(at('delete from auth.users where id = v_uid;'));
  });

  it('marks every changed line, and only those', () => {
    const body = text.slice(text.indexOf('create or replace function public.delete_my_account()'), text.indexOf('revoke all on function public.delete_my_account()'));
    const marked = body.split('\n').filter((line) => /--\s*029\s*$/.test(line));
    expect(marked.map((line) => line.trim().replace(/\s*--.*$/, ''))).toEqual(ADDED.map((name) => `delete from public.${name} where user_id = v_uid;`));
  });

  it('keeps the grants of 023: signed-in users only', () => {
    for (const role of ['public', 'anon', 'service_role']) expect(sql).toContain(`revoke all on function public.delete_my_account() from ${role};`);
    expect(sql).toContain('grant execute on function public.delete_my_account() to authenticated;');
  });

  it('is the newest copy: no migration after 023 but this one defines it', () => {
    for (const name of ['024_activity_notes.sql', '025_photo_coverage.sql', '026_photo_sweeper.sql', '027_prep_bookings.sql', '028_home_plan.sql']) {
      expect(read(name), name).not.toContain('delete_my_account');
    }
  });
});

describe('migration 029_calendar: the file as a whole', () => {
  it('is safe to run again: nothing is created without a guard', () => {
    expect(count(/create table(?! if not exists)/g)).toBe(0);
    expect(count(/create (unique )?index(?! if not exists)/g)).toBe(0);
    expect(count(/create extension(?! if not exists)/g)).toBe(0);
    expect(count(/create function/g)).toBe(0);
    expect(count(/create or replace function/g)).toBe(4);
    expect(sql).not.toMatch(/\b(add constraint|add column|create trigger|cron\.)/);
  });

  it('changes no existing row and drops nothing but its own policies', () => {
    const outside = [...sql.matchAll(/create or replace function.*?\$\$;/g)].reduce((rest, m) => rest.replace(m[0], ' '), sql);
    expect(outside).not.toMatch(/\b(insert into|delete from|truncate|update public)\b/);
    expect(outside.match(/\bdrop [a-z]+/g).every((d) => d === 'drop policy')).toBe(true);
    expect(count(/drop policy if exists/g)).toBe(count(/drop policy/g));
  });

  it('pins the search_path of every function it makes', () => {
    const functions = sql.match(/create or replace function.*?\$\$;/g);
    expect(functions).toHaveLength(4);
    for (const body of functions) expect(body).toMatch(/security definer set search_path = (extensions, )?public, pg_temp as \$\$/);
  });

  it('tells the API about the new tables and functions as its last statement', () => {
    expect(sql.endsWith("notify pgrst, 'reload schema';")).toBe(true);
  });

  it('says it is not applied by the build, that it can be run again, and how to undo it', () => {
    expect(text).toMatch(/^-- 029/);
    expect(text).toMatch(/do not apply/i);
    expect(text).toMatch(/Safe to run again/);
    expect(text).toMatch(/ROLLBACK/);
    for (const name of TABLES) expect(text).toContain(`-- drop table if exists public.${name};`);
    expect(text).not.toMatch(/[\u2012-\u2015\u00b7\u2022\u2026\u2190-\u21ff]/);
  });

  it('holds no secret and no project address', () => {
    expect(text).not.toMatch(/supabase\.co|eyJ[A-Za-z0-9_-]{10,}|[0-9a-f]{64}/);
  });
});
