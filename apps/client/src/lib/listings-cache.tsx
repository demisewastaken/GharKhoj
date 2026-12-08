import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { type RoomListing, SAMPLE_LISTINGS } from '@/lib/listings';

interface ListingsCacheContextValue {
  listingsById: Record<string, RoomListing>;
  upsertListings: (items: readonly RoomListing[]) => void;
  getCachedListingById: (id: string) => RoomListing | null;
}

const ListingsCacheContext = createContext<ListingsCacheContextValue | null>(null);

const INITIAL_LISTINGS_MAP: Record<string, RoomListing> = Object.fromEntries(
  SAMPLE_LISTINGS.map((item) => [item.id, item]),
);

/**
 * Root-level in-memory listings store shared across Feed, OSM Map, My Listings, and Detail screens
 * so tapping a listing card renders details instantaneously with zero blank flash.
 */
export function ListingsProvider({ children }: { children: ReactNode }) {
  const [listingsById, setListingsById] =
    useState<Record<string, RoomListing>>(INITIAL_LISTINGS_MAP);

  const upsertListings = useCallback((items: readonly RoomListing[]) => {
    if (items.length === 0) return;
    setListingsById((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const item of items) {
        if (prev[item.id] !== item) {
          next[item.id] = item;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  const getCachedListingById = useCallback(
    (id: string): RoomListing | null => {
      if (!id) return null;
      return listingsById[id] ?? null;
    },
    [listingsById],
  );

  const value = useMemo(
    () => ({
      listingsById,
      upsertListings,
      getCachedListingById,
    }),
    [listingsById, upsertListings, getCachedListingById],
  );

  return <ListingsCacheContext.Provider value={value}>{children}</ListingsCacheContext.Provider>;
}

export function useListingsCache(): ListingsCacheContextValue {
  const ctx = useContext(ListingsCacheContext);
  if (!ctx) {
    throw new Error('useListingsCache must be used inside <ListingsProvider>');
  }
  return ctx;
}
