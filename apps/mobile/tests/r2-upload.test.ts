import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_ATTACHMENT_SIZE_BYTES, type AttachmentDto } from '@workloop/shared';
import {
  inferMimeType,
  isPreviewableImageMime,
  normalizeUploadFilename,
  uploadAssetToR2,
  validateUploadMetadata,
  type AttachmentsUploadApi,
  type UploadStage,
} from '../src/lib/r2-upload';

const TASK_UUID = '11111111-1111-4111-8111-111111111111';
const ROUND_UUID = '22222222-2222-4222-8222-222222222222';
const ATT_UUID = '44444444-4444-4444-8444-444444444444';

test('inferMimeType and normalizeUploadFilename normalize mobile picker metadata', () => {
  assert.equal(inferMimeType('image/jpg', null, null), 'image/jpeg');
  assert.equal(
    inferMimeType(null, 'IMG_2042.WEBP', 'file:///cache/IMG_2042.WEBP'),
    'image/webp',
  );
  assert.equal(
    inferMimeType('application/octet-stream', null, 'content://media/photo.png?width=100'),
    'image/png',
  );
  assert.equal(inferMimeType('video/mp4', 'clip.mp4', null), null);

  assert.equal(
    normalizeUploadFilename(null, 'file:///data/user/0/cache/camera-shot', 'image/jpeg', 12345),
    'camera-shot.jpg',
  );
  assert.equal(
    normalizeUploadFilename('My Photo (1).PNG', null, 'image/png', 12345),
    'My-Photo-1-.PNG',
  );
});

test('validateUploadMetadata rejects oversized or unsupported files', () => {
  assert.throws(
    () =>
      validateUploadMetadata({
        filename: 'video.mp4',
        mimeType: null,
        sizeBytes: 1024,
      }),
    /Unsupported file type/,
  );

  assert.throws(
    () =>
      validateUploadMetadata({
        filename: 'huge.png',
        mimeType: 'image/png',
        sizeBytes: MAX_ATTACHMENT_SIZE_BYTES + 1,
      }),
    /exceeds maximum/,
  );
});

test('uploadAssetToR2 runs prepare -> presign -> direct PUT -> confirm with exact blob size and no Authorization header on R2 PUT', async () => {
  const payloadBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const blob = new Blob([payloadBytes], { type: 'image/png' });
  const stages: UploadStage[] = [];
  const fetchCalls: Array<{ url: string; method: string; headers?: HeadersInit }> = [];
  const presignInputs: unknown[] = [];
  const confirmedIds: string[] = [];

  const confirmedDto: AttachmentDto = {
    id: ATT_UUID,
    taskId: TASK_UUID,
    revisionRoundId: ROUND_UUID,
    uploadedBy: 'owner',
    originalFilename: 'screenshot.png',
    mimeType: 'image/png',
    sizeBytes: blob.size,
    uploadStatus: 'ready',
    createdAt: '2026-12-02T08:00:00.000Z',
  };

  const api: AttachmentsUploadApi = {
    async presignUpload(input) {
      presignInputs.push(input);
      return {
        attachmentId: ATT_UUID,
        uploadUrl: 'https://r2.example.cloudflarestorage.com/presigned-put',
        expiresInSeconds: 300,
      };
    },
    async confirm(id) {
      confirmedIds.push(id);
      return confirmedDto;
    },
  };

  const mockFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = init?.method ?? 'GET';
    fetchCalls.push({ url, method, headers: init?.headers });

    if (url.startsWith('file://')) {
      return {
        ok: true,
        status: 200,
        async blob() {
          return blob;
        },
      } as Response;
    }

    assert.equal(url, 'https://r2.example.cloudflarestorage.com/presigned-put');
    assert.equal(method, 'PUT');
    return new Response(null, { status: 200 });
  };

  const result = await uploadAssetToR2({
    taskId: TASK_UUID,
    revisionRoundId: ROUND_UUID,
    asset: {
      uri: 'file:///cache/screenshot.png',
      fileName: 'screenshot.png',
      mimeType: 'image/png',
      fileSize: 99999,
    },
    api,
    fetchImpl: mockFetch,
    onStageChange: (stage) => stages.push(stage),
  });

  assert.deepEqual(stages, ['preparing', 'presigning', 'uploading', 'confirming']);
  assert.deepEqual(presignInputs, [
    {
      taskId: TASK_UUID,
      revisionRoundId: ROUND_UUID,
      filename: 'screenshot.png',
      mimeType: 'image/png',
      sizeBytes: blob.size,
    },
  ]);
  assert.deepEqual(confirmedIds, [ATT_UUID]);
  assert.deepEqual(result, confirmedDto);

  const putCall = fetchCalls[1];
  assert.ok(putCall);
  const putHeaders = new Headers(putCall.headers);
  assert.equal(putHeaders.get('Content-Type'), 'image/png');
  assert.equal(putHeaders.get('Authorization'), null);
});

test('uploadAssetToR2 aborts before confirm when R2 PUT returns non-2xx', async () => {
  const blob = new Blob(['jpeg-bytes'], { type: 'image/jpeg' });
  let confirmCalled = false;

  const api: AttachmentsUploadApi = {
    async presignUpload() {
      return {
        attachmentId: ATT_UUID,
        uploadUrl: 'https://r2.example.cloudflarestorage.com/presigned-put',
        expiresInSeconds: 300,
      };
    },
    async confirm() {
      confirmCalled = true;
      throw new Error('confirm should not run');
    },
  };

  const mockFetch: typeof fetch = async (input) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.startsWith('file://')) {
      return {
        ok: true,
        status: 200,
        async blob() {
          return blob;
        },
      } as Response;
    }
    return new Response('Forbidden', { status: 403 });
  };

  await assert.rejects(
    () =>
      uploadAssetToR2({
        taskId: TASK_UUID,
        asset: {
          uri: 'file:///cache/photo.jpg',
          fileName: 'photo.jpg',
          mimeType: 'image/jpeg',
        },
        api,
        fetchImpl: mockFetch,
      }),
    /Direct R2 upload failed \(HTTP 403\)/,
  );
  assert.equal(confirmCalled, false);
});

test('isPreviewableImageMime identifies image attachments accurately', () => {
  assert.equal(isPreviewableImageMime('image/png'), true);
  assert.equal(isPreviewableImageMime('IMAGE/JPEG; charset=utf-8'), true);
  assert.equal(isPreviewableImageMime('image/webp'), true);
  assert.equal(isPreviewableImageMime('application/pdf'), false);
  assert.equal(isPreviewableImageMime('text/csv'), false);
  assert.equal(isPreviewableImageMime(null), false);
  assert.equal(isPreviewableImageMime(undefined), false);
});
