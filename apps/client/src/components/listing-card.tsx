import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { HeartIcon } from '@/components/heart-icon';
import { PriceSignalBadge } from '@/components/price-signal-badge';
import { RentalEssentialsPills } from '@/components/rental-essentials-badges';
import { useAuth } from '@/lib/auth';
import { callOwnerPhone, openWhatsAppInquiry, paisaToWholeNpr } from '@/lib/contact-actions';
import { getListingImageSource } from '@/lib/listing-placeholders';
import {
  type CampusId,
  computeHaversineMeters,
  formatCategoryPurposeBadge,
  formatDistanceBadge,
  getCampusLabel,
  getListingKeySpecs,
  getSecondaryAddress,
  type ListingContactResult,
  revealListingContact,
  type RoomListing,
} from '@/lib/listings';
import { formatListingPrice } from '@/lib/money';
import { useSavedListings } from '@/lib/saved-listings';
import { useUserLocation } from '@/lib/user-location';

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
  const isHorizontalRow = width >= 768;
  const { token } = useAuth();
  const { isSaved, toggleSave } = useSavedListings();
  const { coords: userCoords } = useUserLocation();
  const [contact, setContact] = useState<ListingContactResult | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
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

  useEffect(() => {
    if (!token) {
      setContact(null);
    }
  }, [token]);

  const { source: imageSource, photoCount } = getListingImageSource(listing);
  const campusLabel = getCampusLabel(selectedCampus);
  const keySpecs = getListingKeySpecs(listing);
  const secondaryAddressText = getSecondaryAddress(listing);

  function openDetail() {
    router.push({
      pathname: '/listing/[id]',
      params: {
        id: String(listing.id),
        ...(selectedCampus ? { campus: selectedCampus } : {}),
      },
    });
  }

  function openOnMap() {
    router.push({
      pathname: '/explore',
      params: {
        listingId: String(listing.id),
        lat: String(listing.latitude),
        lng: String(listing.longitude),
      },
    });
  }

  async function handleRevealContact() {
    if (!token) {
      router.push('/login');
      return;
    }
    setRevealing(true);
    setActionError(null);
    try {
      const revealed = await revealListingContact(listing.id, token);
      setContact(revealed);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to reveal owner contact');
    } finally {
      setRevealing(false);
    }
  }

  async function handleCallOwner() {
    if (!contact) return;
    setActionError(null);
    try {
      await callOwnerPhone(contact.phoneE164);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to open dialer');
    }
  }

  async function handleWhatsApp() {
    if (!contact) return;
    setActionError(null);
    try {
      await openWhatsAppInquiry(contact.phoneE164, {
        title: listing.title,
        price: paisaToWholeNpr(listing.rentPaisa),
        purpose: listing.listingPurpose,
        city: listing.municipality,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to open WhatsApp');
    }
  }

  const ownerSummaryText = contact
    ? `${contact.ownerName || 'Verified Owner'} • ${contact.phoneDisplay}`
    : `Owner: ${listing.maskedPhone}`;

  return (
    <View
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#EADDDD',
        padding: isHorizontalRow ? 16 : 14,
        overflow: 'hidden',
      }}
      className="overflow-hidden rounded-2xl border border-[#EADDDD] bg-white p-3.5 shadow-sm sm:p-4">
      <View
        style={{
          flexDirection: isHorizontalRow ? 'row' : 'column',
          gap: isHorizontalRow ? 16 : 0,
        }}>
        {/* Property Photo Thumbnail (tappable -> detail) + Favorite Heart Overlay */}
        <View
          style={{
            position: 'relative',
            width: isHorizontalRow ? 240 : '100%',
            height: isHorizontalRow ? 192 : 195,
          }}>
          <Pressable
            onPress={openDetail}
            style={{
              width: '100%',
              height: isHorizontalRow ? 192 : 195,
              borderRadius: 12,
              overflow: 'hidden',
              borderWidth: 1,
              borderColor: '#F0E6E6',
              backgroundColor: '#FAF6F6',
            }}>
            <Image
              source={imageSource}
              style={{ width: '100%', height: isHorizontalRow ? 192 : 195, borderRadius: 12 }}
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
                }}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#FFFFFF' }}>
                  {photoCount} Photos
                </Text>
              </View>
            )}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={saved ? 'Remove from saved shortlist' : 'Save listing to shortlist'}
            hitSlop={8}
            onPress={(e) => {
              e.stopPropagation?.();
              void toggleSave(listing.id);
            }}
            style={{
              position: 'absolute',
              top: 10,
              right: 10,
              width: 38,
              height: 38,
              borderRadius: 19,
              backgroundColor: '#FFFFFF',
              borderWidth: 1,
              borderColor: saved ? '#F3D0D5' : '#EADDDD',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 3,
              elevation: 3,
            }}>
            <HeartIcon
              filled={saved}
              size={18}
              color={saved ? '#A71930' : '#1F1A1A'}
              innerBg="#FFFFFF"
            />
          </Pressable>
        </View>

        {/* Listing Details: NEVER use flex: 1 when stacked vertically on mobile (prevents Android Yoga 0px collapse) */}
        <View
          style={
            isHorizontalRow
              ? {
                  flex: 1,
                  flexShrink: 1,
                  minWidth: 0,
                  justifyContent: 'space-between',
                  gap: 10,
                }
              : {
                  width: '100%',
                  paddingTop: 12,
                  gap: 10,
                }
          }>
          <Pressable onPress={openDetail} style={{ gap: 6 }}>
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 6,
              }}>
              <View
                style={{
                  backgroundColor: '#FCEBED',
                  borderRadius: 999,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                }}>
                <Text style={{ fontSize: 11, fontWeight: '600', color: '#A71930' }}>
                  {formatCategoryPurposeBadge(listing.category, listing.listingPurpose)}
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
                }}>
                <Text style={{ fontSize: 11, fontWeight: '600', color: '#242424' }}>
                  ✓ Live GPS Verified
                </Text>
              </View>
              {distanceBadgeText && (
                <View
                  style={{
                    backgroundColor: '#FCEBED',
                    borderWidth: 1,
                    borderColor: '#F3D0D5',
                    borderRadius: 999,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#A71930' }}>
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
                    backgroundColor: '#FEF3C7',
                    borderWidth: 1,
                    borderColor: '#FDE68A',
                    borderRadius: 999,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#92400E' }}>
                    {listing.listingPurpose === 'sale' ? 'Sold Out' : 'Rented Out'}
                  </Text>
                </View>
              )}
            </View>

            <Text
              style={{
                fontSize: isHorizontalRow ? 18 : 17,
                fontWeight: '700',
                lineHeight: 24,
                color: '#242424',
              }}>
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
                  style={{
                    flex: 1,
                    flexShrink: 1,
                    fontSize: 12,
                    fontWeight: '600',
                    color: '#242424',
                  }}>
                  Exact Location: <Text style={{ color: '#A71930' }}>Captured by GPS</Text>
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
                  style={{
                    flex: 1,
                    flexShrink: 1,
                    fontSize: 12,
                    fontWeight: '500',
                    color: '#5C5454',
                  }}
                  numberOfLines={2}>
                  Secondary Address: {secondaryAddressText}
                </Text>
              </View>
            </View>

            {keySpecs.length > 0 && (
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 6,
                  marginTop: 2,
                }}>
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
                    }}>
                    <Text style={{ fontSize: 11, fontWeight: '500', color: '#242424' }}>
                      {spec}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            <RentalEssentialsPills listing={listing} />

            {listing.estimatedWalkMinutes !== null && campusLabel && (
              <Text style={{ fontSize: 12, fontWeight: '600', color: '#A71930' }}>
                ~{listing.estimatedWalkMinutes} min walk to {campusLabel}
              </Text>
            )}

            {listing.description ? (
              <Text
                style={{ fontSize: 13, lineHeight: 19, color: '#5C5454' }}
                numberOfLines={2}>
                {listing.description}
              </Text>
            ) : null}
          </Pressable>

          {!isHorizontalRow ? (
            <View style={{ gap: 10 }}>
              {/* Full-width, high-contrast Rent Row */}
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: 4,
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
                  {formatListingPrice(listing.rentPaisa, listing.listingPurpose)}
                </Text>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: contact ? '600' : '500',
                    color: contact ? '#242424' : '#5C5454',
                    flexShrink: 1,
                    textAlign: 'right',
                  }}
                  numberOfLines={1}>
                  {ownerSummaryText}
                </Text>
              </View>

              {/* Wrapped responsive action buttons */}
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  gap: 8,
                }}>
                <Pressable
                  onPress={openOnMap}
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
                  onPress={openDetail}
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

                {listing.isRented ? (
                  <View
                    style={{
                      minHeight: 44,
                      flexGrow: 1,
                      minWidth: 128,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: '#EADDDD',
                      backgroundColor: '#F3EFEF',
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                    }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#5C5454' }} numberOfLines={1}>
                      {listing.listingPurpose === 'sale' ? 'Already Sold' : 'Already Rented'}
                    </Text>
                  </View>
                ) : !token ? (
                  <Pressable
                    onPress={() => router.push('/login')}
                    style={{
                      minHeight: 44,
                      flexGrow: 1,
                      minWidth: 128,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 12,
                      backgroundColor: '#A71930',
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                    }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }} numberOfLines={1}>
                      Verify to Call
                    </Text>
                  </Pressable>
                ) : !contact ? (
                  <Pressable
                    disabled={revealing}
                    onPress={() => void handleRevealContact()}
                    style={{
                      minHeight: 44,
                      flexGrow: 1,
                      minWidth: 180,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      borderRadius: 12,
                      backgroundColor: revealing ? '#881326' : '#A71930',
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                    }}>
                    {revealing && <ActivityIndicator size="small" color="#FFFFFF" />}
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }} numberOfLines={1}>
                      {revealing ? 'Revealing...' : 'Show Contact / Call / WhatsApp'}
                    </Text>
                  </Pressable>
                ) : (
                  <View style={{ flexDirection: 'row', flexBasis: '100%', gap: 8 }}>
                    <Pressable
                      onPress={() => void handleCallOwner()}
                      style={{
                        minHeight: 44,
                        flex: 1,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: 12,
                        backgroundColor: '#A71930',
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                      }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }} numberOfLines={1}>
                        Call
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void handleWhatsApp()}
                      style={{
                        minHeight: 44,
                        flex: 1,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: 12,
                        backgroundColor: '#15803D',
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                      }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }} numberOfLines={1}>
                        WhatsApp
                      </Text>
                    </Pressable>
                  </View>
                )}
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
              }}>
              <View>
                <Text style={{ fontSize: 11, fontWeight: '500', color: '#5C5454' }}>
                  {listing.listingPurpose === 'sale' ? 'Asking Price' : 'Monthly Rent'}
                </Text>
                <Text style={{ fontSize: 20, fontWeight: '800', color: '#A71930' }}>
                  {formatListingPrice(listing.rentPaisa, listing.listingPurpose)}
                </Text>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: contact ? '600' : '400',
                    color: contact ? '#242424' : '#5C5454',
                  }}>
                  {ownerSummaryText}
                </Text>
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                <Pressable
                  onPress={openOnMap}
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
                  onPress={openDetail}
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
                      paddingHorizontal: 16,
                      paddingVertical: 10,
                    }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#5C5454' }}>
                      {listing.listingPurpose === 'sale' ? 'Already Sold' : 'Already Rented'}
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
                      paddingHorizontal: 16,
                      paddingVertical: 10,
                    }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>
                      Verify to Call
                    </Text>
                  </Pressable>
                ) : !contact ? (
                  <Pressable
                    disabled={revealing}
                    onPress={() => void handleRevealContact()}
                    style={{
                      minHeight: 44,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      borderRadius: 12,
                      backgroundColor: revealing ? '#881326' : '#A71930',
                      paddingHorizontal: 16,
                      paddingVertical: 10,
                    }}>
                    {revealing && <ActivityIndicator size="small" color="#FFFFFF" />}
                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>
                      {revealing ? 'Revealing...' : 'Show Contact / Call / WhatsApp'}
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
                        paddingHorizontal: 16,
                        paddingVertical: 10,
                      }}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>
                        Call
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void handleWhatsApp()}
                      style={{
                        minHeight: 44,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: 12,
                        backgroundColor: '#15803D',
                        paddingHorizontal: 16,
                        paddingVertical: 10,
                      }}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>
                        WhatsApp
                      </Text>
                    </Pressable>
                  </View>
                )}
              </View>
            </View>
          )}

          {actionError && (
            <Text style={{ fontSize: 12, fontWeight: '500', color: '#D64550' }}>{actionError}</Text>
          )}
        </View>
      </View>
    </View>
  );
}
