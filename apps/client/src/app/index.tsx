import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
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

  return (
    <View
      className="flex-1 bg-slate-50 dark:bg-slate-950"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScrollView className="flex-1" contentContainerClassName="items-center px-4 pt-20 pb-12">
        <View className="w-full max-w-4xl gap-5">
          <View className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <Text className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              GharKhoj
            </Text>
            <Text className="mt-0.5 text-xs font-bold tracking-widest text-emerald-600 dark:text-emerald-400">
              FIND YOUR PLACE. FIND YOUR HOME.
            </Text>
            <Text className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Verified Rooms, Flats &amp; Hostels across Nepal with live GPS camera proof and
              anti-fraud price benchmarks.
            </Text>
            <View className="mt-4 flex-row flex-wrap items-center gap-3">
              <View className="flex-row items-center gap-2">
                <View
                  className={`h-2.5 w-2.5 rounded-full ${
                    apiStatus === 'online' ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                <Text className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {apiStatus === 'online'
                    ? 'API: connected'
                    : isConnectingListings || apiStatus === 'connecting'
                      ? 'Connecting to live server...'
                      : 'API: offline'}
                </Text>
              </View>
              {!isConnectingListings && usingFallback && (
                <Text className="text-xs text-slate-500 dark:text-slate-400">
                  Showing 12 offline Nepal listings
                </Text>
              )}
            </View>
          </View>

          <InstallAppBanner />

          {/* Top Category Segmented Control */}
          <View className="flex-row rounded-2xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-900">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'room_flat', label: 'Room / Flat' },
                { id: 'hostel', label: 'Hostel' },
              ] as const
            ).map((pill) => (
              <Pressable
                key={pill.id}
                onPress={() => setCategory(pill.id)}
                className={`flex-1 items-center rounded-xl py-2.5 ${
                  category === pill.id ? 'bg-emerald-600' : ''
                }`}>
                <Text
                  className={`text-sm font-semibold ${
                    category === pill.id ? 'text-white' : 'text-slate-700 dark:text-slate-200'
                  }`}>
                  {pill.label}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Smart Search & Commute Filter Bar */}
          <View className="gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <View className="flex-row flex-wrap gap-3">
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search title or tole (e.g., Pulchowk, Baneshwor)..."
                placeholderTextColor="#94a3b8"
                className="min-w-[220px] flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <TextInput
                value={maxBudgetNpr}
                onChangeText={setMaxBudgetNpr}
                keyboardType="numeric"
                placeholder="Max Budget (Rs.)"
                placeholderTextColor="#94a3b8"
                className="w-40 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </View>

            {/* Municipality */}
            <View className="gap-1.5">
              <Text className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                Municipality
              </Text>
              <View className="flex-row flex-wrap gap-2">
                <Pressable
                  onPress={() => setMunicipality(undefined)}
                  className={`rounded-xl px-3 py-1.5 ${
                    municipality === undefined
                      ? 'bg-emerald-600'
                      : 'bg-slate-100 dark:bg-slate-800'
                  }`}>
                  <Text
                    className={`text-xs font-semibold ${
                      municipality === undefined
                        ? 'text-white'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}>
                    All Cities
                  </Text>
                </Pressable>
                {MUNICIPALITIES.map((city) => (
                  <Pressable
                    key={city}
                    onPress={() => setMunicipality(municipality === city ? undefined : city)}
                    className={`rounded-xl px-3 py-1.5 ${
                      municipality === city
                        ? 'bg-emerald-600'
                        : 'bg-slate-100 dark:bg-slate-800'
                    }`}>
                    <Text
                      className={`text-xs font-semibold ${
                        municipality === city
                          ? 'text-white'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}>
                      {city}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Near College + Walk Time */}
            <View className="gap-1.5">
              <Text className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                Near College &amp; Walk Time
              </Text>
              <View className="flex-row flex-wrap items-center gap-2">
                <Pressable
                  onPress={() => setCampus(undefined)}
                  className={`rounded-xl px-3 py-1.5 ${
                    campus === undefined
                      ? 'bg-emerald-600'
                      : 'bg-slate-100 dark:bg-slate-800'
                  }`}>
                  <Text
                    className={`text-xs font-semibold ${
                      campus === undefined
                        ? 'text-white'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}>
                    Any College
                  </Text>
                </Pressable>
                {CAMPUSES.map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={() => setCampus(campus === c.id ? undefined : c.id)}
                    className={`rounded-xl px-3 py-1.5 ${
                      campus === c.id ? 'bg-emerald-600' : 'bg-slate-100 dark:bg-slate-800'
                    }`}>
                    <Text
                      className={`text-xs font-semibold ${
                        campus === c.id ? 'text-white' : 'text-slate-700 dark:text-slate-300'
                      }`}>
                      {c.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {campus && (
                <View className="mt-1 flex-row items-center gap-2">
                  <Text className="text-xs text-slate-500 dark:text-slate-400">Max walk:</Text>
                  {([10, 20, 30] as const).map((mins) => (
                    <Pressable
                      key={mins}
                      onPress={() => setMaxWalkMinutes(maxWalkMinutes === mins ? undefined : mins)}
                      className={`rounded-lg px-2.5 py-1 ${
                        maxWalkMinutes === mins
                          ? 'bg-emerald-600'
                          : 'bg-slate-100 dark:bg-slate-800'
                      }`}>
                      <Text
                        className={`text-xs font-semibold ${
                          maxWalkMinutes === mins
                            ? 'text-white'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}>
                        {mins}m
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          </View>

          <View className="gap-4">
            {listings.length === 0 ? (
              <View className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <Text className="text-center text-sm text-slate-600 dark:text-slate-300">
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
            <Text className="text-xs font-medium text-slate-500 underline dark:text-slate-400">
              Privacy Policy &amp; Data Safety
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
