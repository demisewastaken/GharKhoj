import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { InstallAppBanner } from '@/components/install-app-banner';
import { ListingCard } from '@/components/listing-card';
import {
  CAMPUSES,
  type CampusId,
  fetchApiHealth,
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
type ApiConnectionState = 'connecting' | 'online' | 'offline';

function HeroMountainSilhouette() {
  return (
    <View
      pointerEvents="none"
      className="absolute right-0 bottom-0 top-0 w-72 overflow-hidden opacity-85">
      {/* Distant soft blush ridge */}
      <View
        style={{
          position: 'absolute',
          right: -28,
          bottom: -68,
          width: 210,
          height: 210,
          backgroundColor: '#F7DADE',
          transform: [{ rotate: '45deg' }],
          borderRadius: 12,
        }}
      />
      {/* Mid Himalayan peak */}
      <View
        style={{
          position: 'absolute',
          right: 76,
          bottom: -86,
          width: 170,
          height: 170,
          backgroundColor: '#FBE5E8',
          transform: [{ rotate: '45deg' }],
          borderRadius: 10,
        }}
      />
      {/* Foreground subtle ridge */}
      <View
        style={{
          position: 'absolute',
          right: -64,
          bottom: -96,
          width: 160,
          height: 160,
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
  const [apiStatus, setApiStatus] = useState<ApiConnectionState>('connecting');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [municipality, setMunicipality] = useState<Municipality | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [maxBudgetNpr, setMaxBudgetNpr] = useState('');
  const [campus, setCampus] = useState<CampusId | undefined>(undefined);
  const [maxWalkMinutes, setMaxWalkMinutes] = useState<WalkMinutesOption | undefined>(undefined);
  const [listings, setListings] = useState<RoomListing[]>(SAMPLE_LISTINGS);
  const [isConnectingListings, setIsConnectingListings] = useState(true);
  const [usingFallback, setUsingFallback] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void fetchApiHealth(controller.signal).then((healthy) => {
      if (controller.signal.aborted) return;
      setApiStatus((prev) => {
        if (healthy || prev === 'online') return 'online';
        return 'offline';
      });
    });
    return () => {
      controller.abort();
    };
  }, []);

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
        setApiStatus('online');
      } catch {
        if (controller.signal.aborted) return;
        setListings(filterSampleListings(activeFilters));
        setUsingFallback(true);
        setApiStatus((prev) => (prev === 'online' ? 'online' : 'offline'));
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
  }, [activeFilters]);

  const heroGradientStyle =
    Platform.OS === 'web'
      ? ({
          backgroundImage: 'linear-gradient(120deg, #FFFFFF 0%, #FFF9FA 52%, #FCEBED 100%)',
        } as object)
      : { backgroundColor: '#FFF9FA' };

  return (
    <View
      className="flex-1 bg-[#FAF6F6]"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScrollView
        className="flex-1"
        contentContainerClassName={`items-center px-4 pb-12 ${
          Platform.OS === 'web' ? 'pt-24' : 'pt-4'
        }`}>
        <View className="w-full max-w-4xl gap-5">
          {/* Hero Banner Card */}
          <View
            style={heroGradientStyle}
            className="relative overflow-hidden rounded-2xl border border-[#EADDDD] bg-white p-6 shadow-sm sm:p-7">
            <HeroMountainSilhouette />
            <View className="relative z-10 max-w-xl">
              <Text className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                <Text style={{ color: '#242424' }}>Ghar</Text>
                <Text style={{ color: '#A71930' }}>Khoj</Text>
              </Text>
              <Text className="mt-1 text-xs font-extrabold tracking-widest">
                <Text style={{ color: '#242424' }}>FIND YOUR PLACE. </Text>
                <Text style={{ color: '#A71930' }}>FIND YOUR HOME.</Text>
              </Text>
              <Text className="mt-2.5 text-sm leading-5 text-[#5C5454]">
                Verified Rooms, Flats &amp; Hostels across Nepal with live GPS camera proof and
                anti-fraud price benchmarks.
              </Text>

              <View className="mt-4 flex-row flex-wrap items-center gap-2.5">
                <View className="flex-row items-center gap-2">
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
                  className={`flex-1 items-center rounded-xl py-2.5 ${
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
          <View className="gap-4 rounded-2xl border border-[#EADDDD] bg-white p-4 shadow-sm sm:p-5">
            <View className="flex-row flex-wrap gap-3">
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search title or location (e.g., Pulchowk, Baneshwor)..."
                placeholderTextColor="#8E8484"
                className="min-w-[220px] flex-1 rounded-xl border border-[#EADDDD] bg-[#FAF6F6] px-4 py-2.5 text-sm text-[#242424]"
              />
              <TextInput
                value={maxBudgetNpr}
                onChangeText={setMaxBudgetNpr}
                keyboardType="numeric"
                placeholder="Max Budget (Rs.)"
                placeholderTextColor="#8E8484"
                className="w-44 rounded-xl border border-[#EADDDD] bg-[#FAF6F6] px-4 py-2.5 text-sm text-[#242424]"
              />
            </View>

            {/* Municipality */}
            <View className="gap-2">
              <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
                Municipality
              </Text>
              <View className="flex-row flex-wrap gap-2">
                <Pressable
                  onPress={() => setMunicipality(undefined)}
                  className={`rounded-full border px-3.5 py-1.5 ${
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
                      className={`rounded-full border px-3.5 py-1.5 ${
                        selected
                          ? 'border-[#A71930] bg-[#A71930]'
                          : 'border-[#EADDDD] bg-white'
                      }`}>
                      <Text
                        className={`text-xs font-semibold ${
                          selected ? 'text-white' : 'text-[#242424]'
                        }`}>
                        {city}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Near College & Walk Time */}
            <View className="gap-2">
              <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
                Near College &amp; Walk Time
              </Text>
              <View className="flex-row flex-wrap items-center gap-2">
                <Pressable
                  onPress={() => {
                    setCampus(undefined);
                    setMaxWalkMinutes(undefined);
                  }}
                  className={`rounded-full border px-3.5 py-1.5 ${
                    campus === undefined
                      ? 'border-[#A71930] bg-[#A71930]'
                      : 'border-[#EADDDD] bg-white'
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
                      className={`rounded-full border px-3.5 py-1.5 ${
                        selected
                          ? 'border-[#A71930] bg-[#A71930]'
                          : 'border-[#EADDDD] bg-white'
                      }`}>
                      <Text
                        className={`text-xs font-semibold ${
                          selected ? 'text-white' : 'text-[#242424]'
                        }`}>
                        {c.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {campus && (
                <View className="mt-1 flex-row items-center gap-2">
                  <Text className="text-xs font-medium text-[#5C5454]">Max walk:</Text>
                  {([10, 20, 30] as const).map((mins) => {
                    const selected = maxWalkMinutes === mins;
                    return (
                      <Pressable
                        key={mins}
                        onPress={() => setMaxWalkMinutes(selected ? undefined : mins)}
                        className={`rounded-full border px-3 py-1 ${
                          selected
                            ? 'border-[#A71930] bg-[#A71930]'
                            : 'border-[#EADDDD] bg-white'
                        }`}>
                        <Text
                          className={`text-xs font-semibold ${
                            selected ? 'text-white' : 'text-[#242424]'
                          }`}>
                          {mins}m
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
          </View>

          {/* Listings Feed */}
          <View className="gap-4">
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

          <Pressable onPress={() => router.push('/privacy')} className="items-center pt-2">
            <Text className="text-xs font-medium text-[#5C5454] underline">
              Privacy Policy &amp; Data Safety
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
