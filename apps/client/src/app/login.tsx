import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { InstallAppBanner } from '@/components/install-app-banner';
import { useAuth } from '@/lib/auth';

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
  const { user, requestOtp, verifyOtp, logout, deleteAccount } = useAuth();

  const [phoneInput, setPhoneInput] = useState('+97798');
  const [otpCode, setOtpCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  async function handleRequestOtp() {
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
      setDevOtpHint(result.devOtp ?? null);
    } catch (err) {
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

  if (user) {
    return (
      <View
        className="flex-1 bg-slate-50 dark:bg-slate-950"
        style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <ScrollView className="flex-1" contentContainerClassName="items-center px-4 pt-20 pb-12">
          <View className="w-full max-w-md gap-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <View className="gap-1">
              <Text className="text-xs font-semibold uppercase text-emerald-600">
                WhatsApp Verified Account
              </Text>
              <Text className="text-xl font-bold text-slate-900 dark:text-white">
                {user.fullName ?? 'Verified GharKhoj User'}
              </Text>
              <Text className="text-sm text-slate-600 dark:text-slate-300">
                Verified Phone: {user.maskedPhone}
              </Text>
            </View>

            <View className="flex-row gap-3">
              <Pressable
                onPress={() => router.push('/capture')}
                className="flex-1 items-center rounded-xl bg-emerald-600 py-3">
                <Text className="text-sm font-semibold text-white">Post Room</Text>
              </Pressable>
              <Pressable
                onPress={() => router.push('/my-listings')}
                className="flex-1 items-center rounded-xl border border-slate-300 py-3 dark:border-slate-700">
                <Text className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  My Listings
                </Text>
              </Pressable>
            </View>

            <Pressable
              onPress={() => void logout()}
              className="items-center rounded-xl bg-slate-200 py-3 dark:bg-slate-800">
              <Text className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Sign Out
              </Text>
            </Pressable>

            <View className="border-t border-slate-100 pt-4 dark:border-slate-800">
              {confirmingDelete ? (
                <View className="gap-3 rounded-xl bg-rose-50 p-3.5 dark:bg-rose-950/50">
                  <Text className="text-xs font-medium text-rose-800 dark:text-rose-200">
                    Permanently delete your account, all listings, call logs, and stored room
                    photos?
                  </Text>
                  <View className="flex-row justify-end gap-2">
                    <Pressable
                      onPress={() => setConfirmingDelete(false)}
                      className="rounded-lg bg-slate-200 px-3 py-1.5 dark:bg-slate-800">
                      <Text className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Cancel
                      </Text>
                    </Pressable>
                    <Pressable
                      disabled={busy}
                      onPress={() => void executeDeleteAccount()}
                      className="rounded-lg bg-rose-600 px-3 py-1.5">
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
                  className="items-center rounded-xl border border-rose-300 py-3 dark:border-rose-800">
                  <Text className="text-sm font-semibold text-rose-600 dark:text-rose-400">
                    Delete Account &amp; Data
                  </Text>
                </Pressable>
              )}
            </View>

            {error && (
              <Text className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</Text>
            )}

            <Pressable onPress={() => router.push('/privacy')} className="items-center pt-1">
              <Text className="text-xs font-medium text-slate-500 underline dark:text-slate-400">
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
      className="flex-1 bg-slate-50 dark:bg-slate-950"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScrollView className="flex-1" contentContainerClassName="items-center px-4 pt-20 pb-12">
        <View className="w-full max-w-md gap-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <View className="gap-1">
            <Text className="text-2xl font-extrabold text-slate-900 dark:text-white">
              GharKhoj
            </Text>
            <Text className="text-xs font-bold tracking-widest text-emerald-600 dark:text-emerald-400">
              FIND YOUR PLACE. FIND YOUR HOME.
            </Text>
            <Text className="mt-2 text-base font-bold text-slate-900 dark:text-white">
              Verify Phone via WhatsApp
            </Text>
            <Text className="text-sm text-slate-600 dark:text-slate-300">
              Verify your Nepali mobile number (+977) before posting rooms or calling owners.
            </Text>
          </View>

          <View className="gap-1.5">
            <Text className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
              Nepali Mobile Number
            </Text>
            <TextInput
              value={phoneInput}
              onChangeText={setPhoneInput}
              keyboardType="phone-pad"
              placeholder="+97798XXXXXXXX"
              placeholderTextColor="#94a3b8"
              className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </View>

          {!otpSent ? (
            <Pressable
              disabled={busy}
              onPress={() => void handleRequestOtp()}
              className={`items-center rounded-xl py-3.5 ${
                busy ? 'bg-emerald-800' : 'bg-emerald-600'
              }`}>
              <Text className="font-semibold text-white">
                {busy ? 'Sending OTP...' : 'Send WhatsApp OTP'}
              </Text>
            </Pressable>
          ) : (
            <View className="gap-4">
              {devOtpHint && (
                <View className="rounded-xl bg-amber-50 p-3 dark:bg-amber-950/50">
                  <Text className="text-xs font-medium text-amber-800 dark:text-amber-200">
                    Dev Mode OTP: {devOtpHint}
                  </Text>
                </View>
              )}

              <View className="gap-1.5">
                <Text className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                  6-Digit OTP Code
                </Text>
                <TextInput
                  value={otpCode}
                  onChangeText={setOtpCode}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="123456"
                  placeholderTextColor="#94a3b8"
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-sm tracking-widest text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </View>

              <View className="gap-1.5">
                <Text className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                  Full Name (Optional)
                </Text>
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="e.g., Aarav Maharjan"
                  placeholderTextColor="#94a3b8"
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </View>

              <Pressable
                disabled={busy}
                onPress={() => void handleVerifyOtp()}
                className={`items-center rounded-xl py-3.5 ${
                  busy ? 'bg-emerald-800' : 'bg-emerald-600'
                }`}>
                <Text className="font-semibold text-white">
                  {busy ? 'Verifying...' : 'Verify & Sign In'}
                </Text>
              </Pressable>

              <Pressable onPress={() => void handleRequestOtp()} className="items-center py-1">
                <Text className="text-xs font-semibold text-emerald-600">Resend OTP</Text>
              </Pressable>
            </View>
          )}

          {error && (
            <Text className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</Text>
          )}

          <Pressable onPress={() => router.push('/privacy')} className="items-center pt-1">
            <Text className="text-xs font-medium text-slate-500 underline dark:text-slate-400">
              Privacy Policy &amp; Data Safety
            </Text>
          </Pressable>

          <InstallAppBanner />
        </View>
      </ScrollView>
    </View>
  );
}
