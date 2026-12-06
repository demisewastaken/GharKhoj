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
      className={`absolute right-0 bottom-0 top-0 overflow-hidden opacity-85 ${
        compact ? 'w-44' : 'w-72'
      }`}>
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

  const webTopPad = Platform.OS === 'web' ? (isMobile ? 'pt-20' : 'pt-24') : 'pt-4';
  const webBottomPad = Platform.OS === 'web' && isMobile ? 'pb-28' : 'pb-12';

  const municipalityChips = (
    <>
      <Pressable
        onPress={() => setMunicipality(undefined)}
        className={`min-h-[44px] justify-center rounded-full border px-4 py-2 ${
          municipality === undefined
            ? 'border-[#A71930] bg-[#A71930]'
            : 'border-[#EADDDD] bg-white'
        }`}>
        <Text
          className={`text-xs font-semibold ${
            municipality === undefined ? 'text-white' : 'text-[#242424]'
          }`}>
          All Cities
        </Text>
      </Pressable>
      {MUNICIPALITIES.map((city) => {
        const selected = municipality === city;
        return (
          <Pressable
            key={city}
            onPress={() => setMunicipality(selected ? undefined : city)}
            className={`min-h-[44px] justify-center rounded-full border px-4 py-2 ${
              selected ? 'border-[#A71930] bg-[#A71930]' : 'border-[#EADDDD] bg-white'
            }`}>
            <Text className={`text-xs font-semibold ${selected ? 'text-white' : 'text-[#242424]'}`}>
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
        className={`min-h-[44px] justify-center rounded-full border px-4 py-2 ${
          campus === undefined ? 'border-[#A71930] bg-[#A71930]' : 'border-[#EADDDD] bg-white'
        }`}>
        <Text
          className={`text-xs font-semibold ${
            campus === undefined ? 'text-white' : 'text-[#242424]'
          }`}>
          Any College
        </Text>
      </Pressable>
      {CAMPUSES.map((c) => {
        const selected = campus === c.id;
        return (
          <Pressable
            key={c.id}
            onPress={() => setCampus(selected ? undefined : c.id)}
            className={`min-h-[44px] justify-center rounded-full border px-4 py-2 ${
              selected ? 'border-[#A71930] bg-[#A71930]' : 'border-[#EADDDD] bg-white'
            }`}>
            <Text className={`text-xs font-semibold ${selected ? 'text-white' : 'text-[#242424]'}`}>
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
              className={`min-h-[44px] justify-center rounded-full border px-3.5 py-2 ${
                selected ? 'border-[#A71930] bg-[#A71930]' : 'border-[#EADDDD] bg-white'
              }`}>
              <Text
                className={`text-xs font-semibold ${selected ? 'text-white' : 'text-[#242424]'}`}>
                {mins}m
              </Text>
            </Pressable>
          );
        })}
    </>
  );

  return (
    <View
      className="flex-1 bg-[#FAF6F6]"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScrollView
        className="flex-1"
        contentContainerClassName={`items-center px-3.5 sm:px-4 ${webTopPad} ${webBottomPad}`}>
        <View className="w-full max-w-4xl gap-4 sm:gap-5">
          {/* Hero Banner Card */}
          <View
            style={heroGradientStyle}
            className={`relative overflow-hidden rounded-2xl border border-[#EADDDD] bg-white shadow-sm ${
              isMobile ? 'p-4' : 'p-7'
            }`}>
            <HeroMountainSilhouette compact={isMobile} />
            <View className="relative z-10 max-w-xl">
              <Text
                style={{ fontSize: isMobile ? 30 : 44, lineHeight: isMobile ? 36 : 50 }}
                className="font-extrabold tracking-tight">
                <Text style={{ color: '#242424' }}>Ghar</Text>
                <Text style={{ color: '#A71930' }}>Khoj</Text>
              </Text>
              <Text className="mt-0.5 text-[11px] font-extrabold tracking-widest sm:text-xs">
                <Text style={{ color: '#242424' }}>FIND YOUR PLACE. </Text>
                <Text style={{ color: '#A71930' }}>FIND YOUR HOME.</Text>
              </Text>
              <Text
                className={`text-[#5C5454] ${
                  isMobile ? 'mt-1.5 text-xs leading-4' : 'mt-2.5 text-sm leading-5'
                }`}>
                Verified Rooms, Flats &amp; Hostels across Nepal with live GPS camera proof and
                anti-fraud price benchmarks.
              </Text>

              <View className="mt-3 flex-row flex-wrap items-center gap-2">
                <View className="flex-row items-center gap-1.5">
                  <View
                    className={`h-2.5 w-2.5 rounded-full ${
                      apiStatus === 'online'
                        ? 'bg-[#A71930]'
                        : isConnectingListings || apiStatus === 'connecting'
                          ? 'bg-[#D64550]'
                          : 'bg-[#9A5210]'
                    }`}
                  />
                  <Text className="text-xs font-semibold text-[#242424]">
                    {apiStatus === 'online'
                      ? 'API: online'
                      : isConnectingListings || apiStatus === 'connecting'
                        ? 'Connecting to live server...'
                        : 'API: offline'}
                  </Text>
                </View>

                {!isConnectingListings && (
                  <Text className="text-xs text-[#5C5454]">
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
          <View className="flex-row rounded-2xl border border-[#EADDDD] bg-white p-1.5 shadow-sm">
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
                  className={`min-h-[44px] flex-1 items-center justify-center rounded-xl py-2 ${
                    active ? 'bg-[#A71930]' : 'bg-transparent'
                  }`}>
                  <Text
                    className={`text-sm font-semibold ${
                      active ? 'text-white' : 'text-[#242424]'
                    }`}>
                    {pill.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Search & Filter Controls */}
          <View className="gap-3.5 rounded-2xl border border-[#EADDDD] bg-white p-4 shadow-sm sm:gap-4 sm:p-5">
            <View className={isCompact ? 'flex-col gap-2.5' : 'flex-row gap-3'}>
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search title or location (e.g., Pulchowk)..."
                placeholderTextColor="#8E8484"
                style={{ fontSize: 16 }}
                className="min-h-[44px] flex-1 rounded-xl border border-[#EADDDD] bg-[#FAF6F6] px-4 py-2.5 text-[#242424]"
              />
              <TextInput
                value={maxBudgetNpr}
                onChangeText={setMaxBudgetNpr}
                keyboardType="numeric"
                placeholder="Max Budget (Rs.)"
                placeholderTextColor="#8E8484"
                style={{ fontSize: 16 }}
                className={`min-h-[44px] rounded-xl border border-[#EADDDD] bg-[#FAF6F6] px-4 py-2.5 text-[#242424] ${
                  isCompact ? 'w-full' : 'w-44'
                }`}
              />
            </View>

            {/* Municipality */}
            <View className="gap-1.5">
              <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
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
                <View className="flex-row flex-wrap gap-2">{municipalityChips}</View>
              )}
            </View>

            {/* Near College & Walk Time */}
            <View className="gap-1.5">
              <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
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
                <View className="flex-row flex-wrap items-center gap-2">{collegeChips}</View>
              )}
            </View>
          </View>

          {/* Listings Feed */}
          <View className="gap-3.5 sm:gap-4">
            {listings.length === 0 ? (
              <View className="rounded-2xl border border-[#EADDDD] bg-white p-8">
                <Text className="text-center text-sm text-[#5C5454]">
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
            className="min-h-[44px] items-center justify-center pt-1">
            <Text className="text-xs font-medium text-[#5C5454] underline">
              Privacy Policy &amp; Data Safety
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
