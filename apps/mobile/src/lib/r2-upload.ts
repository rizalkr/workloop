import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  MAX_ATTACHMENT_SIZE_BYTES,
  type AttachmentDto,
} from '@workloop/shared';

export type AllowedAttachmentMimeType = (typeof ALLOWED_ATTACHMENT_MIME_TYPES)[number];

export type UploadStage = 'preparing' | 'presigning' | 'uploading' | 'confirming';

export interface PickedUploadAsset {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
  fileSize?: number | null;
}

export interface AttachmentsUploadApi {
  presignUpload(input: {
    taskId: string;
    revisionRoundId?: string | null;
    filename: string;
    mimeType: AllowedAttachmentMimeType;
    sizeBytes: number;
  }): Promise<{
    attachmentId: string;
    uploadUrl: string;
    expiresInSeconds: number;
  }>;
  confirm(id: string): Promise<AttachmentDto>;
}

const ALLOWED_MIME_SET = new Set<string>(ALLOWED_ATTACHMENT_MIME_TYPES);

export function isPreviewableImageMime(mimeType: string | null | undefined): boolean {
  if (!mimeType) return false;
  const normalized = mimeType.split(';')[0]?.trim().toLowerCase() ?? '';
  return normalized.startsWith('image/');
}

const EXTENSION_TO_MIME: Record<string, AllowedAttachmentMimeType> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  pdf: 'application/pdf',
  csv: 'text/csv',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

const MIME_TO_EXTENSION: Record<AllowedAttachmentMimeType, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'text/csv': 'csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};

function stripUrlQueryAndHash(raw: string): string {
  return raw.split('#')[0]?.split('?')[0] ?? raw;
}

function extractExtension(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = stripUrlQueryAndHash(raw.trim());
  const lastDot = cleaned.lastIndexOf('.');
  if (lastDot < 0 || lastDot === cleaned.length - 1) {
    return null;
  }
  const ext = cleaned.slice(lastDot + 1).toLowerCase();
  return /^[a-z0-9]{2,8}$/.test(ext) ? ext : null;
}

export function inferMimeType(
  rawMimeType?: string | null,
  filename?: string | null,
  uri?: string | null,
): AllowedAttachmentMimeType | null {
  const normalized = rawMimeType?.split(';')[0]?.trim().toLowerCase() ?? '';
  if (normalized === 'image/jpg' || normalized === 'image/pjpeg') {
    return 'image/jpeg';
  }
  if (ALLOWED_MIME_SET.has(normalized)) {
    return normalized as AllowedAttachmentMimeType;
  }

  // Only fall back to extension inference when picker omits MIME or reports a generic binary type.
  if (normalized && normalized !== 'application/octet-stream') {
    return null;
  }

  const ext = extractExtension(filename) ?? extractExtension(uri);
  return ext ? EXTENSION_TO_MIME[ext] ?? null : null;
}

export function normalizeUploadFilename(
  fileName?: string | null,
  uri?: string | null,
  mimeType?: AllowedAttachmentMimeType | null,
  nowMs?: number,
): string {
  const rawName = fileName?.trim();
  let candidate = rawName && rawName.length > 0 ? rawName : '';

  if (!candidate && uri) {
    const cleanUri = stripUrlQueryAndHash(uri.trim());
    const segments = cleanUri.split('/').filter(Boolean);
    const tail = segments[segments.length - 1];
    if (tail) {
      candidate = tail;
    }
  }

  if (!candidate) {
    const ext = mimeType ? MIME_TO_EXTENSION[mimeType] : 'jpg';
    candidate = `mobile-upload-${nowMs ?? Date.now()}.${ext}`;
  }

  const sanitized = candidate
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+/, '');

  let base = sanitized || `mobile-upload-${nowMs ?? Date.now()}`;
  if (mimeType && !extractExtension(base)) {
    base = `${base}.${MIME_TO_EXTENSION[mimeType]}`;
  }

  return base.slice(-200);
}

export function validateUploadMetadata(input: {
  filename: string;
  mimeType: string | null;
  sizeBytes: number;
}): { filename: string; mimeType: AllowedAttachmentMimeType; sizeBytes: number } {
  const filename = input.filename.trim();
  if (!filename) {
    throw new Error('Selected file has an invalid filename');
  }

  if (!input.mimeType || !ALLOWED_MIME_SET.has(input.mimeType)) {
    throw new Error(
      `Unsupported file type (${input.mimeType ?? 'unknown'}). Allowed: PNG, JPEG, WEBP, PDF, CSV, XLSX.`,
    );
  }

  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    throw new Error('Selected file is empty or unreadable');
  }

  if (input.sizeBytes > MAX_ATTACHMENT_SIZE_BYTES) {
    const maxMb = Math.round(MAX_ATTACHMENT_SIZE_BYTES / (1024 * 1024));
    throw new Error(`File exceeds maximum allowed size of ${maxMb} MB`);
  }

  return {
    filename,
    mimeType: input.mimeType as AllowedAttachmentMimeType,
    sizeBytes: Math.trunc(input.sizeBytes),
  };
}

function assertSafePresignedUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Received invalid presigned upload URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Unsupported presigned upload URL protocol');
  }
  return parsed.toString();
}

export async function uploadAssetToR2(params: {
  taskId: string;
  revisionRoundId?: string | null;
  asset: PickedUploadAsset;
  api: AttachmentsUploadApi;
  fetchImpl?: typeof fetch;
  onStageChange?: (stage: UploadStage) => void;
}): Promise<AttachmentDto> {
  const fetchFn = params.fetchImpl ?? fetch;

  params.onStageChange?.('preparing');
  const localResponse = await fetchFn(params.asset.uri);
  if (!localResponse.ok && localResponse.status >= 400) {
    throw new Error(`Failed to read selected file (HTTP ${localResponse.status})`);
  }

  const blob = await localResponse.blob();
  const sizeBytes = blob.size > 0 ? blob.size : (params.asset.fileSize ?? 0);
  const resolvedMime = inferMimeType(
    params.asset.mimeType ?? (blob.type || null),
    params.asset.fileName,
    params.asset.uri,
  );
  const resolvedFilename = normalizeUploadFilename(
    params.asset.fileName,
    params.asset.uri,
    resolvedMime,
  );

  const meta = validateUploadMetadata({
    filename: resolvedFilename,
    mimeType: resolvedMime,
    sizeBytes,
  });

  params.onStageChange?.('presigning');
  const presigned = await params.api.presignUpload({
    taskId: params.taskId,
    revisionRoundId: params.revisionRoundId ?? undefined,
    filename: meta.filename,
    mimeType: meta.mimeType,
    sizeBytes: meta.sizeBytes,
  });

  const safeUploadUrl = assertSafePresignedUrl(presigned.uploadUrl);

  params.onStageChange?.('uploading');
  const putResponse = await fetchFn(safeUploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': meta.mimeType,
    },
    body: blob,
  });

  if (!putResponse.ok) {
    throw new Error(`Direct R2 upload failed (HTTP ${putResponse.status})`);
  }

  params.onStageChange?.('confirming');
  return params.api.confirm(presigned.attachmentId);
}
