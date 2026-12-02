import type { PickedUploadAsset } from './r2-upload';
import type { KeyValueStorageAdapter } from './secure-storage';

export const PENDING_UPLOAD_STORAGE_KEY = 'workloop.pending_picker_upload';
export const PENDING_UPLOAD_MAX_AGE_MS = 15 * 60 * 1000;

export interface PendingUploadTarget {
  taskId: string;
  revisionRoundId: string | null;
  createdAt: number;
}

export type PendingPickerResultLike =
  | {
      canceled: false;
      assets: PickedUploadAsset[];
    }
  | {
      canceled: true;
      assets: null;
    }
  | {
      code: string;
      message: string;
      exception?: string;
    }
  | null;

export type RecoveredUpload =
  | {
      kind: 'asset';
      taskId: string;
      revisionRoundId: string | null;
      asset: PickedUploadAsset;
    }
  | {
      kind: 'error';
      taskId: string;
      revisionRoundId: string | null;
      message: string;
    };

let queuedRecoveredUpload: RecoveredUpload | null = null;
const recoveredUploadListeners = new Set<() => void>();

function notifyRecoveredUploadListeners(): void {
  for (const listener of recoveredUploadListeners) {
    listener();
  }
}

export async function savePendingUploadTarget(
  storage: KeyValueStorageAdapter,
  target: { taskId: string; revisionRoundId?: string | null },
  nowMs = Date.now(),
): Promise<void> {
  const taskId = target.taskId.trim();
  if (!taskId) {
    throw new Error('taskId is required for pending upload target');
  }

  const payload: PendingUploadTarget = {
    taskId,
    revisionRoundId: target.revisionRoundId?.trim() || null,
    createdAt: nowMs,
  };

  await storage.setItem(PENDING_UPLOAD_STORAGE_KEY, JSON.stringify(payload));
}

export async function clearPendingUploadTarget(storage: KeyValueStorageAdapter): Promise<void> {
  await storage.removeItem(PENDING_UPLOAD_STORAGE_KEY);
}

export async function readPendingUploadTarget(
  storage: KeyValueStorageAdapter,
  nowMs = Date.now(),
): Promise<PendingUploadTarget | null> {
  const raw = await storage.getItem(PENDING_UPLOAD_STORAGE_KEY);
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<PendingUploadTarget>;
    if (
      typeof parsed.taskId !== 'string' ||
      !parsed.taskId.trim() ||
      typeof parsed.createdAt !== 'number' ||
      !Number.isFinite(parsed.createdAt)
    ) {
      return null;
    }

    const ageMs = nowMs - parsed.createdAt;
    if (ageMs > PENDING_UPLOAD_MAX_AGE_MS || ageMs < -60_000) {
      return null;
    }

    return {
      taskId: parsed.taskId.trim(),
      revisionRoundId:
        typeof parsed.revisionRoundId === 'string' && parsed.revisionRoundId.trim()
          ? parsed.revisionRoundId.trim()
          : null,
      createdAt: parsed.createdAt,
    };
  } catch {
    return null;
  }
}

export async function recoverPendingUpload(params: {
  storage: KeyValueStorageAdapter;
  getPendingResult: () => Promise<PendingPickerResultLike>;
  nowMs?: number;
}): Promise<RecoveredUpload | null> {
  const [result, target] = await Promise.all([
    params.getPendingResult(),
    readPendingUploadTarget(params.storage, params.nowMs),
  ]);

  await clearPendingUploadTarget(params.storage);

  if (!target || !result) {
    return null;
  }

  if ('code' in result && 'message' in result) {
    return {
      kind: 'error',
      taskId: target.taskId,
      revisionRoundId: target.revisionRoundId,
      message: result.message?.trim() || 'Camera capture failed after app restart',
    };
  }

  if (!result.canceled && Array.isArray(result.assets) && result.assets[0]?.uri) {
    const first = result.assets[0];
    return {
      kind: 'asset',
      taskId: target.taskId,
      revisionRoundId: target.revisionRoundId,
      asset: {
        uri: first.uri,
        fileName: first.fileName ?? null,
        mimeType: first.mimeType ?? null,
        fileSize: first.fileSize ?? null,
      },
    };
  }

  return null;
}

export function setRecoveredUpload(item: RecoveredUpload | null): void {
  queuedRecoveredUpload = item;
  notifyRecoveredUploadListeners();
}

export function takeRecoveredUpload(taskId: string): RecoveredUpload | null {
  if (!queuedRecoveredUpload || queuedRecoveredUpload.taskId !== taskId) {
    return null;
  }
  const item = queuedRecoveredUpload;
  queuedRecoveredUpload = null;
  return item;
}

export function subscribeRecoveredUpload(listener: () => void): () => void {
  recoveredUploadListeners.add(listener);
  return () => {
    recoveredUploadListeners.delete(listener);
  };
}

export function resetRecoveredUploadForTests(): void {
  queuedRecoveredUpload = null;
  recoveredUploadListeners.clear();
}
