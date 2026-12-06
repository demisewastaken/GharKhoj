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
    <View
      style={{
        width: 16,
        height: 16,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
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
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#EADDDD',
        padding: isCompact ? 14 : 16,
        overflow: 'hidden',
      }}
      className="overflow-hidden rounded-2xl border border-[#EADDDD] bg-white p-3.5 shadow-sm sm:p-4">
      <View
        style={{
          flexDirection: isCompact ? 'column' : 'row',
          gap: isCompact ? 12 : 16,
        }}
        className={isCompact ? 'flex-col gap-3' : 'flex-row gap-4'}>
        {/* Property Photo Thumbnail with explicit numeric height for native Android */}
        <View
          style={{
            position: 'relative',
            width: isCompact ? '100%' : 240,
            height: isCompact ? 195 : 192,
            borderRadius: 12,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: '#F0E6E6',
            backgroundColor: '#FAF6F6',
          }}
          className={
            isCompact
              ? 'relative w-full overflow-hidden rounded-xl border border-[#F0E6E6] bg-[#FAF6F6]'
              : 'relative h-48 w-60 overflow-hidden rounded-xl border border-[#F0E6E6] bg-[#FAF6F6]'
          }>
          <Image
            source={imageSource}
            style={{ width: '100%', height: isCompact ? 195 : 192, borderRadius: 12 }}
            resizeMode="cover"
          />
          {photoCount > 1 && (
            <View
              style={{
                position: 'absolute',
                right: 8,
                bottom: 8,
                backgroundColor: 'rgba(0, 0, 0, 0.75)',
                borderRadius: 999,
                paddingHorizontal: 10,
                paddingVertical: 4,
              }}
              className="absolute right-2 bottom-2 rounded-full bg-black/75 px-2.5 py-1">
              <Text
                style={{ fontSize: 11, fontWeight: '700', color: '#FFFFFF' }}
                className="text-[11px] font-bold text-white">
                {photoCount} Photos
              </Text>
            </View>
          )}
        </View>

        {/* Listing Details */}
        <View
          style={{ flex: 1, flexShrink: 1, minWidth: 0, justifyContent: 'space-between', gap: 8 }}
          className="min-w-0 flex-1 justify-between gap-2">
          <View style={{ gap: 6 }}>
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 6,
              }}
              className="flex-row flex-wrap items-center gap-1.5">
              <View
                style={{
                  backgroundColor: '#FCEBED',
                  borderRadius: 999,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                }}
                className="rounded-full bg-[#FCEBED] px-2.5 py-1">
                <Text
                  style={{ fontSize: 11, fontWeight: '600', color: '#A71930' }}
                  className="text-[11px] font-semibold text-[#A71930]">
                  {formatCategoryLabel(listing.category)}
                </Text>
              </View>
              <View
                style={{
                  backgroundColor: '#FAF6F6',
                  borderWidth: 1,
                  borderColor: '#EADDDD',
                  borderRadius: 999,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                }}
                className="rounded-full border border-[#EADDDD] bg-[#FAF6F6] px-2.5 py-1">
                <Text
                  style={{ fontSize: 11, fontWeight: '600', color: '#242424' }}
                  className="text-[11px] font-semibold text-[#242424]">
                  ✓ Live GPS Verified
                </Text>
              </View>
              <PriceSignalBadge signal={listing.priceSignal} />
            </View>

            <Text
              style={{
                fontSize: isCompact ? 17 : 18,
                fontWeight: '700',
                lineHeight: 24,
                color: '#242424',
                flexShrink: 1,
              }}
              className="mt-0.5 text-base font-bold leading-snug text-[#242424] sm:text-lg">
              {listing.title}
            </Text>

            {/* Exact GPS Location + Secondary Address */}
            <View style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: '#16A34A',
                  }}
                />
                <Text
                  style={{ flex: 1, flexShrink: 1, fontSize: 12, fontWeight: '600', color: '#242424' }}
                  className="flex-1 text-xs font-semibold text-[#242424]">
                  Exact Location:{' '}
                  <Text style={{ color: '#A71930' }} className="text-[#A71930]">
                    Captured by GPS
                  </Text>
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: '#A71930',
                  }}
                />
                <Text
                  style={{ flex: 1, flexShrink: 1, fontSize: 12, fontWeight: '500', color: '#5C5454' }}
                  className="flex-1 text-xs font-medium text-[#5C5454]"
                  numberOfLines={2}>
                  Secondary Address: {secondaryAddressText}
                </Text>
              </View>
            </View>

            {keySpecs.length > 0 && (
              <View
                style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 2 }}
                className="mt-0.5 flex-row flex-wrap items-center gap-1.5">
                {keySpecs.map((spec) => (
                  <View
                    key={spec}
                    style={{
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: '#F0E6E6',
                      backgroundColor: '#FAF6F6',
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                    }}
                    className="rounded-lg border border-[#F0E6E6] bg-[#FAF6F6] px-2 py-0.5">
                    <Text
                      style={{ fontSize: 11, fontWeight: '500', color: '#242424' }}
                      className="text-[11px] font-medium text-[#242424]">
                      {spec}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {listing.estimatedWalkMinutes !== null && campusLabel && (
              <Text
                style={{ fontSize: 12, fontWeight: '600', color: '#A71930' }}
                className="text-xs font-semibold text-[#A71930]">
                ~{listing.estimatedWalkMinutes} min walk to {campusLabel}
              </Text>
            )}

            {listing.description ? (
              <Text
                style={{ fontSize: 13, lineHeight: 19, color: '#5C5454', flexShrink: 1 }}
                className="text-xs leading-5 text-[#5C5454] sm:text-sm"
                numberOfLines={2}>
                {listing.description}
              </Text>
            ) : null}
          </View>

          {isCompact ? (
            <View style={{ gap: 10 }}>
              {/* Full-width, high-contrast Rent Row */}
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: 10,
                  paddingTop: 10,
                  borderTopWidth: 1,
                  borderTopColor: '#F3E8E8',
                  gap: 8,
                }}>
                <Text
                  style={{
                    fontSize: 20,
                    fontWeight: '800',
                    color: '#A71930',
                    flexShrink: 0,
                  }}>
                  {formatPaisaToNpr(listing.rentPaisa)}
                  <Text style={{ fontSize: 13, fontWeight: '600', color: '#5C5454' }}>/mo</Text>
                </Text>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: '500',
                    color: '#5C5454',
                    flexShrink: 1,
                    textAlign: 'right',
                  }}
                  numberOfLines={1}>
                  Owner: {listing.maskedPhone}
                </Text>
              </View>

              {/* Wrapped responsive action buttons that never overflow 360dp */}
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  gap: 8,
                }}>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    openOnMap();
                  }}
                  style={{
                    minHeight: 44,
                    flexGrow: 1,
                    minWidth: 112,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#A71930',
                    backgroundColor: '#FFFFFF',
                    paddingHorizontal: 10,
                    paddingVertical: 10,
                  }}>
                  <MapPinIcon />
                  <Text style={{ fontSize: 12, fontWeight: '600', color: '#A71930' }} numberOfLines={1}>
                    Show on Map
                  </Text>
                </Pressable>

                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    openDetail();
                  }}
                  style={{
                    minHeight: 44,
                    flexGrow: 1,
                    minWidth: 84,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#A71930',
                    backgroundColor: '#FCEBED',
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                  }}>
                  <Text style={{ fontSize: 12, fontWeight: '600', color: '#A71930' }} numberOfLines={1}>
                    Details
                  </Text>
                </Pressable>

                <Pressable
                  disabled={calling}
                  onPress={(e) => {
                    e.stopPropagation();
                    void handleCallOwner();
                  }}
                  style={{
                    minHeight: 44,
                    flexGrow: 1,
                    minWidth: 128,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    backgroundColor: calling ? '#881326' : '#A71930',
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                  }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }} numberOfLines={1}>
                    {calling ? 'Dialing...' : token ? 'Call Owner' : 'Verify to Call'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View
              style={{
                marginTop: 8,
                paddingTop: 12,
                borderTopWidth: 1,
                borderTopColor: '#F3E8E8',
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'flex-end',
                justifyContent: 'space-between',
                gap: 12,
              }}
              className="mt-1 flex-row flex-wrap items-end justify-between gap-3 border-t border-[#F0E6E6] pt-3">
              <View>
                <Text
                  style={{ fontSize: 11, fontWeight: '500', color: '#5C5454' }}
                  className="text-[11px] font-medium text-[#5C5454]">
                  Monthly Rent
                </Text>
                <Text
                  style={{ fontSize: 20, fontWeight: '800', color: '#A71930' }}
                  className="text-lg font-extrabold text-[#A71930] sm:text-xl">
                  {formatPaisaToNpr(listing.rentPaisa)}/mo
                </Text>
                <Text style={{ fontSize: 13, color: '#5C5454' }} className="text-xs text-[#5C5454]">
                  Owner: {listing.maskedPhone}
                </Text>
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    openOnMap();
                  }}
                  style={{
                    minHeight: 44,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#A71930',
                    backgroundColor: '#FFFFFF',
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                  }}>
                  <MapPinIcon />
                  <Text style={{ fontSize: 13, fontWeight: '600', color: '#A71930' }}>
                    Show on Map
                  </Text>
                </Pressable>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    openDetail();
                  }}
                  style={{
                    minHeight: 44,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#A71930',
                    backgroundColor: '#FCEBED',
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                  }}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: '#A71930' }}>Details</Text>
                </Pressable>
                <Pressable
                  disabled={calling}
                  onPress={(e) => {
                    e.stopPropagation();
                    void handleCallOwner();
                  }}
                  style={{
                    minHeight: 44,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    backgroundColor: calling ? '#881326' : '#A71930',
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                  }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>
                    {calling ? 'Dialing...' : token ? 'Call Owner' : 'Verify to Call'}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}

          {callError && (
            <Text style={{ fontSize: 12, fontWeight: '500', color: '#D64550' }}>{callError}</Text>
          )}
        </View>
      </View>
    </Pressable>
  );
}
