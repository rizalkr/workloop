import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createChunkedSecureStorage,
  sanitizeStorageKey,
  type SecureStoreBackend,
} from '../src/lib/secure-storage';

function createMemoryBackend() {
  const store = new Map<string, string>();
  const backend: SecureStoreBackend = {
    async getItemAsync(key) {
      return store.get(key) ?? null;
    },
    async setItemAsync(key, value) {
      store.set(key, value);
    },
    async deleteItemAsync(key) {
      store.delete(key);
    },
  };
  return { store, backend };
}

test('sanitizeStorageKey keeps only SecureStore-safe characters', () => {
  assert.equal(sanitizeStorageKey('sb-abc:auth-token/v1'), 'sb-abc_auth-token_v1');
  assert.equal(sanitizeStorageKey('workloop.session_1'), 'workloop.session_1');
});

test('chunked storage persists small values directly without chunk metadata', async () => {
  const { store, backend } = createMemoryBackend();
  const storage = createChunkedSecureStorage(backend, 16);

  await storage.setItem('sb:token', 'short-token');
  assert.equal(store.get('sb_token'), 'short-token');
  assert.equal(store.has('sb_token.__meta'), false);
  assert.equal(await storage.getItem('sb:token'), 'short-token');

  await storage.removeItem('sb:token');
  assert.equal(store.size, 0);
});

test('chunked storage splits oversized Supabase JWT session JSON and cleans stale chunks', async () => {
  const { store, backend } = createMemoryBackend();
  const storage = createChunkedSecureStorage(backend, 64);

  const largeSession = JSON.stringify({
    access_token: 'header.' + 'a'.repeat(400) + '.sig',
    refresh_token: 'refresh_' + 'b'.repeat(80),
    user: { id: '00000000-0000-4000-8000-000000000001', email: 'owner@workloop.my.id' },
  });

  await storage.setItem('sb-workloop-auth-token', largeSession);
  assert.equal(store.has('sb-workloop-auth-token.__meta'), true);
  assert.equal(store.has('sb-workloop-auth-token'), false);
  assert.equal(await storage.getItem('sb-workloop-auth-token'), largeSession);

  // Overwriting with smaller payload cleans up all old chunks and metadata.
  await storage.setItem('sb-workloop-auth-token', 'compact');
  assert.equal(store.size, 1);
  assert.equal(await storage.getItem('sb-workloop-auth-token'), 'compact');

  // Re-chunk then verify missing chunk fails safely to null, and removeItem purges everything.
  await storage.setItem('sb-workloop-auth-token', largeSession);
  store.delete('sb-workloop-auth-token.__chunk_1');
  assert.equal(await storage.getItem('sb-workloop-auth-token'), null);

  await storage.removeItem('sb-workloop-auth-token');
  assert.equal(store.size, 0);
});
