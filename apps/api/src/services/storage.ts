import crypto from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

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
  s3?: Partial<S3StorageConfig>;
}

export interface StoredMediaResult {
  storageKey: string;
  publicUrl: string;
}

export class MediaStorageService {
  private readonly uploadDir: string;
  private readonly s3Config: S3StorageConfig | null;
  private readonly s3Client: S3Client | null;

  constructor(options: MediaStorageOptions) {
    this.uploadDir = path.resolve(options.uploadDir);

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

  async savePhoto(buffer: Buffer, ext: 'jpg' | 'jpeg' | 'png' = 'jpg'): Promise<StoredMediaResult> {
    const key = `${crypto.randomUUID()}.${ext}`;

    if (this.s3Client && this.s3Config) {
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.s3Config.bucket,
          Key: key,
          Body: buffer,
          ContentType: ext === 'png' ? 'image/png' : 'image/jpeg',
        }),
      );
      return {
        storageKey: key,
        publicUrl: `${this.s3Config.publicBaseUrl}/${key}`,
      };
    }

    await mkdir(this.uploadDir, { recursive: true });
    await writeFile(path.join(this.uploadDir, key), buffer);
    return {
      storageKey: key,
      publicUrl: `/uploads/${key}`,
    };
  }

  async deletePhoto(storageKeyOrPath: string | null): Promise<void> {
    if (!storageKeyOrPath) {
      return;
    }
    const key = path.basename(storageKeyOrPath);

    if (this.s3Client && this.s3Config) {
      await this.s3Client.send(
        new DeleteObjectCommand({
          Bucket: this.s3Config.bucket,
          Key: key,
        }),
      );
      return;
    }

    try {
      await unlink(path.join(this.uploadDir, key));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw err;
      }
    }
  }

  resolvePublicUrl(storedPath: string | null): string | null {
    if (!storedPath) {
      return null;
    }
    if (storedPath.startsWith('http://') || storedPath.startsWith('https://')) {
      return storedPath;
    }
    const key = path.basename(storedPath);
    if (this.s3Config) {
      return `${this.s3Config.publicBaseUrl}/${key}`;
    }
    return `/uploads/${key}`;
  }
}
