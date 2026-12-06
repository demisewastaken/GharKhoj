import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Linking, Pressable, Text, View } from 'react-native';

import { PriceSignalBadge } from '@/components/price-signal-badge';
import { useAuth } from '@/lib/auth';
import {
  type CampusId,
  formatCategoryLabel,
  getCampusLabel,
  requestOwnerCall,
  resolvePhotoUrl,
  type RoomListing,
} from '@/lib/listings';
import { formatPaisaToNpr } from '@/lib/money';

export function ListingCard({
  listing,
  selectedCampus,
}: {
  listing: RoomListing;
  selectedCampus?: CampusId;
}) {
  const router = useRouter();
  const { token } = useAuth();
  const [calling, setCalling] = useState(false);
  const [callError, setCallError] = useState<string | null>(null);

  const imageUri = resolvePhotoUrl(listing.photoUrl);
  const campusLabel = getCampusLabel(selectedCampus);

  function openDetail() {
    router.push({
      pathname: '/listing/[id]',
      params: {
        id: listing.id,
        ...(selectedCampus ? { campus: selectedCampus } : {}),
      },
    });
  }

  async function handleCallOwner() {
    if (!token) {
      router.push('/login');
      return;
    }
    setCalling(true);
    setCallError(null);
    try {
      const { dialUri } = await requestOwnerCall(token, listing.id);
      await Linking.openURL(dialUri);
    } catch (err) {
      setCallError(err instanceof Error ? err.message : 'Unable to initiate call');
    } finally {
      setCalling(false);
    }
  }

  return (
    <Pressable
      onPress={openDetail}
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {imageUri && (
        <Image source={{ uri: imageUri }} className="h-48 w-full bg-slate-800" resizeMode="cover" />
      )}
      <View className="p-5">
        <View className="mb-2 flex-row flex-wrap items-center gap-2">
          <View className="rounded-full bg-emerald-100 px-2.5 py-0.5 dark:bg-emerald-950">
            <Text className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {formatCategoryLabel(listing.category)}
            </Text>
          </View>
          <View className="rounded-full bg-slate-100 px-2.5 py-0.5 dark:bg-slate-800">
            <Text className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Live GPS Verified
            </Text>
          </View>
          <PriceSignalBadge signal={listing.priceSignal} />
        </View>

        <Text className="text-base font-bold text-slate-900 dark:text-white">{listing.title}</Text>
        <Text className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          {listing.municipality} · {listing.toleLandmark}
        </Text>

        {listing.estimatedWalkMinutes !== null && campusLabel && (
          <Text className="mt-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            ~{listing.estimatedWalkMinutes} min walk to {campusLabel}
          </Text>
        )}

        {listing.description ? (
          <Text className="mt-2.5 text-sm text-slate-600 dark:text-slate-300" numberOfLines={2}>
            {listing.description}
          </Text>
        ) : null}

        <View className="mt-4 flex-row items-center justify-between border-t border-slate-100 pt-3.5 dark:border-slate-800">
          <View>
            <Text className="text-xs text-slate-500 dark:text-slate-400">Monthly Rent</Text>
            <Text className="text-lg font-bold text-slate-900 dark:text-white">
              {formatPaisaToNpr(listing.rentPaisa)}
            </Text>
            <Text className="text-xs text-slate-500 dark:text-slate-400">
              Owner: {listing.maskedPhone}
            </Text>
          </View>

          <Pressable
            disabled={calling}
            onPress={(e) => {
              e.stopPropagation();
              void handleCallOwner();
            }}
            className={`rounded-xl px-4 py-2.5 ${calling ? 'bg-emerald-800' : 'bg-emerald-600'}`}>
            <Text className="text-sm font-semibold text-white">
              {calling ? 'Dialing...' : token ? 'Call Owner' : 'Verify to Call'}
            </Text>
          </Pressable>
        </View>

        {callError && (
          <Text className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
            {callError}
          </Text>
        )}
      </View>
    </Pressable>
  );
}
