import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Modal,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  PanResponder,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeartIcon } from '@/components/heart-icon';
import { OsmMap } from '@/components/osm-map';
import { PriceSignalBadge } from '@/components/price-signal-badge';
import { RentalEssentialsGrid } from '@/components/rental-essentials-badges';
import { useAuth } from '@/lib/auth';
import {
  callOwnerPhone,
  openWhatsAppInquiry,
  paisaToWholeNpr,
  shareListing,
} from '@/lib/contact-actions';
import { getListingGallerySources } from '@/lib/listing-placeholders';
import {
  type CampusId,
  computeHaversineMeters,
  fetchListingById,
  filterSampleListings,
  formatCategoryPurposeBadge,
  formatDistanceBadge,
  getCampusLabel,
  getSecondaryAddress,
  type ListingContactResult,
  revealListingContact,
  type RoomListing,
} from '@/lib/listings';
import { useListingsCache } from '@/lib/listings-cache';
import { formatListingPrice } from '@/lib/money';
import { useSavedListings } from '@/lib/saved-listings';
import { useUserLocation } from '@/lib/user-location';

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
      }}>
      <Text
        style={{
          fontSize: 11,
          fontWeight: '700',
          letterSpacing: 0.6,
          textTransform: 'uppercase',
          color: '#5C5454',
        }}>
        {label}
      </Text>
      <Text style={{ marginTop: 4, fontSize: 14, fontWeight: '600', color: '#242424' }}>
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

  const rawParams = useLocalSearchParams<{
    id?: string | string[];
    campus?: CampusId | CampusId[];
  }>();
  const listingId = (Array.isArray(rawParams.id) ? rawParams.id[0] : rawParams.id) ?? '';
  const rawCampus = Array.isArray(rawParams.campus) ? rawParams.campus[0] : rawParams.campus;
  const selectedCampus = rawCampus as CampusId | undefined;
  const campusLabel = getCampusLabel(selectedCampus);

  const { token } = useAuth();
  const { getCachedListingById, upsertListings } = useListingsCache();

  // Synchronously hydrate from shared cache so post opening is instant on Android
  const cachedListing = useMemo(
    () => getCachedListingById(listingId),
    [getCachedListingById, listingId],
  );

  const [listing, setListing] = useState<RoomListing | null>(cachedListing);
  const [loading, setLoading] = useState(!cachedListing);
  const [refreshing, setRefreshing] = useState(false);
  const [contact, setContact] = useState<ListingContactResult | null>(null);
  const [revealingContact, setRevealingContact] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setContact(null);
    }
  }, [token]);

  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [measuredGalleryWidth, setMeasuredGalleryWidth] = useState<number | null>(null);
  const mainScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const galleryScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);

  useEffect(() => {
    mainScrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [listingId]);

  const mapListings = useMemo(() => (listing ? [listing] : []), [listing]);
  const mapFocusCoords = useMemo(
    () =>
      listing
        ? {
            latitude: listing.latitude,
            longitude: listing.longitude,
            zoom: 15.5,
          }
        : undefined,
    [listing?.latitude, listing?.longitude],
  );

  // Full-screen cross-platform pinch + pan + double-tap + button zoom lightbox
  const [zoomModalOpen, setZoomModalOpen] = useState(false);
  const [modalPhotoIndex, setModalPhotoIndex] = useState(0);
  const [displayZoom, setDisplayZoom] = useState(1);

  const viewerHeight = Math.max(280, height - 150);
  const viewerDimsRef = useRef({ width, viewerHeight });
  viewerDimsRef.current = { width, viewerHeight };
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const panAnim = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const scaleRef = useRef(1);
  const panRef = useRef({ x: 0, y: 0 });
  const scaleStartRef = useRef(1);
  const panStartRef = useRef({ x: 0, y: 0 });
  const pinchInitialDistRef = useRef<number | null>(null);
  const pinchOccurredRef = useRef(false);
  const lastTapRef = useRef(0);

  const slideWidth = measuredGalleryWidth ?? Math.min(Math.max(width - 32, 260), 768);

  function clampScale(s: number): number {
    return Math.max(1, Math.min(4, Number(s.toFixed(2))));
  }

  function clampPan(x: number, y: number, s: number): { x: number; y: number } {
    if (s <= 1.01) {
      return { x: 0, y: 0 };
    }
    const dims = viewerDimsRef.current;
    const maxX = Math.max(0, ((s - 1) * dims.width) / 2);
    const maxY = Math.max(0, ((s - 1) * dims.viewerHeight) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  }

  function applyZoomLevel(nextScaleRaw: number, animated = true) {
    const nextScale = clampScale(nextScaleRaw);
    const nextPan = clampPan(panRef.current.x, panRef.current.y, nextScale);
    scaleRef.current = nextScale;
    panRef.current = nextPan;
    setDisplayZoom(nextScale);

    if (animated) {
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: nextScale,
          useNativeDriver: true,
          friction: 7,
        }),
        Animated.spring(panAnim, {
          toValue: nextPan,
          useNativeDriver: true,
          friction: 7,
        }),
      ]).start();
    } else {
      scaleAnim.setValue(nextScale);
      panAnim.setValue(nextPan);
    }
  }

  function resetZoom(animated = false) {
    scaleRef.current = 1;
    panRef.current = { x: 0, y: 0 };
    setDisplayZoom(1);
    if (animated) {
      Animated.parallel([
        Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true }),
        Animated.spring(panAnim, { toValue: { x: 0, y: 0 }, useNativeDriver: true }),
      ]).start();
    } else {
      scaleAnim.setValue(1);
      panAnim.setValue({ x: 0, y: 0 });
    }
  }

  const zoomPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        scaleStartRef.current = scaleRef.current;
        panStartRef.current = { ...panRef.current };
        pinchOccurredRef.current = false;

        const touches = evt.nativeEvent.touches;
        if (touches.length >= 2) {
          const dx = touches[0]!.pageX - touches[1]!.pageX;
          const dy = touches[0]!.pageY - touches[1]!.pageY;
          pinchInitialDistRef.current = Math.hypot(dx, dy);
          pinchOccurredRef.current = true;
        } else {
          pinchInitialDistRef.current = null;
        }
      },
      onPanResponderMove: (evt, gestureState) => {
        const touches = evt.nativeEvent.touches;
        if (touches.length >= 2) {
          const dx = touches[0]!.pageX - touches[1]!.pageX;
          const dy = touches[0]!.pageY - touches[1]!.pageY;
          const dist = Math.hypot(dx, dy);
          if (!pinchInitialDistRef.current) {
            pinchInitialDistRef.current = dist;
            scaleStartRef.current = scaleRef.current;
            pinchOccurredRef.current = true;
            return;
          }
          const ratio = dist / Math.max(pinchInitialDistRef.current, 1);
          const nextScale = Math.max(1, Math.min(4, scaleStartRef.current * ratio));
          scaleRef.current = nextScale;
          scaleAnim.setValue(nextScale);
          setDisplayZoom(Number(nextScale.toFixed(2)));
          if (nextScale <= 1.02) {
            panRef.current = { x: 0, y: 0 };
            panAnim.setValue({ x: 0, y: 0 });
          }
          return;
        }

        if (scaleRef.current > 1.02 && !pinchOccurredRef.current) {
          const rawX = panStartRef.current.x + gestureState.dx;
          const rawY = panStartRef.current.y + gestureState.dy;
          const dims = viewerDimsRef.current;
          const maxX = Math.max(0, ((scaleRef.current - 1) * dims.width) / 2);
          const maxY = Math.max(0, ((scaleRef.current - 1) * dims.viewerHeight) / 2);
          const clamped = {
            x: Math.max(-maxX, Math.min(maxX, rawX)),
            y: Math.max(-maxY, Math.min(maxY, rawY)),
          };
          panRef.current = clamped;
          panAnim.setValue(clamped);
        }
      },
      onPanResponderRelease: (_evt, gestureState) => {
        pinchInitialDistRef.current = null;
        if (!pinchOccurredRef.current && Math.abs(gestureState.dx) < 8 && Math.abs(gestureState.dy) < 8) {
          const now = Date.now();
          if (now - lastTapRef.current < 280) {
            lastTapRef.current = 0;
            const target = scaleRef.current > 1.05 ? 1 : 2.5;
            applyZoomLevel(target, true);
          } else {
            lastTapRef.current = now;
          }
        } else if (scaleRef.current <= 1.02) {
          resetZoom(true);
        }
      },
      onPanResponderTerminate: () => {
        pinchInitialDistRef.current = null;
      },
    }),
  ).current;

  useEffect(() => {
    if (cachedListing) {
      setListing(cachedListing);
      setLoading(false);
    }
  }, [cachedListing]);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!listingId) {
        setLoading(false);
        return;
      }
      if (!cachedListing) {
        setLoading(true);
      }
      try {
        const fetched = await fetchListingById(listingId, selectedCampus);
        if (active) {
          setListing(fetched);
          upsertListings([fetched]);
          setActivePhotoIndex(0);
        }
      } catch {
        if (!cachedListing) {
          const fallback = filterSampleListings({ campus: selectedCampus }).find(
            (item) => item.id === listingId,
          );
          if (active) {
            setListing(fallback ?? null);
            setActivePhotoIndex(0);
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [listingId, selectedCampus, cachedListing, upsertListings]);

  const handleRefresh = useCallback(async () => {
    if (!listingId) return;
    setRefreshing(true);
    try {
      const fetched = await fetchListingById(listingId, selectedCampus);
      setListing(fetched);
      upsertListings([fetched]);
    } catch {
      // Keep visible listing data when offline
    } finally {
      setRefreshing(false);
    }
  }, [listingId, selectedCampus, upsertListings]);

  function handleBackPress() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  async function handleRevealContact() {
    if (!listing) return;
    if (!token) {
      router.push('/login');
      return;
    }
    setRevealingContact(true);
    setError(null);
    try {
      const revealed = await revealListingContact(listing.id, token);
      setContact(revealed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reveal owner contact');
    } finally {
      setRevealingContact(false);
    }
  }

  async function handleCallOwner() {
    if (!contact) return;
    setError(null);
    try {
      await callOwnerPhone(contact.phoneE164);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initiate call');
    }
  }

  async function handleWhatsAppOwner() {
    if (!listing || !contact) return;
    setError(null);
    try {
      await openWhatsAppInquiry(contact.phoneE164, {
        title: listing.title,
        price: paisaToWholeNpr(listing.rentPaisa),
        purpose: listing.listingPurpose,
        city: listing.municipality,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open WhatsApp');
    }
  }

  async function handleShare() {
    if (!listing) return;
    setError(null);
    try {
      const status = await shareListing({
        id: listing.id,
        title: listing.title,
        price: paisaToWholeNpr(listing.rentPaisa),
        purpose: listing.listingPurpose,
        city: listing.municipality,
      });
      if (status === 'copied') {
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 2200);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to share listing');
    }
  }

  function handleShowOnMap() {
    if (!listing) return;
    router.push({
      pathname: '/explore',
      params: {
        listingId: String(listing.id),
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
    resetZoom(false);
    setZoomModalOpen(true);
  }

  const rootTopPad = Platform.OS === 'web' ? insets.top : 0;

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#FFF5F5',
          paddingTop: rootTopPad,
        }}>
        <Text style={{ fontSize: 14, color: '#5C5454' }}>Loading listing...</Text>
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
          backgroundColor: '#FFF5F5',
          paddingHorizontal: 24,
          paddingTop: rootTopPad,
        }}>
        <Text style={{ fontSize: 16, fontWeight: '600', color: '#242424' }}>
          Listing not found
        </Text>
        <Pressable
          onPress={handleBackPress}
          style={{
            minHeight: 44,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 12,
            backgroundColor: '#A71930',
            paddingHorizontal: 20,
            paddingVertical: 10,
          }}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: '#FFFFFF' }}>
            ← Back to Listings
          </Text>
        </Pressable>
      </View>
    );
  }

  const gallerySources = getListingGallerySources(listing);
  const { isSaved, toggleSave } = useSavedListings();
  const { coords: userCoords } = useUserLocation();
  const saved = isSaved(listing.id);
  const resolvedDistanceMeters =
    listing.distanceMeters ??
    (userCoords
      ? Math.round(
          computeHaversineMeters(
            listing.latitude,
            listing.longitude,
            userCoords.lat,
            userCoords.lng,
          ),
        )
      : null);
  const distanceBadgeText = formatDistanceBadge(resolvedDistanceMeters);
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

  const galleryHeight = isMobile ? 250 : 320;

  return (
    <View style={{ flex: 1, backgroundColor: '#FFF5F5', paddingTop: rootTopPad }}>
      <ScrollView
        ref={mainScrollRef}
        style={{ flex: 1 }}
        alwaysBounceVertical
        overScrollMode="always"
        nestedScrollEnabled
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor="#A71930"
            colors={['#A71930']}
            progressBackgroundColor="#FFFFFF"
          />
        }
        contentContainerStyle={{
          alignItems: 'center',
          paddingHorizontal: 14,
          paddingTop: Platform.OS === 'web' ? (isMobile ? 80 : 96) : 16,
          paddingBottom: 120,
        }}>
        <View style={{ width: '100%', maxWidth: 768, gap: 16 }}>
          {/* Top Navigation Bar */}
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}>
            <Pressable
              onPress={handleBackPress}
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

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={saved ? 'Remove from saved shortlist' : 'Save listing'}
                onPress={() => void toggleSave(listing.id)}
                style={{
                  minHeight: 44,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: saved ? '#A71930' : '#F3D0D5',
                  backgroundColor: saved ? '#A71930' : '#FFFFFF',
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                }}>
                <HeartIcon
                  filled={saved}
                  size={16}
                  color={saved ? '#FFFFFF' : '#A71930'}
                  innerBg="#FFFFFF"
                />
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: saved ? '#FFFFFF' : '#A71930',
                  }}>
                  {saved ? 'Saved' : 'Save'}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Share listing link"
                onPress={() => void handleShare()}
                style={{
                  minHeight: 44,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: copiedShare ? '#15803D' : '#EADDDD',
                  backgroundColor: copiedShare ? '#ECFDF5' : '#FFFFFF',
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                }}>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: copiedShare ? '#15803D' : '#242424',
                  }}>
                  {copiedShare ? '✓ Copied' : 'Share'}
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
          </View>

          {/* Swipeable Horizontal Multi-Photo Gallery (Tap photo to zoom) */}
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

              {/* Tap photo to zoom Hint Pill */}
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
                  Tap photo to zoom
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

          {/* Full Property Details Card */}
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
                  {formatCategoryPurposeBadge(listing.category, listing.listingPurpose)}
                </Text>
              </View>
              <View
                style={{
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: '#EADDDD',
                  backgroundColor: '#FAF6F6',
                  paddingHorizontal: 12,
                  paddingVertical: 4,
                }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: '#242424' }}>
                  ✓ Live GPS Verified
                </Text>
              </View>
              {distanceBadgeText && (
                <View
                  style={{
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: '#F3D0D5',
                    backgroundColor: '#FCEBED',
                    paddingHorizontal: 12,
                    paddingVertical: 4,
                  }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#A71930' }}>
                    📍 {distanceBadgeText}
                  </Text>
                </View>
              )}
              {listing.listingPurpose !== 'sale' && listing.category !== 'land' && (
                <PriceSignalBadge signal={listing.priceSignal} />
              )}
              {listing.isRented && (
                <View
                  style={{
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: '#FDE68A',
                    backgroundColor: '#FEF3C7',
                    paddingHorizontal: 12,
                    paddingVertical: 4,
                  }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#92400E' }}>
                    {listing.listingPurpose === 'sale' ? 'Sold Out' : 'Rented Out'}
                  </Text>
                </View>
              )}
            </View>

            <Text
              style={{
                fontSize: isMobile ? 20 : 24,
                fontWeight: '700',
                color: '#242424',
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
                <Text
                  style={{
                    flex: 1,
                    flexShrink: 1,
                    fontSize: 13,
                    fontWeight: '700',
                    color: '#242424',
                  }}>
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
                <Text
                  style={{
                    flex: 1,
                    flexShrink: 1,
                    fontSize: 13,
                    fontWeight: '600',
                    color: '#5C5454',
                  }}>
                  Municipality &amp; Ward: {listing.municipality} · {listing.toleLandmark}
                </Text>
              </View>
              {details.secondaryAddress ? (
                <Text style={{ fontSize: 12, fontWeight: '500', color: '#5C5454' }}>
                  Secondary Address: {secondaryAddressText}
                </Text>
              ) : null}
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
                {listing.listingPurpose === 'sale' ? 'Asking Price' : 'Monthly Rent'}
              </Text>
              <Text style={{ marginTop: 4, fontSize: 24, fontWeight: '800', color: '#A71930' }}>
                {formatListingPrice(listing.rentPaisa, listing.listingPurpose)}
              </Text>
              {(listing.areaLabel || listing.roadAccess) && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                  {listing.areaLabel ? (
                    <View
                      style={{
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: '#EADDDD',
                        backgroundColor: '#FAF6F6',
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                      }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#242424' }}>
                        Area: {listing.areaLabel}
                      </Text>
                    </View>
                  ) : null}
                  {listing.roadAccess ? (
                    <View
                      style={{
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: '#EADDDD',
                        backgroundColor: '#FAF6F6',
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                      }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#242424' }}>
                        Road: {listing.roadAccess}
                      </Text>
                    </View>
                  ) : null}
                </View>
              )}
            </View>

            <RentalEssentialsGrid listing={listing} />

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
                  {listing.category === 'house'
                    ? 'House Specifications'
                    : isHostel
                      ? 'Hostel Specifications'
                      : listing.category === 'land'
                        ? 'Plot & Property Notes'
                        : 'Room & Facility Specifications'}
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
                      {listing.category === 'land' || listing.listingPurpose === 'sale'
                        ? 'Notes & Terms'
                        : 'House Rules & Utility Notes'}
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

          {/* Direct Owner Contact & Inquiry Section */}
          <View
            style={{
              gap: 12,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: '#EADDDD',
              backgroundColor: '#FFFFFF',
              padding: isMobile ? 16 : 20,
            }}>
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}>
              <View style={{ flex: 1, flexShrink: 1 }}>
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: '700',
                    letterSpacing: 0.6,
                    textTransform: 'uppercase',
                    color: '#5C5454',
                  }}>
                  Direct Owner Contact
                </Text>
                <Text style={{ marginTop: 4, fontSize: 18, fontWeight: '800', color: '#242424' }}>
                  {contact
                    ? `${contact.ownerName || 'Verified Owner'} • ${contact.phoneDisplay}`
                    : listing.maskedPhone}
                </Text>
              </View>
              {contact && (
                <View
                  style={{
                    borderRadius: 999,
                    backgroundColor: '#ECFDF5',
                    borderWidth: 1,
                    borderColor: '#BBF7D0',
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#15803D' }}>
                    Unlocked
                  </Text>
                </View>
              )}
            </View>

            {error && (
              <Text style={{ fontSize: 13, fontWeight: '500', color: '#D64550' }}>{error}</Text>
            )}

            {listing.isRented ? (
              <View
                style={{
                  minHeight: 48,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: '#EADDDD',
                  backgroundColor: '#F3EFEF',
                  paddingHorizontal: 18,
                  paddingVertical: 12,
                }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#5C5454' }}>
                  {listing.listingPurpose === 'sale' ? 'Already Sold' : 'Already Rented'}
                </Text>
              </View>
            ) : !token ? (
              <Pressable
                onPress={() => router.push('/login')}
                style={{
                  minHeight: 48,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 12,
                  backgroundColor: '#A71930',
                  paddingHorizontal: 18,
                  paddingVertical: 12,
                }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>
                  Verify to Call
                </Text>
              </Pressable>
            ) : !contact ? (
              <Pressable
                disabled={revealingContact}
                onPress={() => void handleRevealContact()}
                style={{
                  minHeight: 48,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  borderRadius: 12,
                  backgroundColor: revealingContact ? '#881326' : '#A71930',
                  paddingHorizontal: 18,
                  paddingVertical: 12,
                }}>
                {revealingContact && <ActivityIndicator size="small" color="#FFFFFF" />}
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>
                  {revealingContact ? 'Revealing Owner Contact...' : 'Reveal Owner Contact'}
                </Text>
              </Pressable>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                <Pressable
                  onPress={() => void handleCallOwner()}
                  style={{
                    minHeight: 48,
                    flex: 1,
                    minWidth: 140,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    backgroundColor: '#A71930',
                    paddingHorizontal: 16,
                    paddingVertical: 12,
                  }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>
                    Call Owner
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleWhatsAppOwner()}
                  style={{
                    minHeight: 48,
                    flex: 1,
                    minWidth: 140,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    backgroundColor: '#15803D',
                    paddingHorizontal: 16,
                    paddingVertical: 12,
                  }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>
                    WhatsApp Inquiry
                  </Text>
                </Pressable>
              </View>
            )}
          </View>

          {/* Embedded OpenStreetMap Pin Preview with + / - Zoom Controls */}
          <View
            style={{
              gap: 12,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: '#EADDDD',
              backgroundColor: '#FFFFFF',
              padding: isMobile ? 14 : 18,
            }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}>
              <View style={{ flex: 1, flexShrink: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#242424' }}>
                  Exact GPS Location on OSM Map
                </Text>
                <Text style={{ fontSize: 12, color: '#5C5454' }}>
                  Use pinch or + / − controls to inspect nearby streets &amp; colleges.
                </Text>
              </View>
              <Pressable
                onPress={handleShowOnMap}
                style={{
                  minHeight: 44,
                  justifyContent: 'center',
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: '#A71930',
                  backgroundColor: '#FCEBED',
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#A71930' }}>
                  Full Map
                </Text>
              </Pressable>
            </View>

            <OsmMap
              listings={mapListings}
              selectedCampus={selectedCampus}
              focusedListingId={listing.id}
              focusCoords={mapFocusCoords}
              height={240}
            />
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
            <Text style={{ fontSize: 12, color: '#5C5454' }} numberOfLines={1}>
              {contact ? contact.ownerName || 'Verified Owner' : 'Owner Phone'}
            </Text>
            <Text style={{ fontSize: 16, fontWeight: '700', color: '#242424' }} numberOfLines={1}>
              {contact ? contact.phoneDisplay : listing.maskedPhone}
            </Text>
            {error && <Text style={{ fontSize: 12, fontWeight: '500', color: '#D64550' }}>{error}</Text>}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {!contact && (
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
            )}
            {listing.isRented ? (
              <View
                style={{
                  minHeight: 44,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: '#EADDDD',
                  backgroundColor: '#F3EFEF',
                  paddingHorizontal: 18,
                  paddingVertical: 10,
                }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#5C5454' }}>
                  Already Rented
                </Text>
              </View>
            ) : !token ? (
              <Pressable
                onPress={() => router.push('/login')}
                style={{
                  minHeight: 44,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 12,
                  backgroundColor: '#A71930',
                  paddingHorizontal: 18,
                  paddingVertical: 10,
                }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>
                  Verify to Call
                </Text>
              </Pressable>
            ) : !contact ? (
              <Pressable
                disabled={revealingContact}
                onPress={() => void handleRevealContact()}
                style={{
                  minHeight: 44,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  borderRadius: 12,
                  backgroundColor: revealingContact ? '#881326' : '#A71930',
                  paddingHorizontal: 18,
                  paddingVertical: 10,
                }}>
                {revealingContact && <ActivityIndicator size="small" color="#FFFFFF" />}
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>
                  {revealingContact ? 'Revealing...' : 'Reveal Contact'}
                </Text>
              </Pressable>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Pressable
                  onPress={() => void handleCallOwner()}
                  style={{
                    minHeight: 44,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    backgroundColor: '#A71930',
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                  }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>Call</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleWhatsAppOwner()}
                  style={{
                    minHeight: 44,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    backgroundColor: '#15803D',
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                  }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>WhatsApp</Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </View>

      {/* Cross-Platform Android + Web Pinch / Pan / Double-Tap / Button Photo Zoom Lightbox */}
      <Modal
        visible={zoomModalOpen}
        transparent={false}
        animationType="fade"
        onRequestClose={() => {
          setZoomModalOpen(false);
          resetZoom(false);
        }}>
        <View
          style={{
            flex: 1,
            backgroundColor: '#0B0B0C',
            paddingTop: insets.top,
            paddingBottom: insets.bottom,
          }}>
          {/* Top Overlay Controls */}
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderBottomWidth: 1,
              borderBottomColor: 'rgba(255, 255, 255, 0.14)',
              zIndex: 10,
            }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>
              {safeModalIndex + 1} / {gallerySources.length} · {Math.round(displayZoom * 100)}%
            </Text>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Pressable
                accessibilityLabel="Zoom out photo"
                onPress={() => applyZoomLevel(scaleRef.current - 0.5, true)}
                style={{
                  minWidth: 44,
                  minHeight: 44,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.25)',
                  backgroundColor: 'rgba(255, 255, 255, 0.14)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text style={{ fontSize: 20, fontWeight: '700', color: '#FFFFFF' }}>−</Text>
              </Pressable>

              <Pressable
                accessibilityLabel="Reset photo zoom"
                onPress={() => resetZoom(true)}
                style={{
                  minWidth: 44,
                  minHeight: 44,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.25)',
                  backgroundColor: 'rgba(255, 255, 255, 0.14)',
                  paddingHorizontal: 10,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>1×</Text>
              </Pressable>

              <Pressable
                accessibilityLabel="Zoom in photo"
                onPress={() => applyZoomLevel(scaleRef.current + 0.5, true)}
                style={{
                  minWidth: 44,
                  minHeight: 44,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.25)',
                  backgroundColor: 'rgba(255, 255, 255, 0.14)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text style={{ fontSize: 20, fontWeight: '700', color: '#FFFFFF' }}>+</Text>
              </Pressable>

              <Pressable
                accessibilityLabel="Close photo viewer"
                onPress={() => {
                  setZoomModalOpen(false);
                  resetZoom(false);
                }}
                style={{
                  minHeight: 44,
                  borderRadius: 10,
                  backgroundColor: '#A71930',
                  paddingHorizontal: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>
                  ✕ Close
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Gesture-Driven Pinch/Pan/Double-Tap Image Viewport */}
          <View
            {...zoomPanResponder.panHandlers}
            style={{
              flex: 1,
              overflow: 'hidden',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Animated.View
              style={{
                transform: [
                  { translateX: panAnim.x },
                  { translateY: panAnim.y },
                  { scale: scaleAnim },
                ],
              }}>
              <Image
                source={gallerySources[safeModalIndex]}
                style={{
                  width,
                  height: viewerHeight,
                }}
                resizeMode="contain"
              />
            </Animated.View>
          </View>

          {/* Bottom Navigation Bar */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: gallerySources.length > 1 ? 'space-between' : 'center',
              gap: 12,
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderTopWidth: 1,
              borderTopColor: 'rgba(255, 255, 255, 0.14)',
            }}>
            {gallerySources.length > 1 ? (
              <>
                <Pressable
                  disabled={safeModalIndex <= 0}
                  onPress={() => {
                    resetZoom(false);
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
                    ‹ Prev
                  </Text>
                </Pressable>
                <Text style={{ fontSize: 11, color: '#D4CECE' }}>
                  Pinch, double-tap, or use + / −
                </Text>
                <Pressable
                  disabled={safeModalIndex >= gallerySources.length - 1}
                  onPress={() => {
                    resetZoom(false);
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
                      color:
                        safeModalIndex >= gallerySources.length - 1 ? '#8E8484' : '#FFFFFF',
                    }}>
                    Next ›
                  </Text>
                </Pressable>
              </>
            ) : (
              <Text style={{ fontSize: 11, color: '#D4CECE' }}>
                Pinch, double-tap, or use + / − to zoom
              </Text>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}
