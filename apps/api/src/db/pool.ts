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

export async function ensureListingsSchema(
  pool: QueryableDb,
  options: { seedDefaults?: boolean } = {},
): Promise<void> {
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
  await pool.query(`ALTER TABLE listings ALTER COLUMN rent_paisa TYPE BIGINT`);
  await pool.query(
    `ALTER TABLE listings ADD COLUMN IF NOT EXISTS listing_purpose TEXT NOT NULL DEFAULT 'rent'`,
  );
  await pool.query(`ALTER TABLE listings ADD COLUMN IF NOT EXISTS area_label TEXT`);
  await pool.query(`ALTER TABLE listings ADD COLUMN IF NOT EXISTS road_access TEXT`);
  await pool.query(`ALTER TABLE listings DROP CONSTRAINT IF EXISTS listings_category_check`);
  await pool.query(
    `ALTER TABLE listings ADD CONSTRAINT listings_category_check CHECK (category IN ('room_flat', 'hostel', 'house', 'land'))`,
  );
  await pool.query(
    `ALTER TABLE listings DROP CONSTRAINT IF EXISTS listings_listing_purpose_check`,
  );
  await pool.query(
    `ALTER TABLE listings ADD CONSTRAINT listings_listing_purpose_check CHECK (listing_purpose IN ('rent', 'sale'))`,
  );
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

  if (options.seedDefaults ?? process.env.NODE_ENV !== 'test') {
    await pool.query(
      `INSERT INTO users (id, phone_e164, full_name)
       VALUES
         ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '+9779800000001', 'Sita Adhikari'),
         ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '+9779812345678', 'Ramesh Shrestha')
       ON CONFLICT (phone_e164) DO NOTHING`,
    );
    await pool.query(
      `INSERT INTO listings (
         id, owner_id, category, listing_purpose, area_label, road_access,
         title, municipality, tole_landmark, description, rent_paisa,
         latitude, longitude, capture_source, details,
         water_supply, has_inverter, has_bike_parking, curfew_time
       )
       VALUES
         (
           '55555555-5555-4555-8555-555555555551',
           'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
           'house', 'sale', '4.5 Aana', '16 ft pitched',
           '2.5-Storey Modern House in Imadol',
           'Lalitpur', 'Imadol Tempo Park, Ward 1',
           'South-east facing modern home with modular kitchen, car parking, and underground reserve tank.',
           2850000000, 27.6584, 85.3442, 'camera',
           '{"roomCount":"5 Bedrooms","washroomType":"4 Washrooms","waterFacility":"24/7 Water + Boring","floorOrMeals":"2.5 Storeys","amenities":["Car Parking","Bike Parking","Solar / Inverter Backup","Modular Kitchen"],"houseRules":"Lalpurja verified. Direct owner negotiation."}'::jsonb,
           '24_7', TRUE, TRUE, NULL
         ),
         (
           '55555555-5555-4555-8555-555555555552',
           'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
           'house', 'rent', '6 Aana', '20 ft road',
           '3BHK Independent Bungalow in Budhanilkantha',
           'Kathmandu', 'Golfutar Main Road, Budhanilkantha',
           'Quiet residential compound with garden lawn, parking for 2 cars, and solar hot water.',
           6500000, 27.7689, 85.3564, 'camera',
           '{"roomCount":"3 BHK Bungalow","washroomType":"3 Washrooms","waterFacility":"24/7 Water Supply","floorOrMeals":"Independent Villa","amenities":["Garden Lawn","Car Parking","Bike Parking","Solar / Inverter Backup"],"houseRules":"Family or diplomatic staff preferred."}'::jsonb,
           '24_7', TRUE, TRUE, NULL
         ),
         (
           '55555555-5555-4555-8555-555555555553',
           'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
           'house', 'sale', '5.5 Aana', '20 ft blacktop road',
           'Newly Built Semi-Commercial House near Lakeside',
           'Pokhara', 'Lakeside Street 14, Ward 6',
           'Ground-floor shutter space plus 2 residential floors walking distance from Phewa Lake.',
           3400000000, 28.2094, 83.9596, 'camera',
           '{"roomCount":"6 Rooms + Shutter","washroomType":"4 Washrooms","waterFacility":"24/7 Water + Boring","floorOrMeals":"3 Storeys","amenities":["Commercial Shutter","Car Parking","Bike Parking","Solar / Inverter Backup"],"houseRules":"Suitable for boutique guesthouse or residence."}'::jsonb,
           '24_7', TRUE, TRUE, NULL
         ),
         (
           '55555555-5555-4555-8555-555555555554',
           'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
           'land', 'sale', '5 Aana', '13 ft pitched road',
           'Residential Corner Plot in Suryabinayak',
           'Bhaktapur', 'Suryabinayak Ganesh Road, Ward 6',
           'Flat rectangular corner ghaderi with dual-side road access, ready for immediate construction.',
           1650000000, 27.6638, 85.4265, 'camera',
           '{"waterFacility":"Municipal Line Nearby","amenities":["Corner Plot","Flat Terrain","Electricity Pole Nearby"],"houseRules":"Clear Lalpurja & Napi trace available."}'::jsonb,
           'scheduled', FALSE, FALSE, NULL
         ),
         (
           '55555555-5555-4555-8555-555555555555',
           'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
           'land', 'sale', '10 Dhur', '24 ft highway access',
           'Highway-Side Investment Plot in Bharatpur',
           'Chitwan', 'Bharatpur Bypass Road, Chitwan',
           'Prime commercial/residential front land on bypass corridor with 24 ft wide blacktop road.',
           1150000000, 27.6762, 84.4358, 'camera',
           '{"waterFacility":"Boring Water Ready","amenities":["Highway Frontage","Commercial Potential","Flat Terrain"],"houseRules":"Immediate name transfer possible."}'::jsonb,
           '24_7', FALSE, FALSE, NULL
         )
       ON CONFLICT (id) DO NOTHING`,
    );
  }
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
