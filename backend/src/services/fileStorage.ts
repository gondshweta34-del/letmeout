import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export const PROFILE_PHOTO_ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const ATTACHMENT_ALLOWED_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

export type StorageCategory = 'profile-photos' | 'attachments';

export interface StoredFileResult {
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  sha256Checksum: string;
}

function getStorageRoot(): string {
  return path.resolve(process.cwd(), env.STORAGE_DIR);
}

function resolveSafePath(storageKey: string): string {
  const root = getStorageRoot();
  const normalized = path.normalize(storageKey).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.resolve(root, normalized);
  if (!fullPath.startsWith(root + path.sep)) {
    throw new AppError(400, 'INVALID_STORAGE_KEY', 'Invalid file storage key.');
  }
  return fullPath;
}

export async function validateAndStoreFile(
  buffer: Buffer,
  category: StorageCategory,
  allowedMimes: ReadonlySet<string>,
  maxBytes = env.MAX_UPLOAD_BYTES,
): Promise<StoredFileResult> {
  if (buffer.length === 0) {
    throw new AppError(400, 'EMPTY_FILE', 'Uploaded file is empty.');
  }

  if (buffer.length > maxBytes) {
    throw new AppError(
      413,
      'PAYLOAD_TOO_LARGE',
      `Uploaded file exceeds maximum allowed size of ${Math.floor(maxBytes / (1024 * 1024))} MB.`,
    );
  }

  const detected = await fileTypeFromBuffer(buffer);
  if (!detected || !allowedMimes.has(detected.mime)) {
    throw new AppError(
      415,
      'UNSUPPORTED_MEDIA_TYPE',
      'File signature does not match an allowed file type.',
    );
  }

  const ext = MIME_TO_EXT[detected.mime] ?? `.${detected.ext}`;
  const storageKey = `${category}/${crypto.randomUUID()}${ext}`;
  const fullPath = resolveSafePath(storageKey);

  await fs.promises.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.promises.writeFile(fullPath, buffer);

  const sha256Checksum = crypto.createHash('sha256').update(buffer).digest('hex');

  return {
    storageKey,
    mimeType: detected.mime,
    sizeBytes: buffer.length,
    sha256Checksum,
  };
}

export async function readStoredFile(storageKey: string): Promise<Buffer> {
  const fullPath = resolveSafePath(storageKey);
  try {
    return await fs.promises.readFile(fullPath);
  } catch {
    throw new AppError(404, 'FILE_NOT_FOUND', 'Stored file could not be located.');
  }
}

export async function deleteStoredFileQuietly(storageKey: string): Promise<void> {
  try {
    const fullPath = resolveSafePath(storageKey);
    await fs.promises.unlink(fullPath);
  } catch {
    // Best-effort cleanup only
  }
}
