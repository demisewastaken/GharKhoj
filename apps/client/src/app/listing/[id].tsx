import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import {
  Image,
  Linking,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PriceSignalBadge } from '@/components/price-signal-badge';
import { useAuth } from '@/lib/auth';
import { getListingGallerySources } from '@/lib/listing-placeholders';
import {
  type CampusId,
  fetchListingById,
  filterSampleListings,
  formatCategoryLabel,
  getCampusLabel,
  getSecondaryAddress,
  requestOwnerCall,
  type RoomListing,
} from '@/lib/listings';
import { formatPaisaToNpr } from '@/lib/money';

function SpecItem({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <View className="min-w-[140px] flex-1 rounded-xl border border-[#F0E6E6] bg-[#FAF6F6] p-3">
      <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
        {label}
      </Text>
      <Text className="mt-1 text-sm font-semibold text-[#242424]">{value}</Text>
    </View>
  );
}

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
          backgroundColor: '#FCEBED',
        }}
      />
    </View>
  );
}

export default function ListingDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  const params = useLocalSearchParams<{ id?: string; campus?: CampusId }>();
  const { token } = useAuth();

  const listingId = params.id ?? '';
  const selectedCampus = params.campus;
  const campusLabel = getCampusLabel(selectedCampus);

  const [listing, setListing] = useState<RoomListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [calling, setCalling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [galleryWidth, setGalleryWidth] = useState(Math.min(Math.max(width - 32, 280), 768));
  const galleryScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);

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
        if (active) {
          setListing(fetched);
          setActivePhotoIndex(0);
        }
      } catch {
        const fallback = filterSampleListings({ campus: selectedCampus }).find(
          (item) => item.id === listingId,
        );
        if (active) {
          setListing(fallback ?? null);
          setActivePhotoIndex(0);
        }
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

  function handleShowOnMap() {
    if (!listing) return;
    router.push({
      pathname: '/explore',
      params: {
        listingId: listing.id,
        lat: String(listing.latitude),
        lng: String(listing.longitude),
      },
    });
  }

  function scrollToPhoto(index: number, total: number) {
    const clamped = Math.max(0, Math.min(index, total - 1));
    setActivePhotoIndex(clamped);
    galleryScrollRef.current?.scrollTo({
      x: clamped * galleryWidth,
      animated: true,
    });
  }

  function handleGalleryScrollEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (galleryWidth <= 0) return;
    const offsetX = event.nativeEvent.contentOffset.x;
    const idx = Math.round(offsetX / galleryWidth);
    setActivePhotoIndex(idx);
  }

  if (loading) {
    return (
      <View
        className="flex-1 items-center justify-center bg-[#FAF6F6]"
        style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <Text className="text-sm text-[#5C5454]">Loading listing...</Text>
      </View>
    );
  }

  if (!listing) {
    return (
      <View
        className="flex-1 items-center justify-center gap-4 bg-[#FAF6F6] px-6"
        style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <Text className="text-base font-semibold text-[#242424]">Listing not found</Text>
        <Pressable
          onPress={() => router.back()}
          className="min-h-[44px] items-center justify-center rounded-xl bg-[#A71930] px-5 py-2.5">
          <Text className="text-sm font-semibold text-white">Go Back</Text>
        </Pressable>
      </View>
    );
  }

  const gallerySources = getListingGallerySources(listing);
  const safeActiveIndex = Math.min(activePhotoIndex, gallerySources.length - 1);
  const details = listing.details ?? { amenities: [] };
  const secondaryAddressText = getSecondaryAddress(listing);
  const isHostel = listing.category === 'hostel';
  const primaryRoomOrSeater = isHostel
    ? details.seaterType ?? details.roomCount
    : details.roomCount ?? details.seaterType;
  const hasSpecs = Boolean(
    primaryRoomOrSeater ||
      details.washroomType ||
      details.waterFacility ||
      details.floorOrMeals ||
      details.amenities.length > 0 ||
      details.houseRules,
  );

  const galleryHeight = isMobile ? 240 : 320;
  const webTopPad = Platform.OS === 'web' ? (isMobile ? 'pt-20' : 'pt-24') : 'pt-4';
  const webBottomPad = Platform.OS === 'web' && isMobile ? 'pb-48' : 'pb-36';

  return (
    <View className="flex-1 bg-[#FAF6F6]" style={{ paddingTop: insets.top }}>
      <ScrollView
        className="flex-1"
        contentContainerClassName={`items-center px-3.5 sm:px-4 ${webTopPad} ${webBottomPad}`}>
        <View className="w-full max-w-3xl gap-4 sm:gap-5">
          <View className="flex-row items-center justify-between gap-2">
            <Pressable
              onPress={() => router.back()}
              className="min-h-[44px] justify-center rounded-xl border border-[#EADDDD] bg-white px-4 py-2 shadow-sm">
              <Text className="text-xs font-semibold text-[#242424]">← Back to Listings</Text>
            </Pressable>

            <Pressable
              onPress={handleShowOnMap}
              className="min-h-[44px] flex-row items-center justify-center gap-1.5 rounded-xl border border-[#A71930] bg-[#FCEBED] px-4 py-2 shadow-sm">
              <MapPinIcon />
              <Text className="text-xs font-bold text-[#A71930]">Show on Map</Text>
            </Pressable>
          </View>

          {/* Swipeable Horizontal Multi-Photo Gallery */}
          <View
            onLayout={(e) => {
              const w = e.nativeEvent.layout.width;
              if (w > 0 && Math.abs(w - galleryWidth) > 2) {
                setGalleryWidth(w);
              }
            }}
            className="overflow-hidden rounded-2xl border border-[#EADDDD] bg-white shadow-sm">
            <View className="relative" style={{ height: galleryHeight }}>
              <ScrollView
                ref={galleryScrollRef}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={handleGalleryScrollEnd}
                scrollEventThrottle={16}>
                {gallerySources.map((src, idx) => (
                  <View
                    key={`gallery-slide-${idx}`}
                    style={{ width: galleryWidth, height: galleryHeight }}
                    className="bg-[#FAF6F6]">
                    <Image source={src} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                  </View>
                ))}
              </ScrollView>

              {/* Counter Pill */}
              <View className="absolute top-3 right-3 rounded-full bg-black/75 px-3 py-1">
                <Text className="text-xs font-bold text-white">
                  {safeActiveIndex + 1} / {gallerySources.length}
                </Text>
              </View>

              {/* Desktop / Web Prev & Next Arrows */}
              {gallerySources.length > 1 && (
                <>
                  {safeActiveIndex > 0 && (
                    <Pressable
                      onPress={() => scrollToPhoto(safeActiveIndex - 1, gallerySources.length)}
                      className="absolute top-1/2 left-3 h-10 w-10 -translate-y-5 items-center justify-center rounded-full bg-white/90 shadow">
                      <Text className="text-lg font-bold text-[#242424]">‹</Text>
                    </Pressable>
                  )}
                  {safeActiveIndex < gallerySources.length - 1 && (
                    <Pressable
                      onPress={() => scrollToPhoto(safeActiveIndex + 1, gallerySources.length)}
                      className="absolute top-1/2 right-3 h-10 w-10 -translate-y-5 items-center justify-center rounded-full bg-white/90 shadow">
                      <Text className="text-lg font-bold text-[#242424]">›</Text>
                    </Pressable>
                  )}
                </>
              )}
            </View>

            {/* Pagination Dots & Tappable Thumbnails */}
            {gallerySources.length > 1 && (
              <View className="gap-2.5 border-t border-[#F0E6E6] bg-white px-4 py-3">
                <View className="flex-row items-center justify-center gap-1.5">
                  {gallerySources.map((_, idx) => (
                    <Pressable
                      key={`dot-${idx}`}
                      onPress={() => scrollToPhoto(idx, gallerySources.length)}
                      hitSlop={6}
                      className={`h-2 rounded-full ${
                        idx === safeActiveIndex ? 'w-5 bg-[#A71930]' : 'w-2 bg-[#EADDDD]'
                      }`}
                    />
                  ))}
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}>
                  {gallerySources.map((src, idx) => {
                    const active = idx === safeActiveIndex;
                    return (
                      <Pressable
                        key={`thumb-${idx}`}
                        onPress={() => scrollToPhoto(idx, gallerySources.length)}
                        className={`h-14 w-16 overflow-hidden rounded-xl border-2 bg-[#FAF6F6] ${
                          active ? 'border-[#A71930]' : 'border-[#EADDDD]'
                        }`}>
                        <Image source={src} className="h-full w-full" resizeMode="cover" />
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            <View className="border-t border-[#F3D0D5] bg-[#FCEBED] px-4 py-2.5">
              <Text className="text-xs font-bold uppercase tracking-wide text-[#A71930]">
                ✓ Exact Location: Captured by GPS ({listing.latitude.toFixed(5)},{' '}
                {listing.longitude.toFixed(5)})
              </Text>
            </View>
          </View>

          <View className="gap-4 rounded-2xl border border-[#EADDDD] bg-white p-5 shadow-sm sm:p-6">
            <View className="flex-row flex-wrap items-center gap-2">
              <View className="rounded-full bg-[#FCEBED] px-3 py-1">
                <Text className="text-xs font-semibold text-[#A71930]">
                  {formatCategoryLabel(listing.category)}
                </Text>
              </View>
              <PriceSignalBadge signal={listing.priceSignal} />
            </View>

            <Text className="text-xl font-bold text-[#242424] sm:text-2xl">{listing.title}</Text>

            <View className="gap-1.5 rounded-xl border border-[#F0E6E6] bg-[#FAF6F6] p-3.5">
              <View className="flex-row items-center gap-2">
                <View className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />
                <Text className="flex-1 text-xs font-bold text-[#242424] sm:text-sm">
                  Exact Location:{' '}
                  <Text className="text-[#A71930]">
                    Captured by GPS ({listing.latitude.toFixed(5)}, {listing.longitude.toFixed(5)})
                  </Text>
                </Text>
              </View>
              <View className="flex-row items-center gap-2">
                <View className="h-2.5 w-2.5 rounded-full bg-[#A71930]" />
                <Text className="flex-1 text-xs font-semibold text-[#5C5454] sm:text-sm">
                  Secondary Address: {secondaryAddressText}
                </Text>
              </View>
              {listing.estimatedWalkMinutes !== null && campusLabel && (
                <Text className="mt-0.5 text-sm font-semibold text-[#A71930]">
                  ~{listing.estimatedWalkMinutes} min walk to {campusLabel}
                </Text>
              )}
            </View>

            <View className="border-t border-[#F0E6E6] pt-4">
              <Text className="text-xs font-semibold uppercase tracking-wider text-[#5C5454]">
                Monthly Rent
              </Text>
              <Text className="mt-0.5 text-2xl font-extrabold text-[#A71930]">
                {formatPaisaToNpr(listing.rentPaisa)}
              </Text>
            </View>

            {hasSpecs && (
              <View className="gap-3 border-t border-[#F0E6E6] pt-4">
                <Text className="text-xs font-bold uppercase tracking-wider text-[#A71930]">
                  Room &amp; Facility Specifications
                </Text>

                <View className="flex-row flex-wrap gap-2.5">
                  <SpecItem
                    label={isHostel ? 'Seater' : 'Rooms'}
                    value={primaryRoomOrSeater}
                  />
                  <SpecItem label="Washroom" value={details.washroomType} />
                  <SpecItem label="Water Facility" value={details.waterFacility} />
                  <SpecItem
                    label={isHostel ? 'Meals' : 'Floor'}
                    value={details.floorOrMeals}
                  />
                </View>

                {details.amenities.length > 0 && (
                  <View className="gap-1.5 pt-1">
                    <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
                      Included Facilities
                    </Text>
                    <View className="flex-row flex-wrap gap-2">
                      {details.amenities.map((amenity) => (
                        <View
                          key={amenity}
                          className="rounded-full border border-[#F3D0D5] bg-[#FCEBED] px-3 py-1">
                          <Text className="text-xs font-semibold text-[#A71930]">✓ {amenity}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}

                {details.houseRules && (
                  <View className="rounded-xl border border-[#EADDDD] bg-[#FAF6F6] p-3">
                    <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
                      House Rules &amp; Utility Notes
                    </Text>
                    <Text className="mt-1 text-sm leading-5 text-[#242424]">
                      {details.houseRules}
                    </Text>
                  </View>
                )}
              </View>
            )}

            <View className="border-t border-[#F0E6E6] pt-4">
              <Text className="text-xs font-semibold uppercase tracking-wider text-[#5C5454]">
                Description &amp; Amenities
              </Text>
              <Text className="mt-1.5 text-sm leading-6 text-[#242424]">
                {listing.description || 'Verified direct owner listing on GharKhoj.'}
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Sticky Bottom Call Owner Bar (positioned above mobile bottom tab bar on web) */}
      <View
        style={{
          bottom: Platform.OS === 'web' && isMobile ? 62 : 0,
          paddingBottom: Platform.OS === 'web' && isMobile ? 12 : Math.max(insets.bottom, 14),
          backgroundColor: 'rgba(255, 255, 255, 0.96)',
        }}
        className="fixed left-0 right-0 z-20 items-center border-t border-[#EADDDD] px-4 pt-3">
        <View className="w-full max-w-3xl flex-row items-center justify-between gap-3">
          <View className="min-w-0 flex-1">
            <Text className="text-xs text-[#5C5454]">Owner Phone</Text>
            <Text className="text-base font-bold text-[#242424]">{listing.maskedPhone}</Text>
            {error && <Text className="text-xs font-medium text-[#D64550]">{error}</Text>}
          </View>

          <View className="flex-row items-center gap-2">
            <Pressable
              onPress={handleShowOnMap}
              className="min-h-[44px] flex-row items-center justify-center gap-1 rounded-xl border border-[#A71930] bg-[#FCEBED] px-3.5 py-3">
              <MapPinIcon />
              <Text className="text-xs font-bold text-[#A71930]">Map</Text>
            </Pressable>
            <Pressable
              disabled={calling}
              onPress={() => void handleCallOwner()}
              className={`min-h-[44px] items-center justify-center rounded-xl px-5 py-3 ${
                calling ? 'bg-[#881326]' : 'bg-[#A71930]'
              }`}>
              <Text className="text-sm font-bold text-white">
                {calling ? 'Dialing...' : token ? 'Call Owner' : 'Verify to Call'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}
