import sharp from 'sharp';

import { createPool, ensureListingsSchema } from '../src/db/pool.js';
import { loadEnv } from '../src/env.js';
import type { ListingDetails } from '../src/schemas/listing.js';
import { computeImagePHash } from '../src/utils/phash.js';

interface SeedOwner {
  id: string;
  phoneE164: string;
  fullName: string;
}

interface SeedListing {
  id: string;
  ownerId: string;
  category: 'room_flat' | 'hostel';
  title: string;
  municipality: 'Kathmandu' | 'Lalitpur' | 'Pokhara' | 'Bhaktapur';
  toleLandmark: string;
  description: string;
  rentPaisa: number;
  latitude: number;
  longitude: number;
  patternSeed: number;
  details: ListingDetails;
}

const OWNERS: SeedOwner[] = [
  { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', phoneE164: '+9779800000001', fullName: 'Sita Adhikari' },
  { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', phoneE164: '+9779812345678', fullName: 'Ramesh Shrestha' },
  { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', phoneE164: '+9779841223344', fullName: 'Bikash Gurung' },
  { id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', phoneE164: '+9779851199887', fullName: 'Anita Prajapati' },
];

const SEED_LISTINGS: SeedListing[] = [
  // Lalitpur (Pulchowk, Kupondole, Jhamsikhel)
  {
    id: '11111111-1111-4111-8111-111111111111',
    ownerId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    category: 'room_flat',
    title: 'Sunny Single Room with Attached Bathroom',
    municipality: 'Lalitpur',
    toleLandmark: 'Near Pulchowk Campus Gate, Ward 3',
    description: '24/7 water, solar backup, bike parking included.',
    rentPaisa: 850_000,
    latitude: 27.6788,
    longitude: 85.3188,
    patternSeed: 1,
    details: {
      roomCount: '1 Single Room',
      washroomType: 'Attached Washroom',
      waterFacility: '24/7 Water Supply',
      floorOrMeals: '1st Floor',
      amenities: ['Bike Parking', 'Solar / Inverter Backup', 'High-Speed Wi-Fi'],
      secondaryAddress: 'Near Pulchowk Campus Gate, Ward 3',
      houseRules: 'Gate closes at 10:00 PM. Electricity billed by sub-meter.',
    },
  },
  {
    id: '11111111-1111-4111-8111-111111111112',
    ownerId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    category: 'room_flat',
    title: '1BHK Bright Student Flat in Kupondole',
    municipality: 'Lalitpur',
    toleLandmark: 'Kupondole Height, Ward 1',
    description: 'Separate kitchen, balcony, fiber internet ready.',
    rentPaisa: 1_650_000,
    latitude: 27.6868,
    longitude: 85.3168,
    patternSeed: 2,
    details: {
      roomCount: '1 BHK',
      washroomType: 'Attached Washroom',
      waterFacility: 'Tanker + Boring Water',
      floorOrMeals: '2nd Floor',
      amenities: ['Private Kitchen', 'High-Speed Wi-Fi', 'Bike Parking', 'Solar / Inverter Backup'],
      secondaryAddress: 'Kupondole Height, Ward 1',
      houseRules: '1 month security deposit. Suitable for 2 students or small family.',
    },
  },
  {
    id: '11111111-1111-4111-8111-111111111113',
    ownerId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    category: 'hostel',
    title: 'Patan Engineering Scholar Hostel',
    municipality: 'Lalitpur',
    toleLandmark: 'Jhamsikhel Chowk, Ward 3',
    description: 'Two meals + khaja, quiet study hall, laundry service.',
    rentPaisa: 1_200_000,
    latitude: 27.6805,
    longitude: 85.3082,
    patternSeed: 3,
    details: {
      seaterType: '2-Seater',
      washroomType: 'Attached Washroom',
      waterFacility: '24/7 Water + Hot Geyser',
      floorOrMeals: '3 Meals + Tea Included',
      amenities: ['Study Desk & Locker', 'High-Speed Wi-Fi', 'Laundry Service', 'CCTV & Warden'],
      secondaryAddress: 'Jhamsikhel Chowk, Ward 3',
      houseRules: 'Main gate entry until 9:30 PM. Quiet study hours 7–10 PM.',
    },
  },

  // Kathmandu (Baneshwor, Kamalpokhari, Kirtipur)
  {
    id: '22222222-2222-4222-8222-222222222221',
    ownerId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    category: 'hostel',
    title: 'Kamalpokhari Scholar Boys & Study Hostel',
    municipality: 'Kathmandu',
    toleLandmark: 'Near Islington College, Kamalpokhari',
    description: 'Meals included, fiber Wi-Fi, study desk & locker.',
    rentPaisa: 1_250_000,
    latitude: 27.7071,
    longitude: 85.3249,
    patternSeed: 4,
    details: {
      seaterType: '2-Seater',
      washroomType: 'Floor-Shared Washroom',
      waterFacility: '24/7 Water + Hot Geyser',
      floorOrMeals: '3 Meals + Tea Included',
      amenities: ['Study Desk & Locker', 'High-Speed Wi-Fi', 'Inverter Backup', 'Bike Parking'],
      secondaryAddress: 'Near Islington College, Kamalpokhari',
      houseRules: 'Includes morning tea, khaja, and laundry twice a week.',
    },
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    ownerId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    category: 'room_flat',
    title: '2-Room Quiet Floor in New Baneshwor',
    municipality: 'Kathmandu',
    toleLandmark: 'Mid-Baneshwor Milan Chowk, Ward 31',
    description: 'Ideal for two roommates, rooftop terrace access, 24h water.',
    rentPaisa: 1_450_000,
    latitude: 27.6948,
    longitude: 85.3372,
    patternSeed: 5,
    details: {
      roomCount: '2 Rooms',
      washroomType: 'Shared Washroom',
      waterFacility: 'Scheduled / Melamchi Water',
      floorOrMeals: '3rd+ Floor',
      amenities: ['Bike Parking', 'High-Speed Wi-Fi', 'Solar / Inverter Backup'],
      secondaryAddress: 'Mid-Baneshwor Milan Chowk, Ward 31',
      houseRules: 'Water Rs. 400/month flat. No loud gatherings after 10 PM.',
    },
  },
  {
    id: '22222222-2222-4222-8222-222222222223',
    ownerId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    category: 'room_flat',
    title: 'TU Gate Affordable Single Room',
    municipality: 'Kathmandu',
    toleLandmark: 'Naya Bazar, Kirtipur',
    description: '5 min walk to Tribhuvan University Central Library.',
    rentPaisa: 650_000,
    latitude: 27.6791,
    longitude: 85.2862,
    patternSeed: 6,
    details: {
      roomCount: '1 Single Room',
      washroomType: 'Shared Washroom',
      waterFacility: '24/7 Water Supply',
      floorOrMeals: 'Ground Floor',
      amenities: ['Bike Parking', 'High-Speed Wi-Fi'],
      secondaryAddress: 'Naya Bazar, Kirtipur',
      houseRules: 'No advance deposit required. Ideal for TU students.',
    },
  },
  {
    id: '22222222-2222-4222-8222-222222222224',
    ownerId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    category: 'hostel',
    title: 'Kirtipur Academic Girls Hostel',
    municipality: 'Kathmandu',
    toleLandmark: 'Panga Dobato, Kirtipur',
    description: 'CCTV security, hot water, nutritious home-cooked meals.',
    rentPaisa: 1_100_000,
    latitude: 27.6752,
    longitude: 85.2828,
    patternSeed: 7,
    details: {
      seaterType: '3-Seater',
      washroomType: 'Floor-Shared Washroom',
      waterFacility: '24/7 Water + Hot Geyser',
      floorOrMeals: '3 Meals + Tea Included',
      amenities: ['CCTV & Warden', 'Study Desk & Locker', 'High-Speed Wi-Fi', 'Inverter Backup'],
      secondaryAddress: 'Panga Dobato, Kirtipur',
      houseRules: '24-hour female warden on site. Gate closes at 8:30 PM.',
    },
  },

  // Pokhara (Lakeside, Lamachaur)
  {
    id: '33333333-3333-4333-8333-333333333331',
    ownerId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    category: 'room_flat',
    title: 'Mountain View Studio Room in Lakeside',
    municipality: 'Pokhara',
    toleLandmark: 'Lakeside Street 14, Baidam',
    description: 'Furnished studio with fast Wi-Fi and peaceful garden.',
    rentPaisa: 1_350_000,
    latitude: 28.2096,
    longitude: 83.9595,
    patternSeed: 8,
    details: {
      roomCount: '1 BHK',
      washroomType: 'Attached Washroom',
      waterFacility: 'Solar / Hot Water',
      floorOrMeals: '2nd Floor',
      amenities: ['Furnished', 'Private Kitchen', 'High-Speed Wi-Fi', 'Bike Parking'],
      secondaryAddress: 'Lakeside Street 14, Baidam',
      houseRules: 'Includes bed, wardrobe, and garden terrace access.',
    },
  },
  {
    id: '33333333-3333-4333-8333-333333333332',
    ownerId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    category: 'room_flat',
    title: 'WRC Engineering Student Room in Lamachaur',
    municipality: 'Pokhara',
    toleLandmark: 'Near Western Regional Campus, Lamachaur',
    description: 'Clean tiled room, shared kitchen, calm study atmosphere.',
    rentPaisa: 700_000,
    latitude: 28.2546,
    longitude: 83.9765,
    patternSeed: 9,
    details: {
      roomCount: '1 Single Room',
      washroomType: 'Shared Washroom',
      waterFacility: '24/7 Water Supply',
      floorOrMeals: '1st Floor',
      amenities: ['Bike Parking', 'High-Speed Wi-Fi'],
      secondaryAddress: 'Near Western Regional Campus, Lamachaur',
      houseRules: '3 minutes walk to WRC Lamachaur gate.',
    },
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    ownerId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    category: 'hostel',
    title: 'Fewa Scholars Hostel Pokhara',
    municipality: 'Pokhara',
    toleLandmark: 'Lamachaur Chowk, Ward 16',
    description: 'Twin-sharing rooms, solar hot shower, 3 meals daily.',
    rentPaisa: 1_050_000,
    latitude: 28.2571,
    longitude: 83.9742,
    patternSeed: 10,
    details: {
      seaterType: '2-Seater',
      washroomType: 'Attached Washroom',
      waterFacility: '24/7 Water + Hot Geyser',
      floorOrMeals: '3 Meals + Tea Included',
      amenities: ['Study Desk & Locker', 'High-Speed Wi-Fi', 'Laundry Service', 'Bike Parking'],
      secondaryAddress: 'Lamachaur Chowk, Ward 16',
      houseRules: 'Admission fee waived for full semester stays.',
    },
  },

  // Bhaktapur (Suryabinayak)
  {
    id: '44444444-4444-4444-8444-444444444441',
    ownerId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    category: 'room_flat',
    title: '2BHK Family & Student Flat near Suryabinayak',
    municipality: 'Bhaktapur',
    toleLandmark: 'Suryabinayak Chowk, Ward 6',
    description: 'Spacious rooms, Araniko Highway bus stop 2 min away.',
    rentPaisa: 1_400_000,
    latitude: 27.6656,
    longitude: 85.4245,
    patternSeed: 11,
    details: {
      roomCount: '2 BHK',
      washroomType: '2+ Washrooms',
      waterFacility: 'Tanker + Boring Water',
      floorOrMeals: '1st Floor',
      amenities: ['Car Parking', 'Bike Parking', 'Private Kitchen', 'Solar / Inverter Backup'],
      secondaryAddress: 'Suryabinayak Chowk, Ward 6',
      houseRules: 'Dedicated water meter. Long-term family or student group preferred.',
    },
  },
  {
    id: '44444444-4444-4444-8444-444444444442',
    ownerId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    category: 'hostel',
    title: 'Bhaktapur Heritage Hostel',
    municipality: 'Bhaktapur',
    toleLandmark: 'Suryabinayak Mandir Road, Ward 8',
    description: 'Quiet neighborhood, healthy meals, study desks included.',
    rentPaisa: 950_000,
    latitude: 27.6619,
    longitude: 85.4281,
    patternSeed: 12,
    details: {
      seaterType: '3-Seater',
      washroomType: 'Floor-Shared Washroom',
      waterFacility: '24/7 Water Supply',
      floorOrMeals: '2 Meals Included',
      amenities: ['Study Desk & Locker', 'High-Speed Wi-Fi', 'CCTV & Warden'],
      secondaryAddress: 'Suryabinayak Mandir Road, Ward 8',
      houseRules: 'Home-style dal bhat twice daily with evening tea.',
    },
  },
];

async function generateDistinctSeedHash(seed: number): Promise<{ bitString: string; popcount: number }> {
  const width = 64;
  const height = 64;
  const raw = Buffer.alloc(width * height * 3);

  const freqX = (seed % 5) + 1;
  const freqY = (Math.floor(seed / 2) % 5) + 1;
  const phase = seed * 0.7;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 3;
      const wave =
        Math.sin((x / width) * Math.PI * freqX + phase) *
        Math.cos((y / height) * Math.PI * freqY - phase);
      const val = Math.max(0, Math.min(255, Math.floor((wave + 1) * 127.5)));
      raw[idx] = val;
      raw[idx + 1] = val;
      raw[idx + 2] = val;
    }
  }

  const jpeg = await sharp(raw, { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 85 })
    .toBuffer();

  return computeImagePHash(jpeg);
}

async function main() {
  const env = loadEnv();
  const pool = createPool(env.DATABASE_URL, env.DATABASE_SSL === 'true');

  try {
    await ensureListingsSchema(pool);

    for (const owner of OWNERS) {
      await pool.query(
        `INSERT INTO users (id, phone_e164, full_name)
         VALUES ($1, $2, $3)
         ON CONFLICT (phone_e164)
         DO UPDATE SET full_name = EXCLUDED.full_name`,
        [owner.id, owner.phoneE164, owner.fullName],
      );
    }

    for (const item of SEED_LISTINGS) {
      const { bitString, popcount } = await generateDistinctSeedHash(item.patternSeed);

      await pool.query(
        `INSERT INTO listings (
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
           phash,
           phash_popcount,
           details
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'camera', $11::bit(64), $12, $13::jsonb)
         ON CONFLICT (id)
         DO UPDATE SET
           category = EXCLUDED.category,
           title = EXCLUDED.title,
           municipality = EXCLUDED.municipality,
           tole_landmark = EXCLUDED.tole_landmark,
           description = EXCLUDED.description,
           rent_paisa = EXCLUDED.rent_paisa,
           latitude = EXCLUDED.latitude,
           longitude = EXCLUDED.longitude,
           phash = EXCLUDED.phash,
           phash_popcount = EXCLUDED.phash_popcount,
           details = EXCLUDED.details`,
        [
          item.id,
          item.ownerId,
          item.category,
          item.title,
          item.municipality,
          item.toleLandmark,
          item.description,
          item.rentPaisa,
          item.latitude,
          item.longitude,
          bitString,
          popcount,
          JSON.stringify(item.details),
        ],
      );
    }

    console.log(`Seeded ${OWNERS.length} owners and ${SEED_LISTINGS.length} Nepal listings.`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
