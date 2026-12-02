import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import {
  decryptSecret,
  encryptSecret,
  isAiEncryptionConfigured,
  maskApiKey,
} from './crypto.ts';

const PASSPHRASE_KEY = 'workloop-test-passphrase-32-chars';
const HEX_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

let originalEncryptionKey: string | undefined;

beforeEach(() => {
  originalEncryptionKey = process.env.AI_SETTINGS_ENCRYPTION_KEY;
  delete process.env.AI_SETTINGS_ENCRYPTION_KEY;
});

afterEach(() => {
  if (originalEncryptionKey === undefined) {
    delete process.env.AI_SETTINGS_ENCRYPTION_KEY;
  } else {
    process.env.AI_SETTINGS_ENCRYPTION_KEY = originalEncryptionKey;
  }
});

test('isAiEncryptionConfigured validates key presence and minimum length', () => {
  assert.equal(isAiEncryptionConfigured(), false);

  process.env.AI_SETTINGS_ENCRYPTION_KEY = '               ';
  assert.equal(isAiEncryptionConfigured(), false);

  process.env.AI_SETTINGS_ENCRYPTION_KEY = 'too-short-15chr';
  assert.equal(isAiEncryptionConfigured(), false);

  process.env.AI_SETTINGS_ENCRYPTION_KEY = 'exactly-16-chars';
  assert.equal(isAiEncryptionConfigured(), true);

  process.env.AI_SETTINGS_ENCRYPTION_KEY = HEX_KEY;
  assert.equal(isAiEncryptionConfigured(), true);
});

test('encryptSecret and decryptSecret round-trip with passphrase and hex keys', () => {
  for (const key of [PASSPHRASE_KEY, HEX_KEY]) {
    process.env.AI_SETTINGS_ENCRYPTION_KEY = key;
    for (const plaintext of ['', 'sk-live-secret-12345', 'kunci-rahasia-🔐-utf8']) {
      const encrypted = encryptSecret(plaintext);
      const parts = encrypted.split(':');
      assert.equal(parts.length, 4);
      assert.equal(parts[0], 'v1');
      assert.equal(Buffer.from(parts[1], 'base64').length, 12);
      assert.equal(Buffer.from(parts[2], 'base64').length, 16);
      assert.equal(decryptSecret(encrypted), plaintext);
    }
  }
});

test('encryptSecret uses a fresh random IV on every call', () => {
  process.env.AI_SETTINGS_ENCRYPTION_KEY = PASSPHRASE_KEY;
  const first = encryptSecret('same-secret-value');
  const second = encryptSecret('same-secret-value');
  assert.notEqual(first, second);
  assert.equal(decryptSecret(first), 'same-secret-value');
  assert.equal(decryptSecret(second), 'same-secret-value');
});

test('encryptSecret and decryptSecret throw when encryption key is missing or too short', () => {
  assert.throws(
    () => encryptSecret('secret'),
    /AI_SETTINGS_ENCRYPTION_KEY is missing or too short/,
  );

  process.env.AI_SETTINGS_ENCRYPTION_KEY = 'short-key';
  assert.throws(
    () => encryptSecret('secret'),
    /AI_SETTINGS_ENCRYPTION_KEY is missing or too short/,
  );

  process.env.AI_SETTINGS_ENCRYPTION_KEY = PASSPHRASE_KEY;
  const encrypted = encryptSecret('secret');
  delete process.env.AI_SETTINGS_ENCRYPTION_KEY;
  assert.throws(
    () => decryptSecret(encrypted),
    /AI_SETTINGS_ENCRYPTION_KEY is missing or too short/,
  );
});

test('decryptSecret rejects malformed envelopes, tampered data, and wrong keys', () => {
  process.env.AI_SETTINGS_ENCRYPTION_KEY = PASSPHRASE_KEY;
  const encrypted = encryptSecret('sk-test-token-value');
  const [prefix, ivB64, tagB64, dataB64] = encrypted.split(':');

  assert.throws(() => decryptSecret('invalid'), /Unsupported encrypted secret format/);
  assert.throws(
    () => decryptSecret(`v2:${ivB64}:${tagB64}:${dataB64}`),
    /Unsupported encrypted secret format/,
  );
  assert.throws(
    () => decryptSecret(`${prefix}:${Buffer.from('short').toString('base64')}:${tagB64}:${dataB64}`),
    /Malformed encrypted secret envelope/,
  );
  assert.throws(
    () => decryptSecret(`${prefix}:${ivB64}:${Buffer.from('short').toString('base64')}:${dataB64}`),
    /Malformed encrypted secret envelope/,
  );

  const tamperedCipher = Buffer.from(dataB64, 'base64');
  tamperedCipher[0] ^= 0xff;
  assert.throws(() =>
    decryptSecret(`${prefix}:${ivB64}:${tagB64}:${tamperedCipher.toString('base64')}`),
  );

  const tamperedTag = Buffer.from(tagB64, 'base64');
  tamperedTag[0] ^= 0xff;
  assert.throws(() =>
    decryptSecret(`${prefix}:${ivB64}:${tamperedTag.toString('base64')}:${dataB64}`),
  );

  process.env.AI_SETTINGS_ENCRYPTION_KEY = 'another-valid-passphrase-32-chars';
  assert.throws(() => decryptSecret(encrypted));
});

test('maskApiKey masks short keys completely and preserves edges for longer keys', () => {
  assert.equal(maskApiKey(''), '••••••••');
  assert.equal(maskApiKey('   short   '), '••••••••');
  assert.equal(maskApiKey('123456789'), '••••••••');
  assert.equal(maskApiKey('1234567890'), '1234••••7890');
  assert.equal(maskApiKey('  sk-proj-abcdef1234  '), 'sk-p••••1234');
});
