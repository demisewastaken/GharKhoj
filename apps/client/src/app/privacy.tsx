import { useRouter } from 'expo-router';
import { Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function PrivacyPolicyScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  const webTopPad = Platform.OS === 'web' ? (isMobile ? 'pt-20' : 'pt-24') : 'pt-6';
  const webBottomPad = Platform.OS === 'web' && isMobile ? 'pb-28' : 'pb-12';

  return (
    <View
      className="flex-1 bg-[#FAF6F6]"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScrollView
        className="flex-1"
        contentContainerClassName={`items-center px-3.5 sm:px-4 ${webTopPad} ${webBottomPad}`}>
        <View className="w-full max-w-3xl gap-5 rounded-2xl border border-[#EADDDD] bg-white p-5 shadow-sm sm:p-8">
          <Pressable
            onPress={() => router.back()}
            className="min-h-[44px] self-start justify-center rounded-xl border border-[#EADDDD] bg-[#FAF6F6] px-4 py-2">
            <Text className="text-xs font-semibold text-[#242424]">← Back</Text>
          </Pressable>

          <View className="gap-1">
            <Text className="text-xs font-bold tracking-widest text-[#A71930]">
              GHARKHOJ · FIND YOUR PLACE. FIND YOUR HOME.
            </Text>
            <Text className="text-xl font-extrabold text-[#242424] sm:text-2xl">
              Privacy Policy &amp; Data Safety
            </Text>
            <Text className="text-xs text-[#5C5454]">Effective Date: December 6, 2026</Text>
          </View>

          <View className="gap-2 border-t border-[#F0E6E6] pt-4">
            <Text className="text-base font-bold text-[#242424]">
              1. WhatsApp OTP Phone Verification
            </Text>
            <Text className="text-sm leading-6 text-[#5C5454]">
              GharKhoj collects your Nepali mobile number (+977) solely to verify your identity via
              a one-time password (OTP) sent over WhatsApp and to prevent spam or fraudulent room
              listings. One-time OTP codes are stored as cryptographic hashes and deleted
              immediately upon verification.
            </Text>
          </View>

          <View className="gap-2">
            <Text className="text-base font-bold text-[#242424]">
              2. Masked Phone Calling (98********)
            </Text>
            <Text className="text-sm leading-6 text-[#5C5454]">
              Your raw phone number is never publicly displayed on listing cards, maps, or detail
              pages. Public API responses only expose a masked identifier (such as 98********).
              Verified users may initiate a direct phone call via the device dialer, and call
              attempts are logged for abuse prevention.
            </Text>
          </View>

          <View className="gap-2">
            <Text className="text-base font-bold text-[#242424]">
              3. Live-Only Camera Capture &amp; Anti-Fraud Hashing
            </Text>
            <Text className="text-sm leading-6 text-[#5C5454]">
              GharKhoj does not access your device photo gallery or media library. Listing photos
              must be captured live using your device camera. We compute a 64-bit perceptual hash
              (pHash) of uploaded listing photos to detect and block duplicate re-listings across
              other accounts.
            </Text>
          </View>

          <View className="gap-2">
            <Text className="text-base font-bold text-[#242424]">
              4. Foreground GPS Location Locking
            </Text>
            <Text className="text-sm leading-6 text-[#5C5454]">
              We request foreground location permission only when you capture a listing photo so we
              can lock accurate coordinates at shutter time and compute walking distances to nearby
              colleges. GharKhoj never tracks your background location.
            </Text>
          </View>

          <View className="gap-2">
            <Text className="text-base font-bold text-[#242424]">
              5. Account &amp; Data Deletion
            </Text>
            <Text className="text-sm leading-6 text-[#5C5454]">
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
