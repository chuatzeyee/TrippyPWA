import { describe, it, expect, beforeEach } from 'vitest';
import { serperKeys, serperPost, resetSerperKeys } from './serper.mjs';

const reply = (status, body) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

describe('serperPost', () => {
  beforeEach(resetSerperKeys);

  it('reads one key or a comma separated list', () => {
    expect(serperKeys(' a , b,,a ')).toEqual(['a', 'b']);
    expect(serperKeys('')).toEqual([]);
  });

  it('moves to the next key when one is out of credits, and skips it afterwards', async () => {
    const used = [];
    const fetchImpl = async (_url, init) => {
      used.push(init.headers['X-API-KEY']);
      return init.headers['X-API-KEY'] === 'a' ? reply(400, { message: 'Not enough credits' }) : reply(200, { organic: [1] });
    };
    expect(await serperPost('search', { q: 'x' }, 'a,b', { fetchImpl })).toEqual({ data: { organic: [1] }, problem: '' });
    await serperPost('search', { q: 'y' }, 'a,b', { fetchImpl });
    expect(used).toEqual(['a', 'b', 'b']);
  });

  it('says why when no key can search, and does not burn keys on server errors', async () => {
    const out = async () => reply(400, 'Not enough credits');
    expect((await serperPost('maps', {}, 'a', { fetchImpl: out })).problem).toContain('Not enough credits');
    expect((await serperPost('maps', {}, 'a', { fetchImpl: out })).problem).toBe('every Serper key is out of credits');
    expect((await serperPost('maps', {}, '', { fetchImpl: out })).problem).toBe('SERPER_API_KEY not set');
    let calls = 0;
    const down = async () => { calls++; return reply(500, 'oops'); };
    expect((await serperPost('maps', {}, 'c,d', { fetchImpl: down })).data).toBeNull();
    expect(calls).toBe(1);
  });
});
