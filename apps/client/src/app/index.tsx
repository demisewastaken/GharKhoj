import { useRouter } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeartIcon } from '@/components/heart-icon';
import { InstallAppBanner } from '@/components/install-app-banner';
import { ListingCard } from '@/components/listing-card';
import { NearMeFilterBar } from '@/components/near-me-filter-bar';
import { NewListingsBanner } from '@/components/new-listings-banner';
import { useApiHealth } from '@/lib/api-health';
import { useListingsCache } from '@/lib/listings-cache';
import { useSavedListings } from '@/lib/saved-listings';
import { useUserLocation } from '@/lib/user-location';
import {
  CAMPUSES,
  type CampusId,
  fetchListings,
  filterSampleListings,
  type ListingCategory,
  type ListingFilters,
  MUNICIPALITIES,
  type Municipality,
  type RoomListing,
  SAMPLE_LISTINGS,
  type WalkMinutesOption,
} from '@/lib/listings';
import { parseNprToPaisa } from '@/lib/money';

type CategoryFilter = 'all' | ListingCategory;

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const isCompact = width < 640;

  const { apiStatus, status: apiHealthStatus, markOnline, markOfflineIfNotOnline } = useApiHealth();
  const {
    upsertListings,
    refreshGeneration,
    pendingNewCount,
    recordFeedSync,
    dismissNewListingsBanner,
  } = useListingsCache();
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const { savedIds, isSaved } = useSavedListings();
  const { coords: userCoords, radiusKm } = useUserLocation();
  const [savedOnly, setSavedOnly] = useState(false);
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [municipality, setMunicipality] = useState<Municipality | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [maxBudgetNpr, setMaxBudgetNpr] = useState('');
  const [campus, setCampus] = useState<CampusId | undefined>(undefined);
  const [maxWalkMinutes, setMaxWalkMinutes] = useState<WalkMinutesOption | undefined>(undefined);
  const [water24_7Only, setWater24_7Only] = useState(false);
  const [inverterOnly, setInverterOnly] = useState(false);
  const [bikeParkingOnly, setBikeParkingOnly] = useState(false);
  const [noCurfewOnly, setNoCurfewOnly] = useState(false);
  const [listings, setListings] = useState<RoomListing[]>(SAMPLE_LISTINGS);
  const [isConnectingListings, setIsConnectingListings] = useState(true);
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

  const activeFilters = useMemo<ListingFilters>(() => {
    const parsedMax = maxBudgetNpr.trim() ? parseNprToPaisa(maxBudgetNpr) : null;
    return {
      limit: 50,
      ...(category !== 'all' ? { category } : {}),
      ...(municipality ? { municipality } : {}),
      ...(parsedMax && parsedMax > 0 ? { maxRentPaisa: parsedMax } : {}),
      ...(searchQuery.trim() ? { q: searchQuery.trim() } : {}),
      ...(campus ? { campus } : {}),
      ...(campus && maxWalkMinutes ? { maxWalkMinutes } : {}),
      ...(water24_7Only ? { waterSupply: '24_7' as const } : {}),
      ...(inverterOnly ? { hasInverter: true } : {}),
      ...(bikeParkingOnly ? { hasBikeParking: true } : {}),
      ...(noCurfewOnly ? { noCurfew: true } : {}),
      ...(userCoords
        ? {
            lat: userCoords.lat,
            lng: userCoords.lng,
            ...(radiusKm !== null ? { radiusKm } : {}),
          }
        : {}),
    };
  }, [
    category,
    municipality,
    maxBudgetNpr,
    searchQuery,
    campus,
    maxWalkMinutes,
    water24_7Only,
    inverterOnly,
    bikeParkingOnly,
    noCurfewOnly,
    userCoords,
    radiusKm,
  ]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setIsConnectingListings(true);
      try {
        const remote = await fetchListings(activeFilters, controller.signal);
        if (controller.signal.aborted) return;
        setListings(remote);
        upsertListings(remote);
        recordFeedSync(remote);
        setUsingFallback(false);
        markOnline();
      } catch {
        if (controller.signal.aborted) return;
        const fallback = filterSampleListings(activeFilters);
        setListings(fallback);
        setUsingFallback(true);
        markOfflineIfNotOnline();
      } finally {
        if (!controller.signal.aborted) {
          setIsConnectingListings(false);
        }
      }
    }
    void load();
    return () => {
      controller.abort();
    };
  }, [activeFilters, wakeupReloadTick, markOnline, markOfflineIfNotOnline, recordFeedSync, upsertListings]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const remote = await fetchListings(activeFilters);
      setListings(remote);
      upsertListings(remote);
      recordFeedSync(remote);
      setUsingFallback(false);
      markOnline();
    } catch {
      const fallback = filterSampleListings(activeFilters);
      setListings(fallback);
      setUsingFallback(true);
      markOfflineIfNotOnline();
    } finally {
      setRefreshing(false);
    }
  }, [activeFilters, markOfflineIfNotOnline, markOnline, recordFeedSync, upsertListings]);

  const handleShowNewListings = useCallback(async () => {
    await handleRefresh();
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [handleRefresh]);

  const displayedListings = useMemo(
    () => (savedOnly ? listings.filter((item) => isSaved(item.id)) : listings),
    [isSaved, listings, savedOnly],
  );

  const heroGradientStyle =
    Platform.OS === 'web'
      ? ({
          backgroundImage: 'linear-gradient(120deg, #FFFFFF 0%, #FFF5F5 55%, #FCEBED 100%)',
        } as object)
      : { backgroundColor: '#FFF5F5' };

  const chipStyle = (selected: boolean) => ({
    minHeight: 44,
    justifyContent: 'center' as const,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: selected ? '#A71930' : '#EADDDD',
    backgroundColor: selected ? '#A71930' : '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
  });

  const municipalityChips = (
    <>
      <Pressable
        onPress={() => setMunicipality(undefined)}
        style={chipStyle(municipality === undefined)}>
        <Text
          style={{
            fontSize: 12,
            fontWeight: '600',
            color: municipality === undefined ? '#FFFFFF' : '#242424',
          }}>
          All Cities
        </Text>
      </Pressable>
      {MUNICIPALITIES.map((city) => {
        const selected = municipality === city;
        return (
          <Pressable
            key={city}
            onPress={() => setMunicipality(selected ? undefined : city)}
            style={chipStyle(selected)}>
            <Text
              style={{
                fontSize: 12,
                fontWeight: '600',
                color: selected ? '#FFFFFF' : '#242424',
              }}>
              {city}
            </Text>
          </Pressable>
        );
      })}
    </>
  );

  const collegeChips = (
    <>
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
        const selected = campus === c.id;
        return (
          <Pressable
            key={c.id}
            onPress={() => setCampus(selected ? undefined : c.id)}
            style={chipStyle(selected)}>
            <Text
              style={{
                fontSize: 12,
                fontWeight: '600',
                color: selected ? '#FFFFFF' : '#242424',
              }}>
              {c.label}
            </Text>
          </Pressable>
        );
      })}
      {campus &&
        ([10, 20, 30] as const).map((mins) => {
          const selected = maxWalkMinutes === mins;
          return (
            <Pressable
              key={mins}
              onPress={() => setMaxWalkMinutes(selected ? undefined : mins)}
              style={chipStyle(selected)}>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '600',
                  color: selected ? '#FFFFFF' : '#242424',
                }}>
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
        flex: 1,
        backgroundColor: '#FFF5F5',
        paddingTop: Platform.OS === 'web' ? insets.top : 0,
      }}>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        alwaysBounceVertical
        overScrollMode="always"
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor="#A71930"
            colors={['#A71930']}
            progressBackgroundColor="#FFFFFF"
          />
        }
        contentContainerStyle={{
          alignItems: 'center',
          paddingHorizontal: 14,
          paddingTop: Platform.OS === 'web' ? (isMobile ? 80 : 96) : 14,
          paddingBottom: 110,
        }}>
        <View style={{ width: '100%', maxWidth: 896, gap: isMobile ? 14 : 20 }}>
          <NewListingsBanner
            count={pendingNewCount}
            loading={refreshing}
            onShow={() => void handleShowNewListings()}
            onDismiss={dismissNewListingsBanner}
          />
          {/* Hero Banner Card */}
          <View
            style={[
              {
                position: 'relative',
                overflow: 'hidden',
                borderRadius: 16,
                borderWidth: 1,
                borderColor: '#EADDDD',
                backgroundColor: '#FFF5F5',
                padding: isMobile ? 16 : 28,
              },
              heroGradientStyle,
            ]}>
            <Image
              source={require('../../assets/images/ghar_khoj_mountain_panorama.png')}
              resizeMode="contain"
              pointerEvents="none"
              style={{
                position: 'absolute',
                right: isMobile ? -12 : 0,
                bottom: isMobile ? -6 : -4,
                width: isMobile ? 320 : 540,
                height: isMobile ? 108 : 180,
                opacity: 0.35,
                zIndex: 0,
              }}
            />
            <View style={{ position: 'relative', zIndex: 1, maxWidth: 576 }}>
              <Text
                style={{
                  fontSize: isMobile ? 30 : 44,
                  lineHeight: isMobile ? 36 : 50,
                  fontWeight: '800',
                }}>
                <Text style={{ color: '#242424' }}>Ghar</Text>
                <Text style={{ color: '#A71930' }}>Khoj</Text>
              </Text>
              <Text
                style={{
                  marginTop: 2,
                  fontSize: isMobile ? 11 : 12,
                  fontWeight: '800',
                  letterSpacing: 1.1,
                }}>
                <Text style={{ color: '#242424' }}>FIND YOUR PLACE. </Text>
                <Text style={{ color: '#A71930' }}>FIND YOUR HOME.</Text>
              </Text>
              <Text
                style={{
                  color: '#5C5454',
                  marginTop: isMobile ? 6 : 10,
                  fontSize: isMobile ? 12 : 14,
                  lineHeight: isMobile ? 17 : 20,
                }}>
                Verified Rooms, Flats &amp; Hostels across Nepal with live GPS camera proof and
                anti-fraud price benchmarks.
              </Text>

              <View
                style={{
                  marginTop: 12,
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 8,
                }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 5,
                      backgroundColor:
                        apiStatus === 'online'
                          ? '#A71930'
                          : isConnectingListings || apiStatus === 'connecting'
                            ? '#D64550'
                            : '#9A5210',
                    }}
                  />
                  <Text style={{ fontSize: 12, fontWeight: '600', color: '#242424' }}>
                    {apiStatus === 'online'
                      ? 'API: online'
                      : isConnectingListings || apiStatus === 'connecting'
                        ? 'Connecting to live server...'
                        : 'API: offline'}
                  </Text>
                </View>

                {!isConnectingListings && (
                  <Text style={{ fontSize: 12, color: '#5C5454' }}>
                    |{' '}
                    {savedOnly
                      ? `Showing ${displayedListings.length} saved shortlist`
                      : usingFallback
                        ? 'Showing sample Nepal listings'
                        : `Showing ${listings.length} verified Nepal listings`}
                  </Text>
                )}
              </View>
            </View>
          </View>

          {Platform.OS === 'web' && <InstallAppBanner />}

          {/* Category Segmented Control & Saved Shortlist Toggle */}
          <View
            style={{
              flexDirection: isCompact ? 'column' : 'row',
              alignItems: 'stretch',
              gap: 10,
            }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{
                flex: isCompact ? undefined : 1,
                flexGrow: isCompact ? 0 : 1,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: '#EADDDD',
                backgroundColor: '#FFFFFF',
              }}
              contentContainerStyle={{
                flexDirection: 'row',
                flexGrow: 1,
                padding: 6,
                gap: 4,
              }}>
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'room_flat', label: 'Room / Flat' },
                  { id: 'hostel', label: 'Hostel' },
                  { id: 'house', label: 'House' },
                  { id: 'land', label: 'Land' },
                ] as const
              ).map((pill) => {
                const active = category === pill.id;
                return (
                  <Pressable
                    key={pill.id}
                    onPress={() => setCategory(pill.id)}
                    style={{
                      minHeight: 44,
                      flexGrow: 1,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      backgroundColor: active ? '#A71930' : 'transparent',
                    }}>
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: 13,
                        fontWeight: '600',
                        color: active ? '#FFFFFF' : '#242424',
                      }}>
                      {pill.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Pressable
              accessibilityRole="button"
              onPress={() => setSavedOnly((prev) => !prev)}
              style={{
                minHeight: 56,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: savedOnly ? '#A71930' : '#EADDDD',
                backgroundColor: savedOnly ? '#A71930' : '#FFFFFF',
                paddingHorizontal: 18,
                paddingVertical: 10,
              }}>
              <HeartIcon
                filled={savedOnly || savedIds.length > 0}
                size={16}
                color={savedOnly ? '#FFFFFF' : '#A71930'}
                innerBg="#FFFFFF"
              />
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: '700',
                  color: savedOnly ? '#FFFFFF' : '#242424',
                }}>
                Saved ({savedIds.length})
              </Text>
            </Pressable>
          </View>

          {/* Search & Filter Controls */}
          <View
            style={{
              gap: 14,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: '#EADDDD',
              backgroundColor: '#FFFFFF',
              padding: 16,
            }}>
            <View
              style={{
                flexDirection: isCompact ? 'column' : 'row',
                gap: isCompact ? 10 : 12,
              }}>
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search title or location (e.g., Pulchowk)..."
                placeholderTextColor="#8E8484"
                style={{
                  fontSize: 16,
                  minHeight: 44,
                  flex: isCompact ? undefined : 1,
                  width: isCompact ? '100%' : undefined,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: '#EADDDD',
                  backgroundColor: '#FAF6F6',
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  color: '#242424',
                }}
              />
              <TextInput
                value={maxBudgetNpr}
                onChangeText={setMaxBudgetNpr}
                keyboardType="numeric"
                placeholder="Max Budget (Rs.)"
                placeholderTextColor="#8E8484"
                style={{
                  fontSize: 16,
                  minHeight: 44,
                  width: isCompact ? '100%' : 176,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: '#EADDDD',
                  backgroundColor: '#FAF6F6',
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  color: '#242424',
                }}
              />
            </View>

            {/* Municipality */}
            <View style={{ gap: 6 }}>
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  letterSpacing: 0.6,
                  textTransform: 'uppercase',
                  color: '#5C5454',
                }}>
                Municipality
              </Text>
              {isMobile ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8, paddingRight: 16 }}>
                  {municipalityChips}
                </ScrollView>
              ) : (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {municipalityChips}
                </View>
              )}
            </View>

            {/* Near College & Walk Time */}
            <View style={{ gap: 6 }}>
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  letterSpacing: 0.6,
                  textTransform: 'uppercase',
                  color: '#5C5454',
                }}>
                Near College &amp; Walk Time
              </Text>
              {isMobile ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8, paddingRight: 16 }}>
                  {collegeChips}
                </ScrollView>
              ) : (
                <View
                  style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                  {collegeChips}
                </View>
              )}
            </View>

            <NearMeFilterBar />

            {/* Rental Essentials Filter Row */}
            <View style={{ gap: 6 }}>
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  letterSpacing: 0.6,
                  textTransform: 'uppercase',
                  color: '#5C5454',
                }}>
                Rental Essentials
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {(
                  [
                    {
                      id: 'water_24_7',
                      label: '💧 24/7 Water',
                      active: water24_7Only,
                      toggle: () => setWater24_7Only((p) => !p),
                    },
                    {
                      id: 'inverter',
                      label: '⚡ Inverter',
                      active: inverterOnly,
                      toggle: () => setInverterOnly((p) => !p),
                    },
                    {
                      id: 'bike_parking',
                      label: '🏍️ Bike Parking',
                      active: bikeParkingOnly,
                      toggle: () => setBikeParkingOnly((p) => !p),
                    },
                    {
                      id: 'no_curfew',
                      label: '🔓 No Curfew',
                      active: noCurfewOnly,
                      toggle: () => setNoCurfewOnly((p) => !p),
                    },
                  ] as const
                ).map((item) => (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    onPress={item.toggle}
                    style={{
                      minHeight: 40,
                      justifyContent: 'center',
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: item.active ? '#A71930' : '#EADDDD',
                      backgroundColor: item.active ? '#A71930' : '#FFFFFF',
                      paddingHorizontal: 14,
                      paddingVertical: 8,
                    }}>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '600',
                        color: item.active ? '#FFFFFF' : '#242424',
                      }}>
                      {item.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>

          {/* Listings Feed */}
          <View style={{ gap: 14 }}>
            {displayedListings.length === 0 ? (
              <View
                style={{
                  alignItems: 'center',
                  gap: 12,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: '#EADDDD',
                  backgroundColor: '#FFFFFF',
                  padding: 32,
                }}>
                <Text style={{ textAlign: 'center', fontSize: 14, color: '#5C5454' }}>
                  {savedOnly
                    ? 'No saved rooms match your current filters. Tap the heart icon on any listing to shortlist it.'
                    : 'No rooms or hostels matched your filters. Try adjusting walk time or budget.'}
                </Text>
                {savedOnly && (
                  <Pressable
                    onPress={() => setSavedOnly(false)}
                    style={{
                      minHeight: 44,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 12,
                      backgroundColor: '#FCEBED',
                      borderWidth: 1,
                      borderColor: '#F3D0D5',
                      paddingHorizontal: 16,
                      paddingVertical: 8,
                    }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#A71930' }}>
                      Show All Listings
                    </Text>
                  </Pressable>
                )}
              </View>
            ) : (
              displayedListings.map((listing) => (
                <ListingCard key={listing.id} listing={listing} selectedCampus={campus} />
              ))
            )}
          </View>

          <Pressable
            onPress={() => router.push('/privacy')}
            style={{
              minHeight: 44,
              alignItems: 'center',
              justifyContent: 'center',
              paddingTop: 4,
            }}>
            <Text
              style={{
                fontSize: 12,
                fontWeight: '500',
                color: '#5C5454',
                textDecorationLine: 'underline',
              }}>
              Privacy Policy &amp; Data Safety
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
