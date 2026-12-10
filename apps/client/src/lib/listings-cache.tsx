import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { useApiHealth } from '@/lib/api-health';
import {
  fetchListings,
  type ListingFilters,
  type RoomListing,
  SAMPLE_LISTINGS,
} from '@/lib/listings';

interface ListingsCacheContextValue {
  listingsById: Record<string, RoomListing>;
  refreshGeneration: number;
  upsertListings: (items: readonly RoomListing[]) => void;
  refreshListings: (filters?: ListingFilters) => Promise<RoomListing[]>;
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
  const { status } = useApiHealth();
  const [listingsById, setListingsById] =
    useState<Record<string, RoomListing>>(INITIAL_LISTINGS_MAP);
  const [refreshGeneration, setRefreshGeneration] = useState(0);
  const prevApiStatusRef = useRef(status);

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

  const refreshListings = useCallback(
    async (filters: ListingFilters = { limit: 50 }): Promise<RoomListing[]> => {
      try {
        const remote = await fetchListings(filters);
        upsertListings(remote);
        setRefreshGeneration((prev) => prev + 1);
        return remote;
      } catch {
        return [];
      }
    },
    [upsertListings],
  );

  // Automatically hydrate live PostgreSQL listings when cold-start wake-up finishes.
  useEffect(() => {
    const prev = prevApiStatusRef.current;
    prevApiStatusRef.current = status;
    if (prev !== 'online' && status === 'online') {
      void refreshListings();
    }
  }, [status, refreshListings]);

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
      refreshGeneration,
      upsertListings,
      refreshListings,
      getCachedListingById,
    }),
    [listingsById, refreshGeneration, upsertListings, refreshListings, getCachedListingById],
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
