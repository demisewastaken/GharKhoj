import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Image, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/lib/auth';
import { getListingImageSource } from '@/lib/listing-placeholders';
import {
  deleteListing,
  fetchMyListings,
  formatCategoryLabel,
  type RoomListing,
} from '@/lib/listings';
import { formatPaisaToNpr } from '@/lib/money';

export default function MyListingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { token, user } = useAuth();
  const [items, setItems] = useState<RoomListing[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadMine = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const mine = await fetchMyListings(token);
      setItems(mine);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your listings');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadMine();
  }, [loadMine]);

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
      className="flex-1 bg-[#FAF6F6]"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScrollView
        className="flex-1"
        contentContainerClassName={`items-center px-4 pb-12 ${
          Platform.OS === 'web' ? 'pt-24' : 'pt-6'
        }`}>
        <View className="w-full max-w-3xl gap-5">
          <View className="flex-row flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EADDDD] bg-white p-5 shadow-sm">
            <View>
              <Text className="text-xl font-bold text-[#242424]">My Listings</Text>
              <Text className="mt-0.5 text-sm text-[#5C5454]">
                Manage your uploaded rooms, hostels, and verified photos.
              </Text>
            </View>
            {token && (
              <View className="flex-row gap-2">
                <Pressable
                  onPress={() => router.push('/login')}
                  className="rounded-xl border border-[#EADDDD] bg-[#FAF6F6] px-3.5 py-2">
                  <Text className="text-xs font-semibold text-[#242424]">Account</Text>
                </Pressable>
                <Pressable
                  onPress={() => void loadMine()}
                  className="rounded-xl border border-[#EADDDD] bg-white px-3.5 py-2">
                  <Text className="text-xs font-semibold text-[#A71930]">Refresh</Text>
                </Pressable>
              </View>
            )}
          </View>

          {!token || !user ? (
            <View className="items-center gap-4 rounded-2xl border border-[#EADDDD] bg-white p-7 shadow-sm">
              <View className="w-full rounded-xl border border-[#F3D0D5] bg-[#FCEBED] px-4 py-3.5">
                <Text className="text-center text-sm text-[#242424]">
                  Sign in with your Nepali phone number and WhatsApp OTP to manage your listings.
                </Text>
              </View>
              <Pressable
                onPress={() => router.push('/login')}
                className="rounded-xl bg-[#A71930] px-6 py-3">
                <Text className="text-sm font-semibold text-white">Verify Phone Number</Text>
              </Pressable>
            </View>
          ) : (
            <View className="gap-4">
              {error && <Text className="text-sm font-medium text-[#D64550]">{error}</Text>}

              {loading && (
                <Text className="text-sm text-[#5C5454]">Loading your listings...</Text>
              )}

              {!loading && items.length === 0 && (
                <View className="items-center gap-3 rounded-2xl border border-[#EADDDD] bg-white p-7 shadow-sm">
                  <Text className="text-sm text-[#5C5454]">
                    You have not uploaded any listings yet.
                  </Text>
                  <Pressable
                    onPress={() => router.push('/capture')}
                    className="rounded-xl bg-[#A71930] px-5 py-2.5">
                    <Text className="text-sm font-semibold text-white">Post a Room / Hostel</Text>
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
                    className="overflow-hidden rounded-2xl border border-[#EADDDD] bg-white p-4 shadow-sm">
                    <View className="flex-col gap-4 sm:flex-row">
                      <View className="h-44 w-full overflow-hidden rounded-xl border border-[#F0E6E6] bg-[#FAF6F6] sm:w-48">
                        <Image source={imageSource} className="h-full w-full" resizeMode="cover" />
                      </View>
                      <View className="flex-1 justify-between gap-3">
                        <View className="flex-row items-start justify-between gap-3">
                          <View className="flex-1">
                            <View className="self-start rounded-full bg-[#FCEBED] px-2.5 py-0.5">
                              <Text className="text-[11px] font-semibold text-[#A71930]">
                                {formatCategoryLabel(listing.category)}
                              </Text>
                            </View>
                            <Text className="mt-1.5 text-base font-bold text-[#242424]">
                              {listing.title}
                            </Text>
                            <Text className="text-sm text-[#5C5454]">
                              {listing.municipality} · {listing.toleLandmark}
                            </Text>
                          </View>
                          <Text className="text-base font-extrabold text-[#A71930]">
                            {formatPaisaToNpr(listing.rentPaisa)}
                          </Text>
                        </View>

                        {isConfirming ? (
                          <View className="flex-row flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F3D0D5] bg-[#FCEBED] p-3">
                            <Text className="flex-1 text-xs font-medium text-[#242424]">
                              Delete this listing and its stored photo permanently?
                            </Text>
                            <Pressable
                              onPress={() => setConfirmingId(null)}
                              className="rounded-lg border border-[#EADDDD] bg-white px-3 py-1.5">
                              <Text className="text-xs font-semibold text-[#242424]">Cancel</Text>
                            </Pressable>
                            <Pressable
                              disabled={isDeleting}
                              onPress={() => void executeRemove(listing.id)}
                              className="rounded-lg bg-[#A71930] px-3 py-1.5">
                              <Text className="text-xs font-semibold text-white">
                                {isDeleting ? 'Removing...' : 'Confirm Delete'}
                              </Text>
                            </Pressable>
                          </View>
                        ) : (
                          <View className="flex-row justify-end">
                            <Pressable
                              disabled={isDeleting}
                              onPress={() => handleRemovePress(listing)}
                              className="rounded-xl border border-[#F3D0D5] bg-[#FCEBED] px-4 py-2">
                              <Text className="text-xs font-semibold text-[#A71930]">
                                Remove Listing
                              </Text>
                            </Pressable>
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
    </View>
  );
}
