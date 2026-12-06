import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OsmMap } from '@/components/osm-map';
import { useApiHealth } from '@/lib/api-health';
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
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  const { apiStatus, markOnline, markOfflineIfNotOnline } = useApiHealth();
  const [category, setCategory] = useState<'all' | ListingCategory>('all');
  const [campus, setCampus] = useState<CampusId | undefined>(undefined);
  const [maxWalkMinutes, setMaxWalkMinutes] = useState<WalkMinutesOption | undefined>(undefined);
  const [listings, setListings] = useState<RoomListing[]>(SAMPLE_LISTINGS);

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
    fetchListings(filters, controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) {
          setListings(items);
          markOnline();
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setListings(filterSampleListings(filters));
          markOfflineIfNotOnline();
        }
      });
    return () => {
      controller.abort();
    };
  }, [filters, markOnline, markOfflineIfNotOnline]);

  const filterChips = (
    <>
      {(
        [
          { id: 'all', label: 'All' },
          { id: 'room_flat', label: 'Room / Flat' },
          { id: 'hostel', label: 'Hostel' },
        ] as const
      ).map((opt) => {
        const active = category === opt.id;
        return (
          <Pressable
            key={opt.id}
            onPress={() => setCategory(opt.id)}
            className={`min-h-[44px] justify-center rounded-full border px-3.5 py-2 ${
              active ? 'border-[#A71930] bg-[#A71930]' : 'border-[#EADDDD] bg-white'
            }`}>
            <Text className={`text-xs font-semibold ${active ? 'text-white' : 'text-[#242424]'}`}>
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
        className={`min-h-[44px] justify-center rounded-full border px-3.5 py-2 ${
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
        const active = campus === c.id;
        return (
          <Pressable
            key={c.id}
            onPress={() => setCampus(active ? undefined : c.id)}
            className={`min-h-[44px] justify-center rounded-full border px-3.5 py-2 ${
              active ? 'border-[#A71930] bg-[#A71930]' : 'border-[#EADDDD] bg-white'
            }`}>
            <Text className={`text-xs font-semibold ${active ? 'text-white' : 'text-[#242424]'}`}>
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
              className={`min-h-[44px] justify-center rounded-full border px-3 py-2 ${
                active ? 'border-[#A71930] bg-[#A71930]' : 'border-[#EADDDD] bg-white'
              }`}>
              <Text className={`text-xs font-semibold ${active ? 'text-white' : 'text-[#242424]'}`}>
                {mins}m
              </Text>
            </Pressable>
          );
        })}
    </>
  );

  const webPad =
    Platform.OS === 'web' ? (isMobile ? 'pt-20 pb-20' : 'pt-24 pb-6') : 'pt-4 pb-4';

  return (
    <View
      className="flex-1 bg-[#FAF6F6]"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View className={`flex-1 items-center px-3.5 sm:px-4 ${webPad}`}>
        <View className="w-full max-w-4xl flex-1 gap-3">
          <View className="flex-row flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#EADDDD] bg-white p-3.5 shadow-sm sm:p-4">
            <View className="min-w-0 flex-1">
              <Text className="text-base font-bold text-[#242424] sm:text-xl">
                OpenStreetMap Explorer
              </Text>
              <Text className="mt-0.5 text-xs text-[#5C5454] sm:text-sm" numberOfLines={2}>
                {apiStatus === 'connecting'
                  ? 'Connecting to live server...'
                  : 'Tap any verified burgundy pin to view details & walk time.'}
              </Text>
            </View>
            {!isMobile && (
              <View className="flex-row items-center gap-2 rounded-full border border-[#EADDDD] bg-[#FAF6F6] px-3 py-1.5">
                <View
                  className={`h-2 w-2 rounded-full ${
                    apiStatus === 'online'
                      ? 'bg-[#A71930]'
                      : apiStatus === 'connecting'
                        ? 'bg-[#D64550]'
                        : 'bg-[#9A5210]'
                  }`}
                />
                <Text className="text-xs font-semibold text-[#242424]">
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
              className="flex-grow-0"
              contentContainerStyle={{ gap: 8, paddingRight: 16 }}>
              {filterChips}
            </ScrollView>
          ) : (
            <View className="flex-row flex-wrap items-center gap-2">{filterChips}</View>
          )}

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
