// Migration 033 is applied by hand in the SQL editor, so its text is the only thing a test can
// hold: it lets an admin read the diagnostics and nothing more, is safe to run twice, and changes
// nothing that was there before.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');
// The statements only: comments hold the rollback and must not count.
const flat = (source) => source.split('\n').map((line) => line.replace(/--.*$/, '')).join('\n').replace(/\s+/g, ' ').trim().toLowerCase();

const text = read('033_glasses_diag_admin.sql');
const sql = flat(text);
const statements = sql.split(';').map((part) => part.trim()).filter(Boolean);

describe('migration 033_glasses_diag_admin', () => {
  it('is three statements: the grant, the drop of its own policy and the policy', () => {
    expect(statements).toEqual([
      'grant select on public.glasses_diag to authenticated',
      'drop policy if exists "admins can read glasses diagnostics" on public.glasses_diag',
      'create policy "admins can read glasses diagnostics" on public.glasses_diag for select to authenticated using (public.is_admin())',
    ]);
  });

  it('gives select alone, to authenticated alone', () => {
    const grants = statements.filter((part) => part.startsWith('grant'));
    expect(grants).toEqual(['grant select on public.glasses_diag to authenticated']);
    expect(sql).not.toMatch(/\b(insert|update|delete|truncate|all)\b/);
    expect(sql).not.toMatch(/\b(anon|public|service_role)\b(?!\.)/);
  });

  it('has one policy, for select, that asks is_admin()', () => {
    expect((sql.match(/create policy/g) || []).length).toBe(1);
    expect(sql).toContain('for select to authenticated using (public.is_admin())');
    expect(sql).not.toContain('with check');
    expect(sql).not.toMatch(/using \(true\)/);
  });

  it('is safe to run again: the policy is dropped only if there, before it is made', () => {
    expect(sql.indexOf('drop policy if exists')).toBeGreaterThan(-1);
    expect(sql.indexOf('drop policy if exists')).toBeLessThan(sql.indexOf('create policy'));
  });

  it('is additive: no table, no function, no job, no other object, row level security left on', () => {
    expect(sql).not.toMatch(/\b(create table|create or replace|create function|alter|cron|disable|revoke)\b/);
    expect([...sql.matchAll(/public\.(\w+)/g)].map((m) => m[1]).filter((name) => !['glasses_diag', 'is_admin'].includes(name))).toEqual([]);
    expect((sql.match(/\bdrop\b/g) || []).length).toBe(1);
  });

  it('keeps the rollback as a comment', () => {
    expect(text).toContain('-- drop policy if exists "Admins can read glasses diagnostics" on public.glasses_diag;');
    expect(text).toContain('-- revoke select on public.glasses_diag from authenticated;');
  });

  it('leaves migration 032 as the only writer and the 14 days as they are', () => {
    const before = flat(read('032_glasses_diag.sql'));
    expect(before).toContain('revoke all on public.glasses_diag from anon, authenticated;');
    expect(before).toContain("c_keep constant interval := interval '14 days';");
    expect(sql).not.toContain('glasses_diag_put');
  });

  it('keeps to the house rules: no dash, middle dot or ellipsis character, under 400 lines', () => {
    for (const name of ['033_glasses_diag_admin.sql', '033_glasses_diag_admin.DEPLOY.md', '033_glasses_diag_admin.test.mjs']) {
      const body = read(name);
      expect(body, name).not.toMatch(new RegExp(`[${[0x2013, 0x2014, 0xb7, 0x2022, 0x2026].map((c) => String.fromCharCode(c)).join('')}]`));
      expect(body.split('\n').length, name).toBeLessThan(400);
    }
  });
});
