import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PriceSignalBadge } from '@/components/price-signal-badge';
import { useAuth } from '@/lib/auth';
import {
  type CampusId,
  fetchListingById,
  filterSampleListings,
  formatCategoryLabel,
  getCampusLabel,
  requestOwnerCall,
  resolvePhotoUrl,
  type RoomListing,
} from '@/lib/listings';
import { formatPaisaToNpr } from '@/lib/money';

export default function ListingDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string; campus?: CampusId }>();
  const { token } = useAuth();

  const listingId = params.id ?? '';
  const selectedCampus = params.campus;
  const campusLabel = getCampusLabel(selectedCampus);

  const [listing, setListing] = useState<RoomListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [calling, setCalling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!listingId) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const fetched = await fetchListingById(listingId, selectedCampus);
        if (active) setListing(fetched);
      } catch {
        const fallback = filterSampleListings({ campus: selectedCampus }).find(
          (item) => item.id === listingId,
        );
        if (active) setListing(fallback ?? null);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [listingId, selectedCampus]);

  async function handleCallOwner() {
    if (!listing) return;
    if (!token) {
      router.push('/login');
      return;
    }
    setCalling(true);
    setError(null);
    try {
      const { dialUri } = await requestOwnerCall(token, listing.id);
      await Linking.openURL(dialUri);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initiate call');
    } finally {
      setCalling(false);
    }
  }

  if (loading) {
    return (
      <View
        className="flex-1 items-center justify-center bg-slate-50 dark:bg-slate-950"
        style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <Text className="text-sm text-slate-600 dark:text-slate-300">Loading listing...</Text>
      </View>
    );
  }

  if (!listing) {
    return (
      <View
        className="flex-1 items-center justify-center gap-4 bg-slate-50 px-6 dark:bg-slate-950"
        style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <Text className="text-base font-semibold text-slate-900 dark:text-white">
          Listing not found
        </Text>
        <Pressable
          onPress={() => router.back()}
          className="rounded-xl bg-emerald-600 px-5 py-2.5">
          <Text className="text-sm font-semibold text-white">Go Back</Text>
        </Pressable>
      </View>
    );
  }

  const imageUri = resolvePhotoUrl(listing.photoUrl);

  return (
    <View
      className="flex-1 bg-slate-50 dark:bg-slate-950"
      style={{ paddingTop: insets.top }}>
      <ScrollView className="flex-1" contentContainerClassName="items-center px-4 pt-20 pb-36">
        <View className="w-full max-w-3xl gap-5">
          <Pressable
            onPress={() => router.back()}
            className="self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 dark:border-slate-800 dark:bg-slate-900">
            <Text className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              ← Back to Listings
            </Text>
          </Pressable>

          <View className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            {imageUri ? (
              <Image
                source={{ uri: imageUri }}
                className="h-72 w-full bg-slate-900"
                resizeMode="cover"
              />
            ) : (
              <View className="h-52 w-full items-center justify-center bg-slate-900 px-6">
                <Text className="text-sm font-medium text-slate-300">
                  Live Camera Photo Verified
                </Text>
              </View>
            )}
            <View className="bg-emerald-950 px-4 py-2.5">
              <Text className="text-xs font-bold uppercase tracking-wide text-emerald-300">
                Live Camera &amp; GPS Verified ({listing.latitude.toFixed(5)},{' '}
                {listing.longitude.toFixed(5)})
              </Text>
            </View>
          </View>

          <View className="gap-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <View className="flex-row flex-wrap items-center gap-2">
              <View className="rounded-full bg-emerald-100 px-3 py-1 dark:bg-emerald-950">
                <Text className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  {formatCategoryLabel(listing.category)}
                </Text>
              </View>
              <PriceSignalBadge signal={listing.priceSignal} />
            </View>

            <Text className="text-2xl font-bold text-slate-900 dark:text-white">
              {listing.title}
            </Text>

            <View className="gap-1">
              <Text className="text-base font-semibold text-slate-800 dark:text-slate-200">
                {listing.municipality} · {listing.toleLandmark}
              </Text>
              {listing.estimatedWalkMinutes !== null && campusLabel && (
                <Text className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                  ~{listing.estimatedWalkMinutes} min walk to {campusLabel}
                </Text>
              )}
            </View>

            <View className="border-t border-slate-100 pt-4 dark:border-slate-800">
              <Text className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                Monthly Rent
              </Text>
              <Text className="mt-0.5 text-2xl font-extrabold text-slate-900 dark:text-white">
                {formatPaisaToNpr(listing.rentPaisa)}
              </Text>
            </View>

            <View className="border-t border-slate-100 pt-4 dark:border-slate-800">
              <Text className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                Description &amp; Amenities
              </Text>
              <Text className="mt-1.5 text-sm leading-6 text-slate-700 dark:text-slate-300">
                {listing.description || 'Verified direct owner listing on GharKhoj.'}
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Sticky Bottom Call Owner Bar */}
      <View
        style={{ paddingBottom: Math.max(insets.bottom, 14) }}
        className="absolute bottom-0 left-0 right-0 items-center border-t border-slate-200 bg-white/95 px-4 pt-3.5 dark:border-slate-800 dark:bg-slate-900/95">
        <View className="w-full max-w-3xl flex-row items-center justify-between gap-4">
          <View>
            <Text className="text-xs text-slate-500 dark:text-slate-400">Owner Phone</Text>
            <Text className="text-base font-bold text-slate-900 dark:text-white">
              {listing.maskedPhone}
            </Text>
            {error && (
              <Text className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</Text>
            )}
          </View>

          <Pressable
            disabled={calling}
            onPress={() => void handleCallOwner()}
            className={`rounded-xl px-6 py-3 ${calling ? 'bg-emerald-800' : 'bg-emerald-600'}`}>
            <Text className="text-sm font-bold text-white">
              {calling ? 'Dialing...' : token ? 'Call Owner' : 'Verify to Call'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
