// A sealed box for one user's secret (the iCloud app-specific password): AES-256-GCM through
// globalThis.crypto.subtle, loadable by Deno and Node.
// Not pure in one respect, on purpose: seal draws a fresh random 12-byte nonce from
// crypto.getRandomValues, so two seals of the same text differ. Apart from that it reads no clock,
// no storage, no environment and no network, logs nothing, and never changes what it is given.
//
// The user id is bound as additional data: a box copied onto another user's row does not open.
// A changed ciphertext, nonce, key or user id all fail the same way, with 'secret_box_open_failed'.
// Errors carry a fixed code only, never the key, the text or the box.

const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

const fail = (code) => new Error(code);

/** base64 -> bytes, null when it is not base64. */
function fromBase64(text) {
  const clean = typeof text === 'string' ? text.trim() : '';
  if (!clean || clean.length % 4 !== 0 || !BASE64.test(clean)) return null;
  try {
    return Uint8Array.from(atob(clean), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

function toBase64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

const isKey = (key) => Boolean(key) && typeof key === 'object' && key.type === 'secret' && key.algorithm?.name === 'AES-GCM';

/** The user id as additional data; throws 'secret_box_user' when there is none. */
function boundTo(userId) {
  if (typeof userId !== 'string' || !userId.trim()) throw fail('secret_box_user');
  return new TextEncoder().encode(`icloud:${userId.trim().toLowerCase()}`);
}

/**
 * The key from its stored form.
 * @param {unknown} base64  base64 of exactly 32 random bytes
 * @returns {Promise<CryptoKey>} not extractable; rejects with 'secret_box_bad_key' for anything else
 */
export async function importKey(base64) {
  const bytes = fromBase64(base64);
  if (!bytes || bytes.length !== KEY_BYTES) throw fail('secret_box_bad_key');
  try {
    return await globalThis.crypto.subtle.importKey('raw', bytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  } catch {
    throw fail('secret_box_bad_key');
  }
}

/**
 * Seals a text for one user.
 * @param {string} plain  not empty
 * @param {CryptoKey} key  from importKey
 * @param {string} userId
 * @returns {Promise<{ ciphertext: string, nonce: string }>} both base64; the ciphertext ends with the 16-byte tag
 */
export async function seal(plain, key, userId) {
  if (!isKey(key)) throw fail('secret_box_bad_key');
  if (typeof plain !== 'string' || !plain) throw fail('secret_box_plain');
  const additionalData = boundTo(userId);
  const nonce = globalThis.crypto.getRandomValues(new Uint8Array(NONCE_BYTES));
  let sealed;
  try {
    sealed = await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData }, key, new TextEncoder().encode(plain));
  } catch {
    throw fail('secret_box_seal_failed');
  }
  return { ciphertext: toBase64(new Uint8Array(sealed)), nonce: toBase64(nonce) };
}

/**
 * Opens a box sealed for the same user with the same key.
 * @param {{ ciphertext: string, nonce: string }} box
 * @param {CryptoKey} key
 * @param {string} userId
 * @returns {Promise<string>} rejects with 'secret_box_open_failed' when anything was changed
 */
export async function open(box, key, userId) {
  if (!isKey(key)) throw fail('secret_box_bad_key');
  const additionalData = boundTo(userId);
  const data = fromBase64(box?.ciphertext);
  const nonce = fromBase64(box?.nonce);
  if (!data || data.length <= TAG_BYTES || !nonce || nonce.length !== NONCE_BYTES) throw fail('secret_box_open_failed');
  try {
    const plain = await globalThis.crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce, additionalData }, key, data);
    return new TextDecoder('utf-8', { fatal: true }).decode(plain);
  } catch {
    throw fail('secret_box_open_failed');
  }
}
