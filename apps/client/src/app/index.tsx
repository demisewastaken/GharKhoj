import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { InstallAppBanner } from '@/components/install-app-banner';
import { ListingCard } from '@/components/listing-card';
import { useApiHealth } from '@/lib/api-health';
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

function HeroMountainSilhouette({ compact }: { compact: boolean }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        right: 0,
        top: 0,
        bottom: 0,
        width: compact ? 176 : 288,
        overflow: 'hidden',
        opacity: 0.85,
      }}>
      <View
        style={{
          position: 'absolute',
          right: compact ? -44 : -28,
          bottom: compact ? -78 : -68,
          width: compact ? 150 : 210,
          height: compact ? 150 : 210,
          backgroundColor: '#F7DADE',
          transform: [{ rotate: '45deg' }],
          borderRadius: 12,
        }}
      />
      <View
        style={{
          position: 'absolute',
          right: compact ? 36 : 76,
          bottom: compact ? -92 : -86,
          width: compact ? 130 : 170,
          height: compact ? 130 : 170,
          backgroundColor: '#FBE5E8',
          transform: [{ rotate: '45deg' }],
          borderRadius: 10,
        }}
      />
      <View
        style={{
          position: 'absolute',
          right: compact ? -68 : -64,
          bottom: compact ? -98 : -96,
          width: compact ? 120 : 160,
          height: compact ? 120 : 160,
          backgroundColor: '#F2C7CE',
          transform: [{ rotate: '45deg' }],
          borderRadius: 10,
        }}
      />
    </View>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const isCompact = width < 640;

  const { apiStatus, markOnline, markOfflineIfNotOnline } = useApiHealth();
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [municipality, setMunicipality] = useState<Municipality | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [maxBudgetNpr, setMaxBudgetNpr] = useState('');
  const [campus, setCampus] = useState<CampusId | undefined>(undefined);
  const [maxWalkMinutes, setMaxWalkMinutes] = useState<WalkMinutesOption | undefined>(undefined);
  const [listings, setListings] = useState<RoomListing[]>(SAMPLE_LISTINGS);
  const [isConnectingListings, setIsConnectingListings] = useState(true);
  const [usingFallback, setUsingFallback] = useState(false);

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
    };
  }, [category, municipality, maxBudgetNpr, searchQuery, campus, maxWalkMinutes]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setIsConnectingListings(true);
      try {
        const remote = await fetchListings(activeFilters, controller.signal);
        if (controller.signal.aborted) return;
        setListings(remote);
        setUsingFallback(false);
        markOnline();
      } catch {
        if (controller.signal.aborted) return;
        setListings(filterSampleListings(activeFilters));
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
  }, [activeFilters, markOnline, markOfflineIfNotOnline]);

  const heroGradientStyle =
    Platform.OS === 'web'
      ? ({
          backgroundImage: 'linear-gradient(120deg, #FFFFFF 0%, #FFF9FA 52%, #FCEBED 100%)',
        } as object)
      : { backgroundColor: '#FFF9FA' };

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
        backgroundColor: '#FAF6F6',
        paddingTop: Platform.OS === 'web' ? insets.top : 0,
      }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          alignItems: 'center',
          paddingHorizontal: 14,
          paddingTop: Platform.OS === 'web' ? (isMobile ? 80 : 96) : 14,
          paddingBottom: 110,
        }}>
        <View style={{ width: '100%', maxWidth: 896, gap: isMobile ? 14 : 20 }}>
          {/* Hero Banner Card */}
          <View
            style={[
              {
                position: 'relative',
                overflow: 'hidden',
                borderRadius: 16,
                borderWidth: 1,
                borderColor: '#EADDDD',
                backgroundColor: '#FFFFFF',
                padding: isMobile ? 16 : 28,
              },
              heroGradientStyle,
            ]}>
            <HeroMountainSilhouette compact={isMobile} />
            <View style={{ position: 'relative', zIndex: 10, maxWidth: 576 }}>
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
                    {usingFallback
                      ? 'Showing sample Nepal listings'
                      : `Showing ${listings.length} verified Nepal listings`}
                  </Text>
                )}
              </View>
            </View>
          </View>

          <InstallAppBanner />

          {/* Category Segmented Control */}
          <View
            style={{
              flexDirection: 'row',
              borderRadius: 16,
              borderWidth: 1,
              borderColor: '#EADDDD',
              backgroundColor: '#FFFFFF',
              padding: 6,
            }}>
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'room_flat', label: 'Room / Flat' },
                { id: 'hostel', label: 'Hostel' },
              ] as const
            ).map((pill) => {
              const active = category === pill.id;
              return (
                <Pressable
                  key={pill.id}
                  onPress={() => setCategory(pill.id)}
                  style={{
                    minHeight: 44,
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    paddingVertical: 8,
                    backgroundColor: active ? '#A71930' : 'transparent',
                  }}>
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: '600',
                      color: active ? '#FFFFFF' : '#242424',
                    }}>
                    {pill.label}
                  </Text>
                </Pressable>
              );
            })}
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
          </View>

          {/* Listings Feed */}
          <View style={{ gap: 14 }}>
            {listings.length === 0 ? (
              <View
                style={{
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: '#EADDDD',
                  backgroundColor: '#FFFFFF',
                  padding: 32,
                }}>
                <Text style={{ textAlign: 'center', fontSize: 14, color: '#5C5454' }}>
                  No rooms or hostels matched your filters. Try adjusting walk time or budget.
                </Text>
              </View>
            ) : (
              listings.map((listing) => (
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
