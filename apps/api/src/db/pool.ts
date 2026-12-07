import { Pool, type PoolConfig } from 'pg';

import type { QueryableDb } from '../services/otp.js';

export function buildPgPoolConfig(connectionString: string, forceSsl = false): PoolConfig {
  const sslModeMatch = /[?&]sslmode=([^&]+)/i.exec(connectionString);
  const sslMode = sslModeMatch?.[1]?.toLowerCase();
  const usesCloudSsl =
    forceSsl ||
    sslMode === 'require' ||
    sslMode === 'verify-ca' ||
    sslMode === 'verify-full' ||
    sslMode === 'no-verify';

  // Strip sslmode query parameter so pg's explicit ssl object controls TLS verification cleanly
  const normalizedUrl = usesCloudSsl
    ? connectionString
        .replace(/([?&])sslmode=[^&]*&?/i, '$1')
        .replace(/[?&]$/, '')
    : connectionString;

  return {
    connectionString: normalizedUrl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    ...(usesCloudSsl
      ? {
          ssl: {
            rejectUnauthorized: sslMode === 'verify-full',
          },
        }
      : {}),
  };
}

export function createPool(connectionString: string, forceSsl = false): Pool {
  return new Pool(buildPgPoolConfig(connectionString, forceSsl));
}

export interface DatabaseHealthResult {
  connected: boolean;
  postgisVersion: string | null;
}

export async function ensureListingsSchema(pool: QueryableDb): Promise<void> {
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name TEXT`);
  await pool.query(
    `ALTER TABLE listings ADD COLUMN IF NOT EXISTS details JSONB NOT NULL DEFAULT '{}'::jsonb`,
  );
  await pool.query(
    `ALTER TABLE listings ADD COLUMN IF NOT EXISTS photo_urls JSONB NOT NULL DEFAULT '[]'::jsonb`,
  );
  await pool.query(
    `ALTER TABLE listings ADD COLUMN IF NOT EXISTS image_phashes JSONB NOT NULL DEFAULT '[]'::jsonb`,
  );
  await pool.query(
    `CREATE TABLE IF NOT EXISTS media_blobs (
       storage_key TEXT PRIMARY KEY,
       content_type TEXT NOT NULL,
       data BYTEA NOT NULL,
       created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
     )`,
  );
}

export async function checkDatabaseHealth(pool: QueryableDb): Promise<DatabaseHealthResult> {
  try {
    const result = await pool.query<{ postgis_version?: string }>(
      'SELECT PostGIS_Version() AS postgis_version',
    );
    return {
      connected: true,
      postgisVersion: result.rows[0]?.postgis_version ?? null,
    };
  } catch {
    return {
      connected: false,
      postgisVersion: null,
    };
  }
}
