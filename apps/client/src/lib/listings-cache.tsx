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
import { AppState, type AppStateStatus, Platform } from 'react-native';

import { useApiHealth } from '@/lib/api-health';
import {
  fetchLatestListingMeta,
  fetchListings,
  type ListingFilters,
  type RoomListing,
  SAMPLE_LISTINGS,
} from '@/lib/listings';

const FOREGROUND_POLL_MS = 25_000;

interface ListingsCacheContextValue {
  listingsById: Record<string, RoomListing>;
  refreshGeneration: number;
  latestSeenCreatedAt: string | null;
  pendingNewCount: number;
  upsertListings: (items: readonly RoomListing[]) => void;
  recordFeedSync: (items: readonly RoomListing[]) => void;
  announceUploadedListing: (listing: RoomListing) => void;
  dismissNewListingsBanner: () => void;
  refreshListings: (filters?: ListingFilters) => Promise<RoomListing[]>;
  getCachedListingById: (id: string) => RoomListing | null;
}

const ListingsCacheContext = createContext<ListingsCacheContextValue | null>(null);

const INITIAL_LISTINGS_MAP: Record<string, RoomListing> = Object.fromEntries(
  SAMPLE_LISTINGS.map((item) => [item.id, item]),
);

function getNewestCreatedAt(items: readonly RoomListing[]): string | null {
  let maxMs = -1;
  let maxIso: string | null = null;
  for (const item of items) {
    const ms = new Date(item.createdAt).getTime();
    if (Number.isFinite(ms) && ms > maxMs) {
      maxMs = ms;
      maxIso = new Date(ms).toISOString();
    }
  }
  return maxIso;
}

function isRuntimeInForeground(): boolean {
  if (Platform.OS === 'web') {
    return typeof document === 'undefined' || document.visibilityState === 'visible';
  }
  return AppState.currentState === 'active';
}

/**
 * Root-level in-memory listings store shared across Feed, OSM Map, My Listings, and Detail screens.
 * Tracks newly added remote/uploaded listings with 25s foreground polling.
 */
export function ListingsProvider({ children }: { children: ReactNode }) {
  const { status: apiHealthStatus } = useApiHealth();
  const [listingsById, setListingsById] =
    useState<Record<string, RoomListing>>(INITIAL_LISTINGS_MAP);
  const [refreshGeneration, setRefreshGeneration] = useState(0);
  const [latestSeenCreatedAt, setLatestSeenCreatedAt] = useState<string | null>(null);
  const [pendingNewCount, setPendingNewCount] = useState(0);

  const prevApiStatusRef = useRef(apiHealthStatus);
  const latestSeenRef = useRef<string | null>(null);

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

  const recordFeedSync = useCallback((items: readonly RoomListing[]) => {
    const newest = getNewestCreatedAt(items);
    if (newest) {
      const currentMs = latestSeenRef.current ? new Date(latestSeenRef.current).getTime() : -1;
      const newestMs = new Date(newest).getTime();
      if (newestMs >= currentMs) {
        latestSeenRef.current = newest;
        setLatestSeenCreatedAt(newest);
      }
    }
    setPendingNewCount(0);
  }, []);

  const announceUploadedListing = useCallback(
    (listing: RoomListing) => {
      upsertListings([listing]);
      setRefreshGeneration((prev) => prev + 1);
      setPendingNewCount((prev) => Math.max(prev, 1));
    },
    [upsertListings],
  );

  const dismissNewListingsBanner = useCallback(() => {
    setPendingNewCount(0);
    // Advance baseline so dismissed posts do not re-trigger the banner on next poll.
    const nowIso = new Date().toISOString();
    latestSeenRef.current = nowIso;
    setLatestSeenCreatedAt(nowIso);
  }, []);

  const refreshListings = useCallback(
    async (filters: ListingFilters = { limit: 50 }): Promise<RoomListing[]> => {
      try {
        const remote = await fetchListings(filters);
        upsertListings(remote);
        recordFeedSync(remote);
        setRefreshGeneration((prev) => prev + 1);
        return remote;
      } catch {
        return [];
      }
    },
    [recordFeedSync, upsertListings],
  );

  // Automatically hydrate live PostgreSQL listings when cold-start wake-up finishes.
  useEffect(() => {
    const prev = prevApiStatusRef.current;
    prevApiStatusRef.current = apiHealthStatus;
    if (prev !== 'online' && apiHealthStatus === 'online') {
      void refreshListings();
    }
  }, [apiHealthStatus, refreshListings]);

  // Poll /api/v1/listings/latest-meta every 25s only while online and in foreground.
  useEffect(() => {
    if (apiHealthStatus !== 'online') {
      return;
    }

    let cancelled = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let activeController: AbortController | null = null;

    const checkLatestMeta = async () => {
      if (cancelled || !isRuntimeInForeground()) {
        return;
      }
      const baseline = latestSeenRef.current;
      if (!baseline) {
        return;
      }

      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      try {
        const meta = await fetchLatestListingMeta(baseline, controller.signal);
        if (cancelled || controller.signal.aborted) {
          return;
        }
        if (meta.newCount > 0) {
          setPendingNewCount(meta.newCount);
        }
      } catch {
        // Ignore transient polling failures
      }
    };

    const startInterval = () => {
      if (pollTimer) return;
      pollTimer = setInterval(() => {
        void checkLatestMeta();
      }, FOREGROUND_POLL_MS);
    };

    const stopInterval = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    if (isRuntimeInForeground()) {
      startInterval();
    }

    let appStateSub: { remove: () => void } | null = null;
    let onVisibilityChange: (() => void) | null = null;

    if (Platform.OS === 'web') {
      if (typeof document !== 'undefined') {
        onVisibilityChange = () => {
          if (document.visibilityState === 'visible') {
            startInterval();
            void checkLatestMeta();
          } else {
            stopInterval();
          }
        };
        document.addEventListener('visibilitychange', onVisibilityChange);
      }
    } else {
      let prevState: string = AppState.currentState ?? 'active';
      appStateSub = AppState.addEventListener('change', (nextState) => {
        if (prevState !== 'active' && nextState === 'active') {
          startInterval();
          void checkLatestMeta();
        } else if (nextState !== 'active') {
          stopInterval();
        }
        prevState = nextState;
      });
    }

    return () => {
      cancelled = true;
      stopInterval();
      activeController?.abort();
      appStateSub?.remove();
      if (Platform.OS === 'web' && typeof document !== 'undefined' && onVisibilityChange) {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };
  }, [apiHealthStatus]);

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
      latestSeenCreatedAt,
      pendingNewCount,
      upsertListings,
      recordFeedSync,
      announceUploadedListing,
      dismissNewListingsBanner,
      refreshListings,
      getCachedListingById,
    }),
    [
      listingsById,
      refreshGeneration,
      latestSeenCreatedAt,
      pendingNewCount,
      upsertListings,
      recordFeedSync,
      announceUploadedListing,
      dismissNewListingsBanner,
      refreshListings,
      getCachedListingById,
    ],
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
