import { useRouter } from 'expo-router';
import { Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function PrivacyPolicyScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: '#FFF5F5',
        paddingTop: Platform.OS === 'web' ? insets.top : 0,
      }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          alignItems: 'center',
          paddingHorizontal: 14,
          paddingTop: Platform.OS === 'web' ? (isMobile ? 80 : 96) : 16,
          paddingBottom: 110,
        }}>
        <View
          style={{
            width: '100%',
            maxWidth: 768,
            gap: 20,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: '#EADDDD',
            backgroundColor: '#FFFFFF',
            padding: isMobile ? 20 : 32,
          }}>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/login'))}
            style={{
              minHeight: 44,
              alignSelf: 'flex-start',
              justifyContent: 'center',
              borderRadius: 12,
              borderWidth: 1,
              borderColor: '#EADDDD',
              backgroundColor: '#FAF6F6',
              paddingHorizontal: 16,
              paddingVertical: 8,
            }}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: '#242424' }}>← Back</Text>
          </Pressable>

          <View style={{ gap: 4 }}>
            <Text
              style={{
                fontSize: 12,
                fontWeight: '700',
                letterSpacing: 1.1,
                color: '#A71930',
              }}>
              GHARKHOJ · FIND YOUR PLACE. FIND YOUR HOME.
            </Text>
            <Text style={{ fontSize: isMobile ? 20 : 24, fontWeight: '800', color: '#242424' }}>
              Privacy Policy &amp; Data Safety
            </Text>
            <Text style={{ fontSize: 12, color: '#5C5454' }}>Effective Date: December 6, 2026</Text>
          </View>

          <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: '#F0E6E6', paddingTop: 16 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: '#242424' }}>
              1. WhatsApp OTP Phone Verification
            </Text>
            <Text style={{ fontSize: 14, lineHeight: 22, color: '#5C5454' }}>
              GharKhoj collects your Nepali mobile number (+977) solely to verify your identity via
              a one-time password (OTP) sent over WhatsApp and to prevent spam or fraudulent room
              listings. One-time OTP codes are stored as cryptographic hashes and deleted
              immediately upon verification.
            </Text>
          </View>

          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: '#242424' }}>
              2. Masked Phone Calling (98********)
            </Text>
            <Text style={{ fontSize: 14, lineHeight: 22, color: '#5C5454' }}>
              Your raw phone number is never publicly displayed on listing cards, maps, or detail
              pages. Public API responses only expose a masked identifier (such as 98********).
              Verified users may initiate a direct phone call via the device dialer, and call
              attempts are logged for abuse prevention.
            </Text>
          </View>

          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: '#242424' }}>
              3. Live-Only Camera Capture &amp; Anti-Fraud Hashing
            </Text>
            <Text style={{ fontSize: 14, lineHeight: 22, color: '#5C5454' }}>
              GharKhoj does not access your device photo gallery or media library. Listing photos
              must be captured live using your device camera. We compute a 64-bit perceptual hash
              (pHash) of uploaded listing photos to detect and block duplicate re-listings across
              other accounts.
            </Text>
          </View>

          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: '#242424' }}>
              4. Foreground GPS Location Locking
            </Text>
            <Text style={{ fontSize: 14, lineHeight: 22, color: '#5C5454' }}>
              We request foreground location permission only when you capture a listing photo so we
              can lock accurate coordinates at shutter time and compute walking distances to nearby
              colleges. GharKhoj never tracks your background location.
            </Text>
          </View>

          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: '#242424' }}>
              5. Account &amp; Data Deletion
            </Text>
            <Text style={{ fontSize: 14, lineHeight: 22, color: '#5C5454' }}>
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
