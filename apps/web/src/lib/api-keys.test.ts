import assert from 'node:assert/strict';
import test from 'node:test';
import { generatePersonalApiKey, hashSecret } from './api-keys.ts';

test('hashSecret produces deterministic lowercase SHA-256 hex digests', () => {
  assert.equal(
    hashSecret('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
  assert.equal(hashSecret('workloop-token'), hashSecret('workloop-token'));
  assert.notEqual(hashSecret('workloop-token-a'), hashSecret('workloop-token-b'));
  assert.match(hashSecret('any-input'), /^[0-9a-f]{64}$/);
});

test('generatePersonalApiKey builds a unique wl_live key with matching prefix and hash', () => {
  const first = generatePersonalApiKey();
  const second = generatePersonalApiKey();

  assert.match(first.plaintext, /^wl_live_[0-9a-f]{64}$/);
  assert.equal(first.keyPrefix, first.plaintext.slice(0, 14));
  assert.equal(first.keyHash, hashSecret(first.plaintext));
  assert.notEqual(first.plaintext, second.plaintext);
  assert.notEqual(first.keyHash, second.keyHash);
});
