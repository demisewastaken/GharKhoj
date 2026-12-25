import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeartIcon } from '@/components/heart-icon';
import { ListingCard } from '@/components/listing-card';
import { RentalEssentialsEditor } from '@/components/rental-essentials-editor';
import { TempleSkylineBackdrop } from '@/components/temple-skyline-backdrop';
import { useAuth } from '@/lib/auth';
import { paisaToWholeNpr } from '@/lib/contact-actions';
import { getListingImageSource } from '@/lib/listing-placeholders';
import {
  deleteListing,
  fetchListings,
  fetchMyListings,
  formatCategoryPurposeBadge,
  type ListingPurpose,
  resolveRentalEssentials,
  SAMPLE_LISTINGS,
  type RoomListing,
  updateListing,
  type WaterSupply,
} from '@/lib/listings';
import { useListingsCache } from '@/lib/listings-cache';
import { formatListingPrice, validateListingPriceInput } from '@/lib/money';
import { useSavedListings } from '@/lib/saved-listings';

export default function MyListingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const isHorizontalRow = width >= 768;

  const { token, user } = useAuth();
  const { upsertListings } = useListingsCache();
  const { savedIds, savedListings, loading: savedLoading, refreshSaved } = useSavedListings();
  const [activeTab, setActiveTab] = useState<'saved' | 'mine'>(token ? 'mine' : 'saved');
  const [items, setItems] = useState<RoomListing[]>([]);
  const [guestCatalog, setGuestCatalog] = useState<RoomListing[]>(SAMPLE_LISTINGS);
  const [guestCatalogLoading, setGuestCatalogLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [togglingRentId, setTogglingRentId] = useState<string | null>(null);
  const [editingListing, setEditingListing] = useState<RoomListing | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPurpose, setEditPurpose] = useState<ListingPurpose>('rent');
  const [editAreaLabel, setEditAreaLabel] = useState('');
  const [editRoadAccess, setEditRoadAccess] = useState('');
  const [editRentNpr, setEditRentNpr] = useState('');
  const [editSecondaryAddress, setEditSecondaryAddress] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editWaterSupply, setEditWaterSupply] = useState<WaterSupply>('24_7');
  const [editHasInverter, setEditHasInverter] = useState(false);
  const [editHasBikeParking, setEditHasBikeParking] = useState(false);
  const [editCurfewTime, setEditCurfewTime] = useState<string | null>('No Curfew');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  function openEditModal(listing: RoomListing) {
    const essentials = resolveRentalEssentials(listing);
    setEditingListing(listing);
    setEditTitle(listing.title);
    setEditPurpose(
      listing.listingPurpose ?? (listing.category === 'land' ? 'sale' : 'rent'),
    );
    setEditAreaLabel(listing.areaLabel ?? '');
    setEditRoadAccess(listing.roadAccess ?? '');
    setEditRentNpr(String(paisaToWholeNpr(listing.rentPaisa)));
    setEditSecondaryAddress(listing.details?.secondaryAddress ?? listing.toleLandmark ?? '');
    setEditDescription(listing.description ?? '');
    setEditWaterSupply(essentials.waterSupply);
    setEditHasInverter(essentials.hasInverter);
    setEditHasBikeParking(essentials.hasBikeParking);
    setEditCurfewTime(essentials.curfewTime ?? 'No Curfew');
    setEditError(null);
  }

  async function handleToggleRented(listing: RoomListing) {
    if (!token) return;
    setTogglingRentId(listing.id);
    setError(null);
    try {
      const updated = await updateListing(
        listing.id,
        { isRented: !listing.isRented },
        token,
      );
      setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      upsertListings([updated]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update availability');
    } finally {
      setTogglingRentId(null);
    }
  }

  async function handleSaveEdit() {
    if (!editingListing || !token) return;
    const trimmedTitle = editTitle.trim();
    if (trimmedTitle.length < 3) {
      setEditError('Title must be at least 3 characters.');
      return;
    }
    const activeEditPurpose: ListingPurpose =
      editingListing.category === 'house' || editingListing.category === 'land'
        ? editPurpose
        : 'rent';
    const priceValidation = validateListingPriceInput(editRentNpr, activeEditPurpose);
    if (!priceValidation.paisa || priceValidation.error) {
      setEditError(priceValidation.error);
      return;
    }
    const parsedRentPaisa = priceValidation.paisa;

    setSavingEdit(true);
    setEditError(null);
    try {
      const updated = await updateListing(
        editingListing.id,
        {
          title: trimmedTitle,
          ...(editingListing.category === 'house' || editingListing.category === 'land'
            ? {
                listingPurpose: editPurpose,
                areaLabel: editAreaLabel.trim() || null,
                roadAccess: editRoadAccess.trim() || null,
              }
            : {}),
          rentPaisa: parsedRentPaisa,
          secondaryAddress: editSecondaryAddress.trim(),
          description: editDescription.trim(),
          waterSupply: editWaterSupply,
          hasInverter: editHasInverter,
          hasBikeParking: editHasBikeParking,
          curfewTime: editingListing.category === 'land' ? null : editCurfewTime,
        },
        token,
      );
      setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      upsertListings([updated]);
      setEditingListing(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to save listing updates');
    } finally {
      setSavingEdit(false);
    }
  }

  const loadMine = useCallback(async () => {
    if (!token) {
      setItems([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const mine = await fetchMyListings(token);
      setItems(mine);
      upsertListings(mine);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your listings');
    } finally {
      setLoading(false);
    }
  }, [token, upsertListings]);

  const loadGuestCatalog = useCallback(async () => {
    if (token || savedIds.length === 0) {
      return;
    }
    setGuestCatalogLoading(true);
    try {
      const remote = await fetchListings({ limit: 50 });
      setGuestCatalog(remote);
      upsertListings(remote);
    } catch {
      // Fall back to bundled sample listings when offline.
    } finally {
      setGuestCatalogLoading(false);
    }
  }, [savedIds.length, token, upsertListings]);

  useEffect(() => {
    void loadMine();
  }, [loadMine]);

  useEffect(() => {
    void loadGuestCatalog();
  }, [loadGuestCatalog]);

  const handlePullRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      if (activeTab === 'saved') {
        if (token) {
          await refreshSaved();
        } else {
          await loadGuestCatalog();
        }
      } else {
        await loadMine();
      }
    } finally {
      setRefreshing(false);
    }
  }, [activeTab, loadGuestCatalog, loadMine, refreshSaved, token]);

  const displayedSavedListings: RoomListing[] = (() => {
    if (token && user) {
      return savedListings;
    }
    const byId = new Map<string, RoomListing>();
    for (const item of SAMPLE_LISTINGS) {
      byId.set(item.id, item);
    }
    for (const item of guestCatalog) {
      byId.set(item.id, item);
    }
    return savedIds
      .map((id) => byId.get(id))
      .filter((item): item is RoomListing => Boolean(item));
  })();

  async function executeRemove(listingId: string) {
    if (!token) return;
    setDeletingId(listingId);
    setError(null);
    try {
      await deleteListing(token, listingId);
      setItems((prev) => prev.filter((item) => item.id !== listingId));
      setConfirmingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove listing');
    } finally {
      setDeletingId(null);
    }
  }

  function handleRemovePress(listing: RoomListing) {
    if (Platform.OS === 'web') {
      setConfirmingId(listing.id);
      return;
    }

    Alert.alert(
      'Remove Listing',
      `Delete "${listing.title}" and its stored photo permanently?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove Listing',
          style: 'destructive',
          onPress: () => void executeRemove(listing.id),
        },
      ],
    );
  }

  return (
    <View
      style={{
        position: 'relative',
        flex: 1,
        backgroundColor: '#FFF5F5',
        paddingTop: Platform.OS === 'web' ? insets.top : 0,
      }}>
      <TempleSkylineBackdrop />
      <ScrollView
        style={{ flex: 1, zIndex: 1 }}
        alwaysBounceVertical
        overScrollMode="always"
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handlePullRefresh()}
            tintColor="#A71930"
            colors={['#A71930']}
            progressBackgroundColor="#FFFFFF"
          />
        }
        contentContainerStyle={{
          alignItems: 'center',
          paddingHorizontal: 14,
          paddingTop: Platform.OS === 'web' ? (isMobile ? 80 : 96) : 16,
          paddingBottom: 110,
        }}>
        <View
          className="mx-auto w-full max-w-[760px]"
          style={{ width: '100%', maxWidth: 760, alignSelf: 'center', zIndex: 1, gap: 16 }}>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: '#EADDDD',
              backgroundColor: '#FFFFFF',
              padding: 16,
            }}>
            <View style={{ minWidth: 200, flex: 1, flexShrink: 1 }}>
              <Text style={{ fontSize: isMobile ? 18 : 20, fontWeight: '700', color: '#242424' }}>
                My Shortlist &amp; Listings
              </Text>
              <Text style={{ marginTop: 2, fontSize: isMobile ? 12 : 14, color: '#5C5454' }}>
                View your saved rooms or manage your uploaded listings and verified photos.
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {token && (
                <Pressable
                  onPress={() => router.push('/login')}
                  style={{
                    minHeight: 44,
                    justifyContent: 'center',
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#EADDDD',
                    backgroundColor: '#FAF6F6',
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                  }}>
                  <Text style={{ fontSize: 12, fontWeight: '600', color: '#242424' }}>Account</Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => {
                  if (activeTab === 'saved') {
                    if (token) {
                      void refreshSaved();
                    } else {
                      void loadGuestCatalog();
                    }
                  } else {
                    void loadMine();
                  }
                }}
                style={{
                  minHeight: 44,
                  justifyContent: 'center',
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: '#EADDDD',
                  backgroundColor: '#FFFFFF',
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: '#A71930' }}>Refresh</Text>
              </Pressable>
            </View>
          </View>

          {/* Segmented Section Tabs: Saved Shortlist | My Uploaded */}
          <View
            style={{
              flexDirection: 'row',
              borderRadius: 16,
              borderWidth: 1,
              borderColor: '#EADDDD',
              backgroundColor: '#FFFFFF',
              padding: 6,
              gap: 6,
            }}>
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === 'saved' }}
              onPress={() => setActiveTab('saved')}
              style={{
                minHeight: 44,
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                borderRadius: 12,
                paddingHorizontal: 10,
                paddingVertical: 8,
                backgroundColor: activeTab === 'saved' ? '#A71930' : 'transparent',
              }}>
              <HeartIcon
                filled={activeTab === 'saved' || savedIds.length > 0}
                size={15}
                color={activeTab === 'saved' ? '#FFFFFF' : '#A71930'}
                innerBg="#FFFFFF"
              />
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: '700',
                  color: activeTab === 'saved' ? '#FFFFFF' : '#242424',
                }}>
                Saved Shortlist ({savedIds.length})
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === 'mine' }}
              onPress={() => setActiveTab('mine')}
              style={{
                minHeight: 44,
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 12,
                paddingHorizontal: 10,
                paddingVertical: 8,
                backgroundColor: activeTab === 'mine' ? '#A71930' : 'transparent',
              }}>
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: '700',
                  color: activeTab === 'mine' ? '#FFFFFF' : '#242424',
                }}>
                My Uploaded ({token ? items.length : 0})
              </Text>
            </Pressable>
          </View>

          {activeTab === 'saved' ? (
            <View style={{ gap: 14 }}>
              {(!token || !user) && (
                <View
                  style={{
                    flexDirection: isHorizontalRow ? 'row' : 'column',
                    alignItems: isHorizontalRow ? 'center' : 'stretch',
                    justifyContent: 'space-between',
                    gap: 10,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: '#F3D0D5',
                    backgroundColor: '#FCEBED',
                    paddingHorizontal: 14,
                    paddingVertical: 12,
                  }}>
                  <Text style={{ flex: 1, fontSize: 12, fontWeight: '500', color: '#242424' }}>
                    {savedIds.length > 0
                      ? 'Shortlist saved on this device. Sign in to sync across web & Android.'
                      : 'Save rooms with the heart icon while browsing, or sign in to sync your shortlist.'}
                  </Text>
                  <Pressable
                    onPress={() => router.push('/login')}
                    style={{
                      minHeight: 40,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 10,
                      backgroundColor: '#A71930',
                      paddingHorizontal: 14,
                      paddingVertical: 8,
                    }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>
                      Sign In
                    </Text>
                  </Pressable>
                </View>
              )}

              {(savedLoading || guestCatalogLoading) && displayedSavedListings.length === 0 ? (
                <Text style={{ fontSize: 14, color: '#5C5454' }}>Loading saved shortlist...</Text>
              ) : displayedSavedListings.length === 0 ? (
                <View
                  style={{
                    alignItems: 'center',
                    gap: 12,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: '#EADDDD',
                    backgroundColor: '#FFFFFF',
                    padding: 24,
                  }}>
                  <Text style={{ textAlign: 'center', fontSize: 14, color: '#5C5454' }}>
                    Your saved shortlist is empty. Tap the heart icon on any room or hostel to save
                    it here.
                  </Text>
                  <Pressable
                    onPress={() => router.replace('/')}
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
                      Browse Listings
                    </Text>
                  </Pressable>
                </View>
              ) : (
                displayedSavedListings.map((listing) => (
                  <ListingCard key={listing.id} listing={listing} />
                ))
              )}
            </View>
          ) : !token || !user ? (
            <View
              style={{
                alignItems: 'center',
                gap: 16,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: '#EADDDD',
                backgroundColor: '#FFFFFF',
                padding: 24,
              }}>
              <View
                style={{
                  width: '100%',
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: '#F3D0D5',
                  backgroundColor: '#FCEBED',
                  paddingHorizontal: 16,
                  paddingVertical: 14,
                }}>
                <Text style={{ textAlign: 'center', fontSize: 14, color: '#242424' }}>
                  Sign in with your Nepali phone number and WhatsApp OTP to manage your listings.
                </Text>
              </View>
              <Pressable
                onPress={() => router.push('/login')}
                style={{
                  minHeight: 44,
                  width: '100%',
                  maxWidth: 320,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 12,
                  backgroundColor: '#A71930',
                  paddingHorizontal: 24,
                  paddingVertical: 12,
                }}>
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#FFFFFF' }}>
                  Verify Phone Number
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ gap: 16 }}>
              {error && (
                <View
                  style={{
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#F3D0D5',
                    backgroundColor: '#FCEBED',
                    paddingHorizontal: 16,
                    paddingVertical: 12,
                  }}>
                  <Text style={{ fontSize: 14, fontWeight: '500', color: '#A71930' }}>{error}</Text>
                </View>
              )}

              {loading && (
                <Text style={{ fontSize: 14, color: '#5C5454' }}>Loading your listings...</Text>
              )}

              {!loading && items.length === 0 && (
                <View
                  style={{
                    alignItems: 'center',
                    gap: 12,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: '#EADDDD',
                    backgroundColor: '#FFFFFF',
                    padding: 24,
                  }}>
                  <Text style={{ textAlign: 'center', fontSize: 14, color: '#5C5454' }}>
                    You have not uploaded any listings yet.
                  </Text>
                  <Pressable
                    onPress={() => router.push('/capture')}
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
                      Post a Room / Hostel
                    </Text>
                  </Pressable>
                </View>
              )}

              {items.map((listing) => {
                const { source: imageSource } = getListingImageSource(listing);
                const isConfirming = confirmingId === listing.id;
                const isDeleting = deletingId === listing.id;

                return (
                  <View
                    key={listing.id}
                    style={{
                      overflow: 'hidden',
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: '#EADDDD',
                      backgroundColor: '#FFFFFF',
                      padding: 14,
                    }}>
                    <View
                      style={{
                        flexDirection: isHorizontalRow ? 'row' : 'column',
                        gap: isHorizontalRow ? 14 : 0,
                      }}>
                      <View
                        style={{
                          width: isHorizontalRow ? 192 : '100%',
                          height: isHorizontalRow ? 176 : 195,
                          borderRadius: 12,
                          overflow: 'hidden',
                          borderWidth: 1,
                          borderColor: '#F0E6E6',
                          backgroundColor: '#FAF6F6',
                        }}>
                        <Image
                          source={imageSource}
                          style={{
                            width: '100%',
                            height: isHorizontalRow ? 176 : 195,
                            borderRadius: 12,
                          }}
                          resizeMode="cover"
                        />
                      </View>
                      <View
                        style={
                          isHorizontalRow
                            ? {
                                flex: 1,
                                flexShrink: 1,
                                minWidth: 0,
                                justifyContent: 'space-between',
                                gap: 12,
                              }
                            : {
                                width: '100%',
                                paddingTop: 12,
                                gap: 12,
                              }
                        }>
                        <View style={{ gap: 6 }}>
                          <View
                            style={{
                              flexDirection: 'row',
                              flexWrap: 'wrap',
                              alignItems: 'center',
                              gap: 6,
                            }}>
                            <View
                              style={{
                                borderRadius: 999,
                                backgroundColor: '#FCEBED',
                                paddingHorizontal: 10,
                                paddingVertical: 3,
                              }}>
                              <Text style={{ fontSize: 11, fontWeight: '600', color: '#A71930' }}>
                                {formatCategoryPurposeBadge(
                                  listing.category,
                                  listing.listingPurpose,
                                )}
                              </Text>
                            </View>
                            <View
                              style={{
                                borderRadius: 999,
                                borderWidth: 1,
                                borderColor: listing.isRented ? '#FDE68A' : '#BBF7D0',
                                backgroundColor: listing.isRented ? '#FEF3C7' : '#DCFCE7',
                                paddingHorizontal: 10,
                                paddingVertical: 3,
                              }}>
                              <Text
                                style={{
                                  fontSize: 11,
                                  fontWeight: '700',
                                  color: listing.isRented ? '#92400E' : '#15803D',
                                }}>
                                {listing.isRented
                                  ? listing.listingPurpose === 'sale'
                                    ? 'Sold Out'
                                    : 'Rented Out'
                                  : 'Available'}
                              </Text>
                            </View>
                          </View>
                          <Text
                            style={{
                              fontSize: 16,
                              fontWeight: '700',
                              color: '#242424',
                              flexShrink: 1,
                            }}>
                            {listing.title}
                          </Text>
                          <Text style={{ fontSize: 13, color: '#5C5454', flexShrink: 1 }}>
                            {listing.municipality} · {listing.toleLandmark}
                          </Text>
                          <Text
                            style={{
                              marginTop: 2,
                              fontSize: 18,
                              fontWeight: '800',
                              color: '#A71930',
                            }}>
                            {formatListingPrice(listing.rentPaisa, listing.listingPurpose)}
                          </Text>
                        </View>

                        {isConfirming ? (
                          <View
                            style={{
                              flexDirection: 'row',
                              flexWrap: 'wrap',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                              borderRadius: 12,
                              borderWidth: 1,
                              borderColor: '#F3D0D5',
                              backgroundColor: '#FCEBED',
                              padding: 12,
                            }}>
                            <Text
                              style={{
                                minWidth: 180,
                                flex: 1,
                                fontSize: 12,
                                fontWeight: '500',
                                color: '#242424',
                              }}>
                              Delete this listing and its stored photo permanently?
                            </Text>
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                              <Pressable
                                onPress={() => setConfirmingId(null)}
                                style={{
                                  minHeight: 44,
                                  justifyContent: 'center',
                                  borderRadius: 8,
                                  borderWidth: 1,
                                  borderColor: '#EADDDD',
                                  backgroundColor: '#FFFFFF',
                                  paddingHorizontal: 14,
                                  paddingVertical: 8,
                                }}>
                                <Text style={{ fontSize: 12, fontWeight: '600', color: '#242424' }}>
                                  Cancel
                                </Text>
                              </Pressable>
                              <Pressable
                                disabled={isDeleting}
                                onPress={() => void executeRemove(listing.id)}
                                style={{
                                  minHeight: 44,
                                  justifyContent: 'center',
                                  borderRadius: 8,
                                  backgroundColor: '#A71930',
                                  paddingHorizontal: 14,
                                  paddingVertical: 8,
                                }}>
                                <Text style={{ fontSize: 12, fontWeight: '600', color: '#FFFFFF' }}>
                                  {isDeleting ? 'Removing...' : 'Confirm Delete'}
                                </Text>
                              </Pressable>
                            </View>
                          </View>
                        ) : (
                          <View style={{ gap: 8 }}>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                              <Pressable
                                disabled={togglingRentId === listing.id || isDeleting}
                                onPress={() => void handleToggleRented(listing)}
                                style={{
                                  minHeight: 44,
                                  flex: 1,
                                  minWidth: 132,
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: 6,
                                  borderRadius: 12,
                                  borderWidth: 1,
                                  borderColor: listing.isRented ? '#BBF7D0' : '#FDE68A',
                                  backgroundColor: listing.isRented ? '#DCFCE7' : '#FEF3C7',
                                  paddingHorizontal: 12,
                                  paddingVertical: 8,
                                }}>
                                {togglingRentId === listing.id && (
                                  <ActivityIndicator
                                    size="small"
                                    color={listing.isRented ? '#15803D' : '#92400E'}
                                  />
                                )}
                                <Text
                                  style={{
                                    fontSize: 12,
                                    fontWeight: '700',
                                    color: listing.isRented ? '#15803D' : '#92400E',
                                  }}>
                                  {listing.isRented
                                    ? 'Mark as Available'
                                    : listing.listingPurpose === 'sale'
                                      ? 'Mark as Sold'
                                      : 'Mark as Rented'}
                                </Text>
                              </Pressable>

                              <Pressable
                                disabled={isDeleting}
                                onPress={() => openEditModal(listing)}
                                style={{
                                  minHeight: 44,
                                  flex: 1,
                                  minWidth: 118,
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  borderRadius: 12,
                                  borderWidth: 1,
                                  borderColor: '#EADDDD',
                                  backgroundColor: '#FFFFFF',
                                  paddingHorizontal: 12,
                                  paddingVertical: 8,
                                }}>
                                <Text style={{ fontSize: 12, fontWeight: '700', color: '#242424' }}>
                                  Edit Details
                                </Text>
                              </Pressable>
                            </View>

                            <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
                              <Pressable
                                disabled={isDeleting}
                                onPress={() => handleRemovePress(listing)}
                                style={{
                                  minHeight: 44,
                                  width: !isHorizontalRow ? '100%' : undefined,
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  borderRadius: 12,
                                  borderWidth: 1,
                                  borderColor: '#F3D0D5',
                                  backgroundColor: '#FCEBED',
                                  paddingHorizontal: 16,
                                  paddingVertical: 8,
                                }}>
                                <Text style={{ fontSize: 12, fontWeight: '600', color: '#A71930' }}>
                                  Remove Listing
                                </Text>
                              </Pressable>
                            </View>
                          </View>
                        )}
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Edit Details Modal (GPS & live camera photos remain locked) */}
      <Modal
        visible={editingListing !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!savingEdit) setEditingListing(null);
        }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{
            flex: 1,
            backgroundColor: 'rgba(20, 16, 16, 0.55)',
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 16,
            paddingTop: insets.top,
            paddingBottom: insets.bottom,
          }}>
          <View
            style={{
              width: '100%',
              maxWidth: 520,
              maxHeight: '90%',
              borderRadius: 18,
              borderWidth: 1,
              borderColor: '#EADDDD',
              backgroundColor: '#FFFFFF',
              padding: 18,
              gap: 12,
            }}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: 12 }}>
              <View>
                <Text style={{ fontSize: 18, fontWeight: '700', color: '#242424' }}>
                  Edit Listing Details
                </Text>
                <View
                  style={{
                    marginTop: 8,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: '#F3D0D5',
                    backgroundColor: '#FCEBED',
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                  }}>
                  <Text style={{ fontSize: 12, fontWeight: '600', color: '#A71930' }}>
                    🔒 Live GPS &amp; camera photos stay locked for verification
                  </Text>
                </View>
              </View>

              <View style={{ gap: 4 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: '#5C5454' }}>Title</Text>
                <TextInput
                  value={editTitle}
                  onChangeText={setEditTitle}
                  placeholder="Listing title"
                  placeholderTextColor="#8E8484"
                  maxLength={120}
                  style={{
                    minHeight: 44,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#EADDDD',
                    backgroundColor: '#FAF6F6',
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    fontSize: 14,
                    color: '#242424',
                  }}
                />
              </View>

              {(editingListing?.category === 'house' || editingListing?.category === 'land') && (
                <View style={{ gap: 10 }}>
                  <View style={{ gap: 4 }}>
                    <Text style={{ fontSize: 12, fontWeight: '600', color: '#5C5454' }}>
                      Listing Purpose
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {(
                        [
                          { id: 'rent', label: 'For Rent' },
                          { id: 'sale', label: 'For Sale' },
                        ] as const
                      ).map((opt) => {
                        const active = editPurpose === opt.id;
                        return (
                          <Pressable
                            key={opt.id}
                            onPress={() => setEditPurpose(opt.id)}
                            style={{
                              minHeight: 42,
                              flex: 1,
                              alignItems: 'center',
                              justifyContent: 'center',
                              borderRadius: 12,
                              borderWidth: 1,
                              borderColor: active ? '#A71930' : '#EADDDD',
                              backgroundColor: active ? '#A71930' : '#FAF6F6',
                            }}>
                            <Text
                              style={{
                                fontSize: 13,
                                fontWeight: '700',
                                color: active ? '#FFFFFF' : '#242424',
                              }}>
                              {opt.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={{ fontSize: 12, fontWeight: '600', color: '#5C5454' }}>
                        Area (e.g., 4.5 Aana)
                      </Text>
                      <TextInput
                        value={editAreaLabel}
                        onChangeText={setEditAreaLabel}
                        placeholder="e.g., 4.5 Aana"
                        placeholderTextColor="#8E8484"
                        maxLength={40}
                        style={{
                          minHeight: 44,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: '#EADDDD',
                          backgroundColor: '#FAF6F6',
                          paddingHorizontal: 12,
                          paddingVertical: 10,
                          fontSize: 14,
                          color: '#242424',
                        }}
                      />
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={{ fontSize: 12, fontWeight: '600', color: '#5C5454' }}>
                        Road Access
                      </Text>
                      <TextInput
                        value={editRoadAccess}
                        onChangeText={setEditRoadAccess}
                        placeholder="e.g., 13 ft pitched"
                        placeholderTextColor="#8E8484"
                        maxLength={60}
                        style={{
                          minHeight: 44,
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: '#EADDDD',
                          backgroundColor: '#FAF6F6',
                          paddingHorizontal: 12,
                          paddingVertical: 10,
                          fontSize: 14,
                          color: '#242424',
                        }}
                      />
                    </View>
                  </View>
                </View>
              )}

              <View style={{ gap: 4 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: '#5C5454' }}>
                  {editPurpose === 'sale' ? 'Total Asking Price (Rs.)' : 'Monthly Rent (Rs.)'}
                </Text>
                <TextInput
                  value={editRentNpr}
                  onChangeText={setEditRentNpr}
                  keyboardType="numeric"
                  placeholder={editPurpose === 'sale' ? 'e.g., 28500000' : 'e.g., 12000'}
                  placeholderTextColor="#8E8484"
                  style={{
                    minHeight: 44,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#EADDDD',
                    backgroundColor: '#FAF6F6',
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    fontSize: 14,
                    color: '#242424',
                  }}
                />
              </View>

              <View style={{ gap: 4 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: '#5C5454' }}>
                  Secondary Address / Landmark
                </Text>
                <TextInput
                  value={editSecondaryAddress}
                  onChangeText={setEditSecondaryAddress}
                  placeholder="Tole, gate, or nearby landmark"
                  placeholderTextColor="#8E8484"
                  maxLength={160}
                  style={{
                    minHeight: 44,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#EADDDD',
                    backgroundColor: '#FAF6F6',
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    fontSize: 14,
                    color: '#242424',
                  }}
                />
              </View>

              <View style={{ gap: 4 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: '#5C5454' }}>
                  Description
                </Text>
                <TextInput
                  value={editDescription}
                  onChangeText={setEditDescription}
                  placeholder="Room features, water schedule, rules..."
                  placeholderTextColor="#8E8484"
                  multiline
                  maxLength={1000}
                  style={{
                    minHeight: 88,
                    textAlignVertical: 'top',
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#EADDDD',
                    backgroundColor: '#FAF6F6',
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    fontSize: 14,
                    color: '#242424',
                  }}
                />
              </View>

              <RentalEssentialsEditor
                category={editingListing?.category}
                listingPurpose={
                  editingListing?.category === 'house' || editingListing?.category === 'land'
                    ? editPurpose
                    : 'rent'
                }
                waterSupply={editWaterSupply}
                onChangeWaterSupply={setEditWaterSupply}
                hasInverter={editHasInverter}
                onToggleInverter={() => setEditHasInverter((prev) => !prev)}
                hasBikeParking={editHasBikeParking}
                onToggleBikeParking={() => setEditHasBikeParking((prev) => !prev)}
                curfewTime={editCurfewTime}
                onChangeCurfewTime={setEditCurfewTime}
              />

              {editError && (
                <Text style={{ fontSize: 12, fontWeight: '600', color: '#D64550' }}>
                  {editError}
                </Text>
              )}

              <View style={{ flexDirection: 'row', gap: 10, paddingTop: 4 }}>
                <Pressable
                  disabled={savingEdit}
                  onPress={() => setEditingListing(null)}
                  style={{
                    minHeight: 44,
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#EADDDD',
                    backgroundColor: '#FAF6F6',
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                  }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#242424' }}>Cancel</Text>
                </Pressable>
                <Pressable
                  disabled={savingEdit}
                  onPress={() => void handleSaveEdit()}
                  style={{
                    minHeight: 44,
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    borderRadius: 12,
                    backgroundColor: savingEdit ? '#881326' : '#A71930',
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                  }}>
                  {savingEdit && <ActivityIndicator size="small" color="#FFFFFF" />}
                  <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>
                    {savingEdit ? 'Saving...' : 'Save Changes'}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
