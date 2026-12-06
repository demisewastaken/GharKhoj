import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OsmMap } from '@/components/osm-map';
import {
  CAMPUSES,
  type CampusId,
  fetchListings,
  filterSampleListings,
  type ListingCategory,
  type ListingFilters,
  type RoomListing,
  SAMPLE_LISTINGS,
  type WalkMinutesOption,
} from '@/lib/listings';

export default function ExploreMapScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [category, setCategory] = useState<'all' | ListingCategory>('all');
  const [campus, setCampus] = useState<CampusId | undefined>(undefined);
  const [maxWalkMinutes, setMaxWalkMinutes] = useState<WalkMinutesOption | undefined>(undefined);
  const [listings, setListings] = useState<RoomListing[]>(SAMPLE_LISTINGS);
  const [apiStatus, setApiStatus] = useState<'connecting' | 'online' | 'offline'>('connecting');

  const filters = useMemo<ListingFilters>(
    () => ({
      limit: 50,
      ...(category !== 'all' ? { category } : {}),
      ...(campus ? { campus } : {}),
      ...(campus && maxWalkMinutes ? { maxWalkMinutes } : {}),
    }),
    [category, campus, maxWalkMinutes],
  );

  useEffect(() => {
    const controller = new AbortController();
    setApiStatus((prev) => (prev === 'online' ? 'online' : 'connecting'));
    fetchListings(filters, controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) {
          setListings(items);
          setApiStatus('online');
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setListings(filterSampleListings(filters));
          setApiStatus('offline');
        }
      });
    return () => {
      controller.abort();
    };
  }, [filters]);

  return (
    <View
      className="flex-1 bg-slate-50 dark:bg-slate-950"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View className="flex-1 items-center px-4 pt-20 pb-8">
        <View className="w-full max-w-4xl flex-1 gap-3">
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <View>
              <Text className="text-xl font-bold text-slate-900 dark:text-white">
                GharKhoj OpenStreetMap Explorer
              </Text>
              <Text className="text-sm text-slate-600 dark:text-slate-300">
                {apiStatus === 'connecting'
                  ? 'Connecting to live server...'
                  : 'Tap any verified pin to view details, walk time & owner contact.'}
              </Text>
            </View>
            <View className="flex-row items-center gap-1.5 rounded-full bg-white px-3 py-1 dark:bg-slate-900">
              <View
                className={`h-2 w-2 rounded-full ${
                  apiStatus === 'online' ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              <Text className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {apiStatus === 'online'
                  ? 'API: connected'
                  : apiStatus === 'connecting'
                    ? 'Connecting...'
                    : 'API: offline'}
              </Text>
            </View>
          </View>

          <View className="flex-row flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'room_flat', label: 'Room / Flat' },
                { id: 'hostel', label: 'Hostel' },
              ] as const
            ).map((opt) => (
              <Pressable
                key={opt.id}
                onPress={() => setCategory(opt.id)}
                className={`rounded-xl px-3 py-1.5 ${
                  category === opt.id ? 'bg-emerald-600' : 'bg-white dark:bg-slate-900'
                }`}>
                <Text
                  className={`text-xs font-semibold ${
                    category === opt.id ? 'text-white' : 'text-slate-700 dark:text-slate-200'
                  }`}>
                  {opt.label}
                </Text>
              </Pressable>
            ))}

            <Pressable
              onPress={() => setCampus(undefined)}
              className={`rounded-xl px-3 py-1.5 ${
                campus === undefined ? 'bg-emerald-600' : 'bg-white dark:bg-slate-900'
              }`}>
              <Text
                className={`text-xs font-semibold ${
                  campus === undefined ? 'text-white' : 'text-slate-700 dark:text-slate-200'
                }`}>
                Any College
              </Text>
            </Pressable>

            {CAMPUSES.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => setCampus(campus === c.id ? undefined : c.id)}
                className={`rounded-xl px-3 py-1.5 ${
                  campus === c.id ? 'bg-slate-900 dark:bg-white' : 'bg-white dark:bg-slate-900'
                }`}>
                <Text
                  className={`text-xs font-semibold ${
                    campus === c.id
                      ? 'text-white dark:text-slate-900'
                      : 'text-slate-700 dark:text-slate-200'
                  }`}>
                  Near {c.label}
                </Text>
              </Pressable>
            ))}

            {campus &&
              ([10, 20, 30] as const).map((mins) => (
                <Pressable
                  key={mins}
                  onPress={() => setMaxWalkMinutes(maxWalkMinutes === mins ? undefined : mins)}
                  className={`rounded-xl px-2.5 py-1.5 ${
                    maxWalkMinutes === mins ? 'bg-emerald-600' : 'bg-white dark:bg-slate-900'
                  }`}>
                  <Text
                    className={`text-xs font-semibold ${
                      maxWalkMinutes === mins ? 'text-white' : 'text-slate-700 dark:text-slate-200'
                    }`}>
                    {mins}m
                  </Text>
                </Pressable>
              ))}
          </View>

          <OsmMap
            listings={listings}
            selectedCampus={campus}
            onSelectListing={(item) =>
              router.push({
                pathname: '/listing/[id]',
                params: { id: item.id, ...(campus ? { campus } : {}) },
              })
            }
          />
        </View>
      </View>
    </View>
  );
}
