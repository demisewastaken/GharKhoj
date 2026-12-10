import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandLogoPlaceholder } from '@/components/brand-logo-placeholder';
import { InstallAppBanner } from '@/components/install-app-banner';
import { OtpCodeBoxes } from '@/components/otp-code-boxes';
import { TempleSkylineBackdrop } from '@/components/temple-skyline-backdrop';
import { OtpRequestError, useAuth } from '@/lib/auth';
import { fetchMyListings } from '@/lib/listings';
import { useListingsCache } from '@/lib/listings-cache';
import { useSavedListings } from '@/lib/saved-listings';

const NEPALI_PHONE_REGEX = /^\+9779[78]\d{8}$/;

function normalizeNepaliPhone(raw: string): string {
  const cleaned = raw.trim().replace(/[\s()-]+/g, '');
  if (cleaned.startsWith('00977')) {
    return `+977${cleaned.slice(5)}`;
  }
  if (/^9779[78]\d{8}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  if (/^09[78]\d{8}$/.test(cleaned)) {
    return `+977${cleaned.slice(1)}`;
  }
  if (/^9[78]\d{8}$/.test(cleaned)) {
    return `+977${cleaned}`;
  }
  return cleaned;
}

function formatCountdownMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getProfileInitials(fullName?: string | null): string {
  const trimmed = fullName?.trim();
  if (!trimmed) {
    return 'GK';
  }
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const first = parts[0]![0] ?? '';
    const last = parts[parts.length - 1]![0] ?? '';
    return `${first}${last}`.toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase();
}

function formatMemberSince(createdAt?: string): string {
  if (!createdAt) {
    return 'Member since 2026';
  }
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) {
    return 'Member since 2026';
  }
  const monthYear = parsed.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });
  return `Member since ${monthYear}`;
}

function ActionRowIcon({ variant }: { variant: 'camera' | 'listings' | 'phone' | 'shield' | 'logout' | 'trash' }) {
  if (variant === 'camera') {
    return (
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 10,
          backgroundColor: '#FCEBED',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: '#A71930' }}>+</Text>
      </View>
    );
  }
  if (variant === 'listings') {
    return (
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 10,
          backgroundColor: '#FFF5F5',
          borderWidth: 1,
          borderColor: '#F3D0D5',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 3,
        }}>
        <View style={{ width: 14, height: 2, borderRadius: 1, backgroundColor: '#A71930' }} />
        <View style={{ width: 14, height: 2, borderRadius: 1, backgroundColor: '#A71930' }} />
        <View style={{ width: 10, height: 2, borderRadius: 1, backgroundColor: '#A71930' }} />
      </View>
    );
  }
  if (variant === 'phone') {
    return (
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 10,
          backgroundColor: '#ECFDF5',
          borderWidth: 1,
          borderColor: '#BBF7D0',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Text style={{ fontSize: 13, fontWeight: '800', color: '#15803D' }}>✓</Text>
      </View>
    );
  }
  if (variant === 'shield') {
    return (
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 10,
          backgroundColor: '#FAF6F6',
          borderWidth: 1,
          borderColor: '#EADDDD',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <View
          style={{
            width: 12,
            height: 14,
            borderRadius: 3,
            borderBottomLeftRadius: 7,
            borderBottomRightRadius: 7,
            borderWidth: 1.8,
            borderColor: '#5C5454',
          }}
        />
      </View>
    );
  }
  if (variant === 'logout') {
    return (
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 10,
          backgroundColor: '#FAF6F6',
          borderWidth: 1,
          borderColor: '#EADDDD',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Text style={{ fontSize: 14, fontWeight: '700', color: '#242424' }}>↪</Text>
      </View>
    );
  }
  return (
    <View
      style={{
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Text style={{ fontSize: 14, fontWeight: '800', color: '#B91C1C' }}>✕</Text>
    </View>
  );
}

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  const { token, user, requestOtp, verifyOtp, updateProfileName, logout, deleteAccount } =
    useAuth();
  const { listingsById, upsertListings } = useListingsCache();
  const { savedIds } = useSavedListings();

  const [phoneInput, setPhoneInput] = useState('+977');
  const [otpCode, setOtpCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [isEditingName, setIsEditingName] = useState(false);
  const [editNameInput, setEditNameInput] = useState(user?.fullName ?? '');
  const [savingName, setSavingName] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [otpExpiresAt, setOtpExpiresAt] = useState<number | null>(null);
  const [otpRemainingSeconds, setOtpRemainingSeconds] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [sandboxOtpNotice, setSandboxOtpNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    setEditNameInput(user?.fullName ?? '');
  }, [user?.fullName]);

  // Keep user's posted rooms synced in cache so Account Activity counts are accurate on cold boot.
  useEffect(() => {
    if (!token || !user) {
      return;
    }
    let active = true;
    void fetchMyListings(token)
      .then((mine) => {
        if (active && mine.length > 0) {
          upsertListings(mine);
        }
      })
      .catch(() => {
        // Offline / cold-start fallback keeps cached counts cleanly.
      });
    return () => {
      active = false;
    };
  }, [token, user, upsertListings]);

  const isOtpExpired = otpSent && otpExpiresAt !== null && otpRemainingSeconds <= 0;

  useEffect(() => {
    if (!otpSent || otpExpiresAt === null) {
      return;
    }
    const updateRemaining = () => {
      const remaining = Math.max(0, Math.ceil((otpExpiresAt - Date.now()) / 1000));
      setOtpRemainingSeconds(remaining);
      if (remaining <= 0) {
        setOtpCode('');
        setSandboxOtpNotice(null);
        setCooldownSeconds(0);
      }
    };
    updateRemaining();
    const timer = setInterval(updateRemaining, 1000);
    return () => clearInterval(timer);
  }, [otpSent, otpExpiresAt]);

  useEffect(() => {
    if (cooldownSeconds <= 0) {
      return;
    }
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds > 0]);

  const myListingsCount = useMemo(() => {
    if (!user) return 0;
    return Object.values(listingsById).filter((item) => item.ownerId === user.id).length;
  }, [listingsById, user]);

  async function handleRequestOtp() {
    if (busy || (!isOtpExpired && cooldownSeconds > 0)) {
      return;
    }
    setError(null);
    const normalized = normalizeNepaliPhone(phoneInput);
    if (!NEPALI_PHONE_REGEX.test(normalized)) {
      setError('Enter a valid Nepali mobile number (+97798XXXXXXXX or +97797XXXXXXXX).');
      return;
    }

    setBusy(true);
    try {
      const result = await requestOtp(normalized);
      const expiresSec = result.expiresInSeconds ?? 300;
      setPhoneInput(normalized);
      setOtpCode('');
      setOtpSent(true);
      setOtpExpiresAt(Date.now() + expiresSec * 1000);
      setOtpRemainingSeconds(expiresSec);
      setCooldownSeconds(result.retryAfterSeconds ?? 60);
      if (result.deliveryMode === 'demo' && result.demoOtp) {
        setSandboxOtpNotice(`Sandbox OTP (WhatsApp API unconfigured): ${result.demoOtp}`);
      } else if (result.devOtp) {
        setSandboxOtpNotice(`Sandbox OTP (WhatsApp API unconfigured): ${result.devOtp}`);
      } else {
        setSandboxOtpNotice(null);
      }
    } catch (err) {
      if (err instanceof OtpRequestError && err.status === 429 && err.retryAfterSeconds) {
        setCooldownSeconds(err.retryAfterSeconds);
        setOtpSent(true);
      }
      setError(err instanceof Error ? err.message : 'Failed to send WhatsApp OTP');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp() {
    setError(null);
    if (isOtpExpired) {
      setError('Your OTP has expired. Request a new code to continue.');
      return;
    }
    const normalized = normalizeNepaliPhone(phoneInput);
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setError('Enter the 6-digit OTP code.');
      return;
    }

    setBusy(true);
    try {
      await verifyOtp(normalized, otpCode.trim(), fullName);
      setOtpCode('');
      setOtpSent(false);
      setOtpExpiresAt(null);
      setOtpRemainingSeconds(0);
      setSandboxOtpNotice(null);
      setCooldownSeconds(0);
      router.push('/');
    } catch (err) {
      if (err instanceof OtpRequestError && (err.status === 410 || err.code === 'OTP_EXPIRED')) {
        setOtpExpiresAt(Date.now());
        setOtpRemainingSeconds(0);
        setOtpCode('');
        setSandboxOtpNotice(null);
        setCooldownSeconds(0);
        setError('Your OTP has expired. Request a new code to continue.');
      } else {
        setError(err instanceof Error ? err.message : 'Invalid OTP code');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveProfileName() {
    setError(null);
    setProfileNotice(null);
    const trimmed = editNameInput.trim();
    if (trimmed.length < 2 || trimmed.length > 60) {
      setError('Display name must be between 2 and 60 characters.');
      return;
    }

    setSavingName(true);
    try {
      await updateProfileName(trimmed);
      setProfileNotice('Profile name updated');
      setIsEditingName(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update display name');
    } finally {
      setSavingName(false);
    }
  }

  async function executeDeleteAccount() {
    setBusy(true);
    setError(null);
    try {
      await deleteAccount();
      setConfirmingDelete(false);
      router.replace('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete account');
    } finally {
      setBusy(false);
    }
  }

  function handleDeletePress() {
    if (Platform.OS === 'web') {
      setConfirmingDelete(true);
      return;
    }
    Alert.alert(
      'Delete Account & Data',
      'This will permanently delete your verified profile, all uploaded listings, call logs, and room photos. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Forever',
          style: 'destructive',
          onPress: () => void executeDeleteAccount(),
        },
      ],
    );
  }

  const isSendDisabled = busy || (!isOtpExpired && cooldownSeconds > 0);
  const scrollContentStyle = {
    alignItems: 'center' as const,
    paddingHorizontal: 14,
    paddingTop: Platform.OS === 'web' ? (isMobile ? 80 : 96) : 16,
    paddingBottom: 110,
  };

  if (user) {
    const hasCustomName = Boolean(user.fullName?.trim());
    const displayName = user.fullName?.trim() || 'GharKhoj Member';
    const verifiedPhone = user.phoneMasked ?? user.maskedPhone;
    const initials = getProfileInitials(user.fullName);
    const memberSinceText = formatMemberSince(user.createdAt);

    return (
      <View
        style={{
          position: 'relative',
          flex: 1,
          backgroundColor: '#FFF5F5',
          paddingTop: Platform.OS === 'web' ? insets.top : 0,
        }}>
        <TempleSkylineBackdrop />
        <KeyboardAvoidingView
          style={{ flex: 1, zIndex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={scrollContentStyle}>
            <View
              className="mx-auto w-full max-w-[760px]"
              style={{
                width: '100%',
                maxWidth: 760,
                alignSelf: 'center',
                zIndex: 1,
                alignItems: 'center',
                gap: 14,
              }}>
              {/* Executive Profile Identity Card */}
              <View
                style={{
                  width: '100%',
                  maxWidth: 520,
                  overflow: 'hidden',
                  borderRadius: 18,
                  borderWidth: 1,
                  borderColor: '#EADDDD',
                  backgroundColor: '#FFFFFF',
                }}>
                <View style={{ height: 6, width: '100%', backgroundColor: '#A71930' }} />

                <View style={{ padding: isMobile ? 18 : 22, gap: 16 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                    {/* Monogram Avatar */}
                    <View
                      style={{
                        position: 'relative',
                        width: 68,
                        height: 68,
                        borderRadius: 34,
                        backgroundColor: '#FCEBED',
                        borderWidth: 2,
                        borderColor: '#A71930',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <Text style={{ fontSize: 22, fontWeight: '800', color: '#A71930' }}>
                        {initials}
                      </Text>
                      <View
                        style={{
                          position: 'absolute',
                          bottom: 1,
                          right: 1,
                          width: 15,
                          height: 15,
                          borderRadius: 7.5,
                          backgroundColor: '#16A34A',
                          borderWidth: 2.5,
                          borderColor: '#FFFFFF',
                        }}
                      />
                    </View>

                    {/* Identity Stack */}
                    <View style={{ flex: 1, flexShrink: 1, gap: 6 }}>
                      <View
                        style={{
                          flexDirection: 'row',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}>
                        <Text
                          style={{
                            fontSize: 21,
                            fontWeight: '800',
                            color: '#1F1A1A',
                            flexShrink: 1,
                          }}>
                          {displayName}
                        </Text>

                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            setEditNameInput(user.fullName ?? '');
                            setProfileNotice(null);
                            setError(null);
                            setIsEditingName((prev) => !prev);
                          }}
                          style={{
                            minHeight: 32,
                            justifyContent: 'center',
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: '#F3D0D5',
                            backgroundColor: '#FCEBED',
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                          }}>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#A71930' }}>
                            ✎ Edit
                          </Text>
                        </Pressable>
                      </View>

                      <View
                        style={{
                          alignSelf: 'flex-start',
                          borderRadius: 999,
                          borderWidth: 1,
                          borderColor: '#BBF7D0',
                          backgroundColor: '#ECFDF5',
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                        }}>
                        <Text style={{ fontSize: 12, fontWeight: '700', color: '#15803D' }}>
                          ✓ Verified Phone • {verifiedPhone}
                        </Text>
                      </View>

                      <Text style={{ fontSize: 12, fontWeight: '500', color: '#5C5454' }}>
                        {memberSinceText}
                      </Text>
                    </View>
                  </View>

                  {!hasCustomName && !isEditingName && (
                    <Pressable
                      onPress={() => {
                        setEditNameInput('');
                        setProfileNotice(null);
                        setError(null);
                        setIsEditingName(true);
                      }}
                      style={{
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: '#F3D0D5',
                        backgroundColor: '#FFF5F5',
                        paddingHorizontal: 14,
                        paddingVertical: 10,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}>
                      <Text style={{ fontSize: 13, fontWeight: '600', color: '#A71930' }}>
                        Add your display name so renters &amp; owners recognize you
                      </Text>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: '#A71930' }}>+</Text>
                    </Pressable>
                  )}

                  {isEditingName && (
                    <View
                      style={{
                        gap: 10,
                        borderRadius: 14,
                        borderWidth: 1,
                        borderColor: '#F0E6E6',
                        backgroundColor: '#FAF6F6',
                        padding: 14,
                      }}>
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '700',
                          letterSpacing: 0.6,
                          textTransform: 'uppercase',
                          color: '#5C5454',
                        }}>
                        Display Name
                      </Text>
                      <TextInput
                        value={editNameInput}
                        onChangeText={(text) => {
                          setEditNameInput(text);
                          if (profileNotice) setProfileNotice(null);
                        }}
                        placeholder="Your Name (e.g., Samyak Manandhar)"
                        placeholderTextColor="#8E8484"
                        maxLength={60}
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
                      <View style={{ flexDirection: 'row', gap: 10 }}>
                        <Pressable
                          disabled={savingName}
                          onPress={() => {
                            setIsEditingName(false);
                            setEditNameInput(user.fullName ?? '');
                            setError(null);
                          }}
                          style={{
                            minHeight: 44,
                            flex: 1,
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: 12,
                            borderWidth: 1,
                            borderColor: '#EADDDD',
                            backgroundColor: '#FFFFFF',
                            paddingHorizontal: 14,
                          }}>
                          <Text style={{ fontSize: 13, fontWeight: '700', color: '#242424' }}>
                            Cancel
                          </Text>
                        </Pressable>
                        <Pressable
                          disabled={savingName}
                          onPress={() => void handleSaveProfileName()}
                          style={{
                            minHeight: 44,
                            flex: 1,
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: 12,
                            backgroundColor: savingName ? '#881326' : '#A71930',
                            paddingHorizontal: 16,
                          }}>
                          <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>
                            {savingName ? 'Saving...' : 'Save'}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  )}

                  {profileNotice && (
                    <View
                      style={{
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: '#BBF7D0',
                        backgroundColor: '#ECFDF5',
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                      }}>
                      <Text style={{ fontSize: 12, fontWeight: '600', color: '#15803D' }}>
                        ✓ {profileNotice}
                      </Text>
                    </View>
                  )}

                  {error && (
                    <Text style={{ fontSize: 13, fontWeight: '500', color: '#D64550' }}>
                      {error}
                    </Text>
                  )}
                </View>
              </View>

              {/* 3-Column Account Activity Summary Row */}
              <View
                style={{
                  width: '100%',
                  maxWidth: 520,
                  flexDirection: 'row',
                  gap: 10,
                }}>
                <Pressable
                  onPress={() => router.push('/my-listings')}
                  style={{
                    flex: 1,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: '#EADDDD',
                    backgroundColor: '#FFFFFF',
                    paddingVertical: 14,
                    paddingHorizontal: 10,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 3,
                  }}>
                  <Text style={{ fontSize: 20, fontWeight: '800', color: '#A71930' }}>
                    {myListingsCount}
                  </Text>
                  <Text style={{ fontSize: 11, fontWeight: '600', color: '#5C5454' }} numberOfLines={1}>
                    My Listings
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => router.push('/my-listings')}
                  style={{
                    flex: 1,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: '#EADDDD',
                    backgroundColor: '#FFFFFF',
                    paddingVertical: 14,
                    paddingHorizontal: 10,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 3,
                  }}>
                  <Text style={{ fontSize: 20, fontWeight: '800', color: '#A71930' }}>
                    {savedIds.length}
                  </Text>
                  <Text style={{ fontSize: 11, fontWeight: '600', color: '#5C5454' }} numberOfLines={1}>
                    Saved Rooms
                  </Text>
                </Pressable>

                <View
                  style={{
                    flex: 1,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: '#EADDDD',
                    backgroundColor: '#FFFFFF',
                    paddingVertical: 14,
                    paddingHorizontal: 10,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 3,
                  }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: '#15803D' }} numberOfLines={1}>
                    Verified
                  </Text>
                  <Text style={{ fontSize: 11, fontWeight: '600', color: '#5C5454' }} numberOfLines={1}>
                    GPS + OTP
                  </Text>
                </View>
              </View>

              {/* Structured "Workspace" Action Card */}
              <View
                style={{
                  width: '100%',
                  maxWidth: 520,
                  overflow: 'hidden',
                  borderRadius: 18,
                  borderWidth: 1,
                  borderColor: '#EADDDD',
                  backgroundColor: '#FFFFFF',
                }}>
                <View style={{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: 10 }}>
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '700',
                      letterSpacing: 0.7,
                      textTransform: 'uppercase',
                      color: '#5C5454',
                    }}>
                    Workspace
                  </Text>
                </View>

                <Pressable
                  onPress={() => router.push('/capture')}
                  style={{
                    minHeight: 58,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    borderTopWidth: 1,
                    borderTopColor: '#F2E8E9',
                    paddingHorizontal: 18,
                    paddingVertical: 12,
                  }}>
                  <ActionRowIcon variant="camera" />
                  <View style={{ flex: 1, flexShrink: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: '#1F1A1A' }}>
                      Post a Verified Room
                    </Text>
                    <Text style={{ fontSize: 12, color: '#5C5454' }} numberOfLines={1}>
                      Capture live camera photos with GPS proof
                    </Text>
                  </View>
                  <Text style={{ fontSize: 18, fontWeight: '600', color: '#9E9494' }}>›</Text>
                </Pressable>

                <Pressable
                  onPress={() => router.push('/my-listings')}
                  style={{
                    minHeight: 58,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    borderTopWidth: 1,
                    borderTopColor: '#F2E8E9',
                    paddingHorizontal: 18,
                    paddingVertical: 12,
                  }}>
                  <ActionRowIcon variant="listings" />
                  <View style={{ flex: 1, flexShrink: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: '#1F1A1A' }}>
                      Manage Listings &amp; Shortlist
                    </Text>
                    <Text style={{ fontSize: 12, color: '#5C5454' }} numberOfLines={1}>
                      Edit rent, toggle rented status, or view saved rooms
                    </Text>
                  </View>
                  <Text style={{ fontSize: 18, fontWeight: '600', color: '#9E9494' }}>›</Text>
                </Pressable>
              </View>

              {/* Structured "Account & Security" Card */}
              <View
                style={{
                  width: '100%',
                  maxWidth: 520,
                  overflow: 'hidden',
                  borderRadius: 18,
                  borderWidth: 1,
                  borderColor: '#EADDDD',
                  backgroundColor: '#FFFFFF',
                }}>
                <View style={{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: 10 }}>
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '700',
                      letterSpacing: 0.7,
                      textTransform: 'uppercase',
                      color: '#5C5454',
                    }}>
                    Account &amp; Security
                  </Text>
                </View>

                <View
                  style={{
                    minHeight: 56,
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    borderTopWidth: 1,
                    borderTopColor: '#F2E8E9',
                    paddingHorizontal: 18,
                    paddingVertical: 12,
                  }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                    <ActionRowIcon variant="phone" />
                    <View style={{ flexShrink: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: '#1F1A1A' }}>
                        Verified Mobile Number
                      </Text>
                      <Text style={{ fontSize: 12, color: '#5C5454' }}>{verifiedPhone}</Text>
                    </View>
                  </View>
                  <View
                    style={{
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: '#BBF7D0',
                      backgroundColor: '#ECFDF5',
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                    }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#15803D' }}>
                      Protected • Masked publicly
                    </Text>
                  </View>
                </View>

                <Pressable
                  onPress={() => router.push('/privacy')}
                  style={{
                    minHeight: 54,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    borderTopWidth: 1,
                    borderTopColor: '#F2E8E9',
                    paddingHorizontal: 18,
                    paddingVertical: 12,
                  }}>
                  <ActionRowIcon variant="shield" />
                  <View style={{ flex: 1, flexShrink: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '600', color: '#1F1A1A' }}>
                      Privacy Policy &amp; Data Safety
                    </Text>
                  </View>
                  <Text style={{ fontSize: 18, fontWeight: '600', color: '#9E9494' }}>›</Text>
                </Pressable>

                <Pressable
                  onPress={() => void logout()}
                  style={{
                    minHeight: 50,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    borderTopWidth: 1,
                    borderTopColor: '#F2E8E9',
                    paddingHorizontal: 18,
                    paddingVertical: 12,
                  }}>
                  <ActionRowIcon variant="logout" />
                  <Text style={{ fontSize: 14, fontWeight: '600', color: '#242424' }}>Sign Out</Text>
                </Pressable>

                <View style={{ borderTopWidth: 1, borderTopColor: '#F2E8E9' }}>
                  {confirmingDelete ? (
                    <View
                      style={{
                        gap: 12,
                        backgroundColor: '#FEF2F2',
                        padding: 16,
                      }}>
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '500',
                          lineHeight: 18,
                          color: '#242424',
                        }}>
                        Permanently delete your account, all listings, call logs, and stored room
                        photos?
                      </Text>
                      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
                        <Pressable
                          onPress={() => setConfirmingDelete(false)}
                          style={{
                            minHeight: 44,
                            justifyContent: 'center',
                            borderRadius: 10,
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
                          disabled={busy}
                          onPress={() => void executeDeleteAccount()}
                          style={{
                            minHeight: 44,
                            justifyContent: 'center',
                            borderRadius: 10,
                            backgroundColor: '#B91C1C',
                            paddingHorizontal: 14,
                            paddingVertical: 8,
                          }}>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>
                            {busy ? 'Deleting...' : 'Confirm Delete'}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : (
                    <Pressable
                      disabled={busy}
                      onPress={handleDeletePress}
                      style={{
                        minHeight: 52,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                        paddingHorizontal: 18,
                        paddingVertical: 12,
                      }}>
                      <ActionRowIcon variant="trash" />
                      <Text style={{ fontSize: 14, fontWeight: '600', color: '#B91C1C' }}>
                        Delete Account &amp; Data
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>

              {Platform.OS === 'web' && (
                <View style={{ width: '100%', maxWidth: 520 }}>
                  <InstallAppBanner />
                </View>
              )}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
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
      <KeyboardAvoidingView
        style={{ flex: 1, zIndex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={scrollContentStyle}>
          <View
            className="mx-auto w-full max-w-[760px]"
            style={{
              width: '100%',
              maxWidth: 760,
              alignSelf: 'center',
              zIndex: 1,
              alignItems: 'center',
              gap: 14,
            }}>
            <View
              style={{
                width: '100%',
                maxWidth: 480,
                gap: 20,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: '#EADDDD',
                backgroundColor: '#FFFFFF',
                padding: isMobile ? 20 : 28,
              }}>
              <View style={{ gap: 6 }}>
                <BrandLogoPlaceholder size="md" />
                <Text
                  style={{
                    marginTop: 2,
                    fontSize: 11,
                    fontWeight: '700',
                    letterSpacing: 1.2,
                    color: '#A71930',
                  }}>
                  FIND YOUR PLACE. FIND YOUR HOME.
                </Text>
                <Text style={{ marginTop: 8, fontSize: 18, fontWeight: '700', color: '#242424' }}>
                  Verify Phone via WhatsApp
                </Text>
                <Text style={{ fontSize: 14, lineHeight: 20, color: '#5C5454' }}>
                  Verify your Nepali mobile number (+977) before posting rooms or calling owners.
                </Text>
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
                  Nepali Mobile Number
                </Text>
                <TextInput
                  value={phoneInput}
                  onChangeText={setPhoneInput}
                  keyboardType="phone-pad"
                  placeholder="+97798XXXXXXXX"
                  placeholderTextColor="#8E8484"
                  style={{
                    fontSize: 16,
                    minHeight: 44,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#EADDDD',
                    backgroundColor: '#FAF6F6',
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
                  Your Name (Optional)
                </Text>
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Your Name (e.g., Samyak Manandhar)"
                  placeholderTextColor="#8E8484"
                  maxLength={60}
                  style={{
                    fontSize: 16,
                    minHeight: 44,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#EADDDD',
                    backgroundColor: '#FAF6F6',
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    color: '#242424',
                  }}
                />
              </View>

              {!otpSent ? (
                <Pressable
                  disabled={isSendDisabled}
                  onPress={() => void handleRequestOtp()}
                  style={{
                    minHeight: 44,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    paddingVertical: 14,
                    borderWidth: cooldownSeconds > 0 ? 1 : 0,
                    borderColor: '#F3D0D5',
                    backgroundColor:
                      cooldownSeconds > 0 ? '#FCEBED' : busy ? '#881326' : '#A71930',
                  }}>
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: '700',
                      color: cooldownSeconds > 0 ? '#A71930' : '#FFFFFF',
                    }}>
                    {busy
                      ? 'Sending OTP...'
                      : cooldownSeconds > 0
                        ? `Resend OTP in ${cooldownSeconds}s`
                        : 'Send WhatsApp OTP'}
                  </Text>
                </Pressable>
              ) : (
                <View style={{ gap: 16 }}>
                  {sandboxOtpNotice && (
                    <View
                      style={{
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: '#F3D0D5',
                        backgroundColor: '#FCEBED',
                        padding: 12,
                      }}>
                      <Text style={{ fontSize: 12, fontWeight: '600', color: '#A71930' }}>
                        {sandboxOtpNotice}
                      </Text>
                    </View>
                  )}

                  <View style={{ gap: 8 }}>
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        letterSpacing: 0.6,
                        textTransform: 'uppercase',
                        color: '#5C5454',
                      }}>
                      6-Digit OTP Code
                    </Text>
                    <OtpCodeBoxes
                      value={otpCode}
                      onChange={setOtpCode}
                      disabled={busy || isOtpExpired}
                    />
                    {!isOtpExpired && otpExpiresAt !== null ? (
                      <View
                        style={{
                          alignSelf: 'center',
                          borderRadius: 999,
                          borderWidth: 1,
                          borderColor: otpRemainingSeconds < 60 ? '#FDE68A' : '#EADDDD',
                          backgroundColor: otpRemainingSeconds < 60 ? '#FFFBEB' : '#FAF6F6',
                          paddingHorizontal: 12,
                          paddingVertical: 5,
                        }}>
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '700',
                            color: otpRemainingSeconds < 60 ? '#B45309' : '#5C5454',
                          }}>
                          {`Code expires in ${formatCountdownMmSs(otpRemainingSeconds)}`}
                        </Text>
                      </View>
                    ) : null}
                    {isOtpExpired ? (
                      <View
                        style={{
                          borderRadius: 12,
                          borderWidth: 1,
                          borderColor: '#FECACA',
                          backgroundColor: '#FEF2F2',
                          padding: 12,
                        }}>
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '600',
                            color: '#B91C1C',
                            textAlign: 'center',
                          }}>
                          Your OTP has expired. Request a new code to continue.
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <Pressable
                    disabled={busy || isOtpExpired}
                    onPress={() => void handleVerifyOtp()}
                    style={{
                      minHeight: 44,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 12,
                      backgroundColor: isOtpExpired
                        ? '#D4A5AD'
                        : busy
                          ? '#881326'
                          : '#A71930',
                      paddingVertical: 14,
                    }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>
                      {busy ? 'Verifying...' : 'Verify & Sign In'}
                    </Text>
                  </Pressable>

                  <Pressable
                    disabled={isSendDisabled}
                    onPress={() => void handleRequestOtp()}
                    style={{
                      minHeight: 44,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 12,
                      borderWidth: isOtpExpired ? 0 : 1,
                      borderColor: cooldownSeconds > 0 ? '#F3D0D5' : '#EADDDD',
                      backgroundColor: isOtpExpired
                        ? '#A71930'
                        : cooldownSeconds > 0
                          ? '#FCEBED'
                          : '#FFFFFF',
                      paddingHorizontal: 16,
                      paddingVertical: 10,
                    }}>
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: '700',
                        color: isOtpExpired ? '#FFFFFF' : '#A71930',
                      }}>
                      {isOtpExpired
                        ? 'Request New OTP'
                        : cooldownSeconds > 0
                          ? `Resend OTP in ${cooldownSeconds}s`
                          : 'Resend OTP'}
                    </Text>
                  </Pressable>
                </View>
              )}

              {error && (
                <Text style={{ fontSize: 14, fontWeight: '500', color: '#D64550' }}>{error}</Text>
              )}

              <Pressable
                onPress={() => router.push('/privacy')}
                style={{
                  minHeight: 44,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingTop: 4,
                }}>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '500',
                    color: '#5C5454',
                    textDecorationLine: 'underline',
                  }}>
                  Privacy Policy &amp; Data Safety
                </Text>
              </Pressable>
            </View>

            {Platform.OS === 'web' && (
              <View style={{ width: '100%', maxWidth: 480 }}>
                <InstallAppBanner />
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
