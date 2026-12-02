import * as ImagePicker from 'expo-image-picker';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import {
  clearPendingUploadTarget,
  recoverPendingUpload,
  savePendingUploadTarget,
  setRecoveredUpload,
  type PendingPickerResultLike,
  type RecoveredUpload,
} from './pending-upload';
import { createChunkedSecureStorage } from './secure-storage';

const pendingUploadStorage = createChunkedSecureStorage(SecureStore);

export async function persistPendingPickerTarget(target: {
  taskId: string;
  revisionRoundId?: string | null;
}): Promise<void> {
  try {
    await savePendingUploadTarget(pendingUploadStorage, target);
  } catch {
    // Non-fatal: never block opening camera/gallery if secure storage fails.
  }
}

export async function clearPendingPickerTarget(): Promise<void> {
  try {
    await clearPendingUploadTarget(pendingUploadStorage);
  } catch {
    // Ignore cleanup errors.
  }
}

export async function checkAndQueuePendingPickerUpload(): Promise<RecoveredUpload | null> {
  if (Platform.OS !== 'android') {
    await clearPendingPickerTarget();
    return null;
  }

  const recovered = await recoverPendingUpload({
    storage: pendingUploadStorage,
    getPendingResult: () =>
      ImagePicker.getPendingResultAsync() as Promise<PendingPickerResultLike>,
  });

  if (recovered) {
    setRecoveredUpload(recovered);
  }

  return recovered;
}
