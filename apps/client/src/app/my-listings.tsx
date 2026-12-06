import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Image, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/lib/auth';
import {
  deleteListing,
  fetchMyListings,
  formatCategoryLabel,
  resolvePhotoUrl,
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
      className="flex-1 bg-slate-50 dark:bg-slate-950"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScrollView className="flex-1" contentContainerClassName="items-center px-4 pt-20 pb-12">
        <View className="w-full max-w-3xl gap-5">
          <View className="flex-row items-center justify-between">
            <View>
              <Text className="text-xl font-bold text-slate-900 dark:text-white">My Listings</Text>
              <Text className="text-sm text-slate-600 dark:text-slate-300">
                Manage your uploaded rooms, hostels, and verified photos.
              </Text>
            </View>
            {token && (
              <View className="flex-row gap-2">
                <Pressable
                  onPress={() => router.push('/login')}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 dark:border-slate-800 dark:bg-slate-900">
                  <Text className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Account
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void loadMine()}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 dark:border-slate-800 dark:bg-slate-900">
                  <Text className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Refresh
                  </Text>
                </Pressable>
              </View>
            )}
          </View>

          {!token || !user ? (
            <View className="items-center gap-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <Text className="text-center text-sm text-slate-600 dark:text-slate-300">
                Sign in with your Nepali phone number and WhatsApp OTP to manage your listings.
              </Text>
              <Pressable
                onPress={() => router.push('/login')}
                className="rounded-xl bg-emerald-600 px-5 py-3">
                <Text className="font-semibold text-white">Verify Phone Number</Text>
              </Pressable>
            </View>
          ) : (
            <View className="gap-4">
              {error && (
                <Text className="text-sm font-medium text-rose-600 dark:text-rose-400">
                  {error}
                </Text>
              )}

              {loading && (
                <Text className="text-sm text-slate-500 dark:text-slate-400">
                  Loading your listings...
                </Text>
              )}

              {!loading && items.length === 0 && (
                <View className="items-center gap-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                  <Text className="text-sm text-slate-600 dark:text-slate-300">
                    You have not uploaded any listings yet.
                  </Text>
                  <Pressable
                    onPress={() => router.push('/capture')}
                    className="rounded-xl bg-emerald-600 px-4 py-2.5">
                    <Text className="text-sm font-semibold text-white">Post a Room / Hostel</Text>
                  </Pressable>
                </View>
              )}

              {items.map((listing) => {
                const imageUri = resolvePhotoUrl(listing.photoUrl);
                const isConfirming = confirmingId === listing.id;
                const isDeleting = deletingId === listing.id;

                return (
                  <View
                    key={listing.id}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                    {imageUri && (
                      <Image
                        source={{ uri: imageUri }}
                        className="h-44 w-full bg-slate-800"
                        resizeMode="cover"
                      />
                    )}
                    <View className="gap-3 p-5">
                      <View className="flex-row items-start justify-between gap-3">
                        <View className="flex-1">
                          <Text className="text-xs font-semibold uppercase text-emerald-600">
                            {formatCategoryLabel(listing.category)}
                          </Text>
                          <Text className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
                            {listing.title}
                          </Text>
                          <Text className="text-sm text-slate-500 dark:text-slate-400">
                            {listing.municipality} · {listing.toleLandmark}
                          </Text>
                        </View>
                        <Text className="text-base font-bold text-slate-900 dark:text-white">
                          {formatPaisaToNpr(listing.rentPaisa)}
                        </Text>
                      </View>

                      {isConfirming ? (
                        <View className="flex-row items-center justify-between gap-3 rounded-xl bg-rose-50 p-3 dark:bg-rose-950/50">
                          <Text className="flex-1 text-xs font-medium text-rose-800 dark:text-rose-200">
                            Delete this listing and its stored photo permanently?
                          </Text>
                          <Pressable
                            onPress={() => setConfirmingId(null)}
                            className="rounded-lg bg-slate-200 px-3 py-1.5 dark:bg-slate-800">
                            <Text className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                              Cancel
                            </Text>
                          </Pressable>
                          <Pressable
                            disabled={isDeleting}
                            onPress={() => void executeRemove(listing.id)}
                            className="rounded-lg bg-rose-600 px-3 py-1.5">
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
                            className="rounded-xl bg-rose-600 px-4 py-2">
                            <Text className="text-xs font-semibold text-white">Remove Listing</Text>
                          </Pressable>
                        </View>
                      )}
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
