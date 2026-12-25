import { Platform } from 'react-native';

import { getStoredItem } from './storage';

export type ListingCategory = 'room_flat' | 'hostel' | 'house' | 'land';
export type ListingPurpose = 'rent' | 'sale';
export type WaterSupply = '24_7' | 'scheduled' | 'tanker';

export const WATER_SUPPLY_OPTIONS: ReadonlyArray<{
  value: WaterSupply;
  shortLabel: string;
  badgeLabel: string;
}> = [
  { value: '24_7', shortLabel: '24/7 Water', badgeLabel: '💧 24/7 Water' },
  { value: 'scheduled', shortLabel: 'Scheduled Tap', badgeLabel: '💧 Scheduled Tap' },
  { value: 'tanker', shortLabel: 'Tanker / Jar', badgeLabel: '💧 Tanker Water' },
];

export const CURFEW_OPTIONS = ['No Curfew', '9:30 PM', '10:00 PM', '10:30 PM'] as const;

export const MUNICIPALITIES = ['Kathmandu', 'Lalitpur', 'Pokhara', 'Bhaktapur', 'Chitwan'] as const;
export type Municipality = (typeof MUNICIPALITIES)[number];

export const CAMPUSES = [
  { id: 'pulchowk', label: 'Pulchowk', fullName: 'Pulchowk Campus', latitude: 27.6818, longitude: 85.3188 },
  { id: 'ku', label: 'KU', fullName: 'KU Dhulikhel', latitude: 27.6195, longitude: 85.5386 },
  { id: 'tu', label: 'TU', fullName: 'TU Kirtipur', latitude: 27.6797, longitude: 85.2875 },
  { id: 'islington', label: 'Islington', fullName: 'Islington Kamalpokhari', latitude: 27.7077, longitude: 85.3257 },
] as const;

export type CampusId = (typeof CAMPUSES)[number]['id'];
export type WalkMinutesOption = 10 | 20 | 30;
export type PriceSignal = 'fair_price' | 'great_deal' | 'unusually_low';

export interface ListingDetails {
  roomCount?: string;
  seaterType?: string;
  washroomType?: string;
  waterFacility?: string;
  floorOrMeals?: string;
  amenities: string[];
  houseRules?: string;
  secondaryAddress?: string;
}

export const ROOM_FLAT_SPEC_OPTIONS = {
  rooms: ['1 Single Room', '2 Rooms', '1 BHK', '2 BHK', '3 BHK'],
  washroom: ['Attached Washroom', 'Shared Washroom', '2+ Washrooms'],
  water: [
    '24/7 Water Supply',
    'Tanker + Boring Water',
    'Scheduled / Melamchi Water',
    'Solar / Hot Water',
  ],
  floor: ['Ground Floor', '1st Floor', '2nd Floor', '3rd+ Floor'],
  amenities: [
    'Bike Parking',
    'Car Parking',
    'Solar / Inverter Backup',
    'High-Speed Wi-Fi',
    'Furnished',
    'Private Kitchen',
  ],
} as const;

export const HOSTEL_SPEC_OPTIONS = {
  seater: ['1-Seater (Single)', '2-Seater', '3-Seater', '4-Seater'],
  washroom: ['Attached Washroom', 'Floor-Shared Washroom'],
  water: ['24/7 Water + Hot Geyser', '24/7 Water Supply', 'Scheduled Water'],
  meals: ['3 Meals + Tea Included', '2 Meals Included', 'Optional Mess'],
  amenities: [
    'Study Desk & Locker',
    'High-Speed Wi-Fi',
    'Inverter Backup',
    'Laundry Service',
    'CCTV & Warden',
    'Bike Parking',
  ],
} as const;

export interface RoomListing {
  id: string;
  ownerId: string;
  category: ListingCategory;
  listingPurpose?: ListingPurpose;
  areaLabel?: string | null;
  roadAccess?: string | null;
  title: string;
  municipality: Municipality;
  toleLandmark: string;
  description: string;
  rentPaisa: number;
  latitude: number;
  longitude: number;
  captureSource: 'camera';
  photoUrl: string | null;
  photoUrls?: string[];
  maskedPhone: string;
  priceSignal: PriceSignal;
  distanceMeters?: number | null;
  estimatedWalkMinutes: number | null;
  details: ListingDetails;
  waterSupply?: WaterSupply;
  hasInverter?: boolean;
  hasBikeParking?: boolean;
  curfewTime?: string | null;
  isRented?: boolean;
  createdAt: string;
}

export interface ListingFilters {
  category?: ListingCategory;
  listingPurpose?: ListingPurpose;
  municipality?: Municipality;
  maxRentPaisa?: number;
  q?: string;
  campus?: CampusId;
  maxWalkMinutes?: WalkMinutesOption;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  waterSupply?: WaterSupply;
  hasInverter?: boolean;
  hasBikeParking?: boolean;
  noCurfew?: boolean;
  limit?: number;
}

export interface ApiHealthStatus {
  status: 'ok' | 'degraded';
  service: string;
  database: 'connected' | 'disconnected';
  postgisVersion?: string | null;
  timestamp: string;
}

export interface CreateListingInput {
  category: ListingCategory;
  listingPurpose?: ListingPurpose;
  areaLabel?: string | null;
  roadAccess?: string | null;
  title: string;
  municipality: Municipality;
  toleLandmark?: string;
  landmark?: string;
  description: string;
  rentPaisa: number;
  latitude: number;
  longitude: number;
  captureSource: 'camera';
  photoBase64?: string | null;
  photoUrl?: string | null;
  photoUrls?: string[];
  details: ListingDetails;
  waterSupply?: WaterSupply;
  hasInverter?: boolean;
  hasBikeParking?: boolean;
  curfewTime?: string | null;
}

export interface CallOwnerResult {
  dialUri: string;
  maskedPhone: string;
}

export interface ListingContactResult {
  listingId: string;
  ownerName: string | null;
  phoneE164: string;
  phoneDisplay: string;
}

export interface UpdateListingInput {
  title?: string;
  listingPurpose?: ListingPurpose;
  areaLabel?: string | null;
  roadAccess?: string | null;
  rentPaisa?: number;
  description?: string;
  secondaryAddress?: string;
  waterSupply?: WaterSupply;
  hasInverter?: boolean;
  hasBikeParking?: boolean;
  curfewTime?: string | null;
  isRented?: boolean;
}

const DEFAULT_NATIVE_API_URL = 'https://gharkhoj-tvvc.onrender.com';
const RAW_ENV_API_URL = process.env.EXPO_PUBLIC_API_URL?.trim();

export const API_BASE_URL =
  Platform.OS !== 'web'
    ? RAW_ENV_API_URL &&
      !RAW_ENV_API_URL.includes('localhost') &&
      !RAW_ENV_API_URL.includes('127.0.0.1') &&
      RAW_ENV_API_URL.startsWith('http')
      ? RAW_ENV_API_URL
      : DEFAULT_NATIVE_API_URL
    : RAW_ENV_API_URL || 'http://localhost:3001';

export const SAMPLE_LISTINGS: RoomListing[] = [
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
    captureSource: 'camera',
    photoUrl: null,
    maskedPhone: '98********',
    priceSignal: 'great_deal',
    estimatedWalkMinutes: null,
    details: {
      roomCount: '1 Single Room',
      washroomType: 'Attached Washroom',
      waterFacility: '24/7 Water Supply',
      floorOrMeals: '1st Floor',
      amenities: ['Bike Parking', 'Solar / Inverter Backup', 'High-Speed Wi-Fi'],
      secondaryAddress: 'Near Pulchowk Campus Gate, Ward 3',
      houseRules: 'Gate closes at 10:00 PM. Electricity billed by sub-meter.',
    },
    createdAt: '2026-12-06T00:00:00.000Z',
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
    captureSource: 'camera',
    photoUrl: null,
    maskedPhone: '98********',
    priceSignal: 'fair_price',
    estimatedWalkMinutes: null,
    details: {
      roomCount: '1 BHK',
      washroomType: 'Attached Washroom',
      waterFacility: 'Tanker + Boring Water',
      floorOrMeals: '2nd Floor',
      amenities: ['Private Kitchen', 'High-Speed Wi-Fi', 'Bike Parking', 'Solar / Inverter Backup'],
      secondaryAddress: 'Kupondole Height, Ward 1',
      houseRules: '1 month security deposit. Suitable for 2 students or small family.',
    },
    createdAt: '2026-12-06T00:00:00.000Z',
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
    captureSource: 'camera',
    photoUrl: null,
    maskedPhone: '98********',
    priceSignal: 'fair_price',
    estimatedWalkMinutes: null,
    details: {
      seaterType: '2-Seater',
      washroomType: 'Attached Washroom',
      waterFacility: '24/7 Water + Hot Geyser',
      floorOrMeals: '3 Meals + Tea Included',
      amenities: ['Study Desk & Locker', 'High-Speed Wi-Fi', 'Laundry Service', 'CCTV & Warden'],
      secondaryAddress: 'Jhamsikhel Chowk, Ward 3',
      houseRules: 'Main gate entry until 9:30 PM. Quiet study hours 7–10 PM.',
    },
    createdAt: '2026-12-06T00:00:00.000Z',
  },

  // Kathmandu (Kamalpokhari, Baneshwor, Kirtipur)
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
    captureSource: 'camera',
    photoUrl: null,
    maskedPhone: '98********',
    priceSignal: 'fair_price',
    estimatedWalkMinutes: null,
    details: {
      seaterType: '2-Seater',
      washroomType: 'Floor-Shared Washroom',
      waterFacility: '24/7 Water + Hot Geyser',
      floorOrMeals: '3 Meals + Tea Included',
      amenities: ['Study Desk & Locker', 'High-Speed Wi-Fi', 'Inverter Backup', 'Bike Parking'],
      secondaryAddress: 'Near Islington College, Kamalpokhari',
      houseRules: 'Includes morning tea, khaja, and laundry twice a week.',
    },
    createdAt: '2026-12-06T00:00:00.000Z',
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
    captureSource: 'camera',
    photoUrl: null,
    maskedPhone: '98********',
    priceSignal: 'fair_price',
    estimatedWalkMinutes: null,
    details: {
      roomCount: '2 Rooms',
      washroomType: 'Shared Washroom',
      waterFacility: 'Scheduled / Melamchi Water',
      floorOrMeals: '3rd+ Floor',
      amenities: ['Bike Parking', 'High-Speed Wi-Fi', 'Solar / Inverter Backup'],
      secondaryAddress: 'Mid-Baneshwor Milan Chowk, Ward 31',
      houseRules: 'Water Rs. 400/month flat. No loud gatherings after 10 PM.',
    },
    createdAt: '2026-12-06T00:00:00.000Z',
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
    captureSource: 'camera',
    photoUrl: null,
    maskedPhone: '98********',
    priceSignal: 'great_deal',
    estimatedWalkMinutes: null,
    details: {
      roomCount: '1 Single Room',
      washroomType: 'Shared Washroom',
      waterFacility: '24/7 Water Supply',
      floorOrMeals: 'Ground Floor',
      amenities: ['Bike Parking', 'High-Speed Wi-Fi'],
      secondaryAddress: 'Naya Bazar, Kirtipur',
      houseRules: 'No advance deposit required. Ideal for TU students.',
    },
    createdAt: '2026-12-06T00:00:00.000Z',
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
    captureSource: 'camera',
    photoUrl: null,
    maskedPhone: '98********',
    priceSignal: 'great_deal',
    estimatedWalkMinutes: null,
    details: {
      seaterType: '3-Seater',
      washroomType: 'Floor-Shared Washroom',
      waterFacility: '24/7 Water + Hot Geyser',
      floorOrMeals: '3 Meals + Tea Included',
      amenities: ['CCTV & Warden', 'Study Desk & Locker', 'High-Speed Wi-Fi', 'Inverter Backup'],
      secondaryAddress: 'Panga Dobato, Kirtipur',
      houseRules: '24-hour female warden on site. Gate closes at 8:30 PM.',
    },
    createdAt: '2026-12-06T00:00:00.000Z',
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
    captureSource: 'camera',
    photoUrl: null,
    maskedPhone: '98********',
    priceSignal: 'fair_price',
    estimatedWalkMinutes: null,
    details: {
      roomCount: '1 BHK',
      washroomType: 'Attached Washroom',
      waterFacility: 'Solar / Hot Water',
      floorOrMeals: '2nd Floor',
      amenities: ['Furnished', 'Private Kitchen', 'High-Speed Wi-Fi', 'Bike Parking'],
      secondaryAddress: 'Lakeside Street 14, Baidam',
      houseRules: 'Includes bed, wardrobe, and garden terrace access.',
    },
    createdAt: '2026-12-06T00:00:00.000Z',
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
    captureSource: 'camera',
    photoUrl: null,
    maskedPhone: '98********',
    priceSignal: 'great_deal',
    estimatedWalkMinutes: null,
    details: {
      roomCount: '1 Single Room',
      washroomType: 'Shared Washroom',
      waterFacility: '24/7 Water Supply',
      floorOrMeals: '1st Floor',
      amenities: ['Bike Parking', 'High-Speed Wi-Fi'],
      secondaryAddress: 'Near Western Regional Campus, Lamachaur',
      houseRules: '3 minutes walk to WRC Lamachaur gate.',
    },
    createdAt: '2026-12-06T00:00:00.000Z',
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
    captureSource: 'camera',
    photoUrl: null,
    maskedPhone: '98********',
    priceSignal: 'fair_price',
    estimatedWalkMinutes: null,
    details: {
      seaterType: '2-Seater',
      washroomType: 'Attached Washroom',
      waterFacility: '24/7 Water + Hot Geyser',
      floorOrMeals: '3 Meals + Tea Included',
      amenities: ['Study Desk & Locker', 'High-Speed Wi-Fi', 'Laundry Service', 'Bike Parking'],
      secondaryAddress: 'Lamachaur Chowk, Ward 16',
      houseRules: 'Admission fee waived for full semester stays.',
    },
    createdAt: '2026-12-06T00:00:00.000Z',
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
    captureSource: 'camera',
    photoUrl: null,
    maskedPhone: '98********',
    priceSignal: 'fair_price',
    estimatedWalkMinutes: null,
    details: {
      roomCount: '2 BHK',
      washroomType: '2+ Washrooms',
      waterFacility: 'Tanker + Boring Water',
      floorOrMeals: '1st Floor',
      amenities: ['Car Parking', 'Bike Parking', 'Private Kitchen', 'Solar / Inverter Backup'],
      secondaryAddress: 'Suryabinayak Chowk, Ward 6',
      houseRules: 'Dedicated water meter. Long-term family or student group preferred.',
    },
    createdAt: '2026-12-06T00:00:00.000Z',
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
    captureSource: 'camera',
    photoUrl: null,
    maskedPhone: '98********',
    priceSignal: 'fair_price',
    estimatedWalkMinutes: null,
    details: {
      seaterType: '3-Seater',
      washroomType: 'Floor-Shared Washroom',
      waterFacility: '24/7 Water Supply',
      floorOrMeals: '2 Meals Included',
      amenities: ['Study Desk & Locker', 'High-Speed Wi-Fi', 'CCTV & Warden'],
      secondaryAddress: 'Suryabinayak Mandir Road, Ward 8',
      houseRules: 'Home-style dal bhat twice daily with evening tea.',
    },
    createdAt: '2026-12-06T00:00:00.000Z',
  },

  // House & Land (Sale & Rent)
  {
    id: '55555555-5555-4555-8555-555555555551',
    ownerId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    category: 'house',
    listingPurpose: 'sale',
    areaLabel: '4.5 Aana',
    roadAccess: '16 ft pitched',
    title: '2.5-Storey Modern House in Imadol',
    municipality: 'Lalitpur',
    toleLandmark: 'Imadol Tempo Park, Ward 1',
    description: 'South-east facing modern home with modular kitchen, car parking, and underground reserve tank.',
    rentPaisa: 2_850_000_000,
    latitude: 27.6584,
    longitude: 85.3442,
    captureSource: 'camera',
    photoUrl: null,
    maskedPhone: '98********',
    priceSignal: 'fair_price',
    estimatedWalkMinutes: null,
    waterSupply: '24_7',
    hasInverter: true,
    hasBikeParking: true,
    details: {
      roomCount: '5 Bedrooms',
      washroomType: '4 Washrooms',
      waterFacility: '24/7 Water + Boring',
      floorOrMeals: '2.5 Storeys',
      amenities: ['Car Parking', 'Bike Parking', 'Solar / Inverter Backup', 'Modular Kitchen'],
      secondaryAddress: 'Imadol Tempo Park, Ward 1',
      houseRules: 'Lalpurja verified. Direct owner negotiation.',
    },
    createdAt: '2026-12-06T00:00:00.000Z',
  },
  {
    id: '55555555-5555-4555-8555-555555555552',
    ownerId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    category: 'house',
    listingPurpose: 'rent',
    areaLabel: '6 Aana',
    roadAccess: '20 ft road',
    title: '3BHK Independent Bungalow in Budhanilkantha',
    municipality: 'Kathmandu',
    toleLandmark: 'Golfutar Main Road, Budhanilkantha',
    description: 'Quiet residential compound with garden lawn, parking for 2 cars, and solar hot water.',
    rentPaisa: 6_500_000,
    latitude: 27.7689,
    longitude: 85.3564,
    captureSource: 'camera',
    photoUrl: null,
    maskedPhone: '98********',
    priceSignal: 'fair_price',
    estimatedWalkMinutes: null,
    waterSupply: '24_7',
    hasInverter: true,
    hasBikeParking: true,
    details: {
      roomCount: '3 BHK Bungalow',
      washroomType: '3 Washrooms',
      waterFacility: '24/7 Water Supply',
      floorOrMeals: 'Independent Villa',
      amenities: ['Garden Lawn', 'Car Parking', 'Bike Parking', 'Solar / Inverter Backup'],
      secondaryAddress: 'Golfutar Main Road, Budhanilkantha',
      houseRules: 'Family or diplomatic staff preferred.',
    },
    createdAt: '2026-12-06T00:00:00.000Z',
  },
  {
    id: '55555555-5555-4555-8555-555555555553',
    ownerId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    category: 'house',
    listingPurpose: 'sale',
    areaLabel: '5.5 Aana',
    roadAccess: '20 ft blacktop road',
    title: 'Newly Built Semi-Commercial House near Lakeside',
    municipality: 'Pokhara',
    toleLandmark: 'Lakeside Street 14, Ward 6',
    description: 'Ground-floor shutter space plus 2 residential floors walking distance from Phewa Lake.',
    rentPaisa: 3_400_000_000,
    latitude: 28.2094,
    longitude: 83.9596,
    captureSource: 'camera',
    photoUrl: null,
    maskedPhone: '98********',
    priceSignal: 'fair_price',
    estimatedWalkMinutes: null,
    waterSupply: '24_7',
    hasInverter: true,
    hasBikeParking: true,
    details: {
      roomCount: '6 Rooms + Shutter',
      washroomType: '4 Washrooms',
      waterFacility: '24/7 Water + Boring',
      floorOrMeals: '3 Storeys',
      amenities: ['Commercial Shutter', 'Car Parking', 'Bike Parking', 'Solar / Inverter Backup'],
      secondaryAddress: 'Lakeside Street 14, Ward 6',
      houseRules: 'Suitable for boutique guesthouse or residence.',
    },
    createdAt: '2026-12-06T00:00:00.000Z',
  },
  {
    id: '55555555-5555-4555-8555-555555555554',
    ownerId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    category: 'land',
    listingPurpose: 'sale',
    areaLabel: '5 Aana',
    roadAccess: '13 ft pitched road',
    title: 'Residential Corner Plot in Suryabinayak',
    municipality: 'Bhaktapur',
    toleLandmark: 'Suryabinayak Ganesh Road, Ward 6',
    description: 'Flat rectangular corner ghaderi with dual-side road access, ready for immediate construction.',
    rentPaisa: 1_650_000_000,
    latitude: 27.6638,
    longitude: 85.4265,
    captureSource: 'camera',
    photoUrl: null,
    maskedPhone: '98********',
    priceSignal: 'fair_price',
    estimatedWalkMinutes: null,
    waterSupply: 'scheduled',
    hasInverter: false,
    hasBikeParking: false,
    details: {
      waterFacility: 'Municipal Line Nearby',
      amenities: ['Corner Plot', 'Flat Terrain', 'Electricity Pole Nearby'],
      secondaryAddress: 'Suryabinayak Ganesh Road, Ward 6',
      houseRules: 'Clear Lalpurja & Napi trace available.',
    },
    createdAt: '2026-12-06T00:00:00.000Z',
  },
  {
    id: '55555555-5555-4555-8555-555555555555',
    ownerId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    category: 'land',
    listingPurpose: 'sale',
    areaLabel: '10 Dhur',
    roadAccess: '24 ft highway access',
    title: 'Highway-Side Investment Plot in Bharatpur',
    municipality: 'Chitwan',
    toleLandmark: 'Bharatpur Bypass Road, Chitwan',
    description: 'Prime commercial/residential front land on bypass corridor with 24 ft wide blacktop road.',
    rentPaisa: 1_150_000_000,
    latitude: 27.6762,
    longitude: 84.4358,
    captureSource: 'camera',
    photoUrl: null,
    maskedPhone: '98********',
    priceSignal: 'fair_price',
    estimatedWalkMinutes: null,
    waterSupply: '24_7',
    hasInverter: false,
    hasBikeParking: false,
    details: {
      waterFacility: 'Boring Water Ready',
      amenities: ['Highway Frontage', 'Commercial Potential', 'Flat Terrain'],
      secondaryAddress: 'Bharatpur Bypass Road, Chitwan',
      houseRules: 'Immediate name transfer possible.',
    },
    createdAt: '2026-12-06T00:00:00.000Z',
  },
];

export function getSecondaryAddress(listing: Pick<RoomListing, 'municipality' | 'toleLandmark' | 'details'>): string {
  const addr = listing.details?.secondaryAddress?.trim() || listing.toleLandmark?.trim();
  return addr ? `${listing.municipality} · ${addr}` : listing.municipality;
}

export function getListingKeySpecs(listing: RoomListing): string[] {
  const specs: string[] = [];
  if (listing.areaLabel?.trim()) {
    specs.push(listing.areaLabel.trim());
  }
  if (listing.roadAccess?.trim()) {
    specs.push(listing.roadAccess.trim());
  }
  const d = listing.details;
  if (d) {
    const primary =
      listing.category === 'hostel' ? d.seaterType ?? d.roomCount : d.roomCount ?? d.seaterType;
    if (primary) specs.push(primary);
    if (d.washroomType) specs.push(d.washroomType);
    if (listing.category === 'hostel' && d.floorOrMeals) {
      specs.push(d.floorOrMeals);
    } else if (d.waterFacility) {
      specs.push(d.waterFacility);
    }
  }
  return specs.slice(0, 3);
}

export function getCampusLabel(campusId?: CampusId | null): string | null {
  if (!campusId) return null;
  return CAMPUSES.find((c) => c.id === campusId)?.label ?? null;
}

export function computeHaversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistanceBadge(distanceMeters?: number | null): string | null {
  if (distanceMeters === undefined || distanceMeters === null || !Number.isFinite(distanceMeters)) {
    return null;
  }
  const rounded = Math.max(0, Math.round(distanceMeters));
  if (rounded < 1000) {
    return `${rounded} m away`;
  }
  return `${(rounded / 1000).toFixed(1)} km away`;
}

export function resolveRentalEssentials(
  listing: Pick<
    RoomListing,
    'category' | 'waterSupply' | 'hasInverter' | 'hasBikeParking' | 'curfewTime' | 'details'
  >,
): {
  waterSupply: WaterSupply;
  waterBadgeLabel: string;
  hasInverter: boolean;
  hasBikeParking: boolean;
  curfewTime: string | null;
  isNoCurfew: boolean;
} {
  const details = listing.details;
  const amenitiesLower = (details?.amenities ?? []).map((a) => a.toLowerCase());
  const waterText = details?.waterFacility?.toLowerCase() ?? '';

  const waterSupply: WaterSupply =
    listing.waterSupply ??
    (waterText.includes('tanker') || waterText.includes('boring')
      ? 'tanker'
      : waterText.includes('scheduled') || waterText.includes('melamchi')
        ? 'scheduled'
        : '24_7');

  const waterBadgeLabel =
    WATER_SUPPLY_OPTIONS.find((opt) => opt.value === waterSupply)?.badgeLabel ?? '💧 24/7 Water';

  const hasInverter =
    listing.hasInverter !== undefined
      ? Boolean(listing.hasInverter)
      : amenitiesLower.some((a) => a.includes('inverter') || a.includes('solar'));

  const hasBikeParking =
    listing.hasBikeParking !== undefined
      ? Boolean(listing.hasBikeParking)
      : amenitiesLower.some((a) => a.includes('bike parking'));

  const curfewTime = listing.curfewTime ?? null;
  const isNoCurfew = !curfewTime || curfewTime.trim().toLowerCase() === 'no curfew';

  return {
    waterSupply,
    waterBadgeLabel,
    hasInverter,
    hasBikeParking,
    curfewTime,
    isNoCurfew,
  };
}

export function filterSampleListings(filters: ListingFilters): RoomListing[] {
  const campusObj = filters.campus ? CAMPUSES.find((c) => c.id === filters.campus) : undefined;
  const hasNearMe = filters.lat !== undefined && filters.lng !== undefined;

  const mapped = SAMPLE_LISTINGS.map((item) => {
    let next = item;
    if (campusObj) {
      const campusDist = computeHaversineMeters(
        item.latitude,
        item.longitude,
        campusObj.latitude,
        campusObj.longitude,
      );
      const walk = Math.max(1, Math.round((campusDist * 1.35) / 75));
      next = { ...next, estimatedWalkMinutes: walk, distanceMeters: Math.round(campusDist) };
    }
    if (hasNearMe) {
      const userDist = Math.round(
        computeHaversineMeters(item.latitude, item.longitude, filters.lat!, filters.lng!),
      );
      next = { ...next, distanceMeters: userDist };
    }
    return next;
  }).filter((item) => {
    if (filters.category && item.category !== filters.category) return false;
    if (
      filters.listingPurpose &&
      (item.listingPurpose ?? (item.category === 'land' ? 'sale' : 'rent')) !==
        filters.listingPurpose
    ) {
      return false;
    }
    if (filters.municipality && item.municipality !== filters.municipality) return false;
    if (filters.maxRentPaisa !== undefined && item.rentPaisa > filters.maxRentPaisa) return false;
    if (filters.q) {
      const needle = filters.q.toLowerCase();
      if (
        !item.title.toLowerCase().includes(needle) &&
        !item.toleLandmark.toLowerCase().includes(needle)
      ) {
        return false;
      }
    }
    const essentials = resolveRentalEssentials(item);
    if (filters.waterSupply && essentials.waterSupply !== filters.waterSupply) return false;
    if (filters.hasInverter && !essentials.hasInverter) return false;
    if (filters.hasBikeParking && !essentials.hasBikeParking) return false;
    if (filters.noCurfew && !essentials.isNoCurfew) return false;
    if (
      hasNearMe &&
      filters.radiusKm !== undefined &&
      (item.distanceMeters === null ||
        item.distanceMeters === undefined ||
        item.distanceMeters > Math.round(filters.radiusKm * 1000))
    ) {
      return false;
    }
    if (
      filters.campus &&
      filters.maxWalkMinutes &&
      (item.estimatedWalkMinutes === null || item.estimatedWalkMinutes > filters.maxWalkMinutes)
    ) {
      return false;
    }
    return true;
  });

  if (hasNearMe) {
    mapped.sort(
      (a, b) =>
        (a.distanceMeters ?? Number.MAX_SAFE_INTEGER) -
        (b.distanceMeters ?? Number.MAX_SAFE_INTEGER),
    );
  }
  return mapped;
}

export function resolvePhotoUrl(photoUrl: string | null): string | null {
  if (!photoUrl) {
    return null;
  }
  if (
    photoUrl.startsWith('http://') ||
    photoUrl.startsWith('https://') ||
    photoUrl.startsWith('data:image/')
  ) {
    return photoUrl;
  }
  return `${API_BASE_URL}${photoUrl}`;
}

let unauthorizedHandler: (() => void) | null = null;

export function registerUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

function handleAuthResponseStatus(status: number): void {
  if (status === 401) {
    unauthorizedHandler?.();
  }
}

export function formatCategoryLabel(category: ListingCategory): string {
  if (category === 'room_flat') return 'Room / Flat';
  if (category === 'hostel') return 'Hostel';
  if (category === 'house') return 'House';
  return 'Land';
}

export function formatCategoryPurposeBadge(
  category: ListingCategory,
  purpose?: ListingPurpose | null,
): string {
  const resolvedPurpose = purpose ?? (category === 'land' ? 'sale' : 'rent');
  if (category === 'house') {
    return resolvedPurpose === 'sale' ? 'House • Sale' : 'House • Rent';
  }
  if (category === 'land') {
    return resolvedPurpose === 'rent' ? 'Land • Rent' : 'Land • Sale';
  }
  return formatCategoryLabel(category);
}

export interface LatestListingMeta {
  totalCount: number;
  latestCreatedAt: string | null;
  latestId: string | null;
  newCount: number;
}

export async function fetchLatestListingMeta(
  since?: string | null,
  signal?: AbortSignal,
): Promise<LatestListingMeta> {
  const query = since ? `?since=${encodeURIComponent(since)}` : '';
  const response = await fetch(`${API_BASE_URL}/api/v1/listings/latest-meta${query}`, {
    signal,
  });
  if (!response.ok) {
    throw new Error(`Failed to check latest listings (${response.status})`);
  }
  return (await response.json()) as LatestListingMeta;
}

const DEFAULT_MAX_ATTEMPTS = 4;
const DEFAULT_TIMEOUT_MS = 15_000;
const RETRY_DELAY_MS = 1_500;

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Aborted'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Aborted'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Retries transient network/5xx errors up to 4 attempts with a 15s timeout per attempt
 * so Render free-tier cold starts can finish booting cleanly.
 */
export async function fetchWithRetry(
  url: string,
  options: {
    signal?: AbortSignal;
    maxAttempts?: number;
    timeoutMs?: number;
    method?: string;
    headers?: Record<string, string>;
    body?: BodyInit;
  } = {},
): Promise<Response> {
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (options.signal?.aborted) {
      throw new Error('Request aborted');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const forwardAbort = () => controller.abort();
    options.signal?.addEventListener('abort', forwardAbort, { once: true });

    try {
      const response = await fetch(url, {
        method: options.method,
        headers: options.headers,
        body: options.body,
        signal: controller.signal,
      });
      if (response.status >= 500 && attempt < maxAttempts) {
        lastError = new Error(`Server waking up (${response.status})`);
      } else {
        return response;
      }
    } catch (err) {
      lastError = err;
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', forwardAbort);
    }

    if (attempt < maxAttempts) {
      await sleep(RETRY_DELAY_MS, options.signal);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Failed to reach server');
}

export async function fetchApiHealth(
  signal?: AbortSignal,
  options?: { maxAttempts?: number; timeoutMs?: number },
): Promise<boolean> {
  try {
    const response = await fetchWithRetry(`${API_BASE_URL}/health`, {
      signal,
      maxAttempts: options?.maxAttempts,
      timeoutMs: options?.timeoutMs,
    });
    if (!response.ok) {
      return false;
    }
    const data = (await response.json()) as Partial<ApiHealthStatus>;
    return data.status === 'ok' || data.database === 'connected';
  } catch {
    return false;
  }
}

export async function fetchListings(
  filters: ListingFilters = {},
  signal?: AbortSignal,
): Promise<RoomListing[]> {
  const params = new URLSearchParams();
  params.set('limit', String(filters.limit ?? 50));
  if (filters.category) params.set('category', filters.category);
  if (filters.listingPurpose) params.set('listingPurpose', filters.listingPurpose);
  if (filters.municipality) params.set('municipality', filters.municipality);
  if (filters.maxRentPaisa !== undefined) params.set('maxRentPaisa', String(filters.maxRentPaisa));
  if (filters.q?.trim()) params.set('q', filters.q.trim());
  if (filters.campus) params.set('campus', filters.campus);
  if (filters.campus && filters.maxWalkMinutes) {
    params.set('maxWalkMinutes', String(filters.maxWalkMinutes));
  }
  if (filters.lat !== undefined && filters.lng !== undefined) {
    params.set('lat', String(filters.lat));
    params.set('lng', String(filters.lng));
    if (filters.radiusKm !== undefined) {
      params.set('radiusKm', String(filters.radiusKm));
    }
  }
  if (filters.waterSupply) params.set('waterSupply', filters.waterSupply);
  if (filters.hasInverter) params.set('hasInverter', 'true');
  if (filters.hasBikeParking) params.set('hasBikeParking', 'true');
  if (filters.noCurfew) params.set('noCurfew', 'true');

  const query = params.toString();
  const response = await fetchWithRetry(`${API_BASE_URL}/api/v1/listings?${query}`, { signal });
  if (!response.ok) {
    throw new Error(`Failed to load listings (${response.status})`);
  }
  const data = (await response.json()) as { items: RoomListing[] };
  return data.items;
}

export async function fetchListingById(
  id: string,
  campus?: CampusId,
): Promise<RoomListing> {
  const query = campus ? `?campus=${encodeURIComponent(campus)}` : '';
  const response = await fetchWithRetry(
    `${API_BASE_URL}/api/v1/listings/${encodeURIComponent(id)}${query}`,
  );
  if (!response.ok) {
    throw new Error(`Failed to load listing (${response.status})`);
  }
  return (await response.json()) as RoomListing;
}

export async function fetchMyListings(token: string): Promise<RoomListing[]> {
  const response = await fetchWithRetry(`${API_BASE_URL}/api/v1/listings/mine`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  handleAuthResponseStatus(response.status);
  if (!response.ok) {
    throw new Error(`Failed to load your listings (${response.status})`);
  }
  const data = (await response.json()) as { items: RoomListing[] };
  return data.items;
}

export async function createListing(
  token: string,
  payload: CreateListingInput,
): Promise<RoomListing> {
  const response = await fetch(`${API_BASE_URL}/api/v1/listings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  handleAuthResponseStatus(response.status);
  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
    throw new Error(errBody.message ?? errBody.error ?? `Upload failed (${response.status})`);
  }
  return (await response.json()) as RoomListing;
}

export async function requestOwnerCall(
  token: string,
  listingId: string,
): Promise<CallOwnerResult> {
  const response = await fetch(`${API_BASE_URL}/api/v1/listings/${listingId}/call`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  handleAuthResponseStatus(response.status);
  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error ?? `Call request failed (${response.status})`);
  }
  return (await response.json()) as CallOwnerResult;
}

export async function deleteListing(token: string, listingId: string): Promise<void> {
  const response = await fetchWithRetry(
    `${API_BASE_URL}/api/v1/listings/${encodeURIComponent(listingId)}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );
  handleAuthResponseStatus(response.status);
  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
    throw new Error(errBody.message ?? errBody.error ?? `Delete failed (${response.status})`);
  }
}

export async function fetchSavedListings(token: string): Promise<{
  listings: RoomListing[];
  savedIds: string[];
}> {
  const response = await fetchWithRetry(`${API_BASE_URL}/api/v1/listings/saved`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  handleAuthResponseStatus(response.status);
  if (!response.ok) {
    throw new Error(`Failed to load saved listings (${response.status})`);
  }
  return (await response.json()) as { listings: RoomListing[]; savedIds: string[] };
}

export async function saveListingRemote(
  token: string,
  listingId: string,
): Promise<{ saved: boolean; listingId: string }> {
  const response = await fetch(`${API_BASE_URL}/api/v1/listings/${encodeURIComponent(listingId)}/save`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  handleAuthResponseStatus(response.status);
  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
    throw new Error(errBody.message ?? errBody.error ?? `Failed to save listing (${response.status})`);
  }
  return (await response.json()) as { saved: boolean; listingId: string };
}

export async function unsaveListingRemote(
  token: string,
  listingId: string,
): Promise<{ saved: boolean; listingId: string }> {
  const response = await fetch(`${API_BASE_URL}/api/v1/listings/${encodeURIComponent(listingId)}/save`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  handleAuthResponseStatus(response.status);
  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
    throw new Error(errBody.message ?? errBody.error ?? `Failed to remove saved listing (${response.status})`);
  }
  return (await response.json()) as { saved: boolean; listingId: string };
}

export async function syncSavedListings(
  token: string,
  listingIds: string[],
): Promise<{ savedIds: string[] }> {
  const response = await fetch(`${API_BASE_URL}/api/v1/listings/saved/sync`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ listingIds: listingIds.slice(0, 50) }),
  });
  handleAuthResponseStatus(response.status);
  if (!response.ok) {
    throw new Error(`Failed to sync saved listings (${response.status})`);
  }
  return (await response.json()) as { savedIds: string[] };
}

export async function revealListingContact(
  listingId: string,
  explicitToken?: string | null,
): Promise<ListingContactResult> {
  const token = explicitToken ?? (await getStoredItem('gharkhoj_auth_token'));
  if (!token) {
    throw new Error('Please sign in to reveal owner contact.');
  }

  const response = await fetch(
    `${API_BASE_URL}/api/v1/listings/${encodeURIComponent(listingId)}/contact`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );
  handleAuthResponseStatus(response.status);
  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
    throw new Error(
      errBody.message ?? errBody.error ?? `Failed to reveal owner contact (${response.status})`,
    );
  }
  return (await response.json()) as ListingContactResult;
}

export async function updateListing(
  listingId: string,
  payload: UpdateListingInput,
  explicitToken?: string | null,
): Promise<RoomListing> {
  const token = explicitToken ?? (await getStoredItem('gharkhoj_auth_token'));
  if (!token) {
    throw new Error('Please sign in to update this listing.');
  }

  const response = await fetch(
    `${API_BASE_URL}/api/v1/listings/${encodeURIComponent(listingId)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    },
  );
  handleAuthResponseStatus(response.status);
  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
    throw new Error(
      errBody.message ?? errBody.error ?? `Failed to update listing (${response.status})`,
    );
  }
  return (await response.json()) as RoomListing;
}
