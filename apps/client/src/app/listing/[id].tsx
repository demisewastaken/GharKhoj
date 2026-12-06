import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import {
  Image,
  Linking,
  Modal,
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
    <View
      style={{
        minWidth: 140,
        flex: 1,
        flexBasis: '45%',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#F0E6E6',
        backgroundColor: '#FAF6F6',
        padding: 12,
      }}
      className="min-w-[140px] flex-1 rounded-xl border border-[#F0E6E6] bg-[#FAF6F6] p-3">
      <Text
        style={{
          fontSize: 11,
          fontWeight: '700',
          letterSpacing: 0.6,
          textTransform: 'uppercase',
          color: '#5C5454',
        }}
        className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
        {label}
      </Text>
      <Text
        style={{ marginTop: 4, fontSize: 14, fontWeight: '600', color: '#242424' }}
        className="mt-1 text-sm font-semibold text-[#242424]">
        {value}
      </Text>
    </View>
  );
}

function MapPinIcon() {
  return (
    <View style={{ width: 16, height: 16, alignItems: 'center', justifyContent: 'center' }}>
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
  const { width, height } = useWindowDimensions();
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
  const [measuredGalleryWidth, setMeasuredGalleryWidth] = useState<number | null>(null);
  const galleryScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);

  // Full-screen pinch/button zoom lightbox modal
  const [zoomModalOpen, setZoomModalOpen] = useState(false);
  const [modalPhotoIndex, setModalPhotoIndex] = useState(0);
  const [zoomScale, setZoomScale] = useState(1);

  const slideWidth = measuredGalleryWidth ?? Math.min(Math.max(width - 28, 260), 768);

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
      x: clamped * slideWidth,
      animated: true,
    });
  }

  function handleGalleryScrollEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (slideWidth <= 0) return;
    const offsetX = event.nativeEvent.contentOffset.x;
    const idx = Math.round(offsetX / slideWidth);
    setActivePhotoIndex(idx);
  }

  function openPhotoModal(index: number) {
    setModalPhotoIndex(index);
    setZoomScale(1);
    setZoomModalOpen(true);
  }

  function adjustZoom(delta: number) {
    setZoomScale((prev) => Math.max(1, Math.min(4, Number((prev + delta).toFixed(2)))));
  }

  const rootTopPad = Platform.OS === 'web' ? insets.top : 0;

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#FAF6F6',
          paddingTop: rootTopPad,
        }}
        className="flex-1 items-center justify-center bg-[#FAF6F6]">
        <Text style={{ fontSize: 14, color: '#5C5454' }} className="text-sm text-[#5C5454]">
          Loading listing...
        </Text>
      </View>
    );
  }

  if (!listing) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 16,
          backgroundColor: '#FAF6F6',
          paddingHorizontal: 24,
          paddingTop: rootTopPad,
        }}
        className="flex-1 items-center justify-center gap-4 bg-[#FAF6F6] px-6">
        <Text
          style={{ fontSize: 16, fontWeight: '600', color: '#242424' }}
          className="text-base font-semibold text-[#242424]">
          Listing not found
        </Text>
        <Pressable
          onPress={() => router.back()}
          style={{
            minHeight: 44,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 12,
            backgroundColor: '#A71930',
            paddingHorizontal: 20,
            paddingVertical: 10,
          }}
          className="min-h-[44px] items-center justify-center rounded-xl bg-[#A71930] px-5 py-2.5">
          <Text style={{ fontSize: 14, fontWeight: '600', color: '#FFFFFF' }}>Go Back</Text>
        </Pressable>
      </View>
    );
  }

  const gallerySources = getListingGallerySources(listing);
  const safeActiveIndex = Math.min(activePhotoIndex, gallerySources.length - 1);
  const safeModalIndex = Math.min(modalPhotoIndex, gallerySources.length - 1);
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

  return (
    <View style={{ flex: 1, backgroundColor: '#FAF6F6', paddingTop: rootTopPad }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          alignItems: 'center',
          paddingHorizontal: 14,
          paddingTop: Platform.OS === 'web' ? (isMobile ? 80 : 96) : 16,
          paddingBottom: 110,
        }}>
        <View style={{ width: '100%', maxWidth: 768, gap: 16 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}>
            <Pressable
              onPress={() => router.back()}
              style={{
                minHeight: 44,
                justifyContent: 'center',
                borderRadius: 12,
                borderWidth: 1,
                borderColor: '#EADDDD',
                backgroundColor: '#FFFFFF',
                paddingHorizontal: 16,
                paddingVertical: 8,
              }}>
              <Text style={{ fontSize: 12, fontWeight: '600', color: '#242424' }}>
                ← Back to Listings
              </Text>
            </Pressable>

            <Pressable
              onPress={handleShowOnMap}
              style={{
                minHeight: 44,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: '#A71930',
                backgroundColor: '#FCEBED',
                paddingHorizontal: 16,
                paddingVertical: 8,
              }}>
              <MapPinIcon />
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#A71930' }}>
                Show on Map
              </Text>
            </Pressable>
          </View>

          {/* Swipeable Horizontal Multi-Photo Gallery (Tap to open Zoom Lightbox) */}
          <View
            onLayout={(e) => {
              const w = e.nativeEvent.layout.width;
              if (w > 0 && w !== measuredGalleryWidth) {
                setMeasuredGalleryWidth(w);
              }
            }}
            style={{
              overflow: 'hidden',
              borderRadius: 16,
              borderWidth: 1,
              borderColor: '#EADDDD',
              backgroundColor: '#FFFFFF',
            }}>
            <View style={{ position: 'relative', height: galleryHeight }}>
              <ScrollView
                ref={galleryScrollRef}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={handleGalleryScrollEnd}
                scrollEventThrottle={16}>
                {gallerySources.map((src, idx) => (
                  <Pressable
                    key={`gallery-slide-${idx}`}
                    onPress={() => openPhotoModal(idx)}
                    style={{
                      width: slideWidth,
                      height: galleryHeight,
                      backgroundColor: '#FAF6F6',
                    }}>
                    <Image
                      source={src}
                      style={{ width: slideWidth, height: galleryHeight }}
                      resizeMode="cover"
                    />
                  </Pressable>
                ))}
              </ScrollView>

              {/* Counter Pill */}
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  top: 12,
                  right: 12,
                  borderRadius: 999,
                  backgroundColor: 'rgba(0, 0, 0, 0.75)',
                  paddingHorizontal: 12,
                  paddingVertical: 4,
                }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>
                  {safeActiveIndex + 1} / {gallerySources.length}
                </Text>
              </View>

              {/* Tap-to-Zoom Hint Pill */}
              <Pressable
                onPress={() => openPhotoModal(safeActiveIndex)}
                style={{
                  position: 'absolute',
                  right: 12,
                  bottom: 12,
                  borderRadius: 999,
                  backgroundColor: 'rgba(0, 0, 0, 0.72)',
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                }}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#FFFFFF' }}>
                  🔍 Tap to Zoom
                </Text>
              </Pressable>

              {/* Prev & Next Arrows */}
              {gallerySources.length > 1 && (
                <>
                  {safeActiveIndex > 0 && (
                    <Pressable
                      onPress={() => scrollToPhoto(safeActiveIndex - 1, gallerySources.length)}
                      style={{
                        position: 'absolute',
                        top: galleryHeight / 2 - 20,
                        left: 12,
                        width: 40,
                        height: 40,
                        borderRadius: 20,
                        backgroundColor: 'rgba(255, 255, 255, 0.92)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <Text style={{ fontSize: 18, fontWeight: '700', color: '#242424' }}>‹</Text>
                    </Pressable>
                  )}
                  {safeActiveIndex < gallerySources.length - 1 && (
                    <Pressable
                      onPress={() => scrollToPhoto(safeActiveIndex + 1, gallerySources.length)}
                      style={{
                        position: 'absolute',
                        top: galleryHeight / 2 - 20,
                        right: 12,
                        width: 40,
                        height: 40,
                        borderRadius: 20,
                        backgroundColor: 'rgba(255, 255, 255, 0.92)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <Text style={{ fontSize: 18, fontWeight: '700', color: '#242424' }}>›</Text>
                    </Pressable>
                  )}
                </>
              )}
            </View>

            {/* Pagination Dots & Tappable Thumbnails */}
            {gallerySources.length > 1 && (
              <View
                style={{
                  gap: 10,
                  borderTopWidth: 1,
                  borderTopColor: '#F0E6E6',
                  backgroundColor: '#FFFFFF',
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}>
                  {gallerySources.map((_, idx) => (
                    <Pressable
                      key={`dot-${idx}`}
                      onPress={() => scrollToPhoto(idx, gallerySources.length)}
                      hitSlop={6}
                      style={{
                        height: 8,
                        width: idx === safeActiveIndex ? 20 : 8,
                        borderRadius: 4,
                        backgroundColor: idx === safeActiveIndex ? '#A71930' : '#EADDDD',
                      }}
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
                        style={{
                          width: 64,
                          height: 56,
                          overflow: 'hidden',
                          borderRadius: 10,
                          borderWidth: 2,
                          borderColor: active ? '#A71930' : '#EADDDD',
                          backgroundColor: '#FAF6F6',
                        }}>
                        <Image
                          source={src}
                          style={{ width: 60, height: 52 }}
                          resizeMode="cover"
                        />
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            <View
              style={{
                borderTopWidth: 1,
                borderTopColor: '#F3D0D5',
                backgroundColor: '#FCEBED',
                paddingHorizontal: 16,
                paddingVertical: 10,
              }}>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '700',
                  letterSpacing: 0.4,
                  textTransform: 'uppercase',
                  color: '#A71930',
                }}>
                ✓ Exact Location: Captured by GPS ({listing.latitude.toFixed(5)},{' '}
                {listing.longitude.toFixed(5)})
              </Text>
            </View>
          </View>

          <View
            style={{
              gap: 16,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: '#EADDDD',
              backgroundColor: '#FFFFFF',
              padding: isMobile ? 16 : 24,
            }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <View
                style={{
                  borderRadius: 999,
                  backgroundColor: '#FCEBED',
                  paddingHorizontal: 12,
                  paddingVertical: 4,
                }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: '#A71930' }}>
                  {formatCategoryLabel(listing.category)}
                </Text>
              </View>
              <PriceSignalBadge signal={listing.priceSignal} />
            </View>

            <Text
              style={{
                fontSize: isMobile ? 20 : 24,
                fontWeight: '700',
                color: '#242424',
                flexShrink: 1,
              }}>
              {listing.title}
            </Text>

            <View
              style={{
                gap: 6,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: '#F0E6E6',
                backgroundColor: '#FAF6F6',
                padding: 14,
              }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View
                  style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#16A34A' }}
                />
                <Text style={{ flex: 1, flexShrink: 1, fontSize: 13, fontWeight: '700', color: '#242424' }}>
                  Exact Location:{' '}
                  <Text style={{ color: '#A71930' }}>
                    Captured by GPS ({listing.latitude.toFixed(5)}, {listing.longitude.toFixed(5)})
                  </Text>
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View
                  style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#A71930' }}
                />
                <Text style={{ flex: 1, flexShrink: 1, fontSize: 13, fontWeight: '600', color: '#5C5454' }}>
                  Secondary Address: {secondaryAddressText}
                </Text>
              </View>
              {listing.estimatedWalkMinutes !== null && campusLabel && (
                <Text style={{ marginTop: 2, fontSize: 14, fontWeight: '600', color: '#A71930' }}>
                  ~{listing.estimatedWalkMinutes} min walk to {campusLabel}
                </Text>
              )}
            </View>

            <View style={{ borderTopWidth: 1, borderTopColor: '#F0E6E6', paddingTop: 14 }}>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '600',
                  letterSpacing: 0.6,
                  textTransform: 'uppercase',
                  color: '#5C5454',
                }}>
                Monthly Rent
              </Text>
              <Text style={{ marginTop: 4, fontSize: 24, fontWeight: '800', color: '#A71930' }}>
                {formatPaisaToNpr(listing.rentPaisa)}/mo
              </Text>
            </View>

            {hasSpecs && (
              <View style={{ gap: 12, borderTopWidth: 1, borderTopColor: '#F0E6E6', paddingTop: 14 }}>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    letterSpacing: 0.6,
                    textTransform: 'uppercase',
                    color: '#A71930',
                  }}>
                  Room &amp; Facility Specifications
                </Text>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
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
                  <View style={{ gap: 6, paddingTop: 4 }}>
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        letterSpacing: 0.6,
                        textTransform: 'uppercase',
                        color: '#5C5454',
                      }}>
                      Included Facilities
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {details.amenities.map((amenity) => (
                        <View
                          key={amenity}
                          style={{
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: '#F3D0D5',
                            backgroundColor: '#FCEBED',
                            paddingHorizontal: 12,
                            paddingVertical: 5,
                          }}>
                          <Text style={{ fontSize: 12, fontWeight: '600', color: '#A71930' }}>
                            ✓ {amenity}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}

                {details.houseRules && (
                  <View
                    style={{
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: '#EADDDD',
                      backgroundColor: '#FAF6F6',
                      padding: 12,
                    }}>
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        letterSpacing: 0.6,
                        textTransform: 'uppercase',
                        color: '#5C5454',
                      }}>
                      House Rules &amp; Utility Notes
                    </Text>
                    <Text style={{ marginTop: 4, fontSize: 14, lineHeight: 20, color: '#242424' }}>
                      {details.houseRules}
                    </Text>
                  </View>
                )}
              </View>
            )}

            <View style={{ borderTopWidth: 1, borderTopColor: '#F0E6E6', paddingTop: 14 }}>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '600',
                  letterSpacing: 0.6,
                  textTransform: 'uppercase',
                  color: '#5C5454',
                }}>
                Description &amp; Amenities
              </Text>
              <Text style={{ marginTop: 6, fontSize: 14, lineHeight: 22, color: '#242424' }}>
                {listing.description || 'Verified direct owner listing on GharKhoj.'}
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Sticky Bottom Call Owner Bar */}
      <View
        style={{
          position: Platform.OS === 'web' ? ('fixed' as never) : 'absolute',
          left: 0,
          right: 0,
          bottom: Platform.OS === 'web' && isMobile ? 62 : 0,
          zIndex: 20,
          alignItems: 'center',
          borderTopWidth: 1,
          borderTopColor: '#EADDDD',
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: Platform.OS === 'web' ? (isMobile ? 12 : Math.max(insets.bottom, 14)) : 12,
          backgroundColor: 'rgba(255, 255, 255, 0.96)',
        }}>
        <View
          style={{
            width: '100%',
            maxWidth: 768,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}>
          <View style={{ minWidth: 0, flex: 1, flexShrink: 1 }}>
            <Text style={{ fontSize: 12, color: '#5C5454' }}>Owner Phone</Text>
            <Text style={{ fontSize: 16, fontWeight: '700', color: '#242424' }}>
              {listing.maskedPhone}
            </Text>
            {error && <Text style={{ fontSize: 12, fontWeight: '500', color: '#D64550' }}>{error}</Text>}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pressable
              onPress={handleShowOnMap}
              style={{
                minHeight: 44,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: '#A71930',
                backgroundColor: '#FCEBED',
                paddingHorizontal: 14,
                paddingVertical: 10,
              }}>
              <MapPinIcon />
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#A71930' }}>Map</Text>
            </Pressable>
            <Pressable
              disabled={calling}
              onPress={() => void handleCallOwner()}
              style={{
                minHeight: 44,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 12,
                backgroundColor: calling ? '#881326' : '#A71930',
                paddingHorizontal: 18,
                paddingVertical: 10,
              }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>
                {calling ? 'Dialing...' : token ? 'Call Owner' : 'Verify to Call'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Full-Screen Dark Pinch & Button Photo Zoom Modal */}
      <Modal
        visible={zoomModalOpen}
        transparent={false}
        animationType="fade"
        onRequestClose={() => setZoomModalOpen(false)}>
        <View
          style={{
            flex: 1,
            backgroundColor: '#0B0B0C',
            paddingTop: insets.top,
            paddingBottom: insets.bottom,
          }}>
          {/* Top Bar Controls */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 16,
              paddingVertical: 12,
              borderBottomWidth: 1,
              borderBottomColor: 'rgba(255, 255, 255, 0.12)',
            }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>
              {safeModalIndex + 1} / {gallerySources.length} · {Math.round(zoomScale * 100)}%
            </Text>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Pressable
                accessibilityLabel="Zoom out photo"
                onPress={() => adjustZoom(-0.5)}
                style={{
                  minWidth: 44,
                  minHeight: 44,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.25)',
                  backgroundColor: 'rgba(255, 255, 255, 0.12)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text style={{ fontSize: 20, fontWeight: '700', color: '#FFFFFF' }}>−</Text>
              </Pressable>

              <Pressable
                accessibilityLabel="Zoom in photo"
                onPress={() => adjustZoom(0.5)}
                style={{
                  minWidth: 44,
                  minHeight: 44,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.25)',
                  backgroundColor: 'rgba(255, 255, 255, 0.12)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text style={{ fontSize: 20, fontWeight: '700', color: '#FFFFFF' }}>+</Text>
              </Pressable>

              <Pressable
                accessibilityLabel="Close photo viewer"
                onPress={() => {
                  setZoomModalOpen(false);
                  setZoomScale(1);
                }}
                style={{
                  minHeight: 44,
                  borderRadius: 10,
                  backgroundColor: '#A71930',
                  paddingHorizontal: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>Close</Text>
              </Pressable>
            </View>
          </View>

          {/* Zoomable & Pannable Image Viewport */}
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{
              flexGrow: 1,
              alignItems: 'center',
              justifyContent: 'center',
            }}
            maximumZoomScale={4}
            minimumZoomScale={1}
            centerContent
            showsVerticalScrollIndicator={false}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{
                flexGrow: 1,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Image
                source={gallerySources[safeModalIndex]}
                style={{
                  width: width * zoomScale,
                  height: Math.round(Math.min(height * 0.72, width * 0.9) * zoomScale),
                }}
                resizeMode="contain"
              />
            </ScrollView>
          </ScrollView>

          {/* Multi-photo Slide Controls */}
          {gallerySources.length > 1 && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 12,
                paddingHorizontal: 16,
                paddingVertical: 12,
                borderTopWidth: 1,
                borderTopColor: 'rgba(255, 255, 255, 0.12)',
              }}>
              <Pressable
                disabled={safeModalIndex <= 0}
                onPress={() => {
                  setZoomScale(1);
                  setModalPhotoIndex((prev) => Math.max(0, prev - 1));
                }}
                style={{
                  minHeight: 44,
                  borderRadius: 10,
                  paddingHorizontal: 16,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor:
                    safeModalIndex <= 0 ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.18)',
                }}>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: '600',
                    color: safeModalIndex <= 0 ? '#8E8484' : '#FFFFFF',
                  }}>
                  ‹ Previous
                </Text>
              </Pressable>
              <Pressable
                disabled={safeModalIndex >= gallerySources.length - 1}
                onPress={() => {
                  setZoomScale(1);
                  setModalPhotoIndex((prev) => Math.min(gallerySources.length - 1, prev + 1));
                }}
                style={{
                  minHeight: 44,
                  borderRadius: 10,
                  paddingHorizontal: 16,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor:
                    safeModalIndex >= gallerySources.length - 1
                      ? 'rgba(255,255,255,0.08)'
                      : 'rgba(255,255,255,0.18)',
                }}>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: '600',
                    color: safeModalIndex >= gallerySources.length - 1 ? '#8E8484' : '#FFFFFF',
                  }}>
                  Next ›
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
}
