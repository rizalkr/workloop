export interface SecureStoreBackend {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

export interface KeyValueStorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const DEFAULT_CHUNK_SIZE = 1800;

interface ChunkMetadata {
  chunks: number;
}

export function sanitizeStorageKey(key: string): string {
  const sanitized = key.replace(/[^A-Za-z0-9._-]/g, '_');
  return sanitized.length > 0 ? sanitized : '_';
}

function getMetaKey(safeKey: string): string {
  return `${safeKey}.__meta`;
}

function getChunkKey(safeKey: string, index: number): string {
  return `${safeKey}.__chunk_${index}`;
}

function parseChunkMetadata(raw: string | null): number {
  if (!raw) return 0;
  try {
    const parsed = JSON.parse(raw) as Partial<ChunkMetadata>;
    if (
      typeof parsed.chunks === 'number' &&
      Number.isInteger(parsed.chunks) &&
      parsed.chunks > 0
    ) {
      return parsed.chunks;
    }
    return 0;
  } catch {
    return 0;
  }
}

/**
 * Splits values exceeding Expo SecureStore's 2048-byte limit across numbered keys
 * so full Supabase JWT sessions remain encrypted in Android Keystore / iOS Keychain.
 */
export function createChunkedSecureStorage(
  backend: SecureStoreBackend,
  chunkSize = DEFAULT_CHUNK_SIZE,
): KeyValueStorageAdapter {
  if (!Number.isInteger(chunkSize) || chunkSize < 1) {
    throw new Error('chunkSize must be a positive integer');
  }

  async function deleteChunkRange(safeKey: string, start: number, count: number): Promise<void> {
    const deletions: Promise<void>[] = [];
    for (let i = start; i < count; i += 1) {
      deletions.push(backend.deleteItemAsync(getChunkKey(safeKey, i)));
    }
    await Promise.all(deletions);
  }

  return {
    async getItem(key: string): Promise<string | null> {
      const safeKey = sanitizeStorageKey(key);
      const chunkCount = parseChunkMetadata(await backend.getItemAsync(getMetaKey(safeKey)));
      if (chunkCount === 0) {
        return backend.getItemAsync(safeKey);
      }

      const chunks = await Promise.all(
        Array.from({ length: chunkCount }, (_, index) =>
          backend.getItemAsync(getChunkKey(safeKey, index)),
        ),
      );
      if (chunks.some((chunk) => chunk === null)) {
        return null;
      }
      return chunks.join('');
    },

    async setItem(key: string, value: string): Promise<void> {
      const safeKey = sanitizeStorageKey(key);
      const metaKey = getMetaKey(safeKey);
      const previousChunkCount = parseChunkMetadata(await backend.getItemAsync(metaKey));

      if (value.length <= chunkSize) {
        await backend.setItemAsync(safeKey, value);
        if (previousChunkCount > 0) {
          await Promise.all([
            backend.deleteItemAsync(metaKey),
            deleteChunkRange(safeKey, 0, previousChunkCount),
          ]);
        }
        return;
      }

      const nextChunkCount = Math.ceil(value.length / chunkSize);
      const writes: Promise<void>[] = [];
      for (let i = 0; i < nextChunkCount; i += 1) {
        const slice = value.slice(i * chunkSize, (i + 1) * chunkSize);
        writes.push(backend.setItemAsync(getChunkKey(safeKey, i), slice));
      }
      writes.push(
        backend.setItemAsync(metaKey, JSON.stringify({ chunks: nextChunkCount })),
      );
      writes.push(backend.deleteItemAsync(safeKey));
      await Promise.all(writes);

      if (previousChunkCount > nextChunkCount) {
        await deleteChunkRange(safeKey, nextChunkCount, previousChunkCount);
      }
    },

    async removeItem(key: string): Promise<void> {
      const safeKey = sanitizeStorageKey(key);
      const metaKey = getMetaKey(safeKey);
      const chunkCount = parseChunkMetadata(await backend.getItemAsync(metaKey));

      await Promise.all([
        backend.deleteItemAsync(safeKey),
        backend.deleteItemAsync(metaKey),
        chunkCount > 0 ? deleteChunkRange(safeKey, 0, chunkCount) : Promise.resolve(),
      ]);
    },
  };
}
