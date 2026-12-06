import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Linking, Pressable, Text, useWindowDimensions, View } from 'react-native';

import { PriceSignalBadge } from '@/components/price-signal-badge';
import { useAuth } from '@/lib/auth';
import { getListingImageSource } from '@/lib/listing-placeholders';
import {
  type CampusId,
  formatCategoryLabel,
  getCampusLabel,
  getListingKeySpecs,
  getSecondaryAddress,
  requestOwnerCall,
  type RoomListing,
} from '@/lib/listings';
import { formatPaisaToNpr } from '@/lib/money';

function MapPinIcon() {
  return (
    <View className="h-4 w-4 items-center justify-center">
      <View
        style={{
          width: 11,
          height: 11,
          borderRadius: 5.5,
          borderWidth: 1.8,
          borderColor: '#A71930',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <View
          style={{
            width: 3.5,
            height: 3.5,
            borderRadius: 2,
            backgroundColor: '#A71930',
          }}
        />
      </View>
      <View
        style={{
          width: 4.5,
          height: 4.5,
          borderRightWidth: 1.8,
          borderBottomWidth: 1.8,
          borderColor: '#A71930',
          transform: [{ rotate: '45deg' }],
          marginTop: -2.5,
          backgroundColor: '#FFFFFF',
        }}
      />
    </View>
  );
}

export function ListingCard({
  listing,
  selectedCampus,
}: {
  listing: RoomListing;
  selectedCampus?: CampusId;
}) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isCompact = width < 640;
  const { token } = useAuth();
  const [calling, setCalling] = useState(false);
  const [callError, setCallError] = useState<string | null>(null);

  const { source: imageSource, photoCount } = getListingImageSource(listing);
  const campusLabel = getCampusLabel(selectedCampus);
  const keySpecs = getListingKeySpecs(listing);
  const secondaryAddressText = getSecondaryAddress(listing);

  function openDetail() {
    router.push({
      pathname: '/listing/[id]',
      params: {
        id: listing.id,
        ...(selectedCampus ? { campus: selectedCampus } : {}),
      },
    });
  }

  function openOnMap() {
    router.push({
      pathname: '/explore',
      params: {
        listingId: listing.id,
        lat: String(listing.latitude),
        lng: String(listing.longitude),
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
      className="overflow-hidden rounded-2xl border border-[#EADDDD] bg-white p-3.5 shadow-sm sm:p-4">
      <View className={isCompact ? 'flex-col gap-3.5' : 'flex-row gap-4'}>
        {/* Property Photo Thumbnail */}
        <View
          style={isCompact ? { aspectRatio: 16 / 10, width: '100%' } : undefined}
          className={
            isCompact
              ? 'relative w-full overflow-hidden rounded-xl border border-[#F0E6E6] bg-[#FAF6F6]'
              : 'relative h-48 w-56 overflow-hidden rounded-xl border border-[#F0E6E6] bg-[#FAF6F6] md:w-64'
          }>
          <Image source={imageSource} className="h-full w-full" resizeMode="cover" />
          {photoCount > 1 && (
            <View className="absolute right-2 bottom-2 rounded-full bg-black/75 px-2.5 py-1">
              <Text className="text-[11px] font-bold text-white">{photoCount} Photos</Text>
            </View>
          )}
        </View>

        {/* Listing Details */}
        <View className="min-w-0 flex-1 justify-between gap-2.5">
          <View className="gap-1.5">
            <View className="flex-row flex-wrap items-center gap-1.5">
              <View className="rounded-full bg-[#FCEBED] px-2.5 py-1">
                <Text className="text-[11px] font-semibold text-[#A71930]">
                  {formatCategoryLabel(listing.category)}
                </Text>
              </View>
              <View className="rounded-full border border-[#EADDDD] bg-[#FAF6F6] px-2.5 py-1">
                <Text className="text-[11px] font-semibold text-[#242424]">
                  ✓ Live GPS Verified
                </Text>
              </View>
              <PriceSignalBadge signal={listing.priceSignal} />
            </View>

            <Text className="mt-0.5 text-base font-bold leading-snug text-[#242424] sm:text-lg">
              {listing.title}
            </Text>

            {/* Exact GPS Location + Secondary Address */}
            <View className="gap-0.5">
              <View className="flex-row items-center gap-1.5">
                <View className="h-2 w-2 rounded-full bg-[#16A34A]" />
                <Text className="text-xs font-semibold text-[#242424]">
                  Exact Location: <Text className="text-[#A71930]">Captured by GPS</Text>
                </Text>
              </View>
              <View className="flex-row items-center gap-1.5">
                <View className="h-2 w-2 rounded-full bg-[#A71930]" />
                <Text className="flex-1 text-xs font-medium text-[#5C5454]" numberOfLines={1}>
                  Secondary Address: {secondaryAddressText}
                </Text>
              </View>
            </View>

            {keySpecs.length > 0 && (
              <View className="mt-0.5 flex-row flex-wrap items-center gap-1.5">
                {keySpecs.map((spec) => (
                  <View
                    key={spec}
                    className="rounded-lg border border-[#F0E6E6] bg-[#FAF6F6] px-2 py-0.5">
                    <Text className="text-[11px] font-medium text-[#242424]">{spec}</Text>
                  </View>
                ))}
              </View>
            )}

            {listing.estimatedWalkMinutes !== null && campusLabel && (
              <Text className="text-xs font-semibold text-[#A71930]">
                ~{listing.estimatedWalkMinutes} min walk to {campusLabel}
              </Text>
            )}

            {listing.description ? (
              <Text className="text-xs leading-5 text-[#5C5454] sm:text-sm" numberOfLines={2}>
                {listing.description}
              </Text>
            ) : null}
          </View>

          {isCompact ? (
            <View className="mt-1 gap-2.5 border-t border-[#F0E6E6] pt-3">
              <View className="flex-row items-baseline justify-between gap-2">
                <Text className="text-lg font-extrabold text-[#A71930]">
                  {formatPaisaToNpr(listing.rentPaisa)}
                  <Text className="text-xs font-semibold text-[#5C5454]">/mo</Text>
                </Text>
                <Text className="text-xs font-medium text-[#5C5454]">
                  Owner: {listing.maskedPhone}
                </Text>
              </View>

              <View className="flex-row gap-2">
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    openOnMap();
                  }}
                  className="min-h-[44px] flex-1 flex-row items-center justify-center gap-1 rounded-xl border border-[#A71930] bg-white px-2.5 py-2.5">
                  <MapPinIcon />
                  <Text className="text-xs font-semibold text-[#A71930]" numberOfLines={1}>
                    Show on Map
                  </Text>
                </Pressable>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    openDetail();
                  }}
                  className="min-h-[44px] items-center justify-center rounded-xl border border-[#A71930] bg-[#FCEBED] px-3.5 py-2.5">
                  <Text className="text-xs font-semibold text-[#A71930]">Details</Text>
                </Pressable>
                <Pressable
                  disabled={calling}
                  onPress={(e) => {
                    e.stopPropagation();
                    void handleCallOwner();
                  }}
                  className={`min-h-[44px] flex-1 items-center justify-center rounded-xl px-3 py-2.5 ${
                    calling ? 'bg-[#881326]' : 'bg-[#A71930]'
                  }`}>
                  <Text className="text-xs font-semibold text-white" numberOfLines={1}>
                    {calling ? 'Dialing...' : token ? 'Call Owner' : 'Verify to Call'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View className="mt-1 flex-row flex-wrap items-end justify-between gap-3 border-t border-[#F0E6E6] pt-3">
              <View>
                <Text className="text-[11px] font-medium text-[#5C5454]">Monthly Rent</Text>
                <Text className="text-lg font-extrabold text-[#A71930] sm:text-xl">
                  {formatPaisaToNpr(listing.rentPaisa)}
                </Text>
                <Text className="text-xs text-[#5C5454]">Owner: {listing.maskedPhone}</Text>
              </View>

              <View className="flex-row flex-wrap items-center gap-2">
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    openOnMap();
                  }}
                  className="min-h-[44px] flex-row items-center justify-center gap-1.5 rounded-xl border border-[#A71930] bg-white px-3.5 py-2.5">
                  <MapPinIcon />
                  <Text className="text-sm font-semibold text-[#A71930]">Show on Map</Text>
                </Pressable>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    openDetail();
                  }}
                  className="min-h-[44px] items-center justify-center rounded-xl border border-[#A71930] bg-[#FCEBED] px-4 py-2.5">
                  <Text className="text-sm font-semibold text-[#A71930]">Details</Text>
                </Pressable>
                <Pressable
                  disabled={calling}
                  onPress={(e) => {
                    e.stopPropagation();
                    void handleCallOwner();
                  }}
                  className={`min-h-[44px] items-center justify-center rounded-xl px-4 py-2.5 ${
                    calling ? 'bg-[#881326]' : 'bg-[#A71930]'
                  }`}>
                  <Text className="text-sm font-semibold text-white">
                    {calling ? 'Dialing...' : token ? 'Call Owner' : 'Verify to Call'}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}

          {callError && <Text className="text-xs font-medium text-[#D64550]">{callError}</Text>}
        </View>
      </View>
    </Pressable>
  );
}
