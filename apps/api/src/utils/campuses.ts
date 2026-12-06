export const CAMPUSES = {
  pulchowk: {
    id: 'pulchowk',
    label: 'Pulchowk Campus',
    latitude: 27.6818,
    longitude: 85.3188,
  },
  ku: {
    id: 'ku',
    label: 'KU Dhulikhel',
    latitude: 27.6195,
    longitude: 85.5386,
  },
  tu: {
    id: 'tu',
    label: 'TU Kirtipur',
    latitude: 27.6797,
    longitude: 85.2875,
  },
  islington: {
    id: 'islington',
    label: 'Islington Kamalpokhari',
    latitude: 27.7077,
    longitude: 85.3257,
  },
} as const;

export type CampusId = keyof typeof CAMPUSES;

const WALK_SPEED_METERS_PER_MIN = 4500 / 60; // 4.5 km/h = 75 m/min
const ROAD_DETOUR_FACTOR = 1.35;

export function maxStraightLineMetersForWalk(maxWalkMinutes: number): number {
  return (maxWalkMinutes * WALK_SPEED_METERS_PER_MIN) / ROAD_DETOUR_FACTOR;
}

export function estimateWalkMinutesFromMeters(straightLineMeters: number): number {
  return Math.max(1, Math.round((straightLineMeters * ROAD_DETOUR_FACTOR) / WALK_SPEED_METERS_PER_MIN));
}

export function haversineDistanceMeters(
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

export type PriceSignal = 'fair_price' | 'great_deal' | 'unusually_low';

export function computePriceSignal(rentPaisa: number, medianRentPaisa: number | null): PriceSignal {
  if (!medianRentPaisa || medianRentPaisa <= 0) {
    return 'fair_price';
  }
  if (rentPaisa < medianRentPaisa * 0.6) {
    return 'unusually_low';
  }
  if (rentPaisa <= medianRentPaisa * 0.9) {
    return 'great_deal';
  }
  return 'fair_price';
}
