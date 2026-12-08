import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { useAuth } from '@/lib/auth';
import {
  fetchSavedListings,
  saveListingRemote,
  syncSavedListings,
  unsaveListingRemote,
  type RoomListing,
} from '@/lib/listings';
import { useListingsCache } from '@/lib/listings-cache';
import { getStoredItem, setStoredItem } from '@/lib/storage';

const SAVED_IDS_STORAGE_KEY = 'gharkhoj_saved_listing_ids';
const MAX_SAVED_IDS = 50;

interface SavedListingsContextValue {
  savedIds: string[];
  savedListings: RoomListing[];
  loading: boolean;
  syncing: boolean;
  isSaved: (listingId: string) => boolean;
  toggleSave: (listingId: string) => Promise<boolean>;
  refreshSaved: () => Promise<void>;
}

const SavedListingsContext = createContext<SavedListingsContextValue | null>(null);

function normalizeSavedIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.length > 0 && !seen.has(item)) {
      seen.add(item);
      out.push(item);
      if (out.length >= MAX_SAVED_IDS) {
        break;
      }
    }
  }
  return out;
}

export function SavedListingsProvider({ children }: { children: React.ReactNode }) {
  const { token, isHydrating: authHydrating } = useAuth();
  const { upsertListings } = useListingsCache();

  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [savedListings, setSavedListings] = useState<RoomListing[]>([]);
  const [localHydrated, setLocalHydrated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const savedIdsRef = useRef<string[]>([]);
  const savedListingsRef = useRef<RoomListing[]>([]);
  const lastSyncedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    savedIdsRef.current = savedIds;
  }, [savedIds]);

  useEffect(() => {
    savedListingsRef.current = savedListings;
  }, [savedListings]);

  const persistLocalIds = useCallback(async (ids: string[]) => {
    try {
      await setStoredItem(SAVED_IDS_STORAGE_KEY, JSON.stringify(ids.slice(0, MAX_SAVED_IDS)));
    } catch {
      // Ignore storage persistence errors cleanly on constrained platforms.
    }
  }, []);

  // 1. Hydrate local saved IDs on mount (for both guests and signed-in cold boot).
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const stored = await getStoredItem(SAVED_IDS_STORAGE_KEY);
        if (!active) return;
        if (stored) {
          const parsed = JSON.parse(stored) as unknown;
          const normalized = normalizeSavedIds(parsed);
          savedIdsRef.current = normalized;
          setSavedIds(normalized);
        }
      } catch {
        // Ignore corrupt local JSON.
      } finally {
        if (active) {
          setLocalHydrated(true);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const refreshSaved = useCallback(async () => {
    if (!token) {
      setSavedListings([]);
      return;
    }

    setLoading(true);
    try {
      const result = await fetchSavedListings(token);
      const nextIds = normalizeSavedIds(result.savedIds);
      savedIdsRef.current = nextIds;
      setSavedIds(nextIds);
      setSavedListings(result.listings);
      if (result.listings.length > 0) {
        upsertListings(result.listings);
      }
      await persistLocalIds(nextIds);
    } catch {
      // Keep cached state if temporarily offline.
    } finally {
      setLoading(false);
    }
  }, [persistLocalIds, token, upsertListings]);

  // 2. When signed in and local IDs are hydrated, sync any guest shortlist to PostgreSQL then hydrate full saved objects.
  useEffect(() => {
    if (authHydrating || !localHydrated) {
      return;
    }

    if (!token) {
      lastSyncedTokenRef.current = null;
      setSavedListings([]);
      return;
    }

    if (lastSyncedTokenRef.current === token) {
      return;
    }

    let active = true;
    lastSyncedTokenRef.current = token;

    (async () => {
      setSyncing(true);
      try {
        const localIds = savedIdsRef.current;
        if (localIds.length > 0) {
          const synced = await syncSavedListings(token, localIds);
          if (!active) return;
          const merged = normalizeSavedIds(synced.savedIds);
          savedIdsRef.current = merged;
          setSavedIds(merged);
          await persistLocalIds(merged);
        }

        const remote = await fetchSavedListings(token);
        if (!active) return;
        const remoteIds = normalizeSavedIds(remote.savedIds);
        savedIdsRef.current = remoteIds;
        setSavedIds(remoteIds);
        setSavedListings(remote.listings);
        if (remote.listings.length > 0) {
          upsertListings(remote.listings);
        }
        await persistLocalIds(remoteIds);
      } catch {
        // Allow retry on next mount/refresh if sync fails.
        if (active) {
          lastSyncedTokenRef.current = null;
        }
      } finally {
        if (active) {
          setSyncing(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [authHydrating, localHydrated, persistLocalIds, token, upsertListings]);

  const savedIdSet = useMemo(() => new Set(savedIds), [savedIds]);

  const isSaved = useCallback(
    (listingId: string) => savedIdSet.has(listingId),
    [savedIdSet],
  );

  const toggleSave = useCallback(
    async (listingId: string): Promise<boolean> => {
      const prevIds = savedIdsRef.current;
      const prevListings = savedListingsRef.current;
      const currentlySaved = prevIds.includes(listingId);
      const nextSaved = !currentlySaved;

      const nextIds = nextSaved
        ? [listingId, ...prevIds.filter((id) => id !== listingId)].slice(0, MAX_SAVED_IDS)
        : prevIds.filter((id) => id !== listingId);

      // Optimistic local update
      savedIdsRef.current = nextIds;
      setSavedIds(nextIds);
      if (!nextSaved) {
        setSavedListings((curr) => curr.filter((item) => item.id !== listingId));
      }
      await persistLocalIds(nextIds);

      if (!token) {
        return nextSaved;
      }

      try {
        if (nextSaved) {
          await saveListingRemote(token, listingId);
          // Refresh full serialized saved listings asynchronously so My Listings stays in sync
          fetchSavedListings(token)
            .then((remote) => {
              setSavedListings(remote.listings);
              if (remote.listings.length > 0) {
                upsertListings(remote.listings);
              }
            })
            .catch(() => {});
        } else {
          await unsaveListingRemote(token, listingId);
        }
        return nextSaved;
      } catch {
        // Roll back on API failure
        savedIdsRef.current = prevIds;
        setSavedIds(prevIds);
        setSavedListings(prevListings);
        await persistLocalIds(prevIds);
        return currentlySaved;
      }
    },
    [persistLocalIds, token, upsertListings],
  );

  const value = useMemo<SavedListingsContextValue>(
    () => ({
      savedIds,
      savedListings,
      loading,
      syncing,
      isSaved,
      toggleSave,
      refreshSaved,
    }),
    [savedIds, savedListings, loading, syncing, isSaved, toggleSave, refreshSaved],
  );

  return <SavedListingsContext.Provider value={value}>{children}</SavedListingsContext.Provider>;
}

export function useSavedListings(): SavedListingsContextValue {
  const ctx = useContext(SavedListingsContext);
  if (!ctx) {
    throw new Error('useSavedListings must be used inside SavedListingsProvider');
  }
  return ctx;
}
