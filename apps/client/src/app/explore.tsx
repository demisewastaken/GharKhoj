import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NearMeFilterBar } from '@/components/near-me-filter-bar';
import { NewListingsBanner } from '@/components/new-listings-banner';
import { OsmMap } from '@/components/osm-map';
import type { MapFocusCoords } from '@/components/osm-map.types';
import { TempleSkylineBackdrop } from '@/components/temple-skyline-backdrop';
import { useApiHealth } from '@/lib/api-health';
import { useListingsCache } from '@/lib/listings-cache';
import { useUserLocation } from '@/lib/user-location';
import {
  CAMPUSES,
  type CampusId,
  fetchListingById,
  fetchListings,
  filterSampleListings,
  formatCategoryPurposeBadge,
  getSecondaryAddress,
  type ListingCategory,
  type ListingFilters,
  type RoomListing,
  SAMPLE_LISTINGS,
  type WalkMinutesOption,
} from '@/lib/listings';
import { formatListingPrice } from '@/lib/money';

export default function ExploreMapScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  const params = useLocalSearchParams<{ listingId?: string; lat?: string; lng?: string }>();
  const paramListingId = params.listingId;
  const paramLat = params.lat ? Number(params.lat) : undefined;
  const paramLng = params.lng ? Number(params.lng) : undefined;

  const { apiStatus, status: apiHealthStatus, markOnline, markOfflineIfNotOnline } = useApiHealth();
  const {
    upsertListings,
    refreshGeneration,
    pendingNewCount,
    recordFeedSync,
    dismissNewListingsBanner,
  } = useListingsCache();
  const [bannerLoading, setBannerLoading] = useState(false);
  const { coords: userCoords, radiusKm } = useUserLocation();
  const [category, setCategory] = useState<'all' | ListingCategory>('all');
  const [campus, setCampus] = useState<CampusId | undefined>(undefined);
  const [maxWalkMinutes, setMaxWalkMinutes] = useState<WalkMinutesOption | undefined>(undefined);
  const [listings, setListings] = useState<RoomListing[]>(SAMPLE_LISTINGS);
  const [usingFallback, setUsingFallback] = useState(false);
  const [wakeupReloadTick, setWakeupReloadTick] = useState(0);
  const prevHealthStatusRef = useRef(apiHealthStatus);

  useEffect(() => {
    const prev = prevHealthStatusRef.current;
    prevHealthStatusRef.current = apiHealthStatus;
    if (apiHealthStatus === 'online' && (prev === 'waking' || prev === 'offline' || usingFallback)) {
      setWakeupReloadTick((n) => n + 1);
    }
  }, [apiHealthStatus, usingFallback]);

  useEffect(() => {
    if (refreshGeneration > 0 && usingFallback) {
      setWakeupReloadTick((n) => n + 1);
    }
  }, [refreshGeneration, usingFallback]);
  const [pinnedTargetListing, setPinnedTargetListing] = useState<RoomListing | null>(null);
  const [selectedListing, setSelectedListing] = useState<RoomListing | null>(null);

  const filters = useMemo<ListingFilters>(
    () => ({
      limit: 50,
      ...(category !== 'all' ? { category } : {}),
      ...(campus ? { campus } : {}),
      ...(campus && maxWalkMinutes ? { maxWalkMinutes } : {}),
      ...(userCoords
        ? {
            lat: userCoords.lat,
            lng: userCoords.lng,
            ...(radiusKm !== null ? { radiusKm } : {}),
          }
        : {}),
    }),
    [category, campus, maxWalkMinutes, userCoords, radiusKm],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchListings(filters, controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) {
          setListings(items);
          setUsingFallback(false);
          upsertListings(items);
          recordFeedSync(items);
          markOnline();
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setListings(filterSampleListings(filters));
          setUsingFallback(true);
          markOfflineIfNotOnline();
        }
      });
    return () => {
      controller.abort();
    };
  }, [filters, wakeupReloadTick, markOnline, markOfflineIfNotOnline, recordFeedSync, upsertListings]);

  async function handleShowNewOnMap() {
    setBannerLoading(true);
    try {
      const items = await fetchListings(filters);
      setListings(items);
      setUsingFallback(false);
      upsertListings(items);
      recordFeedSync(items);
      markOnline();
    } catch {
      // Keep current map markers
    } finally {
      setBannerLoading(false);
    }
  }

  // Ensure a target listing passed via /explore?listingId=... is always present & selected
  useEffect(() => {
    if (!paramListingId) {
      setPinnedTargetListing(null);
      return;
    }

    const fromCurrent =
      listings.find((item) => item.id === paramListingId) ??
      SAMPLE_LISTINGS.find((item) => item.id === paramListingId) ??
      null;

    if (fromCurrent) {
      setPinnedTargetListing(fromCurrent);
      setSelectedListing(fromCurrent);
      return;
    }

    let active = true;
    void fetchListingById(paramListingId, campus)
      .then((fetched) => {
        if (active) {
          setPinnedTargetListing(fetched);
          setSelectedListing(fetched);
        }
      })
      .catch(() => {
        // Ignore if unreachable
      });

    return () => {
      active = false;
    };
  }, [paramListingId, listings, campus]);

  const mapListings = useMemo(() => {
    if (!pinnedTargetListing) {
      return listings;
    }
    if (listings.some((item) => item.id === pinnedTargetListing.id)) {
      return listings;
    }
    return [pinnedTargetListing, ...listings];
  }, [listings, pinnedTargetListing]);

  const focusCoords = useMemo<MapFocusCoords | undefined>(() => {
    if (
      paramLat !== undefined &&
      paramLng !== undefined &&
      Number.isFinite(paramLat) &&
      Number.isFinite(paramLng)
    ) {
      return { latitude: paramLat, longitude: paramLng, zoom: 16.5 };
    }
    if (pinnedTargetListing) {
      return {
        latitude: pinnedTargetListing.latitude,
        longitude: pinnedTargetListing.longitude,
        zoom: 16.5,
      };
    }
    if (userCoords) {
      return {
        latitude: userCoords.lat,
        longitude: userCoords.lng,
        zoom: 13.5,
      };
    }
    return undefined;
  }, [paramLat, paramLng, pinnedTargetListing, userCoords]);

  const chipStyle = (active: boolean) => ({
    minHeight: 44,
    justifyContent: 'center' as const,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: active ? '#A71930' : '#EADDDD',
    backgroundColor: active ? '#A71930' : '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 8,
  });

  const filterChips = (
    <>
      {(
        [
          { id: 'all', label: 'All' },
          { id: 'room_flat', label: 'Room / Flat' },
          { id: 'hostel', label: 'Hostel' },
          { id: 'house', label: 'House' },
          { id: 'land', label: 'Land' },
        ] as const
      ).map((opt) => {
        const active = category === opt.id;
        return (
          <Pressable key={opt.id} onPress={() => setCategory(opt.id)} style={chipStyle(active)}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: active ? '#FFFFFF' : '#242424' }}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}

      <Pressable
        onPress={() => {
          setCampus(undefined);
          setMaxWalkMinutes(undefined);
        }}
        style={chipStyle(campus === undefined)}>
        <Text
          style={{
            fontSize: 12,
            fontWeight: '600',
            color: campus === undefined ? '#FFFFFF' : '#242424',
          }}>
          Any College
        </Text>
      </Pressable>

      {CAMPUSES.map((c) => {
        const active = campus === c.id;
        return (
          <Pressable
            key={c.id}
            onPress={() => setCampus(active ? undefined : c.id)}
            style={chipStyle(active)}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: active ? '#FFFFFF' : '#242424' }}>
              Near {c.label}
            </Text>
          </Pressable>
        );
      })}

      {campus &&
        ([10, 20, 30] as const).map((mins) => {
          const active = maxWalkMinutes === mins;
          return (
            <Pressable
              key={mins}
              onPress={() => setMaxWalkMinutes(active ? undefined : mins)}
              style={chipStyle(active)}>
              <Text
                style={{ fontSize: 12, fontWeight: '600', color: active ? '#FFFFFF' : '#242424' }}>
                {mins}m
              </Text>
            </Pressable>
          );
        })}
    </>
  );

  return (
    <View
      style={{
        position: 'relative',
        flex: 1,
        backgroundColor: '#FFF5F5',
        paddingTop: Platform.OS === 'web' ? insets.top : 0,
      }}>
      <TempleSkylineBackdrop />
      <ScrollView
        style={{ flex: 1, zIndex: 1 }}
        nestedScrollEnabled
        contentContainerStyle={{
          flexGrow: 1,
          alignItems: 'center',
          paddingHorizontal: 14,
          paddingTop: Platform.OS === 'web' ? (isMobile ? 80 : 96) : 12,
          paddingBottom: 110,
        }}>
        <View style={{ width: '100%', maxWidth: 896, flexGrow: 1, gap: 12 }}>
          <NewListingsBanner
            count={pendingNewCount}
            loading={bannerLoading}
            onShow={() => void handleShowNewOnMap()}
            onDismiss={dismissNewListingsBanner}
          />
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: '#EADDDD',
              backgroundColor: '#FFFFFF',
              padding: 14,
            }}>
            <View style={{ minWidth: 0, flex: 1, flexShrink: 1 }}>
              <Text style={{ fontSize: isMobile ? 16 : 20, fontWeight: '700', color: '#242424' }}>
                OpenStreetMap Explorer
              </Text>
              <Text
                style={{ marginTop: 2, fontSize: isMobile ? 12 : 14, color: '#5C5454' }}
                numberOfLines={2}>
                {apiStatus === 'connecting'
                  ? 'Connecting to live server...'
                  : 'Tap any verified burgundy pin or use + / − to zoom.'}
              </Text>
            </View>
            {!isMobile && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: '#EADDDD',
                  backgroundColor: '#FAF6F6',
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                }}>
                <View
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor:
                      apiStatus === 'online'
                        ? '#A71930'
                        : apiStatus === 'connecting'
                          ? '#D64550'
                          : '#9A5210',
                  }}
                />
                <Text style={{ fontSize: 12, fontWeight: '600', color: '#242424' }}>
                  {apiStatus === 'online'
                    ? 'API: online'
                    : apiStatus === 'connecting'
                      ? 'Connecting...'
                      : 'API: offline'}
                </Text>
              </View>
            )}
          </View>

          {isMobile ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: 8, paddingRight: 16 }}>
              {filterChips}
            </ScrollView>
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              {filterChips}
            </View>
          )}

          <View
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: '#EADDDD',
              backgroundColor: '#FFFFFF',
              padding: 12,
            }}>
            <NearMeFilterBar />
          </View>

          <OsmMap
            listings={mapListings}
            selectedCampus={campus}
            focusedListingId={selectedListing?.id ?? paramListingId}
            focusCoords={focusCoords}
            onFocusListing={(item) => setSelectedListing(item)}
            onSelectListing={(item) =>
              router.push({
                pathname: '/listing/[id]',
                params: { id: item.id, ...(campus ? { campus } : {}) },
              })
            }
          />

          {selectedListing && (
            <View
              style={{
                gap: 8,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: '#F3D0D5',
                backgroundColor: '#FFFFFF',
                padding: 14,
              }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 8,
                }}>
                <View style={{ minWidth: 0, flex: 1, flexShrink: 1 }}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                    <View
                      style={{
                        borderRadius: 999,
                        backgroundColor: '#FCEBED',
                        paddingHorizontal: 10,
                        paddingVertical: 2,
                      }}>
                      <Text style={{ fontSize: 11, fontWeight: '600', color: '#A71930' }}>
                        {formatCategoryPurposeBadge(
                          selectedListing.category,
                          selectedListing.listingPurpose,
                        )}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#16A34A' }}>
                      ✓ Exact Location: Captured by GPS
                    </Text>
                  </View>
                  <Text
                    style={{ marginTop: 4, fontSize: 15, fontWeight: '700', color: '#242424' }}
                    numberOfLines={2}>
                    {selectedListing.title}
                  </Text>
                  <Text style={{ fontSize: 12, color: '#5C5454' }} numberOfLines={2}>
                    Secondary Address: {getSecondaryAddress(selectedListing)}
                  </Text>
                </View>

                <Text
                  style={{
                    fontSize: 16,
                    fontWeight: '800',
                    color: '#A71930',
                    flexShrink: 0,
                  }}>
                  {formatListingPrice(selectedListing.rentPaisa, selectedListing.listingPurpose)}
                </Text>
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: 8,
                }}>
                <Pressable
                  onPress={() => setSelectedListing(null)}
                  style={{
                    minHeight: 44,
                    justifyContent: 'center',
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#EADDDD',
                    backgroundColor: '#FAF6F6',
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                  }}>
                  <Text style={{ fontSize: 12, fontWeight: '600', color: '#242424' }}>Close</Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/listing/[id]',
                      params: { id: selectedListing.id, ...(campus ? { campus } : {}) },
                    })
                  }
                  style={{
                    minHeight: 44,
                    justifyContent: 'center',
                    borderRadius: 12,
                    backgroundColor: '#A71930',
                    paddingHorizontal: 16,
                    paddingVertical: 8,
                  }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>
                    View Details
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
