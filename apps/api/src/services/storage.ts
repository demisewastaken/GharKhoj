import crypto from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

import type { QueryableDb } from './otp.js';

const SAFE_MEDIA_KEY_REGEX = /^[a-f0-9-]+\.(jpg|jpeg|png)$/i;

export interface S3StorageConfig {
  bucket: string;
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string;
}

export interface MediaStorageOptions {
  uploadDir: string;
  db?: QueryableDb;
  s3?: Partial<S3StorageConfig>;
}

export interface StoredMediaResult {
  storageKey: string;
  publicUrl: string;
}

export class MediaStorageService {
  private readonly uploadDir: string;
  private readonly db?: QueryableDb;
  private readonly s3Config: S3StorageConfig | null;
  private readonly s3Client: S3Client | null;

  constructor(options: MediaStorageOptions) {
    this.uploadDir = path.resolve(options.uploadDir);
    this.db = options.db;

    const bucket = options.s3?.bucket?.trim() ?? '';
    const endpoint = options.s3?.endpoint?.trim() ?? '';
    const accessKeyId = options.s3?.accessKeyId?.trim() ?? '';
    const secretAccessKey = options.s3?.secretAccessKey?.trim() ?? '';
    const publicBaseUrl = options.s3?.publicBaseUrl?.trim() ?? '';
    const region = options.s3?.region?.trim() || 'auto';

    if (bucket && endpoint && accessKeyId && secretAccessKey && publicBaseUrl) {
      this.s3Config = {
        bucket,
        endpoint,
        region,
        accessKeyId,
        secretAccessKey,
        publicBaseUrl: publicBaseUrl.replace(/\/+$/, ''),
      };
      this.s3Client = new S3Client({
        region,
        endpoint,
        forcePathStyle: true,
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
      });
    } else {
      this.s3Config = null;
      this.s3Client = null;
    }
  }

  get mode(): 's3' | 'local' {
    return this.s3Client ? 's3' : 'local';
  }

  private resolveSafeLocalPath(storageKeyOrPath: string): { key: string; filePath: string } | null {
    const base = path.basename(storageKeyOrPath);
    if (!SAFE_MEDIA_KEY_REGEX.test(base)) {
      return null;
    }
    const resolved = path.resolve(this.uploadDir, base);
    if (!resolved.startsWith(`${this.uploadDir}${path.sep}`)) {
      return null;
    }
    return { key: base, filePath: resolved };
  }

  async savePhoto(buffer: Buffer, ext: 'jpg' | 'jpeg' | 'png' = 'jpg'): Promise<StoredMediaResult> {
    const key = `${crypto.randomUUID()}.${ext}`;
    const contentType = ext === 'png' ? 'image/png' : 'image/jpeg';

    if (this.s3Client && this.s3Config) {
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.s3Config.bucket,
          Key: key,
          Body: buffer,
          ContentType: contentType,
        }),
      );
      return {
        storageKey: key,
        publicUrl: `${this.s3Config.publicBaseUrl}/${key}`,
      };
    }

    await mkdir(this.uploadDir, { recursive: true });
    await writeFile(path.join(this.uploadDir, key), buffer);

    // Persist compressed photo bytes in PostgreSQL so Render ephemeral disk wipes never lose photos
    if (this.db) {
      await this.db.query(
        `INSERT INTO media_blobs (storage_key, content_type, data)
         VALUES ($1, $2, $3)
         ON CONFLICT (storage_key) DO NOTHING`,
        [key, contentType, buffer],
      );
    }

    return {
      storageKey: key,
      publicUrl: `/uploads/${key}`,
    };
  }

  async loadPhoto(storageKeyOrPath: string): Promise<{ data: Buffer; contentType: string } | null> {
    const safe = this.resolveSafeLocalPath(storageKeyOrPath);
    if (!safe) {
      return null;
    }

    const fallbackContentType = safe.key.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';

    try {
      const diskBytes = await readFile(safe.filePath);
      return { data: diskBytes, contentType: fallbackContentType };
    } catch {
      // Ephemeral filesystem miss (e.g., Render deploy/restart); recover from PostgreSQL media_blobs
      if (!this.db) {
        return null;
      }

      const dbRes = await this.db.query<{ content_type: string; data: Buffer | Uint8Array }>(
        `SELECT content_type, data FROM media_blobs WHERE storage_key = $1`,
        [safe.key],
      );
      const row = dbRes.rows[0];
      if (!row?.data) {
        return null;
      }

      const buffer = Buffer.isBuffer(row.data) ? row.data : Buffer.from(row.data);
      // Warm disk cache best-effort
      void mkdir(this.uploadDir, { recursive: true })
        .then(() => writeFile(safe.filePath, buffer))
        .catch(() => {});

      return {
        data: buffer,
        contentType: row.content_type || fallbackContentType,
      };
    }
  }

  async deletePhoto(storageKeyOrPath: string | null): Promise<void> {
    if (!storageKeyOrPath) {
      return;
    }
    const safe = this.resolveSafeLocalPath(storageKeyOrPath);
    if (!safe) {
      return;
    }

    if (this.s3Client && this.s3Config) {
      await this.s3Client.send(
        new DeleteObjectCommand({
          Bucket: this.s3Config.bucket,
          Key: safe.key,
        }),
      );
      return;
    }

    try {
      await unlink(safe.filePath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw err;
      }
    }

    if (this.db) {
      await this.db.query(`DELETE FROM media_blobs WHERE storage_key = $1`, [safe.key]);
    }
  }

  resolvePublicUrl(storedPath: string | null): string | null {
    if (!storedPath) {
      return null;
    }
    if (
      storedPath.startsWith('http://') ||
      storedPath.startsWith('https://') ||
      storedPath.startsWith('data:image/')
    ) {
      return storedPath;
    }
    const key = path.basename(storedPath);
    if (this.s3Config) {
      return `${this.s3Config.publicBaseUrl}/${key}`;
    }
    return `/uploads/${key}`;
  }
}
