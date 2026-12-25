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
  category TEXT NOT NULL CHECK (category IN ('room_flat', 'hostel', 'house', 'land')),
  listing_purpose TEXT NOT NULL DEFAULT 'rent' CHECK (listing_purpose IN ('rent', 'sale')),
  area_label TEXT,
  road_access TEXT,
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
  listing_purpose,
  area_label,
  road_access,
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
    'rent',
    NULL,
    NULL,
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
    'rent',
    NULL,
    NULL,
    'Himalayan Boys & Study Hostel',
    'Kathmandu',
    'Putalisadak Chowk, Ward 28',
    'Meals included, fiber Wi-Fi, study desk & locker.',
    1250000,
    27.7033,
    85.3227,
    'camera',
    '{"seaterType":"2-Seater","washroomType":"Attached Washroom","waterFacility":"24/7 Water + Hot Geyser","floorOrMeals":"3 Meals + Tea Included","amenities":["Study Desk & Locker","High-Speed Wi-Fi","Inverter Backup","Laundry Service"],"houseRules":"Quiet study hours after 9:30 PM."}'::jsonb
  ),
  (
    '55555555-5555-4555-8555-555555555551',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'house',
    'sale',
    '4.5 Aana',
    '16 ft pitched',
    '2.5-Storey Modern House in Imadol',
    'Lalitpur',
    'Imadol Tempo Park, Ward 1',
    'South-east facing modern home with modular kitchen, car parking, and underground reserve tank.',
    2850000000,
    27.6584,
    85.3442,
    'camera',
    '{"roomCount":"5 Bedrooms","washroomType":"4 Washrooms","waterFacility":"24/7 Water + Boring","floorOrMeals":"2.5 Storeys","amenities":["Car Parking","Bike Parking","Solar / Inverter Backup","Modular Kitchen"],"houseRules":"Lalpurja verified. Direct owner negotiation."}'::jsonb
  ),
  (
    '55555555-5555-4555-8555-555555555552',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'house',
    'rent',
    '6 Aana',
    '20 ft road',
    '3BHK Independent Bungalow in Budhanilkantha',
    'Kathmandu',
    'Golfutar Main Road, Budhanilkantha',
    'Quiet residential compound with garden lawn, parking for 2 cars, and solar hot water.',
    6500000,
    27.7689,
    85.3564,
    'camera',
    '{"roomCount":"3 BHK Bungalow","washroomType":"3 Washrooms","waterFacility":"24/7 Water Supply","floorOrMeals":"Independent Villa","amenities":["Garden Lawn","Car Parking","Bike Parking","Solar / Inverter Backup"],"houseRules":"Family or diplomatic staff preferred."}'::jsonb
  ),
  (
    '55555555-5555-4555-8555-555555555553',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'house',
    'sale',
    '5.5 Aana',
    '20 ft blacktop road',
    'Newly Built Semi-Commercial House near Lakeside',
    'Pokhara',
    'Lakeside Street 14, Ward 6',
    'Ground-floor shutter space plus 2 residential floors walking distance from Phewa Lake.',
    3400000000,
    28.2094,
    83.9596,
    'camera',
    '{"roomCount":"6 Rooms + Shutter","washroomType":"4 Washrooms","waterFacility":"24/7 Water + Boring","floorOrMeals":"3 Storeys","amenities":["Commercial Shutter","Car Parking","Bike Parking","Solar / Inverter Backup"],"houseRules":"Suitable for boutique guesthouse or residence."}'::jsonb
  ),
  (
    '55555555-5555-4555-8555-555555555554',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'land',
    'sale',
    '5 Aana',
    '13 ft pitched road',
    'Residential Corner Plot in Suryabinayak',
    'Bhaktapur',
    'Suryabinayak Ganesh Road, Ward 6',
    'Flat rectangular corner ghaderi with dual-side road access, ready for immediate construction.',
    1650000000,
    27.6638,
    85.4265,
    'camera',
    '{"waterFacility":"Municipal Line Nearby","amenities":["Corner Plot","Flat Terrain","Electricity Pole Nearby"],"houseRules":"Clear Lalpurja & Napi trace available."}'::jsonb
  ),
  (
    '55555555-5555-4555-8555-555555555555',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'land',
    'sale',
    '10 Dhur',
    '24 ft highway access',
    'Highway-Side Investment Plot in Bharatpur',
    'Chitwan',
    'Bharatpur Bypass Road, Chitwan',
    'Prime commercial/residential front land on bypass corridor with 24 ft wide blacktop road.',
    1150000000,
    27.6762,
    84.4358,
    'camera',
    '{"waterFacility":"Boring Water Ready","amenities":["Highway Frontage","Commercial Potential","Flat Terrain"],"houseRules":"Immediate name transfer possible."}'::jsonb
  )
ON CONFLICT (id) DO NOTHING;
