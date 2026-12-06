import { CameraView, type CameraType, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/lib/auth';
import {
  createListing,
  HOSTEL_SPEC_OPTIONS,
  type ListingCategory,
  MUNICIPALITIES,
  type Municipality,
  ROOM_FLAT_SPEC_OPTIONS,
} from '@/lib/listings';
import { parseNprToPaisa } from '@/lib/money';

const MAX_PHOTOS = 5;

interface CapturedPhoto {
  readonly id: string;
  readonly uri: string;
  readonly base64?: string | null;
}

interface GpsCoords {
  latitude: number;
  longitude: number;
}

type GpsStatus = 'prompt_ready' | 'locating' | 'locked' | 'denied' | 'error';

const BLOCKED_GPS_HELP =
  'Location access is blocked in browser settings. Tap the site settings icon in your address bar -> Permissions -> Location -> Allow, then tap Enable GPS.';

const UNAVAILABLE_GPS_HELP =
  "Phone GPS signal unavailable. Turn on Location in your phone's Quick Settings and tap Retry GPS.";

function SelectorPillGroup({
  label,
  options,
  selected,
  onSelect,
}: {
  label: string;
  options: readonly string[];
  selected: string;
  onSelect: (value: string) => void;
}) {
  return (
    <View className="gap-2">
      <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">{label}</Text>
      <View className="flex-row flex-wrap gap-2">
        {options.map((opt) => {
          const active = selected === opt;
          return (
            <Pressable
              key={opt}
              onPress={() => onSelect(opt)}
              className={`min-h-[44px] justify-center rounded-full border px-3.5 py-2 ${
                active ? 'border-[#A71930] bg-[#A71930]' : 'border-[#EADDDD] bg-white'
              }`}>
              <Text className={`text-xs font-semibold ${active ? 'text-white' : 'text-[#242424]'}`}>
                {opt}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Rule 2: Camera-only photo capture using expo-camera <CameraView> (up to 5 photos).
 * Gallery/photo-library pickers are strictly disallowed.
 * GPS coordinates are locked via browser geolocation / expo-location and are read-only.
 */
export function CameraCapture() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { token, user } = useAuth();
  const [facing, setFacing] = useState<CameraType>('back');
  const [isSwitchingCamera, setIsSwitchingCamera] = useState(false);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const [permission, requestPermission] = useCameraPermissions();

  const [capturedPhotos, setCapturedPhotos] = useState<CapturedPhoto[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);

  // GPS locking state
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>('prompt_ready');
  const [lockedCoords, setLockedCoords] = useState<GpsCoords | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [category, setCategory] = useState<ListingCategory>('room_flat');
  const [title, setTitle] = useState('');
  const [municipality, setMunicipality] = useState<Municipality>('Kathmandu');
  const [secondaryAddress, setSecondaryAddress] = useState('');
  const [rentNpr, setRentNpr] = useState('');
  const [description, setDescription] = useState('');

  // Nepal-specific Room / Flat & Hostel specs
  const [roomOrSeater, setRoomOrSeater] = useState<string>(ROOM_FLAT_SPEC_OPTIONS.rooms[0]);
  const [washroomType, setWashroomType] = useState<string>(ROOM_FLAT_SPEC_OPTIONS.washroom[0]);
  const [waterFacility, setWaterFacility] = useState<string>(ROOM_FLAT_SPEC_OPTIONS.water[0]);
  const [floorOrMeals, setFloorOrMeals] = useState<string>(ROOM_FLAT_SPEC_OPTIONS.floor[1]);
  const [amenities, setAmenities] = useState<string[]>([
    'Bike Parking',
    'High-Speed Wi-Fi',
  ]);
  const [houseRules, setHouseRules] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const cameraRef = useRef<CameraView | null>(null);
  const autoGpsAttemptedRef = useRef(false);
  const switchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAttemptedFlipRef = useRef<CameraType | null>(null);

  const requestAndLockGps = useCallback((): Promise<GpsCoords> => {
    setGpsStatus('locating');
    setGpsError(null);

    if (Platform.OS === 'web') {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        const msg = 'Geolocation is not supported in this browser.';
        setGpsStatus('error');
        setGpsError(msg);
        return Promise.reject(new Error(msg));
      }

      // Invoke navigator.geolocation.getCurrentPosition directly without prior awaits
      // so mobile Chrome/Safari preserves the user-gesture context for permission prompts.
      return new Promise<GpsCoords>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            const coords: GpsCoords = {
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
            };
            setLockedCoords(coords);
            setGpsStatus('locked');
            setGpsError(null);
            resolve(coords);
          },
          (err) => {
            if (err.code === 1) {
              setGpsStatus('denied');
              setGpsError(BLOCKED_GPS_HELP);
              reject(new Error(BLOCKED_GPS_HELP));
              return;
            }
            const msg =
              err.code === 2
                ? UNAVAILABLE_GPS_HELP
                : err.code === 3
                  ? 'GPS request timed out. Move near a window or outdoors and tap Retry GPS.'
                  : 'Unable to read GPS coordinates. Ensure device Location is turned on and tap Retry GPS.';
            setGpsStatus('error');
            setGpsError(msg);
            reject(new Error(msg));
          },
          {
            enableHighAccuracy: true,
            timeout: 12000,
            maximumAge: 0,
          },
        );
      });
    }

    return (async () => {
      try {
        const locationPermission = await Location.requestForegroundPermissionsAsync();
        if (locationPermission.status !== 'granted') {
          const msg = 'Location permission is required to lock GPS coordinates at shutter time.';
          setGpsStatus('denied');
          setGpsError(msg);
          throw new Error(msg);
        }

        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        const coords: GpsCoords = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        setLockedCoords(coords);
        setGpsStatus('locked');
        setGpsError(null);
        return coords;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to lock GPS coordinates.';
        setGpsStatus((prev) => (prev === 'denied' ? 'denied' : 'error'));
        setGpsError(msg);
        throw err instanceof Error ? err : new Error(msg);
      }
    })();
  }, []);

  useEffect(() => {
    return () => {
      if (switchTimeoutRef.current) {
        clearTimeout(switchTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!token || !user || !permission?.granted || showForm) {
      return;
    }
    if (autoGpsAttemptedRef.current) {
      return;
    }
    autoGpsAttemptedRef.current = true;

    if (Platform.OS !== 'web') {
      void requestAndLockGps().catch(() => {});
      return;
    }

    let active = true;
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((result) => {
          if (!active) return;
          if (result.state === 'granted') {
            void requestAndLockGps().catch(() => {});
          } else if (result.state === 'denied') {
            setGpsStatus('denied');
            setGpsError(BLOCKED_GPS_HELP);
          } else {
            setGpsStatus('prompt_ready');
            setGpsError(null);
          }
        })
        .catch(() => {
          if (!active) return;
          setGpsStatus('prompt_ready');
          setGpsError(null);
        });
    } else {
      setGpsStatus('prompt_ready');
      setGpsError(null);
    }

    return () => {
      active = false;
    };
  }, [token, user, permission?.granted, showForm, requestAndLockGps]);

  function handleFlipCamera() {
    if (isSwitchingCamera || isCapturing) {
      return;
    }
    setCameraNotice(null);
    setCaptureError(null);

    const nextFacing: CameraType = facing === 'back' ? 'front' : 'back';
    lastAttemptedFlipRef.current = nextFacing;
    setIsSwitchingCamera(true);
    setFacing(nextFacing);

    if (switchTimeoutRef.current) {
      clearTimeout(switchTimeoutRef.current);
    }
    switchTimeoutRef.current = setTimeout(() => {
      setIsSwitchingCamera(false);
    }, 450);
  }

  function handleCameraMountError() {
    const failedFlip = lastAttemptedFlipRef.current;
    if (failedFlip) {
      lastAttemptedFlipRef.current = null;
      const fallback: CameraType = failedFlip === 'back' ? 'front' : 'back';
      setCameraNotice('Only one camera lens is available on this device.');
      setFacing(fallback);
    } else {
      setCameraNotice('Camera stream could not start. Check browser camera permissions.');
    }
    setIsSwitchingCamera(false);
  }

  function handleRemovePhoto(photoId: string) {
    setCapturedPhotos((prev) => {
      const next = prev.filter((item) => item.id !== photoId);
      if (next.length === 0) {
        setShowForm(false);
      }
      return next;
    });
  }

  function handlePromoteToCover(photoId: string) {
    setCapturedPhotos((prev) => {
      const idx = prev.findIndex((item) => item.id === photoId);
      if (idx <= 0) return prev;
      const picked = prev[idx]!;
      return [picked, ...prev.slice(0, idx), ...prev.slice(idx + 1)];
    });
  }

  function handleCategorySwitch(next: ListingCategory) {
    setCategory(next);
    if (next === 'room_flat') {
      setRoomOrSeater(ROOM_FLAT_SPEC_OPTIONS.rooms[0]);
      setWashroomType(ROOM_FLAT_SPEC_OPTIONS.washroom[0]);
      setWaterFacility(ROOM_FLAT_SPEC_OPTIONS.water[0]);
      setFloorOrMeals(ROOM_FLAT_SPEC_OPTIONS.floor[1]);
      setAmenities(['Bike Parking', 'High-Speed Wi-Fi']);
    } else {
      setRoomOrSeater(HOSTEL_SPEC_OPTIONS.seater[1]);
      setWashroomType(HOSTEL_SPEC_OPTIONS.washroom[0]);
      setWaterFacility(HOSTEL_SPEC_OPTIONS.water[0]);
      setFloorOrMeals(HOSTEL_SPEC_OPTIONS.meals[0]);
      setAmenities(['Study Desk & Locker', 'High-Speed Wi-Fi']);
    }
  }

  function toggleAmenity(item: string) {
    setAmenities((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
  }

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
    if (!cameraRef.current || isCapturing || isSwitchingCamera || capturedPhotos.length >= MAX_PHOTOS) {
      return;
    }
    setCaptureError(null);
    setIsCapturing(true);

    try {
      // Invoke requestAndLockGps() synchronously first when coordinates are not yet locked
      // so browsers immediately trigger the Location permission prompt in the tap gesture.
      if (!lockedCoords) {
        await requestAndLockGps();
      }

      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.65,
        base64: true,
      });

      if (!photo?.uri) {
        setCaptureError('Failed to capture photo from camera.');
        return;
      }

      const resolvedBase64 =
        photo.base64 ?? (photo.uri.startsWith('data:image/') ? photo.uri : null);

      const shot: CapturedPhoto = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        uri: photo.uri,
        base64: resolvedBase64,
      };

      setCapturedPhotos((prev) => (prev.length >= MAX_PHOTOS ? prev : [...prev, shot]));
    } catch (err) {
      setCaptureError(
        err instanceof Error ? err.message : 'Unable to lock GPS and capture photo.',
      );
    } finally {
      setIsCapturing(false);
    }
  }

  async function handlePublish() {
    if (capturedPhotos.length === 0 || !lockedCoords || !token || isSubmitting) {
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

    const encodedPhotos = capturedPhotos
      .slice(0, MAX_PHOTOS)
      .map((p) => p.base64 ?? (p.uri.startsWith('data:image/') ? p.uri : null))
      .filter((val): val is string => Boolean(val));

    if (encodedPhotos.length === 0) {
      setSubmitError('Captured photo data is missing. Please retake your room photo.');
      return;
    }

    const trimmedSecondaryAddress = secondaryAddress.trim();

    setIsSubmitting(true);
    try {
      await createListing(token, {
        category,
        title: title.trim(),
        municipality,
        toleLandmark: trimmedSecondaryAddress || `${municipality} (GPS Verified)`,
        ...(trimmedSecondaryAddress ? { landmark: trimmedSecondaryAddress } : {}),
        description: description.trim(),
        rentPaisa,
        latitude: lockedCoords.latitude,
        longitude: lockedCoords.longitude,
        captureSource: 'camera',
        photoBase64: encodedPhotos[0] ?? null,
        photoUrl: encodedPhotos[0] ?? null,
        photoUrls: encodedPhotos,
        details: {
          ...(category === 'room_flat'
            ? { roomCount: roomOrSeater }
            : { seaterType: roomOrSeater }),
          washroomType,
          waterFacility,
          floorOrMeals,
          amenities,
          ...(trimmedSecondaryAddress ? { secondaryAddress: trimmedSecondaryAddress } : {}),
          ...(houseRules.trim() ? { houseRules: houseRules.trim() } : {}),
        },
      });

      setCapturedPhotos([]);
      setShowForm(false);
      setTitle('');
      setSecondaryAddress('');
      setRentNpr('');
      setDescription('');
      setHouseRules('');
      router.push('/my-listings');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to publish listing.');
    } finally {
      setIsSubmitting(false);
    }
  }

  const thumbnailStrip = capturedPhotos.length > 0 && (
    <View className="gap-2">
      <View className="flex-row items-center justify-between">
        <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
          Captured Shots ({capturedPhotos.length}/{MAX_PHOTOS}) · Tap any photo to set Cover
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 10, paddingVertical: 2 }}>
        {capturedPhotos.map((shot, idx) => {
          const isCover = idx === 0;
          return (
            <View key={shot.id} className="relative">
              <Pressable
                onPress={() => handlePromoteToCover(shot.id)}
                className={`h-20 w-24 overflow-hidden rounded-xl border-2 bg-[#FAF6F6] ${
                  isCover ? 'border-[#A71930]' : 'border-[#EADDDD]'
                }`}>
                <Image source={{ uri: shot.uri }} className="h-full w-full" resizeMode="cover" />
                <View
                  className={`absolute bottom-1 left-1 rounded-md px-1.5 py-0.5 ${
                    isCover ? 'bg-[#A71930]' : 'bg-black/65'
                  }`}>
                  <Text className="text-[10px] font-bold text-white">
                    {isCover ? 'Cover' : `#${idx + 1}`}
                  </Text>
                </View>
              </Pressable>
              <Pressable
                onPress={() => handleRemovePhoto(shot.id)}
                hitSlop={6}
                className="absolute -top-1.5 -right-1.5 h-6 w-6 items-center justify-center rounded-full border border-white bg-[#242424]">
                <Text className="text-xs font-bold leading-none text-white">×</Text>
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );

  if (showForm && capturedPhotos.length > 0 && lockedCoords) {
    const isHostel = category === 'hostel';
    const amenityOptions = isHostel
      ? HOSTEL_SPEC_OPTIONS.amenities
      : ROOM_FLAT_SPEC_OPTIONS.amenities;
    const coverPhoto = capturedPhotos[0]!;

    return (
      <View className="gap-5">
        <View className="overflow-hidden rounded-2xl border border-[#EADDDD] bg-white">
          <View className="relative">
            <Image
              source={{ uri: coverPhoto.uri }}
              className="h-64 w-full bg-[#FAF6F6]"
              resizeMode="cover"
            />
            <View className="absolute top-3 right-3 rounded-full bg-black/75 px-3 py-1">
              <Text className="text-xs font-bold text-white">
                Photos: {capturedPhotos.length} / {MAX_PHOTOS}
              </Text>
            </View>
          </View>
          <View className="flex-row flex-wrap items-center justify-between gap-2 border-t border-[#F3D0D5] bg-[#FCEBED] px-4 py-3">
            <View className="min-w-0 flex-1 gap-0.5">
              <Text className="text-xs font-bold uppercase tracking-wide text-[#A71930]">
                Exact Location: Captured by GPS
              </Text>
              <Text className="text-xs font-medium text-[#242424]">
                {lockedCoords.latitude.toFixed(5)}, {lockedCoords.longitude.toFixed(5)} · Live
                Camera
              </Text>
            </View>
            <Pressable
              onPress={() => setShowForm(false)}
              className="min-h-[44px] justify-center rounded-xl border border-[#A71930] bg-white px-3.5 py-2">
              <Text className="text-xs font-bold text-[#A71930]">
                {capturedPhotos.length < MAX_PHOTOS
                  ? `+ Add More Photos (${capturedPhotos.length}/${MAX_PHOTOS})`
                  : `Manage Photos (${MAX_PHOTOS}/${MAX_PHOTOS})`}
              </Text>
            </Pressable>
          </View>
          <View className="border-t border-[#F0E6E6] px-4 py-3">{thumbnailStrip}</View>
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
                  onPress={() => handleCategorySwitch(option.id)}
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
              placeholder={
                isHostel
                  ? 'e.g., Kamalpokhari Scholar Boys Hostel'
                  : 'e.g., Sunny Single Room with Attached Bathroom'
              }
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
              Secondary Address / Landmark (Optional)
            </Text>
            <TextInput
              value={secondaryAddress}
              onChangeText={setSecondaryAddress}
              placeholder="e.g., Near Pulchowk Campus Gate, Ward 3, House #12"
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

          {/* Nepal-Specific Property Specifications */}
          <View className="gap-4 rounded-xl border border-[#EADDDD] bg-white p-4">
            <Text className="text-xs font-extrabold uppercase tracking-wider text-[#A71930]">
              {isHostel ? 'Hostel Specifications' : 'Room & Flat Specifications'}
            </Text>

            <SelectorPillGroup
              label={isHostel ? 'Seater Type' : 'Rooms'}
              options={isHostel ? HOSTEL_SPEC_OPTIONS.seater : ROOM_FLAT_SPEC_OPTIONS.rooms}
              selected={roomOrSeater}
              onSelect={setRoomOrSeater}
            />

            <SelectorPillGroup
              label="Washroom"
              options={isHostel ? HOSTEL_SPEC_OPTIONS.washroom : ROOM_FLAT_SPEC_OPTIONS.washroom}
              selected={washroomType}
              onSelect={setWashroomType}
            />

            <SelectorPillGroup
              label="Water Facility"
              options={isHostel ? HOSTEL_SPEC_OPTIONS.water : ROOM_FLAT_SPEC_OPTIONS.water}
              selected={waterFacility}
              onSelect={setWaterFacility}
            />

            <SelectorPillGroup
              label={isHostel ? 'Meals' : 'Floor'}
              options={isHostel ? HOSTEL_SPEC_OPTIONS.meals : ROOM_FLAT_SPEC_OPTIONS.floor}
              selected={floorOrMeals}
              onSelect={setFloorOrMeals}
            />

            <View className="gap-2">
              <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
                Facilities &amp; Essentials (Multi-Select)
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {amenityOptions.map((item) => {
                  const active = amenities.includes(item);
                  return (
                    <Pressable
                      key={item}
                      onPress={() => toggleAmenity(item)}
                      className={`min-h-[44px] justify-center rounded-full border px-3.5 py-2 ${
                        active ? 'border-[#A71930] bg-[#A71930]' : 'border-[#EADDDD] bg-white'
                      }`}>
                      <Text
                        className={`text-xs font-semibold ${
                          active ? 'text-white' : 'text-[#242424]'
                        }`}>
                        {active ? `✓ ${item}` : item}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          <View className="gap-1.5">
            <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
              Short Description
            </Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
              placeholder="e.g., Bright room with terrace access, quiet study neighborhood"
              placeholderTextColor="#8E8484"
              style={{ fontSize: 16 }}
              className="min-h-24 rounded-xl border border-[#EADDDD] bg-white px-3.5 py-2.5 text-[#242424]"
            />
          </View>

          <View className="gap-1.5">
            <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
              Additional Notes / House Rules (Optional)
            </Text>
            <TextInput
              value={houseRules}
              onChangeText={setHouseRules}
              multiline
              numberOfLines={2}
              placeholder="e.g., Gate closes at 10 PM, electricity by sub-meter, 1 month deposit"
              placeholderTextColor="#8E8484"
              style={{ fontSize: 16 }}
              className="min-h-20 rounded-xl border border-[#EADDDD] bg-white px-3.5 py-2.5 text-[#242424]"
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
              {isSubmitting
                ? 'Publishing...'
                : `Publish Verified Listing (${capturedPhotos.length} Photo${
                    capturedPhotos.length === 1 ? '' : 's'
                  })`}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const isMaxReached = capturedPhotos.length >= MAX_PHOTOS;

  return (
    <View className="gap-3.5">
      {/* Live Camera Viewfinder with Photo Counter Badge */}
      <View className="relative h-80 overflow-hidden rounded-2xl border border-[#EADDDD] bg-black sm:h-96">
        <CameraView
          key={`camera-${facing}`}
          ref={cameraRef}
          style={{ flex: 1 }}
          facing={facing}
          onMountError={handleCameraMountError}
        />
        <View className="absolute top-3 right-3 rounded-full bg-black/75 px-3 py-1">
          <Text className="text-xs font-bold text-white">
            Photos: {capturedPhotos.length} / {MAX_PHOTOS}
          </Text>
        </View>
        {isMaxReached && (
          <View className="absolute bottom-3 left-3 right-3 items-center rounded-xl bg-black/80 px-3 py-2">
            <Text className="text-xs font-bold text-white">Maximum 5 photos reached</Text>
          </View>
        )}
      </View>

      {/* Live GPS Status Pill & Gesture-Safe Prompt Action */}
      <View className="flex-row flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EADDDD] bg-[#FAF6F6] px-3.5 py-2.5">
        {gpsStatus === 'locked' && lockedCoords ? (
          <View className="flex-row items-center gap-2">
            <View className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />
            <Text className="text-xs font-bold text-[#A71930]">
              ✓ Exact Location: Captured by GPS ({lockedCoords.latitude.toFixed(5)},{' '}
              {lockedCoords.longitude.toFixed(5)})
            </Text>
          </View>
        ) : (
          <>
            <View className="min-w-0 flex-1 flex-row items-center gap-2">
              <View
                className={`h-2.5 w-2.5 rounded-full ${
                  gpsStatus === 'locating'
                    ? 'bg-[#D64550]'
                    : gpsStatus === 'prompt_ready'
                      ? 'bg-[#A71930]'
                      : 'bg-[#D97706]'
                }`}
              />
              <Text className="flex-1 text-xs font-semibold text-[#242424]">
                {gpsStatus === 'locating'
                  ? 'Acquiring GPS location...'
                  : gpsStatus === 'denied'
                    ? 'GPS location permission blocked'
                    : gpsStatus === 'error'
                      ? 'GPS signal unavailable'
                      : 'Tap to allow GPS location lock'}
              </Text>
            </View>
            <Pressable
              disabled={gpsStatus === 'locating'}
              onPress={() => void requestAndLockGps().catch(() => {})}
              className={`min-h-[44px] justify-center rounded-xl px-4 py-2 ${
                gpsStatus === 'locating' ? 'bg-[#881326]' : 'bg-[#A71930]'
              }`}>
              <Text className="text-xs font-bold text-white">
                {gpsStatus === 'locating'
                  ? 'Locating...'
                  : gpsStatus === 'error'
                    ? 'Retry GPS'
                    : gpsStatus === 'denied'
                      ? 'Enable GPS'
                      : 'Allow Location Access'}
              </Text>
            </Pressable>
          </>
        )}
      </View>

      {gpsError && (
        <View className="rounded-xl border border-[#F3D0D5] bg-[#FCEBED] px-3.5 py-2.5">
          <Text className="text-xs font-medium leading-4 text-[#A71930]">{gpsError}</Text>
        </View>
      )}

      {cameraNotice && (
        <Text className="text-center text-xs font-medium text-[#5C5454]">{cameraNotice}</Text>
      )}

      {captureError && !gpsError && (
        <Text className="text-center text-sm font-medium text-[#D64550]">{captureError}</Text>
      )}

      <View className="flex-row items-center justify-center gap-3">
        <Pressable
          disabled={isSwitchingCamera || isCapturing}
          onPress={handleFlipCamera}
          className={`min-h-[44px] items-center justify-center rounded-xl border border-[#EADDDD] px-4 py-3 ${
            isSwitchingCamera ? 'bg-[#FAF6F6]' : 'bg-white'
          }`}>
          <Text className="text-sm font-semibold text-[#242424]">
            {facing === 'back' ? 'Flip (Rear)' : 'Flip (Front)'}
          </Text>
        </Pressable>
        <Pressable
          disabled={isCapturing || isSwitchingCamera || isMaxReached}
          onPress={() => void handleCapture()}
          className={`min-h-[44px] flex-1 items-center justify-center rounded-xl px-5 py-3 ${
            isMaxReached
              ? 'border border-[#EADDDD] bg-[#FAF6F6]'
              : isCapturing || isSwitchingCamera
                ? 'bg-[#881326]'
                : 'bg-[#A71930]'
          }`}>
          <Text
            className={`text-sm font-bold ${isMaxReached ? 'text-[#5C5454]' : 'text-white'}`}>
            {isMaxReached
              ? 'Maximum 5 photos reached'
              : isCapturing
                ? 'Locking GPS & Capturing...'
                : capturedPhotos.length === 0
                  ? 'Capture Cover & Lock GPS'
                  : `Capture Photo #${capturedPhotos.length + 1}`}
          </Text>
        </Pressable>
      </View>

      {thumbnailStrip}

      {capturedPhotos.length > 0 && (
        <View style={{ paddingBottom: Math.max(insets.bottom, 4) }}>
          <Pressable
            onPress={() => {
              if (!lockedCoords) {
                void requestAndLockGps()
                  .then(() => setShowForm(true))
                  .catch(() => {});
                return;
              }
              setShowForm(true);
            }}
            className="min-h-[44px] w-full items-center justify-center rounded-xl bg-[#A71930] px-5 py-3.5 shadow-sm">
            <Text className="text-sm font-bold text-white">
              Continue with {capturedPhotos.length} Photo{capturedPhotos.length === 1 ? '' : 's'}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
