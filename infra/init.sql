-- GharKhoj PostgreSQL + PostGIS Schema
-- Rule 1: Store all monetary values as integer paisa (BIGINT).
-- Rule 2: Only camera-captured media is permitted.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_e164 VARCHAR(15) UNIQUE NOT NULL,
  full_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS otp_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_e164 VARCHAR(15) NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_codes_phone_created
  ON otp_codes (phone_e164, created_at DESC);

CREATE TABLE IF NOT EXISTS listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('room_flat', 'hostel')),
  title TEXT NOT NULL,
  municipality TEXT NOT NULL,
  tole_landmark TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  rent_paisa BIGINT NOT NULL CHECK (rent_paisa >= 0),
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  geom GEOGRAPHY(Point, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
  ) STORED,
  capture_source TEXT NOT NULL DEFAULT 'camera' CHECK (capture_source = 'camera'),
  photo_path TEXT,
  photo_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  phash BIT(64),
  phash_popcount SMALLINT,
  image_phashes JSONB NOT NULL DEFAULT '[]'::jsonb,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  water_supply TEXT NOT NULL DEFAULT '24_7',
  has_inverter BOOLEAN NOT NULL DEFAULT FALSE,
  has_bike_parking BOOLEAN NOT NULL DEFAULT FALSE,
  curfew_time TEXT,
  is_rented BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_listings_geom ON listings USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_listings_owner ON listings (owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS saved_listings (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, listing_id)
);

CREATE INDEX IF NOT EXISTS idx_saved_listings_user_created ON saved_listings (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS media_blobs (
  storage_key TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,
  data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS call_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  caller_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ledger_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  amount_paisa BIGINT NOT NULL CHECK (amount_paisa >= 0),
  kind TEXT NOT NULL CHECK (kind IN ('rent', 'deposit', 'refund')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO users (id, phone_e164, full_name)
VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '+9779800000001', 'Sita Adhikari'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '+9779812345678', 'Ramesh Shrestha')
ON CONFLICT (phone_e164) DO NOTHING;

INSERT INTO listings (
  id,
  owner_id,
  category,
  title,
  municipality,
  tole_landmark,
  description,
  rent_paisa,
  latitude,
  longitude,
  capture_source,
  details
)
VALUES
  (
    '11111111-1111-4111-8111-111111111111',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'room_flat',
    'Sunny Single Room with Attached Bathroom',
    'Lalitpur',
    'Near Pulchowk Campus Gate, Ward 3',
    '24/7 water, solar backup, bike parking included.',
    850000,
    27.6788,
    85.3188,
    'camera',
    '{"roomCount":"1 Single Room","washroomType":"Attached Washroom","waterFacility":"24/7 Water Supply","floorOrMeals":"1st Floor","amenities":["Bike Parking","Solar / Inverter Backup","High-Speed Wi-Fi"],"houseRules":"Gate closes at 10:00 PM. 1 month rent advance."}'::jsonb
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'hostel',
    'Himalayan Boys & Study Hostel',
    'Kathmandu',
    'Putalisadak Chowk, Ward 28',
    'Meals included, fiber Wi-Fi, study desk & locker.',
    1250000,
    27.7033,
    85.3227,
    'camera',
    '{"seaterType":"2-Seater","washroomType":"Attached Washroom","waterFacility":"24/7 Water + Hot Geyser","floorOrMeals":"3 Meals + Tea Included","amenities":["Study Desk & Locker","High-Speed Wi-Fi","Inverter Backup","Laundry Service"],"houseRules":"Quiet study hours after 9:30 PM."}'::jsonb
  )
ON CONFLICT (id) DO NOTHING;
