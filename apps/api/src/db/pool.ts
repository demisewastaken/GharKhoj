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
    `ALTER TABLE listings ADD COLUMN IF NOT EXISTS is_rented BOOLEAN NOT NULL DEFAULT FALSE`,
  );
  await pool.query(
    `ALTER TABLE listings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
  );
  await pool.query(
    `ALTER TABLE listings ADD COLUMN IF NOT EXISTS water_supply TEXT NOT NULL DEFAULT '24_7'`,
  );
  await pool.query(
    `ALTER TABLE listings ADD COLUMN IF NOT EXISTS has_inverter BOOLEAN NOT NULL DEFAULT FALSE`,
  );
  await pool.query(
    `ALTER TABLE listings ADD COLUMN IF NOT EXISTS has_bike_parking BOOLEAN NOT NULL DEFAULT FALSE`,
  );
  await pool.query(`ALTER TABLE listings ADD COLUMN IF NOT EXISTS curfew_time TEXT`);
  await pool.query(
    `CREATE TABLE IF NOT EXISTS media_blobs (
       storage_key TEXT PRIMARY KEY,
       content_type TEXT NOT NULL,
       data BYTEA NOT NULL,
       created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
     )`,
  );
  await pool.query(
    `CREATE TABLE IF NOT EXISTS saved_listings (
       user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
       listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
       created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
       PRIMARY KEY (user_id, listing_id)
     )`,
  );
  await pool.query(
    `CREATE INDEX IF NOT EXISTS idx_saved_listings_user_created ON saved_listings (user_id, created_at DESC)`,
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
