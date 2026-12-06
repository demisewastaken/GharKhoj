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
      <View className="items-center gap-5 pt-1">
        <View className="w-full flex-row items-center justify-center gap-3 rounded-xl border border-[#F3D0D5] bg-[#FCEBED] px-4 py-3.5">
          <View
            style={{
              width: 22,
              height: 30,
              borderRadius: 4,
              borderWidth: 2,
              borderColor: '#A71930',
              alignItems: 'center',
              justifyContent: 'flex-end',
              paddingBottom: 3,
            }}>
            <View
              style={{
                width: 6,
                height: 2,
                borderRadius: 1,
                backgroundColor: '#A71930',
              }}
            />
          </View>
          <Text className="flex-1 text-center text-sm leading-5 text-[#242424]">
            Verify your <Text className="font-semibold">phone number</Text> via{' '}
            <Text className="font-semibold">WhatsApp OTP</Text> before posting a room or hostel.
          </Text>
        </View>

        <Pressable
          onPress={() => router.push('/login')}
          className="min-h-[44px] w-full max-w-xs items-center justify-center rounded-xl bg-[#A71930] px-6 py-3 shadow-sm">
          <Text className="text-sm font-bold text-white">Verify Phone Number</Text>
        </Pressable>
      </View>
    );
  }

  if (!permission) {
    return (
      <View className="items-center justify-center rounded-xl border border-[#EADDDD] bg-[#FAF6F6] p-6">
        <Text className="text-sm font-medium text-[#5C5454]">Checking camera permissions...</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View className="items-center justify-center gap-4 rounded-xl border border-[#F3D0D5] bg-[#FCEBED] p-6">
        <Text className="text-center text-sm font-medium leading-5 text-[#242424]">
          GharKhoj requires live camera access to verify room photos. Gallery uploads are
          disabled.
        </Text>
        <Pressable
          onPress={() => void requestPermission()}
          className="min-h-[44px] items-center justify-center rounded-xl bg-[#A71930] px-6 py-3">
          <Text className="text-sm font-semibold text-white">Grant Camera Permission</Text>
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
        <View className="overflow-hidden rounded-2xl border border-[#EADDDD] bg-white">
          <Image
            source={{ uri: capture.uri }}
            className="h-72 w-full bg-[#FAF6F6]"
            resizeMode="cover"
          />
          <View className="flex-row flex-wrap items-center justify-between gap-2 border-t border-[#F3D0D5] bg-[#FCEBED] px-4 py-3">
            <View className="min-w-0 flex-1 gap-0.5">
              <Text className="text-xs font-bold uppercase tracking-wide text-[#A71930]">
                GPS Location Locked (Read-Only)
              </Text>
              <Text className="text-xs font-medium text-[#242424]">
                {capture.latitude.toFixed(5)}, {capture.longitude.toFixed(5)} · Live Camera
              </Text>
            </View>
            <Pressable
              onPress={() => setCapture(null)}
              className="min-h-[44px] justify-center rounded-xl border border-[#EADDDD] bg-white px-4 py-2">
              <Text className="text-xs font-semibold text-[#242424]">Retake</Text>
            </Pressable>
          </View>
        </View>

        <View className="gap-4 rounded-2xl border border-[#EADDDD] bg-[#FAF6F6] p-4 sm:p-5">
          <View className="gap-2">
            <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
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
                  className={`min-h-[44px] flex-1 items-center justify-center rounded-xl border py-2.5 ${
                    category === option.id
                      ? 'border-[#A71930] bg-[#A71930]'
                      : 'border-[#EADDDD] bg-white'
                  }`}>
                  <Text
                    className={`text-sm font-semibold ${
                      category === option.id ? 'text-white' : 'text-[#242424]'
                    }`}>
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View className="gap-1.5">
            <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
              Title
            </Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="e.g., Sunny Single Room with Attached Bathroom"
              placeholderTextColor="#8E8484"
              style={{ fontSize: 16 }}
              className="min-h-[44px] rounded-xl border border-[#EADDDD] bg-white px-3.5 py-2.5 text-[#242424]"
            />
          </View>

          <View className="gap-2">
            <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
              Municipality (Editable Address)
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {MUNICIPALITIES.map((city) => (
                <Pressable
                  key={city}
                  onPress={() => setMunicipality(city)}
                  className={`min-h-[44px] justify-center rounded-full border px-4 py-2 ${
                    municipality === city
                      ? 'border-[#A71930] bg-[#A71930]'
                      : 'border-[#EADDDD] bg-white'
                  }`}>
                  <Text
                    className={`text-xs font-semibold ${
                      municipality === city ? 'text-white' : 'text-[#242424]'
                    }`}>
                    {city}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View className="gap-1.5">
            <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
              Tole / Landmark
            </Text>
            <TextInput
              value={toleLandmark}
              onChangeText={setToleLandmark}
              placeholder="e.g., Near Pulchowk Campus Gate, Ward 3"
              placeholderTextColor="#8E8484"
              style={{ fontSize: 16 }}
              className="min-h-[44px] rounded-xl border border-[#EADDDD] bg-white px-3.5 py-2.5 text-[#242424]"
            />
          </View>

          <View className="gap-1.5">
            <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
              Monthly Rent (NPR)
            </Text>
            <TextInput
              value={rentNpr}
              onChangeText={setRentNpr}
              keyboardType="numeric"
              placeholder="e.g., 8500"
              placeholderTextColor="#8E8484"
              style={{ fontSize: 16 }}
              className="min-h-[44px] rounded-xl border border-[#EADDDD] bg-white px-3.5 py-2.5 text-[#242424]"
            />
          </View>

          <View className="gap-1.5">
            <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
              Short Description / Amenities
            </Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
              placeholder="e.g., 24/7 water, solar backup, Wi-Fi, bike parking"
              placeholderTextColor="#8E8484"
              style={{ fontSize: 16 }}
              className="min-h-24 rounded-xl border border-[#EADDDD] bg-white px-3.5 py-2.5 text-[#242424]"
            />
          </View>

          {submitError && <Text className="text-sm font-medium text-[#D64550]">{submitError}</Text>}

          <Pressable
            disabled={isSubmitting}
            onPress={() => void handlePublish()}
            className={`min-h-[44px] items-center justify-center rounded-xl py-3.5 ${
              isSubmitting ? 'bg-[#881326]' : 'bg-[#A71930]'
            }`}>
            <Text className="text-sm font-bold text-white">
              {isSubmitting ? 'Publishing...' : 'Publish Verified Listing'}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View className="gap-4">
      <View className="h-80 overflow-hidden rounded-2xl border border-[#EADDDD] bg-black sm:h-96">
        <CameraView ref={cameraRef} style={{ flex: 1 }} facing={facing} />
      </View>

      {captureError && (
        <Text className="text-center text-sm font-medium text-[#D64550]">{captureError}</Text>
      )}

      <View
        style={{ paddingBottom: Math.max(insets.bottom, 4) }}
        className="flex-row items-center justify-center gap-3">
        <Pressable
          onPress={() => setFacing((prev) => (prev === 'back' ? 'front' : 'back'))}
          className="min-h-[44px] items-center justify-center rounded-xl border border-[#EADDDD] bg-white px-4 py-3">
          <Text className="text-sm font-semibold text-[#242424]">Flip Camera</Text>
        </Pressable>
        <Pressable
          disabled={isCapturing}
          onPress={() => void handleCapture()}
          className={`min-h-[44px] flex-1 items-center justify-center rounded-xl px-5 py-3 ${
            isCapturing ? 'bg-[#881326]' : 'bg-[#A71930]'
          }`}>
          <Text className="text-sm font-bold text-white">
            {isCapturing ? 'Locking GPS & Capturing...' : 'Capture & Lock GPS'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
