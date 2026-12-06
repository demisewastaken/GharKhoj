export type ListingCategory = 'room_flat' | 'hostel';

export const MUNICIPALITIES = ['Kathmandu', 'Lalitpur', 'Pokhara', 'Bhaktapur'] as const;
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

export interface RoomListing {
  id: string;
  ownerId: string;
  category: ListingCategory;
  title: string;
  municipality: Municipality;
  toleLandmark: string;
  description: string;
  rentPaisa: number;
  latitude: number;
  longitude: number;
  captureSource: 'camera';
  photoUrl: string | null;
  maskedPhone: string;
  priceSignal: PriceSignal;
  estimatedWalkMinutes: number | null;
  createdAt: string;
}

export interface ListingFilters {
  category?: ListingCategory;
  municipality?: Municipality;
  maxRentPaisa?: number;
  q?: string;
  campus?: CampusId;
  maxWalkMinutes?: WalkMinutesOption;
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
  title: string;
  municipality: Municipality;
  toleLandmark: string;
  description: string;
  rentPaisa: number;
  latitude: number;
  longitude: number;
  captureSource: 'camera';
  photoBase64: string | null;
}

export interface CallOwnerResult {
  dialUri: string;
  maskedPhone: string;
}

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL?.trim() || 'http://localhost:3001';

export const SAMPLE_LISTINGS: RoomListing[] = [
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
    priceSignal: 'fair_price',
    estimatedWalkMinutes: null,
    createdAt: '2026-12-06T00:00:00.000Z',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    ownerId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    category: 'hostel',
    title: 'Himalayan Boys & Study Hostel',
    municipality: 'Kathmandu',
    toleLandmark: 'Putalisadak Chowk, Ward 28',
    description: 'Meals included, fiber Wi-Fi, study desk & locker.',
    rentPaisa: 1_250_000,
    latitude: 27.7033,
    longitude: 85.3227,
    captureSource: 'camera',
    photoUrl: null,
    maskedPhone: '98********',
    priceSignal: 'great_deal',
    estimatedWalkMinutes: null,
    createdAt: '2026-12-06T00:00:00.000Z',
  },
];

export function getCampusLabel(campusId?: CampusId | null): string | null {
  if (!campusId) return null;
  return CAMPUSES.find((c) => c.id === campusId)?.label ?? null;
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function filterSampleListings(filters: ListingFilters): RoomListing[] {
  const campusObj = filters.campus ? CAMPUSES.find((c) => c.id === filters.campus) : undefined;
  return SAMPLE_LISTINGS.map((item) => {
    if (!campusObj) return item;
    const dist = haversineMeters(
      item.latitude,
      item.longitude,
      campusObj.latitude,
      campusObj.longitude,
    );
    const walk = Math.max(1, Math.round((dist * 1.35) / 75));
    return { ...item, estimatedWalkMinutes: walk };
  }).filter((item) => {
    if (filters.category && item.category !== filters.category) return false;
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
    if (
      filters.campus &&
      filters.maxWalkMinutes &&
      (item.estimatedWalkMinutes === null || item.estimatedWalkMinutes > filters.maxWalkMinutes)
    ) {
      return false;
    }
    return true;
  });
}

export function resolvePhotoUrl(photoUrl: string | null): string | null {
  if (!photoUrl) {
    return null;
  }
  if (photoUrl.startsWith('http://') || photoUrl.startsWith('https://')) {
    return photoUrl;
  }
  return `${API_BASE_URL}${photoUrl}`;
}

export function formatCategoryLabel(category: ListingCategory): string {
  return category === 'room_flat' ? 'Room / Flat' : 'Hostel';
}

export async function fetchApiHealth(): Promise<ApiHealthStatus | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/health`);
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as ApiHealthStatus;
  } catch {
    return null;
  }
}

export async function fetchListings(filters: ListingFilters = {}): Promise<RoomListing[]> {
  const params = new URLSearchParams();
  params.set('limit', String(filters.limit ?? 50));
  if (filters.category) params.set('category', filters.category);
  if (filters.municipality) params.set('municipality', filters.municipality);
  if (filters.maxRentPaisa !== undefined) params.set('maxRentPaisa', String(filters.maxRentPaisa));
  if (filters.q?.trim()) params.set('q', filters.q.trim());
  if (filters.campus) params.set('campus', filters.campus);
  if (filters.campus && filters.maxWalkMinutes) {
    params.set('maxWalkMinutes', String(filters.maxWalkMinutes));
  }

  const query = params.toString();
  const response = await fetch(`${API_BASE_URL}/api/v1/listings?${query}`);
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
  const response = await fetch(`${API_BASE_URL}/api/v1/listings/${encodeURIComponent(id)}${query}`);
  if (!response.ok) {
    throw new Error(`Failed to load listing (${response.status})`);
  }
  return (await response.json()) as RoomListing;
}

export async function fetchMyListings(token: string): Promise<RoomListing[]> {
  const response = await fetch(`${API_BASE_URL}/api/v1/listings/mine`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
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
  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error ?? `Call request failed (${response.status})`);
  }
  return (await response.json()) as CallOwnerResult;
}

export async function deleteListing(token: string, listingId: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/v1/listings/${listingId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error ?? `Delete failed (${response.status})`);
  }
}
