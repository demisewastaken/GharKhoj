import { CameraView, type CameraType, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RentalEssentialsEditor } from '@/components/rental-essentials-editor';
import { useAuth } from '@/lib/auth';
import {
  createListing,
  HOSTEL_SPEC_OPTIONS,
  type ListingCategory,
  type ListingPurpose,
  MUNICIPALITIES,
  type Municipality,
  ROOM_FLAT_SPEC_OPTIONS,
  type WaterSupply,
} from '@/lib/listings';
import { useListingsCache } from '@/lib/listings-cache';
import { validateListingPriceInput } from '@/lib/money';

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
    <View style={{ gap: 8 }}>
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
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((opt) => {
          const active = selected === opt;
          return (
            <Pressable
              key={opt}
              onPress={() => onSelect(opt)}
              style={{
                minHeight: 44,
                justifyContent: 'center',
                borderRadius: 999,
                borderWidth: 1,
                borderColor: active ? '#A71930' : '#EADDDD',
                backgroundColor: active ? '#A71930' : '#FFFFFF',
                paddingHorizontal: 14,
                paddingVertical: 8,
              }}>
              <Text style={{ fontSize: 12, fontWeight: '600', color: active ? '#FFFFFF' : '#242424' }}>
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
  const { announceUploadedListing } = useListingsCache();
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
  const [listingPurpose, setListingPurpose] = useState<ListingPurpose>('rent');
  const [areaLabel, setAreaLabel] = useState('');
  const [roadAccess, setRoadAccess] = useState('');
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
  const [waterSupply, setWaterSupply] = useState<WaterSupply>('24_7');
  const [hasInverter, setHasInverter] = useState(false);
  const [hasBikeParking, setHasBikeParking] = useState(true);
  const [curfewTime, setCurfewTime] = useState<string | null>('No Curfew');
  const [houseRules, setHouseRules] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [priceFieldError, setPriceFieldError] = useState(false);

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
      setListingPurpose('rent');
      setRoomOrSeater(ROOM_FLAT_SPEC_OPTIONS.rooms[0]);
      setWashroomType(ROOM_FLAT_SPEC_OPTIONS.washroom[0]);
      setWaterFacility(ROOM_FLAT_SPEC_OPTIONS.water[0]);
      setFloorOrMeals(ROOM_FLAT_SPEC_OPTIONS.floor[1]);
      setAmenities(['Bike Parking', 'High-Speed Wi-Fi']);
      setHasBikeParking(true);
      setCurfewTime('No Curfew');
    } else if (next === 'hostel') {
      setListingPurpose('rent');
      setRoomOrSeater(HOSTEL_SPEC_OPTIONS.seater[1]);
      setWashroomType(HOSTEL_SPEC_OPTIONS.washroom[0]);
      setWaterFacility(HOSTEL_SPEC_OPTIONS.water[0]);
      setFloorOrMeals(HOSTEL_SPEC_OPTIONS.meals[0]);
      setAmenities(['Study Desk & Locker', 'High-Speed Wi-Fi']);
      setHasBikeParking(false);
      setCurfewTime('10:00 PM');
    } else if (next === 'house') {
      setListingPurpose('sale');
      setRoomOrSeater(ROOM_FLAT_SPEC_OPTIONS.rooms[4]);
      setWashroomType(ROOM_FLAT_SPEC_OPTIONS.washroom[2]);
      setWaterFacility(ROOM_FLAT_SPEC_OPTIONS.water[0]);
      setFloorOrMeals('2.5 Storeys');
      setAmenities(['Car Parking', 'Bike Parking', 'Solar / Inverter Backup']);
      setHasBikeParking(true);
      setCurfewTime('No Curfew');
    } else {
      setListingPurpose('sale');
      setAmenities(['Corner Plot', 'Flat Terrain']);
      setHasBikeParking(false);
      setCurfewTime(null);
    }
  }

  function toggleAmenity(item: string) {
    setAmenities((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
  }

  if (!token || !user) {
    return (
      <View style={{ alignItems: 'center', gap: 20, paddingTop: 4 }}>
        <View
          style={{
            width: '100%',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: '#F3D0D5',
            backgroundColor: '#FCEBED',
            paddingHorizontal: 16,
            paddingVertical: 14,
          }}>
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
          <Text
            style={{
              flex: 1,
              flexShrink: 1,
              textAlign: 'center',
              fontSize: 14,
              lineHeight: 20,
              color: '#242424',
            }}>
            Verify your <Text style={{ fontWeight: '600' }}>phone number</Text> via{' '}
            <Text style={{ fontWeight: '600' }}>WhatsApp OTP</Text> before posting a room or
            hostel.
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
          <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>
            Verify Phone Number
          </Text>
        </Pressable>
      </View>
    );
  }

  if (!permission) {
    return (
      <View
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 12,
          borderWidth: 1,
          borderColor: '#EADDDD',
          backgroundColor: '#FAF6F6',
          padding: 24,
        }}>
        <Text style={{ fontSize: 14, fontWeight: '500', color: '#5C5454' }}>
          Checking camera permissions...
        </Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          gap: 16,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: '#F3D0D5',
          backgroundColor: '#FCEBED',
          padding: 24,
        }}>
        <Text
          style={{
            textAlign: 'center',
            fontSize: 14,
            fontWeight: '500',
            lineHeight: 20,
            color: '#242424',
          }}>
          GharKhoj requires live camera access to verify room photos. Gallery uploads are disabled.
        </Text>
        <Pressable
          onPress={() => void requestPermission()}
          style={{
            minHeight: 44,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 12,
            backgroundColor: '#A71930',
            paddingHorizontal: 24,
            paddingVertical: 12,
          }}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: '#FFFFFF' }}>
            Grant Camera Permission
          </Text>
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
    setPriceFieldError(false);

    const activePurpose: ListingPurpose =
      category === 'house' || category === 'land' ? listingPurpose : 'rent';
    const priceValidation = validateListingPriceInput(rentNpr, activePurpose);
    if (!priceValidation.paisa || priceValidation.error) {
      setPriceFieldError(true);
      setSubmitError(priceValidation.error);
      return;
    }
    const rentPaisa = priceValidation.paisa;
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
      const created = await createListing(token, {
        category,
        listingPurpose:
          category === 'house' || category === 'land' ? listingPurpose : 'rent',
        ...(category === 'house' || category === 'land'
          ? {
              areaLabel: areaLabel.trim() || null,
              roadAccess: roadAccess.trim() || null,
            }
          : {}),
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
          ...(category === 'land'
            ? {
                waterFacility,
                amenities,
              }
            : {
                ...(category === 'hostel'
                  ? { seaterType: roomOrSeater }
                  : { roomCount: roomOrSeater }),
                washroomType,
                waterFacility,
                floorOrMeals,
                amenities,
              }),
          ...(trimmedSecondaryAddress ? { secondaryAddress: trimmedSecondaryAddress } : {}),
          ...(houseRules.trim() ? { houseRules: houseRules.trim() } : {}),
        },
        waterSupply,
        hasInverter,
        hasBikeParking,
        curfewTime: category === 'land' ? null : curfewTime,
      });

      announceUploadedListing(created);
      setCapturedPhotos([]);
      setShowForm(false);
      setTitle('');
      setSecondaryAddress('');
      setAreaLabel('');
      setRoadAccess('');
      setRentNpr('');
      setDescription('');
      setHouseRules('');
      setWaterSupply('24_7');
      setHasInverter(false);
      setHasBikeParking(category === 'room_flat' || category === 'house');
      setCurfewTime(category === 'hostel' ? '10:00 PM' : category === 'land' ? null : 'No Curfew');
      router.push('/my-listings');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to publish listing.');
    } finally {
      setIsSubmitting(false);
    }
  }

  const thumbnailStrip = capturedPhotos.length > 0 && (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text
          style={{
            fontSize: 11,
            fontWeight: '700',
            letterSpacing: 0.5,
            textTransform: 'uppercase',
            color: '#5C5454',
            flexShrink: 1,
          }}>
          Captured Shots ({capturedPhotos.length}/{MAX_PHOTOS}) · Tap any photo to set Cover
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 10, paddingVertical: 4, paddingRight: 6 }}>
        {capturedPhotos.map((shot, idx) => {
          const isCover = idx === 0;
          return (
            <View key={shot.id} style={{ position: 'relative' }}>
              <Pressable
                onPress={() => handlePromoteToCover(shot.id)}
                style={{
                  width: 96,
                  height: 80,
                  overflow: 'hidden',
                  borderRadius: 12,
                  borderWidth: 2,
                  borderColor: isCover ? '#A71930' : '#EADDDD',
                  backgroundColor: '#FAF6F6',
                }}>
                <Image
                  source={{ uri: shot.uri }}
                  style={{ width: 92, height: 76 }}
                  resizeMode="cover"
                />
                <View
                  style={{
                    position: 'absolute',
                    bottom: 4,
                    left: 4,
                    borderRadius: 6,
                    paddingHorizontal: 6,
                    paddingVertical: 2,
                    backgroundColor: isCover ? '#A71930' : 'rgba(0,0,0,0.65)',
                  }}>
                  <Text style={{ fontSize: 10, fontWeight: '700', color: '#FFFFFF' }}>
                    {isCover ? 'Cover' : `#${idx + 1}`}
                  </Text>
                </View>
              </Pressable>
              <Pressable
                onPress={() => handleRemovePhoto(shot.id)}
                hitSlop={6}
                style={{
                  position: 'absolute',
                  top: -6,
                  right: -6,
                  width: 24,
                  height: 24,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: '#FFFFFF',
                  backgroundColor: '#242424',
                }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>×</Text>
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
      <View style={{ gap: 20 }}>
        <View
          style={{
            overflow: 'hidden',
            borderRadius: 16,
            borderWidth: 1,
            borderColor: '#EADDDD',
            backgroundColor: '#FFFFFF',
          }}>
          <View style={{ position: 'relative' }}>
            <Image
              source={{ uri: coverPhoto.uri }}
              style={{ width: '100%', height: 240, backgroundColor: '#FAF6F6' }}
              resizeMode="cover"
            />
            <View
              style={{
                position: 'absolute',
                top: 12,
                right: 12,
                borderRadius: 999,
                backgroundColor: 'rgba(0,0,0,0.75)',
                paddingHorizontal: 12,
                paddingVertical: 4,
              }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>
                Photos: {capturedPhotos.length} / {MAX_PHOTOS}
              </Text>
            </View>
          </View>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              borderTopWidth: 1,
              borderTopColor: '#F3D0D5',
              backgroundColor: '#FCEBED',
              paddingHorizontal: 16,
              paddingVertical: 12,
            }}>
            <View style={{ minWidth: 0, flex: 1, flexShrink: 1, gap: 2 }}>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '700',
                  letterSpacing: 0.4,
                  textTransform: 'uppercase',
                  color: '#A71930',
                }}>
                Exact Location: Captured by GPS
              </Text>
              <Text style={{ fontSize: 12, fontWeight: '500', color: '#242424' }}>
                {lockedCoords.latitude.toFixed(5)}, {lockedCoords.longitude.toFixed(5)} · Live
                Camera
              </Text>
            </View>
            <Pressable
              onPress={() => setShowForm(false)}
              style={{
                minHeight: 44,
                justifyContent: 'center',
                borderRadius: 12,
                borderWidth: 1,
                borderColor: '#A71930',
                backgroundColor: '#FFFFFF',
                paddingHorizontal: 14,
                paddingVertical: 8,
              }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#A71930' }}>
                {capturedPhotos.length < MAX_PHOTOS
                  ? `+ Add More Photos (${capturedPhotos.length}/${MAX_PHOTOS})`
                  : `Manage Photos (${MAX_PHOTOS}/${MAX_PHOTOS})`}
              </Text>
            </Pressable>
          </View>
          <View style={{ borderTopWidth: 1, borderTopColor: '#F0E6E6', paddingHorizontal: 16, paddingVertical: 12 }}>
            {thumbnailStrip}
          </View>
        </View>

        <View
          style={{
            gap: 16,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: '#EADDDD',
            backgroundColor: '#FAF6F6',
            padding: 16,
          }}>
          <View style={{ gap: 8 }}>
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                letterSpacing: 0.6,
                textTransform: 'uppercase',
                color: '#5C5454',
              }}>
              Category
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(
                [
                  { id: 'room_flat', label: 'Room / Flat' },
                  { id: 'hostel', label: 'Hostel' },
                  { id: 'house', label: 'House' },
                  { id: 'land', label: 'Land' },
                ] as const
              ).map((option) => (
                <Pressable
                  key={option.id}
                  onPress={() => handleCategorySwitch(option.id)}
                  style={{
                    minHeight: 44,
                    minWidth: '46%',
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: category === option.id ? '#A71930' : '#EADDDD',
                    backgroundColor: category === option.id ? '#A71930' : '#FFFFFF',
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                  }}>
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: '600',
                      color: category === option.id ? '#FFFFFF' : '#242424',
                    }}>
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {(category === 'house' || category === 'land') && (
            <View style={{ gap: 12 }}>
              <View style={{ gap: 6 }}>
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: '700',
                    letterSpacing: 0.6,
                    textTransform: 'uppercase',
                    color: '#5C5454',
                  }}>
                  Listing Purpose
                </Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  {(
                    [
                      { id: 'rent', label: 'For Rent' },
                      { id: 'sale', label: 'For Sale' },
                    ] as const
                  ).map((opt) => {
                    const active = listingPurpose === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => setListingPurpose(opt.id)}
                        style={{
                          minHeight: 44,
                          flex: 1,
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: active ? '#A71930' : '#EADDDD',
                          backgroundColor: active ? '#A71930' : '#FFFFFF',
                        }}>
                        <Text
                          style={{
                            fontSize: 14,
                            fontWeight: '600',
                            color: active ? '#FFFFFF' : '#242424',
                          }}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '700',
                      letterSpacing: 0.6,
                      textTransform: 'uppercase',
                      color: '#5C5454',
                    }}>
                    Area (e.g., 4.5 Aana)
                  </Text>
                  <TextInput
                    value={areaLabel}
                    onChangeText={setAreaLabel}
                    placeholder="4.5 Aana / 10 Dhur"
                    placeholderTextColor="#8E8484"
                    maxLength={40}
                    style={{
                      fontSize: 15,
                      minHeight: 44,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: '#EADDDD',
                      backgroundColor: '#FFFFFF',
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      color: '#242424',
                    }}
                  />
                </View>

                <View style={{ flex: 1, gap: 6 }}>
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '700',
                      letterSpacing: 0.6,
                      textTransform: 'uppercase',
                      color: '#5C5454',
                    }}>
                    Road Access
                  </Text>
                  <TextInput
                    value={roadAccess}
                    onChangeText={setRoadAccess}
                    placeholder="13 ft pitched"
                    placeholderTextColor="#8E8484"
                    maxLength={60}
                    style={{
                      fontSize: 15,
                      minHeight: 44,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: '#EADDDD',
                      backgroundColor: '#FFFFFF',
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      color: '#242424',
                    }}
                  />
                </View>
              </View>
            </View>
          )}

          <View style={{ gap: 6 }}>
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                letterSpacing: 0.6,
                textTransform: 'uppercase',
                color: '#5C5454',
              }}>
              Title
            </Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder={
                category === 'land'
                  ? 'e.g., Residential Corner Plot in Suryabinayak'
                  : category === 'house'
                    ? 'e.g., 2.5-Storey Modern House in Imadol'
                    : isHostel
                      ? 'e.g., Kamalpokhari Scholar Boys Hostel'
                      : 'e.g., Sunny Single Room with Attached Bathroom'
              }
              placeholderTextColor="#8E8484"
              style={{
                fontSize: 16,
                minHeight: 44,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: '#EADDDD',
                backgroundColor: '#FFFFFF',
                paddingHorizontal: 14,
                paddingVertical: 10,
                color: '#242424',
              }}
            />
          </View>

          <View style={{ gap: 8 }}>
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                letterSpacing: 0.6,
                textTransform: 'uppercase',
                color: '#5C5454',
              }}>
              Municipality (Editable Address)
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {MUNICIPALITIES.map((city) => (
                <Pressable
                  key={city}
                  onPress={() => setMunicipality(city)}
                  style={{
                    minHeight: 44,
                    justifyContent: 'center',
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: municipality === city ? '#A71930' : '#EADDDD',
                    backgroundColor: municipality === city ? '#A71930' : '#FFFFFF',
                    paddingHorizontal: 16,
                    paddingVertical: 8,
                  }}>
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '600',
                      color: municipality === city ? '#FFFFFF' : '#242424',
                    }}>
                    {city}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                letterSpacing: 0.6,
                textTransform: 'uppercase',
                color: '#5C5454',
              }}>
              Secondary Address / Landmark (Optional)
            </Text>
            <TextInput
              value={secondaryAddress}
              onChangeText={setSecondaryAddress}
              placeholder={
                category === 'land' || category === 'house'
                  ? 'e.g., Near Suryabinayak Chowk, Ward 6'
                  : 'e.g., Near Pulchowk Campus Gate, Ward 3, House #12'
              }
              placeholderTextColor="#8E8484"
              style={{
                fontSize: 16,
                minHeight: 44,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: '#EADDDD',
                backgroundColor: '#FFFFFF',
                paddingHorizontal: 14,
                paddingVertical: 10,
                color: '#242424',
              }}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                letterSpacing: 0.6,
                textTransform: 'uppercase',
                color: '#5C5454',
              }}>
              {(category === 'house' || category === 'land') && listingPurpose === 'sale'
                ? 'Total Asking Price (NPR)'
                : 'Monthly Rent (NPR)'}
            </Text>
            <TextInput
              value={rentNpr}
              onChangeText={(next) => {
                setRentNpr(next);
                if (priceFieldError) {
                  setPriceFieldError(false);
                }
              }}
              keyboardType="numeric"
              placeholder={
                (category === 'house' || category === 'land') && listingPurpose === 'sale'
                  ? 'e.g., 28500000'
                  : 'e.g., 8500'
              }
              placeholderTextColor="#8E8484"
              style={{
                fontSize: 16,
                minHeight: 44,
                borderRadius: 12,
                borderWidth: priceFieldError ? 1.5 : 1,
                borderColor: priceFieldError ? '#D64550' : '#EADDDD',
                backgroundColor: priceFieldError ? '#FEF2F2' : '#FFFFFF',
                paddingHorizontal: 14,
                paddingVertical: 10,
                color: '#242424',
              }}
            />
          </View>

          {/* Nepal-Specific Property Specifications */}
          {category !== 'land' && (
            <View
              style={{
                gap: 16,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: '#EADDDD',
                backgroundColor: '#FFFFFF',
                padding: 16,
              }}>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '800',
                  letterSpacing: 0.6,
                  textTransform: 'uppercase',
                  color: '#A71930',
                }}>
                {isHostel
                  ? 'Hostel Specifications'
                  : category === 'house'
                    ? 'House Specifications'
                    : 'Room & Flat Specifications'}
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

              <View style={{ gap: 8 }}>
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: '700',
                    letterSpacing: 0.6,
                    textTransform: 'uppercase',
                    color: '#5C5454',
                  }}>
                  Facilities &amp; Essentials (Multi-Select)
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {amenityOptions.map((item) => {
                    const active = amenities.includes(item);
                    return (
                      <Pressable
                        key={item}
                        onPress={() => toggleAmenity(item)}
                        style={{
                          minHeight: 44,
                          justifyContent: 'center',
                          borderRadius: 999,
                          borderWidth: 1,
                          borderColor: active ? '#A71930' : '#EADDDD',
                          backgroundColor: active ? '#A71930' : '#FFFFFF',
                          paddingHorizontal: 14,
                          paddingVertical: 8,
                        }}>
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '600',
                            color: active ? '#FFFFFF' : '#242424',
                          }}>
                          {active ? `✓ ${item}` : item}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          )}

          <RentalEssentialsEditor
            category={category}
            listingPurpose={
              category === 'house' || category === 'land' ? listingPurpose : 'rent'
            }
            waterSupply={waterSupply}
            onChangeWaterSupply={setWaterSupply}
            hasInverter={hasInverter}
            onToggleInverter={() => setHasInverter((prev) => !prev)}
            hasBikeParking={hasBikeParking}
            onToggleBikeParking={() => setHasBikeParking((prev) => !prev)}
            curfewTime={curfewTime}
            onChangeCurfewTime={setCurfewTime}
          />

          <View style={{ gap: 6 }}>
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                letterSpacing: 0.6,
                textTransform: 'uppercase',
                color: '#5C5454',
              }}>
              Short Description
            </Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
              placeholder={
                category === 'land'
                  ? 'e.g., Flat residential plot, south-facing, clear boundary, wide road access'
                  : category === 'house'
                    ? 'e.g., 2.5-storey modern home with terrace, parking, and sunny rooms'
                    : isHostel
                      ? 'e.g., Twin-sharing rooms with 3 meals, fiber Wi-Fi, and study desks'
                      : 'e.g., Bright room with terrace access, quiet study neighborhood'
              }
              placeholderTextColor="#8E8484"
              style={{
                fontSize: 16,
                minHeight: 96,
                textAlignVertical: 'top',
                borderRadius: 12,
                borderWidth: 1,
                borderColor: '#EADDDD',
                backgroundColor: '#FFFFFF',
                paddingHorizontal: 14,
                paddingVertical: 10,
                color: '#242424',
              }}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                letterSpacing: 0.6,
                textTransform: 'uppercase',
                color: '#5C5454',
              }}>
              {category === 'land' || listingPurpose === 'sale'
                ? 'Additional Notes / Terms (Optional)'
                : 'Additional Notes / House Rules (Optional)'}
            </Text>
            <TextInput
              value={houseRules}
              onChangeText={setHouseRules}
              multiline
              numberOfLines={2}
              placeholder={
                category === 'land' || listingPurpose === 'sale'
                  ? 'e.g., Clear Lalpurja, negotiable price, immediate handover'
                  : 'e.g., Gate closes at 10 PM, electricity by sub-meter, 1 month deposit'
              }
              placeholderTextColor="#8E8484"
              style={{
                fontSize: 16,
                minHeight: 80,
                textAlignVertical: 'top',
                borderRadius: 12,
                borderWidth: 1,
                borderColor: '#EADDDD',
                backgroundColor: '#FFFFFF',
                paddingHorizontal: 14,
                paddingVertical: 10,
                color: '#242424',
              }}
            />
          </View>

          {submitError && (
            <Text style={{ fontSize: 14, fontWeight: '500', color: '#D64550' }}>{submitError}</Text>
          )}

          <Pressable
            disabled={isSubmitting}
            onPress={() => void handlePublish()}
            style={{
              minHeight: 44,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 12,
              backgroundColor: isSubmitting ? '#881326' : '#A71930',
              paddingVertical: 14,
            }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>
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
    <View style={{ gap: 14 }}>
      {/* Live Camera Viewfinder with Photo Counter Badge */}
      <View
        style={{
          position: 'relative',
          width: '100%',
          height: 340,
          overflow: 'hidden',
          borderRadius: 16,
          borderWidth: 1,
          borderColor: '#EADDDD',
          backgroundColor: '#000000',
        }}>
        <CameraView
          key={`camera-${facing}`}
          ref={cameraRef}
          style={{ flex: 1 }}
          facing={facing}
          onMountError={handleCameraMountError}
        />
        <View
          style={{
            position: 'absolute',
            top: 12,
            right: 12,
            borderRadius: 999,
            backgroundColor: 'rgba(0,0,0,0.75)',
            paddingHorizontal: 12,
            paddingVertical: 4,
          }}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>
            Photos: {capturedPhotos.length} / {MAX_PHOTOS}
          </Text>
        </View>
        {isMaxReached && (
          <View
            style={{
              position: 'absolute',
              bottom: 12,
              left: 12,
              right: 12,
              alignItems: 'center',
              borderRadius: 12,
              backgroundColor: 'rgba(0,0,0,0.8)',
              paddingHorizontal: 12,
              paddingVertical: 8,
            }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>
              Maximum 5 photos reached
            </Text>
          </View>
        )}
      </View>

      {/* Live GPS Status Pill & Gesture-Safe Prompt Action */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: '#EADDDD',
          backgroundColor: '#FAF6F6',
          paddingHorizontal: 14,
          paddingVertical: 10,
        }}>
        {gpsStatus === 'locked' && lockedCoords ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#16A34A' }} />
            <Text style={{ fontSize: 12, fontWeight: '700', color: '#A71930', flexShrink: 1 }}>
              ✓ Exact Location: Captured by GPS ({lockedCoords.latitude.toFixed(5)},{' '}
              {lockedCoords.longitude.toFixed(5)})
            </Text>
          </View>
        ) : (
          <>
            <View style={{ minWidth: 0, flex: 1, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  backgroundColor:
                    gpsStatus === 'locating'
                      ? '#D64550'
                      : gpsStatus === 'prompt_ready'
                        ? '#A71930'
                        : '#D97706',
                }}
              />
              <Text style={{ flex: 1, flexShrink: 1, fontSize: 12, fontWeight: '600', color: '#242424' }}>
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
              style={{
                minHeight: 44,
                justifyContent: 'center',
                borderRadius: 12,
                backgroundColor: gpsStatus === 'locating' ? '#881326' : '#A71930',
                paddingHorizontal: 16,
                paddingVertical: 8,
              }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>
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
        <View
          style={{
            borderRadius: 12,
            borderWidth: 1,
            borderColor: '#F3D0D5',
            backgroundColor: '#FCEBED',
            paddingHorizontal: 14,
            paddingVertical: 10,
          }}>
          <Text style={{ fontSize: 12, fontWeight: '500', lineHeight: 16, color: '#A71930' }}>
            {gpsError}
          </Text>
        </View>
      )}

      {cameraNotice && (
        <Text style={{ textAlign: 'center', fontSize: 12, fontWeight: '500', color: '#5C5454' }}>
          {cameraNotice}
        </Text>
      )}

      {captureError && !gpsError && (
        <Text style={{ textAlign: 'center', fontSize: 14, fontWeight: '500', color: '#D64550' }}>
          {captureError}
        </Text>
      )}

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <Pressable
          disabled={isSwitchingCamera || isCapturing}
          onPress={handleFlipCamera}
          style={{
            minHeight: 44,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 12,
            borderWidth: 1,
            borderColor: '#EADDDD',
            backgroundColor: isSwitchingCamera ? '#FAF6F6' : '#FFFFFF',
            paddingHorizontal: 16,
            paddingVertical: 12,
          }}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: '#242424' }}>
            {facing === 'back' ? 'Flip (Rear)' : 'Flip (Front)'}
          </Text>
        </Pressable>
        <Pressable
          disabled={isCapturing || isSwitchingCamera || isMaxReached}
          onPress={() => void handleCapture()}
          style={{
            minHeight: 44,
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 12,
            borderWidth: isMaxReached ? 1 : 0,
            borderColor: '#EADDDD',
            backgroundColor: isMaxReached
              ? '#FAF6F6'
              : isCapturing || isSwitchingCamera
                ? '#881326'
                : '#A71930',
            paddingHorizontal: 20,
            paddingVertical: 12,
          }}>
          <Text
            style={{
              fontSize: 14,
              fontWeight: '700',
              color: isMaxReached ? '#5C5454' : '#FFFFFF',
            }}>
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
            style={{
              minHeight: 44,
              width: '100%',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 12,
              backgroundColor: '#A71930',
              paddingHorizontal: 20,
              paddingVertical: 14,
            }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>
              Continue with {capturedPhotos.length} Photo{capturedPhotos.length === 1 ? '' : 's'}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
