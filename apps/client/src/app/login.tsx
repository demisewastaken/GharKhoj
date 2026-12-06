import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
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

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  const { user, requestOtp, verifyOtp, logout, deleteAccount } = useAuth();

  const [phoneInput, setPhoneInput] = useState('+97798');
  const [otpCode, setOtpCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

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
      setDevOtpHint(result.devOtp ?? null);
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
      setDevOtpHint(null);
      setCooldownSeconds(0);
      router.push('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid OTP code');
    } finally {
      setBusy(false);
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

  const webTopPad = Platform.OS === 'web' ? (isMobile ? 'pt-20' : 'pt-24') : 'pt-6';
  const webBottomPad = Platform.OS === 'web' && isMobile ? 'pb-28' : 'pb-12';
  const isSendDisabled = busy || cooldownSeconds > 0;

  if (user) {
    return (
      <View
        className="flex-1 bg-[#FAF6F6]"
        style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <ScrollView
          className="flex-1"
          contentContainerClassName={`items-center px-3.5 sm:px-4 ${webTopPad} ${webBottomPad}`}>
          <View className="w-full max-w-md gap-5 rounded-2xl border border-[#EADDDD] bg-white p-5 shadow-sm sm:p-6">
            <View className="gap-1.5">
              <View className="self-start rounded-full bg-[#FCEBED] px-3 py-1">
                <Text className="text-[11px] font-bold uppercase tracking-wide text-[#A71930]">
                  WhatsApp Verified Account
                </Text>
              </View>
              <Text className="mt-1 text-xl font-bold text-[#242424]">
                {user.fullName ?? 'Verified GharKhoj User'}
              </Text>
              <Text className="text-sm text-[#5C5454]">Verified Phone: {user.maskedPhone}</Text>
            </View>

            <View className="flex-row gap-3">
              <Pressable
                onPress={() => router.push('/capture')}
                className="min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[#A71930] py-3">
                <Text className="text-sm font-semibold text-white">Post Room</Text>
              </Pressable>
              <Pressable
                onPress={() => router.push('/my-listings')}
                className="min-h-[44px] flex-1 items-center justify-center rounded-xl border border-[#EADDDD] bg-white py-3">
                <Text className="text-sm font-semibold text-[#242424]">My Listings</Text>
              </Pressable>
            </View>

            <Pressable
              onPress={() => void logout()}
              className="min-h-[44px] items-center justify-center rounded-xl border border-[#EADDDD] bg-[#FAF6F6] py-3">
              <Text className="text-sm font-semibold text-[#242424]">Sign Out</Text>
            </Pressable>

            <View className="border-t border-[#F0E6E6] pt-4">
              {confirmingDelete ? (
                <View className="gap-3 rounded-xl border border-[#F3D0D5] bg-[#FCEBED] p-3.5">
                  <Text className="text-xs font-medium leading-5 text-[#242424]">
                    Permanently delete your account, all listings, call logs, and stored room
                    photos?
                  </Text>
                  <View className="flex-row justify-end gap-2">
                    <Pressable
                      onPress={() => setConfirmingDelete(false)}
                      className="min-h-[44px] justify-center rounded-lg border border-[#EADDDD] bg-white px-3.5 py-2">
                      <Text className="text-xs font-semibold text-[#242424]">Cancel</Text>
                    </Pressable>
                    <Pressable
                      disabled={busy}
                      onPress={() => void executeDeleteAccount()}
                      className="min-h-[44px] justify-center rounded-lg bg-[#A71930] px-3.5 py-2">
                      <Text className="text-xs font-semibold text-white">
                        {busy ? 'Deleting...' : 'Confirm Delete'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Pressable
                  disabled={busy}
                  onPress={handleDeletePress}
                  className="min-h-[44px] items-center justify-center rounded-xl border border-[#F3D0D5] bg-white py-3">
                  <Text className="text-sm font-semibold text-[#A71930]">
                    Delete Account &amp; Data
                  </Text>
                </Pressable>
              )}
            </View>

            {error && <Text className="text-sm font-medium text-[#D64550]">{error}</Text>}

            <Pressable
              onPress={() => router.push('/privacy')}
              className="min-h-[44px] items-center justify-center pt-1">
              <Text className="text-xs font-medium text-[#5C5454] underline">
                Privacy Policy &amp; Data Safety
              </Text>
            </Pressable>

            <InstallAppBanner />
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View
      className="flex-1 bg-[#FAF6F6]"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScrollView
        className="flex-1"
        contentContainerClassName={`items-center px-3.5 sm:px-4 ${webTopPad} ${webBottomPad}`}>
        <View className="w-full max-w-md gap-5 rounded-2xl border border-[#EADDDD] bg-white p-5 shadow-sm sm:p-7">
          <View className="gap-1.5">
            <BrandLogoPlaceholder size="md" />
            <Text className="mt-1 text-[11px] font-bold tracking-widest text-[#A71930]">
              FIND YOUR PLACE. FIND YOUR HOME.
            </Text>
            <Text className="mt-2 text-lg font-bold text-[#242424]">Verify Phone via WhatsApp</Text>
            <Text className="text-sm leading-5 text-[#5C5454]">
              Verify your Nepali mobile number (+977) before posting rooms or calling owners.
            </Text>
          </View>

          <View className="gap-1.5">
            <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
              Nepali Mobile Number
            </Text>
            <TextInput
              value={phoneInput}
              onChangeText={setPhoneInput}
              keyboardType="phone-pad"
              placeholder="+97798XXXXXXXX"
              placeholderTextColor="#8E8484"
              style={{ fontSize: 16 }}
              className="min-h-[44px] rounded-xl border border-[#EADDDD] bg-[#FAF6F6] px-4 py-3 text-[#242424]"
            />
          </View>

          {!otpSent ? (
            <Pressable
              disabled={isSendDisabled}
              onPress={() => void handleRequestOtp()}
              className={`min-h-[44px] items-center justify-center rounded-xl py-3.5 ${
                cooldownSeconds > 0
                  ? 'border border-[#F3D0D5] bg-[#FCEBED]'
                  : busy
                    ? 'bg-[#881326]'
                    : 'bg-[#A71930]'
              }`}>
              <Text
                className={`text-sm font-bold ${
                  cooldownSeconds > 0 ? 'text-[#A71930]' : 'text-white'
                }`}>
                {busy
                  ? 'Sending OTP...'
                  : cooldownSeconds > 0
                    ? `Resend OTP in ${cooldownSeconds}s`
                    : 'Send WhatsApp OTP'}
              </Text>
            </Pressable>
          ) : (
            <View className="gap-4">
              {devOtpHint && (
                <View className="rounded-xl border border-[#F3D0D5] bg-[#FCEBED] p-3">
                  <Text className="text-xs font-semibold text-[#A71930]">
                    Dev Mode OTP: {devOtpHint}
                  </Text>
                </View>
              )}

              <View className="gap-1.5">
                <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
                  6-Digit OTP Code
                </Text>
                <TextInput
                  value={otpCode}
                  onChangeText={setOtpCode}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="123456"
                  placeholderTextColor="#8E8484"
                  style={{ fontSize: 16 }}
                  className="min-h-[44px] rounded-xl border border-[#EADDDD] bg-[#FAF6F6] px-4 py-3 tracking-widest text-[#242424]"
                />
              </View>

              <View className="gap-1.5">
                <Text className="text-[11px] font-bold uppercase tracking-wider text-[#5C5454]">
                  Full Name (Optional)
                </Text>
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="e.g., Aarav Maharjan"
                  placeholderTextColor="#8E8484"
                  style={{ fontSize: 16 }}
                  className="min-h-[44px] rounded-xl border border-[#EADDDD] bg-[#FAF6F6] px-4 py-3 text-[#242424]"
                />
              </View>

              <Pressable
                disabled={busy}
                onPress={() => void handleVerifyOtp()}
                className={`min-h-[44px] items-center justify-center rounded-xl py-3.5 ${
                  busy ? 'bg-[#881326]' : 'bg-[#A71930]'
                }`}>
                <Text className="text-sm font-bold text-white">
                  {busy ? 'Verifying...' : 'Verify & Sign In'}
                </Text>
              </Pressable>

              <Pressable
                disabled={isSendDisabled}
                onPress={() => void handleRequestOtp()}
                className={`min-h-[44px] items-center justify-center rounded-xl border px-4 py-2 ${
                  cooldownSeconds > 0
                    ? 'border-[#F3D0D5] bg-[#FCEBED]'
                    : 'border-[#EADDDD] bg-white'
                }`}>
                <Text className="text-xs font-semibold text-[#A71930]">
                  {cooldownSeconds > 0 ? `Resend OTP in ${cooldownSeconds}s` : 'Resend OTP'}
                </Text>
              </Pressable>
            </View>
          )}

          {error && <Text className="text-sm font-medium text-[#D64550]">{error}</Text>}

          <Pressable
            onPress={() => router.push('/privacy')}
            className="min-h-[44px] items-center justify-center pt-1">
            <Text className="text-xs font-medium text-[#5C5454] underline">
              Privacy Policy &amp; Data Safety
            </Text>
          </Pressable>

          <InstallAppBanner />
        </View>
      </ScrollView>
    </View>
  );
}
