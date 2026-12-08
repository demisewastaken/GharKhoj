import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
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
import { TempleSkylineBackdrop } from '@/components/temple-skyline-backdrop';
import { OtpRequestError, useAuth } from '@/lib/auth';

const NEPALI_PHONE_REGEX = /^\+9779[78]\d{8}$/;

function normalizeNepaliPhone(raw: string): string {
  const digits = raw.replace(/\s+/g, '');
  if (digits.startsWith('+977')) {
    return digits;
  }
  if (/^9[78]\d{8}$/.test(digits)) {
    return `+977${digits}`;
  }
  return digits;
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

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  const { user, requestOtp, verifyOtp, updateProfileName, logout, deleteAccount } = useAuth();

  const [phoneInput, setPhoneInput] = useState('+97798');
  const [otpCode, setOtpCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [editNameInput, setEditNameInput] = useState(user?.fullName ?? '');
  const [savingName, setSavingName] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [sandboxOtpNotice, setSandboxOtpNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    setEditNameInput(user?.fullName ?? '');
  }, [user?.fullName]);

  useEffect(() => {
    if (cooldownSeconds <= 0) {
      return;
    }
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds > 0]);

  async function handleRequestOtp() {
    if (busy || cooldownSeconds > 0) {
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
      setPhoneInput(normalized);
      setOtpSent(true);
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
    const normalized = normalizeNepaliPhone(phoneInput);
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setError('Enter the 6-digit OTP code.');
      return;
    }

    setBusy(true);
    try {
      await verifyOtp(normalized, otpCode.trim(), fullName);
      setOtpCode('');
      setSandboxOtpNotice(null);
      setCooldownSeconds(0);
      router.push('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid OTP code');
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

  const isSendDisabled = busy || cooldownSeconds > 0;
  const scrollContentStyle = {
    alignItems: 'center' as const,
    paddingHorizontal: 14,
    paddingTop: Platform.OS === 'web' ? (isMobile ? 80 : 96) : 16,
    paddingBottom: 110,
  };

  if (user) {
    const displayName = user.fullName?.trim() || 'GharKhoj Member';
    const verifiedPhone = user.phoneMasked ?? user.maskedPhone;
    const initials = getProfileInitials(user.fullName);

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
              gap: 16,
            }}>
            {/* Clean Profile Card */}
            <View
              style={{
                width: '100%',
                maxWidth: 480,
                gap: 18,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: '#EADDDD',
                backgroundColor: '#FFFFFF',
                padding: isMobile ? 20 : 24,
              }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <View
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 28,
                    backgroundColor: '#FCEBED',
                    borderWidth: 1.5,
                    borderColor: '#F3D0D5',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Text style={{ fontSize: 18, fontWeight: '800', color: '#A71930' }}>
                    {initials}
                  </Text>
                </View>

                <View style={{ flex: 1, flexShrink: 1, gap: 5 }}>
                  <Text
                    style={{
                      fontSize: 20,
                      fontWeight: '700',
                      color: '#1F1A1A',
                      flexShrink: 1,
                    }}>
                    {displayName}
                  </Text>
                  <View
                    style={{
                      alignSelf: 'flex-start',
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: '#EADDDD',
                      backgroundColor: '#FAF6F6',
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                    }}>
                    <Text style={{ fontSize: 12, fontWeight: '600', color: '#5C5454' }}>
                      ✓ Verified Phone • {verifiedPhone}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Inline Display Name Editor */}
              <View
                style={{
                  gap: 10,
                  borderRadius: 12,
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
                <View style={{ flexDirection: isMobile ? 'column' : 'row', gap: 10 }}>
                  <TextInput
                    value={editNameInput}
                    onChangeText={(text) => {
                      setEditNameInput(text);
                      if (profileNotice) setProfileNotice(null);
                    }}
                    placeholder="Your Name (e.g., Aarav Shrestha)"
                    placeholderTextColor="#8E8484"
                    maxLength={60}
                    style={{
                      fontSize: 16,
                      minHeight: 44,
                      flex: isMobile ? undefined : 1,
                      width: isMobile ? '100%' : undefined,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: '#EADDDD',
                      backgroundColor: '#FFFFFF',
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      color: '#242424',
                    }}
                  />
                  <Pressable
                    disabled={savingName}
                    onPress={() => void handleSaveProfileName()}
                    style={{
                      minHeight: 44,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 12,
                      backgroundColor: savingName ? '#881326' : '#A71930',
                      paddingHorizontal: 18,
                      paddingVertical: 10,
                    }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>
                      {savingName ? 'Saving...' : 'Save Name'}
                    </Text>
                  </Pressable>
                </View>

                {profileNotice && (
                  <View
                    style={{
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: '#F3D0D5',
                      backgroundColor: '#FCEBED',
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                    }}>
                    <Text style={{ fontSize: 12, fontWeight: '600', color: '#A71930' }}>
                      ✓ {profileNotice}
                    </Text>
                  </View>
                )}
              </View>

              {error && (
                <Text style={{ fontSize: 14, fontWeight: '500', color: '#D64550' }}>{error}</Text>
              )}
            </View>

            {/* Account Actions Card */}
            <View
              style={{
                width: '100%',
                maxWidth: 480,
                gap: 14,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: '#EADDDD',
                backgroundColor: '#FFFFFF',
                padding: isMobile ? 20 : 24,
              }}>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <Pressable
                  onPress={() => router.push('/capture')}
                  style={{
                    minHeight: 44,
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    backgroundColor: '#A71930',
                    paddingVertical: 12,
                  }}>
                  <Text style={{ fontSize: 14, fontWeight: '600', color: '#FFFFFF' }}>
                    Post Room
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => router.push('/my-listings')}
                  style={{
                    minHeight: 44,
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#EADDDD',
                    backgroundColor: '#FFFFFF',
                    paddingVertical: 12,
                  }}>
                  <Text style={{ fontSize: 14, fontWeight: '600', color: '#242424' }}>
                    My Listings
                  </Text>
                </Pressable>
              </View>

              <Pressable
                onPress={() => void logout()}
                style={{
                  minHeight: 44,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: '#EADDDD',
                  backgroundColor: '#FAF6F6',
                  paddingVertical: 12,
                }}>
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#242424' }}>Sign Out</Text>
              </Pressable>

              <View style={{ borderTopWidth: 1, borderTopColor: '#F0E6E6', paddingTop: 14 }}>
                {confirmingDelete ? (
                  <View
                    style={{
                      gap: 12,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: '#F3D0D5',
                      backgroundColor: '#FCEBED',
                      padding: 14,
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
                        disabled={busy}
                        onPress={() => void executeDeleteAccount()}
                        style={{
                          minHeight: 44,
                          justifyContent: 'center',
                          borderRadius: 8,
                          backgroundColor: '#A71930',
                          paddingHorizontal: 14,
                          paddingVertical: 8,
                        }}>
                        <Text style={{ fontSize: 12, fontWeight: '600', color: '#FFFFFF' }}>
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
                      minHeight: 44,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: '#F3D0D5',
                      backgroundColor: '#FFFFFF',
                      paddingVertical: 12,
                    }}>
                    <Text style={{ fontSize: 14, fontWeight: '600', color: '#A71930' }}>
                      Delete Account &amp; Data
                    </Text>
                  </Pressable>
                )}
              </View>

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

              <InstallAppBanner />
            </View>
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
          }}>
          <View
            style={{
              width: '100%',
              maxWidth: 480,
              gap: 20,
              borderRadius: 16,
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
                placeholder="Your Name (e.g., Aarav Shrestha)"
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

                <View style={{ gap: 6 }}>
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
                  <TextInput
                    value={otpCode}
                    onChangeText={setOtpCode}
                    keyboardType="number-pad"
                    maxLength={6}
                    placeholder="123456"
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
                      letterSpacing: 3,
                      color: '#242424',
                    }}
                  />
                </View>

                <Pressable
                  disabled={busy}
                  onPress={() => void handleVerifyOtp()}
                  style={{
                    minHeight: 44,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    backgroundColor: busy ? '#881326' : '#A71930',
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
                    borderWidth: 1,
                    borderColor: cooldownSeconds > 0 ? '#F3D0D5' : '#EADDDD',
                    backgroundColor: cooldownSeconds > 0 ? '#FCEBED' : '#FFFFFF',
                    paddingHorizontal: 16,
                    paddingVertical: 8,
                  }}>
                  <Text style={{ fontSize: 12, fontWeight: '600', color: '#A71930' }}>
                    {cooldownSeconds > 0 ? `Resend OTP in ${cooldownSeconds}s` : 'Resend OTP'}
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

            <InstallAppBanner />
          </View>
        </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
