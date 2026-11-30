import 'server-only';

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const CIPHER_PREFIX = 'v1';

function getRawEncryptionKey(): string {
  return (process.env.AI_SETTINGS_ENCRYPTION_KEY || '').trim();
}

export function isAiEncryptionConfigured(): boolean {
  return getRawEncryptionKey().length >= 16;
}

function getEncryptionKey(): Buffer {
  const raw = getRawEncryptionKey();
  if (raw.length < 16) {
    throw new Error(
      'AI_SETTINGS_ENCRYPTION_KEY is missing or too short (minimum 16 characters required).',
    );
  }
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return createHash('sha256').update(raw, 'utf8').digest();
}

/**
 * Encrypts a sensitive credential with AES-256-GCM using a fresh 96-bit random IV.
 */
export function encryptSecret(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${CIPHER_PREFIX}:${iv.toString('base64')}:${authTag.toString('base64')}:${ciphertext.toString('base64')}`;
}

/**
 * Decrypts a payload produced by `encryptSecret` and rejects tampered or malformed ciphertexts.
 */
export function decryptSecret(payload: string): string {
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== CIPHER_PREFIX) {
    throw new Error('Unsupported encrypted secret format');
  }

  const [, ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(tagB64, 'base64');
  const ciphertext = Buffer.from(dataB64, 'base64');

  if (iv.length !== 12 || authTag.length !== 16) {
    throw new Error('Malformed encrypted secret envelope');
  }

  const decipher = createDecipheriv('aes-256-gcm', getEncryptionKey(), iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

/**
 * Produces a non-reversible display mask suitable for showing whether an API key is saved.
 */
export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length < 10) {
    return '••••••••';
  }
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}
