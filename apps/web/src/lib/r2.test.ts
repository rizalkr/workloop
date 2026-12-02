import assert from 'node:assert/strict';
import test from 'node:test';
import { createPresignedDownloadUrl, createPresignedUploadUrl } from './r2.ts';

const ENV_KEYS = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET_NAME',
  'R2_ENDPOINT',
] as const;

const savedEnv: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {};

test.before(() => {
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
  }
  process.env.R2_ACCOUNT_ID = 'test-account-id';
  process.env.R2_ACCESS_KEY_ID = 'test-access-key';
  process.env.R2_SECRET_ACCESS_KEY = 'test-secret-key';
  process.env.R2_BUCKET_NAME = 'workloop-test';
  delete process.env.R2_ENDPOINT;
});

test.after(() => {
  for (const key of ENV_KEYS) {
    const prev = savedEnv[key];
    if (prev === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = prev;
    }
  }
});

test('createPresignedUploadUrl omits default CRC32 checksum query parameters', async () => {
  const rawUrl = await createPresignedUploadUrl({
    key: 'owners/o1/tasks/t1/photo.png',
    mimeType: 'image/png',
    sizeBytes: 2048,
    expiresInSeconds: 300,
  });

  const url = new URL(rawUrl);
  assert.equal(url.protocol, 'https:');
  assert.equal(url.searchParams.has('x-amz-checksum-crc32'), false);
  assert.equal(url.searchParams.has('x-amz-sdk-checksum-algorithm'), false);
  assert.equal(url.searchParams.get('X-Amz-Expires'), '300');
});

test('createPresignedDownloadUrl sets inline disposition by default and attachment when requested', async () => {
  const inlineRaw = await createPresignedDownloadUrl({
    key: 'owners/o1/tasks/t1/photo.png',
    filename: 'my photo.png',
  });
  const inlineUrl = new URL(inlineRaw);
  assert.equal(
    inlineUrl.searchParams.get('response-content-disposition'),
    'inline; filename="my-photo.png"',
  );

  const attachmentRaw = await createPresignedDownloadUrl({
    key: 'owners/o1/tasks/t1/photo.png',
    filename: 'my photo.png',
    disposition: 'attachment',
  });
  const attachmentUrl = new URL(attachmentRaw);
  assert.equal(
    attachmentUrl.searchParams.get('response-content-disposition'),
    'attachment; filename="my-photo.png"',
  );
});
