import { useRouter } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function PrivacyPolicyScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View
      className="flex-1 bg-slate-50 dark:bg-slate-950"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScrollView className="flex-1" contentContainerClassName="items-center px-4 pt-16 pb-12">
        <View className="w-full max-w-3xl gap-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <Pressable
            onPress={() => router.back()}
            className="self-start rounded-xl border border-slate-200 px-3.5 py-2 dark:border-slate-800">
            <Text className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              ← Back
            </Text>
          </Pressable>

          <View className="gap-1">
            <Text className="text-xs font-bold tracking-widest text-emerald-600 dark:text-emerald-400">
              GHARKHOJ · FIND YOUR PLACE. FIND YOUR HOME.
            </Text>
            <Text className="text-2xl font-extrabold text-slate-900 dark:text-white">
              Privacy Policy &amp; Data Safety
            </Text>
            <Text className="text-xs text-slate-500 dark:text-slate-400">
              Effective Date: December 6, 2026
            </Text>
          </View>

          <View className="gap-2">
            <Text className="text-base font-bold text-slate-900 dark:text-white">
              1. WhatsApp OTP Phone Verification
            </Text>
            <Text className="text-sm leading-6 text-slate-600 dark:text-slate-300">
              GharKhoj collects your Nepali mobile number (+977) solely to verify your identity via
              a one-time password (OTP) sent over WhatsApp and to prevent spam or fraudulent room
              listings. One-time OTP codes are stored as cryptographic hashes and deleted
              immediately upon verification.
            </Text>
          </View>

          <View className="gap-2">
            <Text className="text-base font-bold text-slate-900 dark:text-white">
              2. Masked Phone Calling (98********)
            </Text>
            <Text className="text-sm leading-6 text-slate-600 dark:text-slate-300">
              Your raw phone number is never publicly displayed on listing cards, maps, or detail
              pages. Public API responses only expose a masked identifier (such as 98********).
              Verified users may initiate a direct phone call via the device dialer, and call
              attempts are logged for abuse prevention.
            </Text>
          </View>

          <View className="gap-2">
            <Text className="text-base font-bold text-slate-900 dark:text-white">
              3. Live-Only Camera Capture &amp; Anti-Fraud Hashing
            </Text>
            <Text className="text-sm leading-6 text-slate-600 dark:text-slate-300">
              GharKhoj does not access your device photo gallery or media library. Listing photos
              must be captured live using your device camera. We compute a 64-bit perceptual hash
              (pHash) of uploaded listing photos to detect and block duplicate re-listings across
              other accounts.
            </Text>
          </View>

          <View className="gap-2">
            <Text className="text-base font-bold text-slate-900 dark:text-white">
              4. Foreground GPS Location Locking
            </Text>
            <Text className="text-sm leading-6 text-slate-600 dark:text-slate-300">
              We request foreground location permission only when you capture a listing photo so we
              can lock accurate coordinates at shutter time and compute walking distances to nearby
              colleges. GharKhoj never tracks your background location.
            </Text>
          </View>

          <View className="gap-2">
            <Text className="text-base font-bold text-slate-900 dark:text-white">
              5. Account &amp; Data Deletion
            </Text>
            <Text className="text-sm leading-6 text-slate-600 dark:text-slate-300">
              You may delete your account and all associated listings, call logs, and stored room
              photos permanently at any time from the Profile / Account screen in the app (via
              Delete Account &amp; Data).
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
