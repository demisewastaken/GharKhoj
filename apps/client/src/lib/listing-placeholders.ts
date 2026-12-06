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

/**
 * Returns the live camera photo URI when uploaded, or a deterministic
 * realistic architectural room/hostel placeholder for seeded listings.
 */
export function getListingImageSource(listing: Pick<RoomListing, 'id' | 'category' | 'photoUrl'>): {
  source: ImageSourcePropType;
  isPlaceholder: boolean;
} {
  const remoteUri = resolvePhotoUrl(listing.photoUrl);
  if (remoteUri) {
    return { source: { uri: remoteUri }, isPlaceholder: false };
  }

  const pool = listing.category === 'hostel' ? HOSTEL_PLACEHOLDERS : ROOM_FLAT_PLACEHOLDERS;
  // Pin the flagship Pulchowk sunny single room to room-1.jpg
  if (listing.id === '11111111-1111-4111-8111-111111111111') {
    return { source: ROOM_FLAT_PLACEHOLDERS[0], isPlaceholder: true };
  }

  const idx = deterministicIndex(listing.id, pool.length);
  return { source: pool[idx] ?? pool[0], isPlaceholder: true };
}
