import type { ImageSourcePropType } from 'react-native';

import { resolvePhotoUrl, type RoomListing } from './listings';

const ROOM_FLAT_PLACEHOLDERS: readonly ImageSourcePropType[] = [
  require('../../assets/images/placeholders/room-1.jpg'),
  require('../../assets/images/placeholders/flat-1.jpg'),
  require('../../assets/images/placeholders/room-2.jpg'),
];

const HOSTEL_PLACEHOLDERS: readonly ImageSourcePropType[] = [
  require('../../assets/images/placeholders/hostel-1.jpg'),
  require('../../assets/images/placeholders/hostel-3.jpg'),
  require('../../assets/images/placeholders/hostel-2.jpg'),
];

function deterministicIndex(id: string, length: number): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return hash % length;
}

function getResolvedRemoteUrls(
  listing: Pick<RoomListing, 'photoUrl' | 'photoUrls'>,
): string[] {
  const seen = new Set<string>();
  const urls: string[] = [];

  for (const raw of listing.photoUrls ?? []) {
    const resolved = resolvePhotoUrl(raw);
    if (resolved && !seen.has(resolved)) {
      seen.add(resolved);
      urls.push(resolved);
    }
  }

  if (listing.photoUrl) {
    const resolvedSingle = resolvePhotoUrl(listing.photoUrl);
    if (resolvedSingle && !seen.has(resolvedSingle)) {
      seen.add(resolvedSingle);
      urls.unshift(resolvedSingle);
    }
  }

  return urls;
}

/**
 * Returns the live camera cover photo URI when uploaded, or a deterministic
 * realistic architectural room/hostel placeholder for seeded listings.
 */
export function getListingImageSource(
  listing: Pick<RoomListing, 'id' | 'category' | 'photoUrl' | 'photoUrls'>,
): {
  source: ImageSourcePropType;
  isPlaceholder: boolean;
  photoCount: number;
} {
  const remoteUrls = getResolvedRemoteUrls(listing);
  if (remoteUrls.length > 0) {
    return {
      source: { uri: remoteUrls[0] },
      isPlaceholder: false,
      photoCount: remoteUrls.length,
    };
  }

  const pool =
    listing.category === 'hostel'
      ? HOSTEL_PLACEHOLDERS
      : listing.category === 'house'
        ? [ROOM_FLAT_PLACEHOLDERS[1], ROOM_FLAT_PLACEHOLDERS[0], ROOM_FLAT_PLACEHOLDERS[2]]
        : listing.category === 'land'
          ? [ROOM_FLAT_PLACEHOLDERS[2], ROOM_FLAT_PLACEHOLDERS[1]]
          : ROOM_FLAT_PLACEHOLDERS;
  // Pin the flagship Pulchowk sunny single room to room-1.jpg
  if (listing.id === '11111111-1111-4111-8111-111111111111') {
    return { source: ROOM_FLAT_PLACEHOLDERS[0], isPlaceholder: true, photoCount: 1 };
  }

  const idx = deterministicIndex(listing.id, pool.length);
  return { source: pool[idx] ?? pool[0], isPlaceholder: true, photoCount: 1 };
}

/**
 * Returns all gallery image sources (1..5) for a listing, falling back to
 * its deterministic placeholder when no uploaded photos exist.
 */
export function getListingGallerySources(
  listing: Pick<RoomListing, 'id' | 'category' | 'photoUrl' | 'photoUrls'>,
): ImageSourcePropType[] {
  const remoteUrls = getResolvedRemoteUrls(listing);
  if (remoteUrls.length > 0) {
    return remoteUrls.map((uri) => ({ uri }));
  }
  return [getListingImageSource(listing).source];
}
