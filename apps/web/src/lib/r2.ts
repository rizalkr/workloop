import 'server-only';

import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';

let cachedR2Client: S3Client | null = null;

export function getR2BucketName(): string {
  return process.env.R2_BUCKET_NAME?.trim() || 'workloop-attachments';
}

export function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID?.trim() &&
      process.env.R2_ACCESS_KEY_ID?.trim() &&
      process.env.R2_SECRET_ACCESS_KEY?.trim(),
  );
}

function getR2Client(): S3Client {
  if (cachedR2Client) return cachedR2Client;

  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const customEndpoint = process.env.R2_ENDPOINT?.trim();

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error('Cloudflare R2 credentials are not configured');
  }

  cachedR2Client = new S3Client({
    region: 'auto',
    endpoint: customEndpoint || `https://${accountId}.r2.cloudflarestorage.com`,
    forcePathStyle: Boolean(customEndpoint),
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    credentials: { accessKeyId, secretAccessKey },
  });

  return cachedR2Client;
}

export function sanitizeFilename(filename: string): string {
  const cleaned = filename
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-');
  return cleaned.slice(-120) || 'attachment';
}

export function buildAttachmentKey(ownerId: string, taskId: string, filename: string): string {
  const safeName = sanitizeFilename(filename);
  return `owners/${ownerId}/tasks/${taskId}/${randomUUID()}-${safeName}`;
}

export async function createPresignedUploadUrl(params: {
  key: string;
  mimeType: string;
  sizeBytes: number;
  expiresInSeconds?: number;
}): Promise<string> {
  const client = getR2Client();
  const command = new PutObjectCommand({
    Bucket: getR2BucketName(),
    Key: params.key,
    ContentType: params.mimeType,
    ContentLength: params.sizeBytes,
  });

  return getSignedUrl(client, command, {
    expiresIn: params.expiresInSeconds ?? 300,
  });
}

export async function headR2Object(key: string) {
  const client = getR2Client();
  const command = new HeadObjectCommand({
    Bucket: getR2BucketName(),
    Key: key,
  });
  return client.send(command);
}

export async function createPresignedDownloadUrl(params: {
  key: string;
  filename: string;
  disposition?: 'inline' | 'attachment';
  expiresInSeconds?: number;
}): Promise<string> {
  const client = getR2Client();
  const safeName = sanitizeFilename(params.filename);
  const disposition = params.disposition === 'attachment' ? 'attachment' : 'inline';
  const command = new GetObjectCommand({
    Bucket: getR2BucketName(),
    Key: params.key,
    ResponseContentDisposition: `${disposition}; filename="${safeName}"`,
  });

  return getSignedUrl(client, command, {
    expiresIn: params.expiresInSeconds ?? 900,
  });
}

export async function deleteR2Object(key: string): Promise<void> {
  const client = getR2Client();
  const command = new DeleteObjectCommand({
    Bucket: getR2BucketName(),
    Key: key,
  });
  await client.send(command);
}
