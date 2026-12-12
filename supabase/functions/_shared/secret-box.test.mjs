import { describe, it, expect } from 'vitest';
import { importKey, open, seal } from './secret-box.mjs';

const b64 = (bytes) => Buffer.from(bytes).toString('base64');
const KEY_TEXT = b64(Uint8Array.from({ length: 32 }, (_, i) => (i * 7 + 3) % 256));
const OTHER_KEY_TEXT = b64(Uint8Array.from({ length: 32 }, (_, i) => (i * 11 + 5) % 256));
const USER = '11111111-2222-4333-8444-555555555555';
const OTHER = '99999999-2222-4333-8444-555555555555';
const SECRET = 'abcd-efgh-ijkl-mnop';

/** The same base64 with one bit of one byte flipped. */
const flipped = (text, at = 0) => {
  const bytes = Buffer.from(text, 'base64');
  bytes[at] ^= 1;
  return bytes.toString('base64');
};

describe('importKey', () => {
  it('takes base64 of exactly 32 bytes', async () => {
    const key = await importKey(KEY_TEXT);
    expect(key.algorithm.name).toBe('AES-GCM');
    expect(key.extractable).toBe(false);
  });

  it('refuses a missing, short, long or malformed key with a clear error', async () => {
    const bad = [undefined, null, '', '   ', 42, b64(new Uint8Array(16)), b64(new Uint8Array(31)), b64(new Uint8Array(33)), 'not base64 at all!', `${KEY_TEXT}*`];
    for (const value of bad) await expect(importKey(value), String(value)).rejects.toThrow('secret_box_bad_key');
  });

  it('never repeats the key in its error', async () => {
    const almost = b64(new Uint8Array(31).fill(9));
    const err = await importKey(almost).catch((e) => e);
    expect(String(err.message)).not.toContain(almost);
  });
});

describe('seal and open', () => {
  it('round trips a text', async () => {
    const key = await importKey(KEY_TEXT);
    const box = await seal(SECRET, key, USER);
    expect(Object.keys(box).sort()).toEqual(['ciphertext', 'nonce']);
    expect(Buffer.from(box.nonce, 'base64')).toHaveLength(12);
    expect(Buffer.from(box.ciphertext, 'base64')).toHaveLength(SECRET.length + 16);
    expect(box.ciphertext).not.toContain(SECRET);
    expect(await open(box, key, USER)).toBe(SECRET);
  });

  it('round trips text outside ASCII', async () => {
    const key = await importKey(KEY_TEXT);
    const text = 'päss 東京';
    expect(await open(await seal(text, key, USER), key, USER)).toBe(text);
  });

  it('does not open for a different user id', async () => {
    const key = await importKey(KEY_TEXT);
    const box = await seal(SECRET, key, USER);
    await expect(open(box, key, OTHER)).rejects.toThrow('secret_box_open_failed');
  });

  it('does not open a tampered ciphertext or nonce', async () => {
    const key = await importKey(KEY_TEXT);
    const box = await seal(SECRET, key, USER);
    await expect(open({ ...box, ciphertext: flipped(box.ciphertext, 2) }, key, USER)).rejects.toThrow('secret_box_open_failed');
    await expect(open({ ...box, ciphertext: flipped(box.ciphertext, SECRET.length + 3) }, key, USER)).rejects.toThrow('secret_box_open_failed');
    await expect(open({ ...box, nonce: flipped(box.nonce) }, key, USER)).rejects.toThrow('secret_box_open_failed');
    await expect(open({ ...box, ciphertext: '' }, key, USER)).rejects.toThrow('secret_box_open_failed');
    await expect(open({ ciphertext: box.ciphertext, nonce: 'AAAA' }, key, USER)).rejects.toThrow('secret_box_open_failed');
    await expect(open(null, key, USER)).rejects.toThrow('secret_box_open_failed');
  });

  it('does not open with another key', async () => {
    const box = await seal(SECRET, await importKey(KEY_TEXT), USER);
    await expect(open(box, await importKey(OTHER_KEY_TEXT), USER)).rejects.toThrow('secret_box_open_failed');
  });

  it('seals the same text differently each time', async () => {
    const key = await importKey(KEY_TEXT);
    const boxes = await Promise.all(Array.from({ length: 20 }, () => seal(SECRET, key, USER)));
    expect(new Set(boxes.map((b) => b.nonce)).size).toBe(20);
    expect(new Set(boxes.map((b) => b.ciphertext)).size).toBe(20);
  });

  it('refuses to seal or open without a user id, a key or a text', async () => {
    const key = await importKey(KEY_TEXT);
    await expect(seal(SECRET, key, '')).rejects.toThrow('secret_box_user');
    await expect(seal(SECRET, key, undefined)).rejects.toThrow('secret_box_user');
    await expect(seal('', key, USER)).rejects.toThrow('secret_box_plain');
    await expect(seal(42, key, USER)).rejects.toThrow('secret_box_plain');
    await expect(seal(SECRET, KEY_TEXT, USER)).rejects.toThrow('secret_box_bad_key');
    await expect(seal(SECRET, null, USER)).rejects.toThrow('secret_box_bad_key');
    const box = await seal(SECRET, key, USER);
    await expect(open(box, key, '')).rejects.toThrow('secret_box_user');
    await expect(open(box, 'key', USER)).rejects.toThrow('secret_box_bad_key');
  });

  it('never repeats the text in an error', async () => {
    const err = await seal(SECRET, null, USER).catch((e) => e);
    expect(String(err.message)).not.toContain(SECRET);
  });
});
