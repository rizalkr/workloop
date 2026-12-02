import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  PENDING_UPLOAD_MAX_AGE_MS,
  PENDING_UPLOAD_STORAGE_KEY,
  clearPendingUploadTarget,
  readPendingUploadTarget,
  recoverPendingUpload,
  resetRecoveredUploadForTests,
  savePendingUploadTarget,
  setRecoveredUpload,
  subscribeRecoveredUpload,
  takeRecoveredUpload,
} from '../src/lib/pending-upload';
import type { KeyValueStorageAdapter } from '../src/lib/secure-storage';

function createMemoryStorage(): KeyValueStorageAdapter {
  const map = new Map<string, string>();
  return {
    async getItem(key: string) {
      return map.get(key) ?? null;
    },
    async setItem(key: string, value: string) {
      map.set(key, value);
    },
    async removeItem(key: string) {
      map.delete(key);
    },
  };
}

const TASK_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_TASK_ID = '22222222-2222-4222-8222-222222222222';
const ROUND_ID = '33333333-3333-4333-8333-333333333333';

test('save, read, and clear pending upload target, rejecting malformed or expired entries', async () => {
  const storage = createMemoryStorage();
  const baseTime = 1_700_000_000_000;

  await savePendingUploadTarget(storage, { taskId: TASK_ID, revisionRoundId: ROUND_ID }, baseTime);
  const valid = await readPendingUploadTarget(storage, baseTime + 60_000);
  assert.deepEqual(valid, {
    taskId: TASK_ID,
    revisionRoundId: ROUND_ID,
    createdAt: baseTime,
  });

  const expired = await readPendingUploadTarget(storage, baseTime + PENDING_UPLOAD_MAX_AGE_MS + 1);
  assert.equal(expired, null);

  await clearPendingUploadTarget(storage);
  assert.equal(await readPendingUploadTarget(storage, baseTime), null);

  await storage.setItem(PENDING_UPLOAD_STORAGE_KEY, '{not-json');
  assert.equal(await readPendingUploadTarget(storage, baseTime), null);
});

test('recoverPendingUpload returns recovered asset and clears persisted target', async () => {
  const storage = createMemoryStorage();
  const baseTime = 1_700_000_000_000;

  await savePendingUploadTarget(storage, { taskId: TASK_ID, revisionRoundId: ROUND_ID }, baseTime);

  const recovered = await recoverPendingUpload({
    storage,
    nowMs: baseTime + 5_000,
    getPendingResult: async () => ({
      canceled: false,
      assets: [
        {
          uri: 'file:///cache/camera-shot.jpg',
          fileName: 'camera-shot.jpg',
          mimeType: 'image/jpeg',
          fileSize: 2048,
        },
      ],
    }),
  });

  assert.deepEqual(recovered, {
    kind: 'asset',
    taskId: TASK_ID,
    revisionRoundId: ROUND_ID,
    asset: {
      uri: 'file:///cache/camera-shot.jpg',
      fileName: 'camera-shot.jpg',
      mimeType: 'image/jpeg',
      fileSize: 2048,
    },
  });
  assert.equal(await storage.getItem(PENDING_UPLOAD_STORAGE_KEY), null);
});

test('recoverPendingUpload clears stale target on canceled or null result', async () => {
  const storage = createMemoryStorage();
  const baseTime = 1_700_000_000_000;

  await savePendingUploadTarget(storage, { taskId: TASK_ID }, baseTime);
  const canceledResult = await recoverPendingUpload({
    storage,
    nowMs: baseTime + 5_000,
    getPendingResult: async () => ({ canceled: true, assets: null }),
  });
  assert.equal(canceledResult, null);
  assert.equal(await storage.getItem(PENDING_UPLOAD_STORAGE_KEY), null);

  await savePendingUploadTarget(storage, { taskId: TASK_ID }, baseTime);
  const nullResult = await recoverPendingUpload({
    storage,
    nowMs: baseTime + 5_000,
    getPendingResult: async () => null,
  });
  assert.equal(nullResult, null);
  assert.equal(await storage.getItem(PENDING_UPLOAD_STORAGE_KEY), null);
});

test('recoverPendingUpload returns error outcome and clears persisted target on ImagePickerErrorResult', async () => {
  const storage = createMemoryStorage();
  const baseTime = 1_700_000_000_000;

  await savePendingUploadTarget(storage, { taskId: TASK_ID, revisionRoundId: ROUND_ID }, baseTime);
  const recovered = await recoverPendingUpload({
    storage,
    nowMs: baseTime + 5_000,
    getPendingResult: async () => ({
      code: 'ERR_CAMERA',
      message: 'Failed to read captured image',
    }),
  });

  assert.deepEqual(recovered, {
    kind: 'error',
    taskId: TASK_ID,
    revisionRoundId: ROUND_ID,
    message: 'Failed to read captured image',
  });
  assert.equal(await storage.getItem(PENDING_UPLOAD_STORAGE_KEY), null);
});

test('recoverPendingUpload still invokes getPendingResult when no target is persisted and returns null', async () => {
  const storage = createMemoryStorage();
  let called = false;

  const recovered = await recoverPendingUpload({
    storage,
    getPendingResult: async () => {
      called = true;
      return {
        canceled: false,
        assets: [{ uri: 'file:///cache/orphan.jpg' }],
      };
    },
  });

  assert.equal(called, true);
  assert.equal(recovered, null);
});

test('in-memory recovered upload handoff notifies listeners and pops once for matching taskId', () => {
  resetRecoveredUploadForTests();
  let notifications = 0;
  const unsubscribe = subscribeRecoveredUpload(() => {
    notifications += 1;
  });

  setRecoveredUpload({
    kind: 'asset',
    taskId: TASK_ID,
    revisionRoundId: null,
    asset: { uri: 'file:///cache/photo.jpg' },
  });

  assert.equal(notifications, 1);
  assert.equal(takeRecoveredUpload(OTHER_TASK_ID), null);

  const popped = takeRecoveredUpload(TASK_ID);
  assert.equal(popped?.kind, 'asset');
  assert.equal(popped?.taskId, TASK_ID);
  assert.equal(takeRecoveredUpload(TASK_ID), null);

  unsubscribe();
  resetRecoveredUploadForTests();
});

test('app.json configures Workloop icon assets that exist on disk', () => {
  const mobileRoot = process.cwd();
  const appJson = JSON.parse(fs.readFileSync(path.join(mobileRoot, 'app.json'), 'utf8')) as {
    expo: {
      icon?: string;
      splash?: { image?: string };
      android?: { adaptiveIcon?: { foregroundImage?: string } };
      plugins?: Array<string | [string, { icon?: string; recordAudioAndroid?: boolean }]>;
    };
  };

  assert.equal(appJson.expo.icon, './assets/icon.png');
  assert.equal(appJson.expo.splash?.image, './assets/adaptive-icon.png');
  assert.equal(appJson.expo.android?.adaptiveIcon?.foregroundImage, './assets/adaptive-icon.png');

  const notifPlugin = appJson.expo.plugins?.find(
    (entry): entry is [string, { icon?: string }] =>
      Array.isArray(entry) && entry[0] === 'expo-notifications',
  );
  assert.equal(notifPlugin?.[1]?.icon, './assets/notification-icon.png');

  const cameraPlugin = appJson.expo.plugins?.find(
    (entry): entry is [string, { recordAudioAndroid?: boolean }] =>
      Array.isArray(entry) && entry[0] === 'expo-camera',
  );
  assert.equal(cameraPlugin?.[1]?.recordAudioAndroid, false);

  const easJson = JSON.parse(fs.readFileSync(path.join(mobileRoot, 'eas.json'), 'utf8')) as {
    build: {
      preview?: { android?: { gradleCommand?: string } };
      production?: { android?: { buildType?: string } };
    };
  };
  assert.match(easJson.build.preview?.android?.gradleCommand ?? '', /arm64-v8a/);
  assert.equal(easJson.build.production?.android?.buildType, 'app-bundle');

  for (const relPath of [
    './assets/icon.png',
    './assets/adaptive-icon.png',
    './assets/notification-icon.png',
  ]) {
    const absPath = path.resolve(mobileRoot, relPath);
    assert.equal(fs.existsSync(absPath), true, `Missing asset: ${relPath}`);
    assert.ok(fs.statSync(absPath).size > 0, `Empty asset: ${relPath}`);
  }
});
