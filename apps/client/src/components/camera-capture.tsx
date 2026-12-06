import { CameraView, type CameraType, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Image, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/lib/auth';
import {
  createListing,
  type ListingCategory,
  MUNICIPALITIES,
  type Municipality,
} from '@/lib/listings';
import { parseNprToPaisa } from '@/lib/money';

interface LockedCapture {
  readonly uri: string;
  readonly base64: string | null;
  readonly latitude: number;
  readonly longitude: number;
  readonly capturedAt: string;
}

/**
 * Rule 2: Camera-only photo capture using expo-camera <CameraView>.
 * Gallery/photo-library pickers are strictly disallowed.
 * GPS coordinates are locked at shutter time via expo-location and are read-only.
 */
export function CameraCapture() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { token, user } = useAuth();
  const [facing, setFacing] = useState<CameraType>('back');
  const [permission, requestPermission] = useCameraPermissions();
  const [capture, setCapture] = useState<LockedCapture | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);

  // Editable listing details after shutter lock
  const [category, setCategory] = useState<ListingCategory>('room_flat');
  const [title, setTitle] = useState('');
  const [municipality, setMunicipality] = useState<Municipality>('Kathmandu');
  const [toleLandmark, setToleLandmark] = useState('');
  const [rentNpr, setRentNpr] = useState('');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const cameraRef = useRef<CameraView | null>(null);

  if (!token || !user) {
    return (
      <View className="items-center justify-center gap-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <Text className="text-center text-base font-semibold text-slate-900 dark:text-white">
          Verify your phone number via WhatsApp OTP before posting a room or hostel.
        </Text>
        <Pressable
          onPress={() => router.push('/login')}
          className="rounded-xl bg-emerald-600 px-5 py-3">
          <Text className="font-semibold text-white">Verify Phone Number</Text>
        </Pressable>
      </View>
    );
  }

  if (!permission) {
    return (
      <View className="items-center justify-center rounded-2xl bg-slate-900 p-6">
        <Text className="text-sm text-slate-300">Checking camera permissions...</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View className="items-center justify-center gap-4 rounded-2xl bg-slate-900 p-6">
        <Text className="text-center text-base font-medium text-white">
          GharKhoj requires live camera access to verify room photos. Gallery uploads are
          disabled.
        </Text>
        <Pressable
          onPress={() => void requestPermission()}
          className="rounded-xl bg-emerald-600 px-5 py-3">
          <Text className="font-semibold text-white">Grant Camera Permission</Text>
        </Pressable>
      </View>
    );
  }

  async function handleCapture() {
    if (!cameraRef.current || isCapturing) {
      return;
    }
    setCaptureError(null);
    setIsCapturing(true);

    try {
      const locationPermission = await Location.requestForegroundPermissionsAsync();
      if (locationPermission.status !== 'granted') {
        setCaptureError('Location permission is required to lock GPS coordinates at shutter time.');
        return;
      }

      const [position, photo] = await Promise.all([
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        }),
        cameraRef.current.takePictureAsync({
          quality: 0.75,
          base64: true,
        }),
      ]);

      if (!photo?.uri) {
        setCaptureError('Failed to capture photo from camera.');
        return;
      }

      const locked: LockedCapture = Object.freeze({
        uri: photo.uri,
        base64: photo.base64 ?? null,
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        capturedAt: new Date().toISOString(),
      });
      setCapture(locked);
    } catch (err) {
      setCaptureError(
        err instanceof Error ? err.message : 'Unable to lock GPS and capture photo.',
      );
    } finally {
      setIsCapturing(false);
    }
  }

  async function handlePublish() {
    if (!capture || !token || isSubmitting) {
      return;
    }
    setSubmitError(null);

    const rentPaisa = parseNprToPaisa(rentNpr);
    if (rentPaisa === null || rentPaisa <= 0) {
      setSubmitError('Enter a valid monthly rent in NPR (e.g. 8500).');
      return;
    }
    if (title.trim().length < 3) {
      setSubmitError('Title must be at least 3 characters.');
      return;
    }
    if (toleLandmark.trim().length < 2) {
      setSubmitError('Enter a Tole / Landmark.');
      return;
    }

    setIsSubmitting(true);
    try {
      await createListing(token, {
        category,
        title: title.trim(),
        municipality,
        toleLandmark: toleLandmark.trim(),
        description: description.trim(),
        rentPaisa,
        latitude: capture.latitude,
        longitude: capture.longitude,
        captureSource: 'camera',
        photoBase64: capture.base64,
      });

      setCapture(null);
      setTitle('');
      setToleLandmark('');
      setRentNpr('');
      setDescription('');
      router.push('/my-listings');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to publish listing.');
    } finally {
      setIsSubmitting(false);
    }
  }

  if (capture) {
    return (
      <View className="gap-5">
        <View className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <Image
            source={{ uri: capture.uri }}
            className="h-72 w-full bg-slate-900"
            resizeMode="cover"
          />
          <View className="flex-row flex-wrap items-center justify-between gap-2 bg-emerald-950 px-4 py-3">
            <View className="gap-0.5">
              <Text className="text-xs font-bold uppercase tracking-wide text-emerald-300">
                GPS Location Locked (Read-Only)
              </Text>
              <Text className="text-xs text-emerald-100">
                {capture.latitude.toFixed(5)}, {capture.longitude.toFixed(5)} · Live Camera
              </Text>
            </View>
            <Pressable
              onPress={() => setCapture(null)}
              className="rounded-lg bg-slate-800 px-3 py-1.5">
              <Text className="text-xs font-semibold text-white">Retake</Text>
            </Pressable>
          </View>
        </View>

        <View className="gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <View className="gap-2">
            <Text className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
              Category
            </Text>
            <View className="flex-row gap-3">
              {(
                [
                  { id: 'room_flat', label: 'Room / Flat' },
                  { id: 'hostel', label: 'Hostel' },
                ] as const
              ).map((option) => (
                <Pressable
                  key={option.id}
                  onPress={() => setCategory(option.id)}
                  className={`flex-1 items-center rounded-xl border py-2.5 ${
                    category === option.id
                      ? 'border-emerald-600 bg-emerald-600'
                      : 'border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800'
                  }`}>
                  <Text
                    className={`text-sm font-semibold ${
                      category === option.id
                        ? 'text-white'
                        : 'text-slate-700 dark:text-slate-200'
                    }`}>
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View className="gap-1.5">
            <Text className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
              Title
            </Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="e.g., Sunny Single Room with Attached Bathroom"
              placeholderTextColor="#94a3b8"
              className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </View>

          <View className="gap-2">
            <Text className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
              Municipality (Editable Address)
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {MUNICIPALITIES.map((city) => (
                <Pressable
                  key={city}
                  onPress={() => setMunicipality(city)}
                  className={`rounded-xl border px-3.5 py-2 ${
                    municipality === city
                      ? 'border-emerald-600 bg-emerald-600'
                      : 'border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800'
                  }`}>
                  <Text
                    className={`text-xs font-semibold ${
                      municipality === city ? 'text-white' : 'text-slate-700 dark:text-slate-200'
                    }`}>
                    {city}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View className="gap-1.5">
            <Text className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
              Tole / Landmark
            </Text>
            <TextInput
              value={toleLandmark}
              onChangeText={setToleLandmark}
              placeholder="e.g., Near Pulchowk Campus Gate, Ward 3"
              placeholderTextColor="#94a3b8"
              className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </View>

          <View className="gap-1.5">
            <Text className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
              Monthly Rent (NPR)
            </Text>
            <TextInput
              value={rentNpr}
              onChangeText={setRentNpr}
              keyboardType="numeric"
              placeholder="e.g., 8500"
              placeholderTextColor="#94a3b8"
              className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </View>

          <View className="gap-1.5">
            <Text className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
              Short Description / Amenities
            </Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
              placeholder="e.g., 24/7 water, solar backup, Wi-Fi, bike parking"
              placeholderTextColor="#94a3b8"
              className="min-h-20 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </View>

          {submitError && (
            <Text className="text-sm font-medium text-rose-600 dark:text-rose-400">
              {submitError}
            </Text>
          )}

          <Pressable
            disabled={isSubmitting}
            onPress={() => void handlePublish()}
            className={`items-center rounded-xl py-3.5 ${
              isSubmitting ? 'bg-emerald-800' : 'bg-emerald-600'
            }`}>
            <Text className="font-semibold text-white">
              {isSubmitting ? 'Publishing...' : 'Publish Verified Listing'}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View className="gap-4">
      <View className="h-96 overflow-hidden rounded-2xl bg-black">
        <CameraView ref={cameraRef} style={{ flex: 1 }} facing={facing} />
      </View>

      {captureError && (
        <Text className="text-center text-sm font-medium text-rose-600 dark:text-rose-400">
          {captureError}
        </Text>
      )}

      <View
        style={{ paddingBottom: Math.max(insets.bottom, 8) }}
        className="flex-row items-center justify-center gap-4">
        <Pressable
          onPress={() => setFacing((prev) => (prev === 'back' ? 'front' : 'back'))}
          className="rounded-xl bg-slate-800 px-4 py-3">
          <Text className="font-semibold text-white">Flip Camera</Text>
        </Pressable>
        <Pressable
          disabled={isCapturing}
          onPress={() => void handleCapture()}
          className={`rounded-xl px-6 py-3 ${isCapturing ? 'bg-emerald-800' : 'bg-emerald-600'}`}>
          <Text className="font-semibold text-white">
            {isCapturing ? 'Locking GPS & Capturing...' : 'Capture & Lock GPS'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
