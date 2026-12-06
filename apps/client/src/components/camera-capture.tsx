import { CameraView, type CameraType, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Platform, Pressable, Text, TextInput, View } from 'react-native';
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

interface LockedCapture {
  readonly uri: string;
  readonly base64: string | null;
  readonly latitude: number;
  readonly longitude: number;
  readonly capturedAt: string;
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
 * Rule 2: Camera-only photo capture using expo-camera <CameraView>.
 * Gallery/photo-library pickers are strictly disallowed.
 * GPS coordinates are locked at shutter time via browser geolocation / expo-location and are read-only.
 */
export function CameraCapture() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { token, user } = useAuth();
  const [facing, setFacing] = useState<CameraType>('back');
  const [isSwitchingCamera, setIsSwitchingCamera] = useState(false);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [capture, setCapture] = useState<LockedCapture | null>(null);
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
    if (!token || !user || !permission?.granted || capture) {
      return;
    }
    if (autoGpsAttemptedRef.current) {
      return;
    }
    autoGpsAttemptedRef.current = true;

    if (Platform.OS !== 'web') {
      void requestAndLockGps().catch(() => {
        // Status and helper error message are already updated in state
      });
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
  }, [token, user, permission?.granted, capture, requestAndLockGps]);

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
    if (!cameraRef.current || isCapturing || isSwitchingCamera) {
      return;
    }
    setCaptureError(null);
    setIsCapturing(true);

    try {
      // Invoke requestAndLockGps() synchronously first when coordinates are not yet locked
      // so browsers immediately trigger the Location permission prompt in the tap gesture.
      const coords = lockedCoords ?? (await requestAndLockGps());

      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.75,
        base64: true,
      });

      if (!photo?.uri) {
        setCaptureError('Failed to capture photo from camera.');
        return;
      }

      const locked: LockedCapture = Object.freeze({
        uri: photo.uri,
        base64: photo.base64 ?? null,
        latitude: coords.latitude,
        longitude: coords.longitude,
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
        latitude: capture.latitude,
        longitude: capture.longitude,
        captureSource: 'camera',
        photoBase64: capture.base64,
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

      setCapture(null);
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

  if (capture) {
    const isHostel = category === 'hostel';
    const amenityOptions = isHostel
      ? HOSTEL_SPEC_OPTIONS.amenities
      : ROOM_FLAT_SPEC_OPTIONS.amenities;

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
                Exact Location: Captured by GPS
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
              {isSubmitting ? 'Publishing...' : 'Publish Verified Listing'}
            </Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View className="gap-3.5">
      <View className="h-80 overflow-hidden rounded-2xl border border-[#EADDDD] bg-black sm:h-96">
        <CameraView
          key={`camera-${facing}`}
          ref={cameraRef}
          style={{ flex: 1 }}
          facing={facing}
          onMountError={handleCameraMountError}
        />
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

      <View
        style={{ paddingBottom: Math.max(insets.bottom, 4) }}
        className="flex-row items-center justify-center gap-3">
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
          disabled={isCapturing || isSwitchingCamera}
          onPress={() => void handleCapture()}
          className={`min-h-[44px] flex-1 items-center justify-center rounded-xl px-5 py-3 ${
            isCapturing || isSwitchingCamera ? 'bg-[#881326]' : 'bg-[#A71930]'
          }`}>
          <Text className="text-sm font-bold text-white">
            {isCapturing ? 'Locking GPS & Capturing...' : 'Capture & Lock GPS'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
